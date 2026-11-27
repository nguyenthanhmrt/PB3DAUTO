import { AGENT_LIVE_PHASE_TEXT, AGENTS_BY_ID } from '../agents/departmentConfig';
import {
  cancellableDelay,
  executeAgentStep,
  pushReportToGitHub,
} from '../services/llmProvider';
import { triggerGitHubCloudBuild } from '../services/githubCloudBuild';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AgentState,
  AgentStepResult,
  AgyQuotaOverview,
  ApprovalRevisionRecord,
  DepartmentProviderConfig,
  HandoffPacket,
  PipelineTask,
  ReleaseDeliveryMode,
} from '../types/agent';
import { emitOfficeToast } from '../utils/officeToastBus';
import { buildTaskMarkdown } from '../utils/reportExporter';
import {
  commitProjectWithLocalGit,
  exportTaskToAntigravityDisk,
  openAntigravityExportFolder,
  packageProjectReleaseOnDisk,
  runAndWaitAntigravityAutoCode,
  verifyWorkspaceWithQa,
} from '../utils/antigravityExporter';
import {
  analyzeTaskQaDiagnostics,
  buildApprovalRevisionPrompt,
  buildQaFixPromptForAntigravity,
} from '../utils/qaDiagnostics';
import { buildStepInputSnapshot } from '../utils/stepIoHelper';

interface AgentWorkItem {
  taskId: string;
  stepIndex: number;
}

export interface PipelineRunnerCallbacks {
  onTaskUpdated: (task: PipelineTask) => void;
  onAgentStateChange: (
    agentId: AgentId,
    state: AgentState,
    activeTask: { id: string; title: string } | null,
    lastOutputPreview?: string,
    currentActivity?: string,
  ) => void;
  onAgentQueueChange: (agentId: AgentId, queuedTaskIds: string[]) => void;
  onStepCompleted: (task: PipelineTask, result: AgentStepResult) => void;
  onHandoffStart: (packet: HandoffPacket) => void;
  onHandoffEnd: (packetId: string) => void;
  onLog: (
    level: 'info' | 'success' | 'warning' | 'error',
    message: string,
    agentId?: AgentId,
    taskId?: string,
  ) => void;
  onAgyQuotaUpdated?: (overview: AgyQuotaOverview) => void;
}

const HANDOFF_DURATION_MS = 750;
const DONE_HOLD_MS = 1000;

/**
 * Bộ lập lịch quy trình 9 bước song song (1–3 tác vụ đồng thời).
 * Mỗi Agent có hàng đợi FIFO riêng để tránh đụng độ trạng thái hoặc kẹt hoạt ảnh 3D.
 */
export class PipelineRunner {
  private config: DepartmentProviderConfig;
  private callbacks: PipelineRunnerCallbacks;

  private tasksById = new Map<string, PipelineTask>();
  private pendingTaskIds: string[] = [];
  private activeTaskIds = new Set<string>();
  private taskControllers = new Map<string, AbortController>();

  private agentQueues: Record<AgentId, AgentWorkItem[]> = {
    IdeaAgent: [],
    EditorAgent: [],
    CoderAgent: [],
    UiAgent: [],
    IntegratorAgent: [],
    AntigravityAgent: [],
    QaAgent: [],
    ReviewAgent: [],
    GitHubAgent: [],
  };
  private agentBusy: Record<AgentId, boolean> = {
    IdeaAgent: false,
    EditorAgent: false,
    CoderAgent: false,
    UiAgent: false,
    IntegratorAgent: false,
    AntigravityAgent: false,
    QaAgent: false,
    ReviewAgent: false,
    GitHubAgent: false,
  };
  private doneTimers = new Map<AgentId, ReturnType<typeof setTimeout>>();
  private qaFixFeedbackByTask = new Map<string, string>();
  private revisionPromptByTask = new Map<string, string>();
  private releaseChoiceByTask = new Map<
    string,
    { deliveryMode: ReleaseDeliveryMode; outputDir?: string }
  >();
  private deletedTaskIds = new Set<string>();
  private disposed = false;

  constructor(
    config: DepartmentProviderConfig,
    callbacks: PipelineRunnerCallbacks,
  ) {
    this.config = config;
    this.callbacks = callbacks;
  }

  public setConfig(config: DepartmentProviderConfig): void {
    const prevConcurrency = this.config.maxConcurrency;
    this.config = config;
    if (config.maxConcurrency > prevConcurrency) {
      this.pumpScheduler();
    }
  }

  public enqueueTask(task: PipelineTask): void {
    if (this.disposed) return;
    const cloned: PipelineTask = {
      ...task,
      steps: { ...task.steps },
      status: 'queued',
    };
    this.tasksById.set(cloned.id, cloned);
    this.pendingTaskIds.push(cloned.id);
    this.callbacks.onTaskUpdated(cloned);
    this.callbacks.onLog(
      'info',
      `Đã đưa tác vụ "${cloned.title}" vào hàng đợi điều phối.`,
      undefined,
      cloned.id,
    );
    this.pumpScheduler();
  }

  public cancelTask(taskId: string): void {
    const task = this.tasksById.get(taskId);
    if (!task) return;
    if (
      task.status === 'completed' ||
      task.status === 'failed' ||
      task.status === 'cancelled'
    ) {
      return;
    }

    // 1. Nếu vẫn đang chờ ở hàng đợi toàn cục.
    const pendingIdx = this.pendingTaskIds.indexOf(taskId);
    if (pendingIdx !== -1) {
      this.pendingTaskIds.splice(pendingIdx, 1);
    }

    // 2. Hủy AbortController nếu đang chạy.
    const controller = this.taskControllers.get(taskId);
    if (controller) {
      controller.abort();
      this.taskControllers.delete(taskId);
    }
    this.activeTaskIds.delete(taskId);
    this.qaFixFeedbackByTask.delete(taskId);
    this.revisionPromptByTask.delete(taskId);
    this.releaseChoiceByTask.delete(taskId);

    // 3. Gỡ khỏi hàng đợi con của mọi Agent.
    for (const agentId of AGENT_PIPELINE_ORDER) {
      const before = this.agentQueues[agentId].length;
      if (before > 0) {
        this.agentQueues[agentId] = this.agentQueues[agentId].filter(
          (item) => item.taskId !== taskId,
        );
        if (this.agentQueues[agentId].length !== before) {
          this.emitAgentQueue(agentId);
        }
      }
    }

    const updated: PipelineTask = {
      ...task,
      status: 'cancelled',
      currentAgentId: null,
      completedAt: Date.now(),
    };
    this.tasksById.set(taskId, updated);
    this.callbacks.onTaskUpdated(updated);
    this.callbacks.onLog(
      'warning',
      `Đã hủy tác vụ "${updated.title}".`,
      undefined,
      taskId,
    );
    this.pumpScheduler();
  }

  public deleteTask(taskId: string): void {
    const existing = this.tasksById.get(taskId);
    this.deletedTaskIds.add(taskId);

    const pendingIdx = this.pendingTaskIds.indexOf(taskId);
    if (pendingIdx !== -1) {
      this.pendingTaskIds.splice(pendingIdx, 1);
    }

    const controller = this.taskControllers.get(taskId);
    if (controller) {
      controller.abort();
      this.taskControllers.delete(taskId);
    }
    this.activeTaskIds.delete(taskId);
    this.qaFixFeedbackByTask.delete(taskId);
    this.revisionPromptByTask.delete(taskId);
    this.releaseChoiceByTask.delete(taskId);
    this.tasksById.delete(taskId);

    for (const agentId of AGENT_PIPELINE_ORDER) {
      const before = this.agentQueues[agentId].length;
      if (before > 0) {
        this.agentQueues[agentId] = this.agentQueues[agentId].filter(
          (item) => item.taskId !== taskId,
        );
        if (this.agentQueues[agentId].length !== before) {
          this.emitAgentQueue(agentId);
        }
      }
    }

    if (existing) {
      this.callbacks.onLog(
        'warning',
        `Đã dừng và xóa dự án "${existing.title}" khỏi điều phối.`,
        undefined,
        taskId,
      );
    }
    this.pumpScheduler();
  }

  public cancelAll(): void {
    const ids = Array.from(this.tasksById.keys());
    for (const id of ids) {
      this.cancelTask(id);
    }
  }

  public revive(): void {
    this.disposed = false;
  }

  public resumeInterruptedTask(task: PipelineTask): void {
    if (this.disposed) return;
    if (task.status !== 'cancelled' && task.status !== 'failed') return;

    const existing = this.tasksById.get(task.id) || task;
    if (
      existing.status === 'running' ||
      existing.status === 'queued' ||
      existing.status === 'completed'
    ) {
      return;
    }

    const firstIncompleteIdx = AGENT_PIPELINE_ORDER.findIndex(
      (id) => existing.steps[id]?.status !== 'completed',
    );
    const startIdx =
      firstIncompleteIdx >= 0
        ? firstIncompleteIdx
        : AGENT_PIPELINE_ORDER.length - 1;
    const startAgentId = AGENT_PIPELINE_ORDER[startIdx];

    const prevCtrl = this.taskControllers.get(existing.id);
    if (prevCtrl) {
      prevCtrl.abort();
    }
    const controller = new AbortController();
    this.taskControllers.set(existing.id, controller);
    this.activeTaskIds.add(existing.id);

    const nextSteps = { ...existing.steps };
    const staleStep = nextSteps[startAgentId];
    if (staleStep && staleStep.status !== 'completed') {
      nextSteps[startAgentId] = { ...staleStep, status: 'pending', error: undefined };
    }

    const resumedTask: PipelineTask = {
      ...existing,
      status: 'running',
      startedAt: existing.startedAt || Date.now(),
      completedAt: null,
      errorMessage: undefined,
      currentStepIndex: startIdx,
      currentAgentId: startAgentId,
      steps: nextSteps,
    };

    this.tasksById.set(resumedTask.id, resumedTask);
    this.callbacks.onTaskUpdated(resumedTask);
    this.callbacks.onLog(
      'info',
      `Tiếp tục thực thi tác vụ "${resumedTask.title}" từ Bước ${startIdx + 1} (${AGENTS_BY_ID[startAgentId].nameVi}).`,
      startAgentId,
      resumedTask.id,
    );
    this.enqueueOnAgent(startAgentId, {
      taskId: resumedTask.id,
      stepIndex: startIdx,
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.cancelAll();
    this.qaFixFeedbackByTask.clear();
    this.revisionPromptByTask.clear();
    this.releaseChoiceByTask.clear();
    for (const timer of this.doneTimers.values()) {
      clearTimeout(timer);
    }
    this.doneTimers.clear();
  }

  public sendQaErrorsToAntigravity(task: PipelineTask, extraNote?: string): void {
    if (this.disposed) return;
    const latest = this.tasksById.get(task.id) || task;
    if (latest.status !== 'awaiting_qa_decision' && latest.status !== 'awaiting_approval') {
      return;
    }

    const qaResult = latest.qaVerification;
    const fixPrompt = qaResult
      ? buildQaFixPromptForAntigravity(latest, qaResult, extraNote)
      : extraNote?.trim() ||
        'Khắc phục các lỗi được phát hiện ở Bước 7 QA và chạy lại kiểm chứng compile/test/build.';

    this.qaFixFeedbackByTask.set(latest.id, fixPrompt);

    const nextAttempts = (latest.qaFixAttempts ?? 0) + 1;
    const errCount = qaResult?.errorDetails?.length || qaResult?.issues?.length || 1;
    const rec: ApprovalRevisionRecord = {
      id: `rev-${Date.now()}-qa-fix`,
      timestamp: Date.now(),
      action: 'qa_to_antigravity',
      prompt: extraNote?.trim() || undefined,
      note: `Đưa ${errCount} lỗi chi tiết về Bước 6 Antigravity tự động sửa (lần ${nextAttempts}).`,
      fromStep: 7,
      toStep: 6,
    };

    this.resumeTaskToStep({
      task: latest,
      fromAgent: 'QaAgent',
      toAgent: 'AntigravityAgent',
      handoffSummary: `Đưa ${errCount} lỗi QA về Antigravity sửa (lần ${nextAttempts})`,
      logLevel: 'warning',
      logMessage: `Bước 7 QA đã chuyển ${errCount} lỗi chi tiết về Bước 6 Antigravity tự động sửa (lần ${nextAttempts}).`,
      patchTask: (t) => ({
        ...t,
        qaFixAttempts: (t.qaFixAttempts ?? 0) + 1,
        qaEscalatedToReview: false,
        revisionHistory: [...(t.revisionHistory || []), rec],
      }),
    });
  }

  public escalateQaToReview(task: PipelineTask, note?: string): void {
    if (this.disposed) return;
    const latest = this.tasksById.get(task.id) || task;
    if (latest.status !== 'awaiting_qa_decision') {
      return;
    }

    const cleanNote = note?.trim();
    const rec: ApprovalRevisionRecord = {
      id: `rev-${Date.now()}-qa-esc`,
      timestamp: Date.now(),
      action: 'qa_escalate_review',
      note:
        cleanNote ||
        'QA yêu cầu chuyển tiếp qua Bước 8 Hội Đồng Tổng Duyệt xem xét quyết định.',
      fromStep: 7,
      toStep: 8,
    };

    this.resumeTaskToStep({
      task: latest,
      fromAgent: 'QaAgent',
      toAgent: 'ReviewAgent',
      handoffSummary: 'QA yêu cầu chuyển qua Tổng Duyệt (B7→B8)',
      logLevel: 'info',
      logMessage: `Bước 7 QA yêu cầu chuyển tiếp dự án "${latest.title}" qua Bước 8 Hội Đồng Tổng Duyệt.`,
      patchTask: (t) => ({
        ...t,
        qaEscalatedToReview: true,
        revisionHistory: [...(t.revisionHistory || []), rec],
      }),
    });
  }

  public requestRevisionFromApproval(task: PipelineTask, revisionPrompt: string): void {
    if (this.disposed) return;
    const latest = this.tasksById.get(task.id) || task;
    if (latest.status !== 'awaiting_approval' && latest.status !== 'awaiting_qa_decision') {
      return;
    }

    const cleanPrompt =
      revisionPrompt.trim() ||
      'Tối ưu chất lượng mã nguồn, bổ sung kiểm thử biên và hoàn thiện các lỗi QA còn tồn đọng.';
    const nextRev = (latest.revisionCount ?? 0) + 1;
    const fullDirective = buildApprovalRevisionPrompt(latest, cleanPrompt, nextRev);
    this.revisionPromptByTask.set(latest.id, fullDirective);

    const rec: ApprovalRevisionRecord = {
      id: `rev-${Date.now()}-edit`,
      timestamp: Date.now(),
      action: 'request_changes',
      prompt: cleanPrompt,
      note: `Hội Đồng Tổng Duyệt yêu cầu chỉnh sửa lần #${nextRev} về Bước 6 Antigravity.`,
      fromStep: 8,
      toStep: 6,
    };

    this.resumeTaskToStep({
      task: latest,
      fromAgent: 'ReviewAgent',
      toAgent: 'AntigravityAgent',
      handoffSummary: `Tổng Duyệt yêu cầu sửa B8→B6 (#${nextRev})`,
      logLevel: 'warning',
      logMessage: `Bước 8 Tổng Duyệt đã gửi Prompt chỉnh sửa lần #${nextRev} về Bước 6 Antigravity Auto-Code.`,
      patchTask: (t) => ({
        ...t,
        revisionCount: (t.revisionCount ?? 0) + 1,
        latestRevisionPrompt: cleanPrompt,
        qaEscalatedToReview: false,
        revisionHistory: [...(t.revisionHistory || []), rec],
      }),
    });
  }

  public approveTaskForGitHub(
    task: PipelineTask,
    approvalNote?: string,
    releaseOptions?: {
      deliveryMode?: ReleaseDeliveryMode;
      outputDir?: string;
    },
  ): void {
    if (this.disposed) return;
    const latest = this.tasksById.get(task.id) || task;
    if (latest.status !== 'awaiting_approval') {
      return;
    }

    const deliveryMode: ReleaseDeliveryMode =
      releaseOptions?.deliveryMode || latest.releaseDeliveryMode || 'github';
    const customOutputDir =
      releaseOptions?.outputDir?.trim() ||
      latest.releaseOutputDir ||
      this.config.antigravity.releaseOutputDir;

    this.releaseChoiceByTask.set(latest.id, {
      deliveryMode,
      outputDir: customOutputDir,
    });

    const deliveryLabel =
      deliveryMode === 'disk'
        ? 'Đóng gói (.exe/.apk/Web) & Lưu về ổ đĩa'
        : deliveryMode === 'both'
          ? 'Đóng gói Lưu Ổ Đĩa + Đẩy lên GitHub'
          : 'Đẩy lên GitHub';

    const cleanNote = approvalNote?.trim();
    const rec: ApprovalRevisionRecord = {
      id: `rev-${Date.now()}-ok`,
      timestamp: Date.now(),
      action: 'approve',
      note:
        cleanNote ||
        `Đã Tổng Duyệt phát hành (${deliveryLabel}) sang Bước 9.`,
      fromStep: 8,
      toStep: 9,
    };

    this.resumeTaskToStep({
      task: latest,
      fromAgent: 'ReviewAgent',
      toAgent: 'GitHubAgent',
      handoffSummary: `Tổng Duyệt thông qua → ${deliveryLabel}`,
      logLevel: 'success',
      logMessage: `Bước 8 Hội Đồng Tổng Duyệt đã PHÊ DUYỆT "${latest.title}" (${deliveryLabel}) sang Bước 9!`,
      patchTask: (t) => {
        const prevReviewStep = t.steps.ReviewAgent;
        const updatedReviewStep =
          prevReviewStep && cleanNote
            ? {
                ...prevReviewStep,
                content: `${prevReviewStep.content}\n\n- **Ghi chú phê duyệt:** ${cleanNote}\n- **Hình thức phát hành:** ${deliveryLabel}`,
              }
            : prevReviewStep;
        return {
          ...t,
          releaseDeliveryMode: deliveryMode,
          releaseOutputDir: customOutputDir,
          revisionHistory: [...(t.revisionHistory || []), rec],
          steps: updatedReviewStep
            ? { ...t.steps, ReviewAgent: updatedReviewStep }
            : t.steps,
        };
      },
    });
  }

  private resumeTaskToStep(params: {
    task: PipelineTask;
    fromAgent: AgentId;
    toAgent: AgentId;
    handoffSummary: string;
    patchTask: (t: PipelineTask) => PipelineTask;
    logLevel: 'info' | 'warning' | 'success';
    logMessage: string;
  }): void {
    const {
      task,
      fromAgent,
      toAgent,
      handoffSummary,
      patchTask,
      logLevel,
      logMessage,
    } = params;
    const toStepIdx = AGENT_PIPELINE_ORDER.indexOf(toAgent);
    if (toStepIdx < 0) return;

    const existing = this.tasksById.get(task.id) || task;
    const prevCtrl = this.taskControllers.get(existing.id);
    if (prevCtrl) {
      prevCtrl.abort();
    }
    const controller = new AbortController();
    this.taskControllers.set(existing.id, controller);
    this.activeTaskIds.add(existing.id);

    const patched = patchTask(existing);
    const nextSteps = { ...patched.steps };
    if (toAgent === 'AntigravityAgent') {
      for (let i = toStepIdx; i < AGENT_PIPELINE_ORDER.length; i += 1) {
        const sid = AGENT_PIPELINE_ORDER[i];
        const prevStep = nextSteps[sid];
        if (prevStep) {
          nextSteps[sid] = { ...prevStep, status: 'pending' };
        }
      }
    }

    const resumedTask: PipelineTask = {
      ...patched,
      status: 'running',
      currentStepIndex: toStepIdx,
      currentAgentId: toAgent,
      completedAt: null,
      steps: nextSteps,
    };

    this.tasksById.set(resumedTask.id, resumedTask);
    this.callbacks.onTaskUpdated(resumedTask);
    this.callbacks.onLog(logLevel, logMessage, fromAgent, resumedTask.id);

    void this.launchResumedHandoff(
      resumedTask.id,
      resumedTask.title,
      fromAgent,
      toAgent,
      toStepIdx,
      handoffSummary,
      controller,
    );
  }

  private async launchResumedHandoff(
    taskId: string,
    taskTitle: string,
    fromAgent: AgentId,
    toAgent: AgentId,
    toStepIdx: number,
    handoffSummary: string,
    controller: AbortController,
  ): Promise<void> {
    const fromCfg = AGENTS_BY_ID[fromAgent];
    const packetId = `pkt-${taskId}-${fromAgent}-${Date.now()}`;

    this.callbacks.onAgentStateChange(
      fromAgent,
      'handoff',
      { id: taskId, title: taskTitle },
      handoffSummary,
      `Đang bàn giao: ${handoffSummary}`,
    );
    this.callbacks.onHandoffStart({
      id: packetId,
      taskId,
      taskTitle,
      fromAgent,
      toAgent,
      color: fromCfg.color,
      startedAt: Date.now(),
      durationMs: HANDOFF_DURATION_MS,
      payloadSummary: handoffSummary,
    });

    try {
      await cancellableDelay(HANDOFF_DURATION_MS, controller.signal);
    } catch {
      return;
    } finally {
      this.callbacks.onHandoffEnd(packetId);
      if (!this.disposed && !this.agentBusy[fromAgent]) {
        this.callbacks.onAgentStateChange(fromAgent, 'idle', null, undefined, '');
      }
    }

    if (!controller.signal.aborted && !this.disposed) {
      this.enqueueOnAgent(toAgent, {
        taskId,
        stepIndex: toStepIdx,
      });
    }
  }

  private pumpScheduler(): void {
    if (this.disposed) return;

    while (
      this.activeTaskIds.size < this.config.maxConcurrency &&
      this.pendingTaskIds.length > 0
    ) {
      const nextId = this.pendingTaskIds.shift()!;
      const task = this.tasksById.get(nextId);
      if (!task || task.status === 'cancelled') continue;

      const controller = new AbortController();
      this.taskControllers.set(nextId, controller);
      this.activeTaskIds.add(nextId);

      const runningTask: PipelineTask = {
        ...task,
        status: 'running',
        startedAt: Date.now(),
        currentStepIndex: 0,
        currentAgentId: AGENT_PIPELINE_ORDER[0],
      };
      this.tasksById.set(nextId, runningTask);
      this.callbacks.onTaskUpdated(runningTask);
      this.callbacks.onLog(
        'info',
        `Bắt đầu thực thi tác vụ "${runningTask.title}" (Slot ${this.activeTaskIds.size}/${this.config.maxConcurrency}).`,
        'IdeaAgent',
        nextId,
      );

      this.enqueueOnAgent('IdeaAgent', { taskId: nextId, stepIndex: 0 });
    }
  }

  private enqueueOnAgent(agentId: AgentId, item: AgentWorkItem): void {
    if (this.disposed) return;
    this.agentQueues[agentId].push(item);
    this.emitAgentQueue(agentId);
    void this.pumpAgentQueue(agentId);
  }

  private emitAgentQueue(agentId: AgentId): void {
    const queuedIds = this.agentQueues[agentId].map((q) => q.taskId);
    this.callbacks.onAgentQueueChange(agentId, queuedIds);
  }

  private clearDoneTimer(agentId: AgentId): void {
    const existing = this.doneTimers.get(agentId);
    if (existing) {
      clearTimeout(existing);
      this.doneTimers.delete(agentId);
    }
  }

  private updateRunningStepActivity(
    taskId: string,
    agentId: AgentId,
    liveActivity: string,
  ): void {
    const cur = this.tasksById.get(taskId);
    if (!cur) return;
    const prevStep = cur.steps[agentId];
    if (!prevStep) return;
    const nextTask: PipelineTask = {
      ...cur,
      steps: {
        ...cur.steps,
        [agentId]: {
          ...prevStep,
          liveActivity,
          summary: prevStep.status === 'running' ? liveActivity : prevStep.summary,
        },
      },
    };
    this.tasksById.set(taskId, nextTask);
    this.callbacks.onTaskUpdated(nextTask);
  }

  private async pumpAgentQueue(agentId: AgentId): Promise<void> {
    if (this.disposed || this.agentBusy[agentId]) return;

    const nextItem = this.agentQueues[agentId].shift();
    if (!nextItem) return;

    this.emitAgentQueue(agentId);

    const task = this.tasksById.get(nextItem.taskId);
    const controller = this.taskControllers.get(nextItem.taskId);
    if (!task || !controller || controller.signal.aborted || task.status === 'cancelled') {
      // Bỏ qua item đã bị hủy và tiếp tục bơm item kế tiếp.
      void this.pumpAgentQueue(agentId);
      return;
    }

    this.clearDoneTimer(agentId);
    this.agentBusy[agentId] = true;

    const agent = AGENTS_BY_ID[agentId];
    const phaseText = AGENT_LIVE_PHASE_TEXT[agentId];
    const inputSnap = buildStepInputSnapshot(task, agentId, task.steps);
    const stepStartedAt = Date.now();
    let keepDoneBriefly = false;

    try {
      const runningTask: PipelineTask = {
        ...task,
        currentStepIndex: nextItem.stepIndex,
        currentAgentId: agentId,
        steps: {
          ...task.steps,
          [agentId]: {
            agentId,
            agentNameVi: agent.nameVi,
            stepNumber: agent.stepNumber,
            status: 'running',
            providerUsed: this.config.activeProvider,
            modelUsed: '',
            usedFallback: false,
            startedAt: stepStartedAt,
            completedAt: stepStartedAt,
            durationMs: 0,
            summary: phaseText.thinking,
            liveActivity: phaseText.thinking,
            inputSummary: inputSnap.inputSummary,
            inputDetail: inputSnap.inputDetail,
            content: '',
          },
        },
      };
      this.tasksById.set(task.id, runningTask);
      this.callbacks.onTaskUpdated(runningTask);

      this.callbacks.onAgentStateChange(
        agentId,
        'thinking',
        { id: task.id, title: task.title },
        undefined,
        phaseText.thinking,
      );
      await cancellableDelay(180, controller.signal);

      this.updateRunningStepActivity(task.id, agentId, phaseText.working);
      this.callbacks.onAgentStateChange(
        agentId,
        'working',
        { id: task.id, title: task.title },
        undefined,
        phaseText.working,
      );

      const execResult = await executeAgentStep({
        agent,
        task: runningTask,
        previousResults: runningTask.steps,
        config: this.config,
        signal: controller.signal,
      });

      if (controller.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      if (execResult.usedFallback && execResult.error) {
        this.callbacks.onLog(
          'warning',
          `${agent.nameVi} chuyển sang chế độ Mô phỏng dự phòng (${execResult.error}).`,
          agentId,
          task.id,
        );
      }

      const completedAt = Date.now();
      const stepResult: AgentStepResult = {
        agentId,
        agentNameVi: agent.nameVi,
        stepNumber: agent.stepNumber,
        status: 'completed',
        providerUsed: execResult.providerUsed,
        modelUsed: execResult.modelUsed,
        usedFallback: execResult.usedFallback,
        startedAt: stepStartedAt,
        completedAt,
        durationMs: completedAt - stepStartedAt,
        summary: execResult.summary,
        inputSummary: inputSnap.inputSummary,
        inputDetail: inputSnap.inputDetail,
        content: execResult.content,
        qualityScore: execResult.qualityScore,
        error: execResult.error,
      };

      const latestTask = this.tasksById.get(task.id) || runningTask;
      let updatedTask: PipelineTask = {
        ...latestTask,
        steps: {
          ...latestTask.steps,
          [agentId]: stepResult,
        },
        qualityScore:
          execResult.qualityScore !== undefined
            ? execResult.qualityScore
            : latestTask.qualityScore,
      };

      let overrideNextStepIdx: number | null = null;

      // Bước 6: Xuất workspace dự án & tự động ra lệnh Antigravity CLI (agy) viết code thật trước QA.
      if (
        agentId === 'AntigravityAgent' &&
        (this.config.antigravity?.autoExportOnComplete ||
          this.config.antigravity?.autoInvokeAgy)
      ) {
        const exportActivity = 'Đang xuất tệp cấu trúc & Master Prompt sang workspace Antigravity...';
        this.callbacks.onAgentStateChange(
          agentId,
          'working',
          { id: task.id, title: task.title },
          undefined,
          exportActivity,
        );
        stepResult.liveActivity = exportActivity;

        const qaFeedback = this.qaFixFeedbackByTask.get(task.id);
        const revPrompt = this.revisionPromptByTask.get(task.id);
        const directives = [revPrompt, qaFeedback].filter(
          (v): v is string => Boolean(v && v.trim()),
        );
        const fixRequestMarkdown =
          directives.length > 0 ? directives.join('\n\n') : '';

        let exportResult = await exportTaskToAntigravityDisk(
          updatedTask,
          this.config,
          'Phiên hiện tại',
          fixRequestMarkdown ? { fixRequestMarkdown } : undefined,
        );
        if (controller.signal.aborted || this.deletedTaskIds.has(task.id)) {
          throw new DOMException('Aborted', 'AbortError');
        }
        updatedTask = {
          ...updatedTask,
          antigravityExportInfo: exportResult,
        };
        this.tasksById.set(task.id, updatedTask);
        this.callbacks.onTaskUpdated(updatedTask);
        this.callbacks.onLog(
          exportResult.exported ? 'success' : 'warning',
          exportResult.message,
          'AntigravityAgent',
          task.id,
        );

        // Không nhồi 20KB ANTIGRAVITY_HANDOFF.md vào CLI --print trên Windows; trỏ agy đọc trực tiếp từ đĩa.
        const promptOverride =
          directives.length > 0
            ? `Hay doc ky file ANTIGRAVITY_FIX_REQUEST.md va ANTIGRAVITY_HANDOFF.md trong thu muc du an "${updatedTask.title}" (nen tang: ${updatedTask.targetPlatform}). KHONG viet lai toan bo du an tu dau neu da co ma nguon; hay sua triet de moi loi duoc liet ke (kieu TypeScript, unit test, entrypoint index.html -> src/main.tsx, giao dien va ban build dist/index.html voi Vite base './'). Sau khi sua xong, chay npx tsc --noEmit && npm test && npm run build va dam bao tat ca PASS.`
            : undefined;

        if (exportResult.exported && this.config.antigravity?.autoInvokeAgy) {
          const agyActivity = revPrompt
            ? `Đang chạy Antigravity CLI (agy.exe) sửa theo Prompt Tổng Duyệt tại ${exportResult.projectDir}...`
            : qaFeedback
              ? `Đang chạy Antigravity CLI (agy.exe) tự sửa lỗi QA tại ${exportResult.projectDir}...`
              : `Đang chạy Antigravity CLI (agy.exe) viết mã nguồn thật tại ${exportResult.projectDir}...`;
          this.callbacks.onAgentStateChange(
            agentId,
            'working',
            { id: task.id, title: task.title },
            undefined,
            agyActivity,
          );
          stepResult.liveActivity = agyActivity;

          this.callbacks.onLog(
            'info',
            revPrompt
              ? `Đang ra lệnh Antigravity CLI (agy) chỉnh sửa dự án theo Prompt Tổng Duyệt tại ${exportResult.projectDir}...`
              : qaFeedback
                ? `Đang ra lệnh Antigravity CLI (agy) tự sửa lỗi QA tại ${exportResult.projectDir}...`
                : `Đang tự động ra lệnh Antigravity CLI (agy) viết mã nguồn tại ${exportResult.projectDir}...`,
            'AntigravityAgent',
            task.id,
          );
          let seenSwitchCount = 0;
          let seenQuotaAlertLevel: 'ok' | 'low' | 'exhausted' = 'ok';
          const handleQuotaTelemetry = (
            liveInfo: typeof exportResult,
            quotaOverview?: AgyQuotaOverview,
          ) => {
            if (quotaOverview) {
              this.callbacks.onAgyQuotaUpdated?.(quotaOverview);
            }
            const switches = liveInfo.agyModelSwitches || [];
            while (seenSwitchCount < switches.length) {
              const sw = switches[seenSwitchCount];
              seenSwitchCount += 1;
              const switchMsg = `Tự động chuyển model Antigravity: ${sw.fromModel} → ${sw.toModel}${sw.reason ? ` (${sw.reason})` : ''}`;
              this.callbacks.onLog('warning', switchMsg, 'AntigravityAgent', task.id);
              emitOfficeToast({
                kind: 'info',
                title: 'Tự động đổi model Antigravity',
                subtitle: `${sw.fromModel} hết hạn mức → ${sw.toModel}`,
              });
            }

            const qLevel = liveInfo.agyQuotaError
              ? 'exhausted'
              : liveInfo.agyQuotaWarning?.level || quotaOverview?.warningLevel || 'ok';
            if (qLevel !== 'ok' && qLevel !== seenQuotaAlertLevel) {
              seenQuotaAlertLevel = qLevel;
              const qMsg =
                liveInfo.agyQuotaWarning?.message ||
                quotaOverview?.warningMessage ||
                liveInfo.message;
              if (qLevel === 'exhausted') {
                this.callbacks.onLog('error', qMsg, 'AntigravityAgent', task.id);
                emitOfficeToast({
                  kind: 'err',
                  title: 'Cảnh báo: Hết hạn mức Antigravity!',
                  subtitle: qMsg,
                });
              } else {
                this.callbacks.onLog('warning', qMsg, 'AntigravityAgent', task.id);
                emitOfficeToast({
                  kind: 'info',
                  title: 'Sắp hết hạn mức model Antigravity',
                  subtitle: qMsg,
                });
              }
            }
          };

          const emitAgyProgress = (
            liveInfo: typeof exportResult,
            quotaOverview?: AgyQuotaOverview,
          ) => {
            handleQuotaTelemetry(liveInfo, quotaOverview);
            const cur = this.tasksById.get(task.id);
            if (!cur) return;
            const liveText = liveInfo.agyLiveStage || liveInfo.message;
            stepResult.liveActivity = liveText;
            this.callbacks.onAgentStateChange(
              agentId,
              'working',
              { id: task.id, title: task.title },
              undefined,
              liveText,
            );
            const curStep = cur.steps[agentId];
            const nextTask: PipelineTask = {
              ...cur,
              antigravityExportInfo: liveInfo,
              steps: curStep
                ? {
                    ...cur.steps,
                    [agentId]: {
                      ...curStep,
                      liveActivity: liveText,
                    },
                  }
                : cur.steps,
            };
            this.tasksById.set(task.id, nextTask);
            this.callbacks.onTaskUpdated(nextTask);
          };

          exportResult = await runAndWaitAntigravityAutoCode({
            baseExport: exportResult,
            task: updatedTask,
            config: this.config,
            promptOverride,
            signal: controller.signal,
            onProgress: emitAgyProgress,
          });
          handleQuotaTelemetry(exportResult);

          // Nếu lượt 1 chạm ngưỡng timeout (exit 3) nhưng không phải hết hạn mức và đã tạo được một phần file, tự chạy nối tiếp 1 lượt để hoàn thiện UI + test + build.
          if (
            !controller.signal.aborted &&
            !this.disposed &&
            !exportResult.agyQuotaError &&
            exportResult.agyExitCode === 3 &&
            (exportResult.agyFilesChanged?.length ?? 0) > 0
          ) {
            const contActivity = `agy.exe vừa chạm giới hạn thời gian sau khi tạo ${exportResult.agyFilesChanged?.length} tệp — đang tự chạy nối tiếp để hoàn thiện giao diện, test & build...`;
            this.callbacks.onLog('warning', contActivity, 'AntigravityAgent', task.id);
            this.callbacks.onAgentStateChange(
              agentId,
              'working',
              { id: task.id, title: task.title },
              undefined,
              contActivity,
            );
            const contPrompt = `Luot truoc bi het thoi gian (exit 3) sau khi da tao ${exportResult.agyFilesChanged?.length} tep trong thu muc du an "${updatedTask.title}". KHONG viet lai cac tep da co; hay kiem tra ngay cac tep dang thieu (dac biet src/main.tsx, giao dien src/App.tsx day du chuc nang theo ANTIGRAVITY_HANDOFF.md, va it nhat 1 file unit test trong tests/), roi chay npm install && npx tsc --noEmit && npm test && npm run build de xuat dist/index.html PASS 100%.`;
            exportResult = await runAndWaitAntigravityAutoCode({
              baseExport: exportResult,
              task: updatedTask,
              config: this.config,
              promptOverride: contPrompt,
              signal: controller.signal,
              onProgress: emitAgyProgress,
            });
            handleQuotaTelemetry(exportResult);
          }

          if (controller.signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }

          this.qaFixFeedbackByTask.delete(task.id);
          this.revisionPromptByTask.delete(task.id);

          const changedList =
            exportResult.agyFilesChanged && exportResult.agyFilesChanged.length > 0
              ? `\n- **Tệp đã tạo/cập nhật bởi Antigravity (${exportResult.agyFilesChanged.length}):** ${exportResult.agyFilesChanged.map((f) => `\`${f}\``).join(', ')}`
              : '';
          const cliOutputBlock = exportResult.agyOutput
            ? `\n\n### Kết Quả Thực Thi Antigravity CLI (\`agy.exe\`)\n\`\`\`text\n${exportResult.agyOutput.slice(0, 3200)}\n\`\`\``
            : '';

          stepResult.content = `${stepResult.content}${changedList}${cliOutputBlock}`;
          stepResult.summary =
            exportResult.agyStatus === 'completed'
              ? `Antigravity CLI đã hoàn thiện mã nguồn (${exportResult.agyFilesChanged?.length || 0} tệp) tại ${exportResult.projectDir}, chuyển sang Bước 7 Kiểm Thử QA.`
              : exportResult.agyStatus === 'failed' || exportResult.agyStatus === 'unavailable'
                ? `Antigravity CLI gặp sự cố (${exportResult.message}), chuyển sang Bước 7 QA kiểm tra workspace.`
                : `Đã xuất workspace Antigravity (${exportResult.message}), chuyển sang Bước 7 Kiểm Thử QA.`;

          const afterAgyTask = this.tasksById.get(task.id) || updatedTask;
          updatedTask = {
            ...afterAgyTask,
            antigravityExportInfo: exportResult,
            steps: {
              ...afterAgyTask.steps,
              [agentId]: stepResult,
            },
          };

          this.callbacks.onLog(
            exportResult.agyStatus === 'completed' ? 'success' : 'warning',
            exportResult.message,
            'AntigravityAgent',
            task.id,
          );
        } else {
          this.qaFixFeedbackByTask.delete(task.id);
          this.revisionPromptByTask.delete(task.id);
        }
      } else if (agentId === 'AntigravityAgent') {
        this.qaFixFeedbackByTask.delete(task.id);
        this.revisionPromptByTask.delete(task.id);
      }

      // Bước 7 (Sau khi Antigravity viết code xong): Chuyên Viên Kiểm Thử phân tích & kiểm chứng chi tiết từng lỗi.
      if (agentId === 'QaAgent') {
        const qaCheckActivity =
          'Đang chạy kiểm chứng Bridge & kiểm tra lỗi QA (compile, test, build, bảo mật)...';
        this.callbacks.onAgentStateChange(
          agentId,
          'working',
          { id: task.id, title: task.title },
          undefined,
          qaCheckActivity,
        );
        stepResult.liveActivity = qaCheckActivity;

        let bridgeResult = null;
        if (
          updatedTask.antigravityExportInfo?.exported &&
          updatedTask.antigravityExportInfo.projectDir
        ) {
          bridgeResult = await verifyWorkspaceWithQa({
            projectDir: updatedTask.antigravityExportInfo.projectDir,
            targetPlatform: updatedTask.targetPlatform,
            config: this.config,
            signal: controller.signal,
          });
          if (controller.signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }
        }

        const qaRes = analyzeTaskQaDiagnostics({
          task: updatedTask,
          qaContent: stepResult.content,
          qaScore: stepResult.qualityScore,
          bridgeResult,
          config: this.config,
        });

        const checkLines = qaRes.checks.map(
          (c) => `- ${c.passed ? '[Đạt]' : '[Lỗi]'} **${c.label}:** ${c.detail}`,
        );
        const errDetailLines =
          qaRes.errorDetails.length > 0
            ? [
                '',
                `### Chi Tiết Lỗi Phát Hiện (${qaRes.errorDetails.length} lỗi)`,
                ...qaRes.errorDetails.map((ed, idx) => {
                  const loc = ed.file
                    ? ` (${ed.file}${ed.line ? `:${ed.line}` : ''})`
                    : '';
                  return `${idx + 1}. **[${ed.code}] [${ed.severity.toUpperCase()}] ${ed.title}**${loc}\n   - **Lỗi:** ${ed.message}\n   - **Đề xuất sửa:** ${ed.suggestedFix}`;
                }),
              ]
            : [];

        stepResult.content = `${stepResult.content}\n\n### Kết Quả Kiểm Chứng Chi Tiết (Bước 7 QA Gate)\n- **Trạng thái:** ${qaRes.passed ? 'ĐẠT NGHIỆM THU' : 'CHƯA ĐẠT — PHÁT HIỆN LỖI CHI TIẾT'} (${qaRes.score}/100)\n${checkLines.join('\n')}${errDetailLines.join('\n')}`;

        const combinedScore = qaRes.passed
          ? Math.round(((stepResult.qualityScore ?? qaRes.score) + qaRes.score) / 2)
          : Math.min(stepResult.qualityScore ?? qaRes.score, qaRes.score);
        stepResult.qualityScore = combinedScore;

        const fixAttempts = updatedTask.qaFixAttempts ?? 0;
        const canAutoLoopBack =
          !qaRes.passed &&
          Boolean(this.config.antigravity?.autoInvokeAgy) &&
          Boolean(this.config.antigravity?.autoFixOnQaFail) &&
          fixAttempts < 2;

        if (!qaRes.passed && canAutoLoopBack) {
          const feedbackText = buildQaFixPromptForAntigravity(updatedTask, qaRes);
          this.qaFixFeedbackByTask.set(task.id, feedbackText);

          const agyIdx = AGENT_PIPELINE_ORDER.indexOf('AntigravityAgent');
          if (agyIdx >= 0) {
            overrideNextStepIdx = agyIdx;
          }

          stepResult.summary = `QA phát hiện ${qaRes.errorDetails.length || qaRes.issues.length} lỗi (${qaRes.score}/100) — tự động phản hồi về Bước 6 Antigravity sửa lỗi (lần ${fixAttempts + 1}).`;
          const rec: ApprovalRevisionRecord = {
            id: `rev-${Date.now()}-autoqa`,
            timestamp: Date.now(),
            action: 'qa_to_antigravity',
            note: `Tự động chuyển ${qaRes.errorDetails.length || qaRes.issues.length} lỗi QA về Bước 6 Antigravity (lần ${fixAttempts + 1}).`,
            fromStep: 7,
            toStep: 6,
          };
          updatedTask = {
            ...updatedTask,
            qualityScore: combinedScore,
            qaFixAttempts: fixAttempts + 1,
            qaVerification: qaRes,
            revisionHistory: [...(updatedTask.revisionHistory || []), rec],
            steps: {
              ...updatedTask.steps,
              [agentId]: stepResult,
            },
          };
          this.callbacks.onLog('warning', stepResult.summary, 'QaAgent', task.id);
        } else if (!qaRes.passed) {
          if (controller.signal.aborted || this.deletedTaskIds.has(task.id)) {
            throw new DOMException('Aborted', 'AbortError');
          }
          stepResult.summary = `QA phát hiện ${qaRes.errorDetails.length || qaRes.issues.length} lỗi chi tiết (${qaRes.score}/100) — Chờ chọn Đưa về Antigravity sửa (7→6) hoặc Chuyển qua Tổng Duyệt (7→8).`;
          stepResult.liveActivity = `Phát hiện ${qaRes.errorDetails.length || qaRes.issues.length} lỗi QA — chờ quyết định 7→6 hoặc 7→8`;
          const pausedQaTask: PipelineTask = {
            ...updatedTask,
            status: 'awaiting_qa_decision',
            currentStepIndex: nextItem.stepIndex,
            currentAgentId: 'QaAgent',
            qualityScore: combinedScore,
            qaVerification: qaRes,
            steps: {
              ...updatedTask.steps,
              [agentId]: stepResult,
            },
          };
          this.tasksById.set(task.id, pausedQaTask);
          this.activeTaskIds.delete(task.id);
          this.taskControllers.delete(task.id);
          this.callbacks.onTaskUpdated(pausedQaTask);
          this.callbacks.onStepCompleted(pausedQaTask, stepResult);
          this.callbacks.onLog(
            'warning',
            `[7/${AGENT_PIPELINE_ORDER.length}] Chuyên Viên Kiểm Thử: ${stepResult.summary}`,
            'QaAgent',
            task.id,
          );
          keepDoneBriefly = true;
          this.pumpScheduler();
          return;
        } else {
          stepResult.summary = `${qaRes.summary} Chuyển sang Bước 8 Hội Đồng Tổng Duyệt.`;
          updatedTask = {
            ...updatedTask,
            qualityScore: combinedScore,
            qaVerification: qaRes,
            steps: {
              ...updatedTask.steps,
              [agentId]: stepResult,
            },
          };
          this.callbacks.onLog('success', stepResult.summary, 'QaAgent', task.id);
        }
      }

      // Bước 8: Hội Đồng Tổng Duyệt — Cho phép nhập prompt chỉnh sửa dự án (8→6) hoặc duyệt đẩy lên GitHub (8→9).
      if (agentId === 'ReviewAgent') {
        const shouldPauseForApproval =
          this.config.antigravity?.requireApprovalBeforeGithub !== false;

        if (shouldPauseForApproval) {
          if (controller.signal.aborted || this.deletedTaskIds.has(task.id)) {
            throw new DOMException('Aborted', 'AbortError');
          }
          stepResult.liveActivity =
            'Đã tổng hợp báo cáo — chờ Tổng Duyệt (nhập Prompt sửa 8→6 hoặc Duyệt GitHub 8→9)';
          const pausedApprovalTask: PipelineTask = {
            ...updatedTask,
            status: 'awaiting_approval',
            currentStepIndex: nextItem.stepIndex,
            currentAgentId: 'ReviewAgent',
            steps: {
              ...updatedTask.steps,
              [agentId]: stepResult,
            },
          };
          this.tasksById.set(task.id, pausedApprovalTask);
          this.activeTaskIds.delete(task.id);
          this.taskControllers.delete(task.id);
          this.callbacks.onTaskUpdated(pausedApprovalTask);
          this.callbacks.onStepCompleted(pausedApprovalTask, stepResult);
          this.callbacks.onLog(
            'info',
            `[8/${AGENT_PIPELINE_ORDER.length}] Hội Đồng Tổng Duyệt đã sẵn sàng — Chờ nhập Prompt chỉnh sửa dự án (8→6) hoặc Duyệt đẩy lên GitHub (8→9).`,
            'ReviewAgent',
            task.id,
          );
          keepDoneBriefly = true;
          this.pumpScheduler();
          return;
        }
      }

      // Bước 9 (Sau khi Antigravity code xong, QA kiểm thử & Tổng Duyệt chấp thuận): Đóng gói Lưu Ổ Đĩa (.exe/.apk/Web) & GitHub.
      if (agentId === 'GitHubAgent') {
        const choice = this.releaseChoiceByTask.get(task.id);
        const deliveryMode: ReleaseDeliveryMode =
          choice?.deliveryMode || updatedTask.releaseDeliveryMode || 'github';
        const outputDir =
          choice?.outputDir ||
          updatedTask.releaseOutputDir ||
          this.config.antigravity.releaseOutputDir;

        if (deliveryMode === 'disk' || deliveryMode === 'both') {
          const pkgActivity =
            'Đang đóng gói sản phẩm phát hành (.exe / .apk / Web .zip) và lưu về ổ đĩa...';
          this.callbacks.onAgentStateChange(
            agentId,
            'working',
            { id: task.id, title: task.title },
            undefined,
            pkgActivity,
          );
          stepResult.liveActivity = pkgActivity;
          this.updateRunningStepActivity(task.id, agentId, pkgActivity);

          let workingProjectDir = updatedTask.antigravityExportInfo?.projectDir || '';
          if (!workingProjectDir || !updatedTask.antigravityExportInfo?.exported) {
            const ensureExport = await exportTaskToAntigravityDisk(
              updatedTask,
              this.config,
              'Phiên hiện tại',
            );
            updatedTask = {
              ...updatedTask,
              antigravityExportInfo: ensureExport,
            };
            workingProjectDir = ensureExport.projectDir || '';
          }

          if (workingProjectDir) {
            const pkgResult = await packageProjectReleaseOnDisk({
              projectDir: workingProjectDir,
              outputDir,
              title: updatedTask.title,
              targetPlatform: updatedTask.targetPlatform,
              deliveryMode,
              config: this.config,
              signal: controller.signal,
            });
            if (controller.signal.aborted) {
              throw new DOMException('Aborted', 'AbortError');
            }

            const artifactLines = pkgResult.artifacts.map(
              (a) =>
                `- **${a.label}**: \`${a.fileName}\` (${Math.max(1, Math.round(a.sizeBytes / 1024))} KB)${a.verified ? ' [Đã xác thực]' : ''}`,
            );
            const warnLines =
              pkgResult.warnings && pkgResult.warnings.length > 0
                ? pkgResult.warnings.map((w) => `- Cảnh báo: ${w}`)
                : [];
            stepResult.content = `${stepResult.content}\n\n### Kết Quả Đóng Gói & Lưu Về Ổ Đĩa (${pkgResult.targetPlatform})\n- **Thư mục phát hành:** \`${pkgResult.outputDir}\`\n${artifactLines.join('\n')}${warnLines.length > 0 ? `\n${warnLines.join('\n')}` : ''}`;

            updatedTask = {
              ...updatedTask,
              releaseDeliveryMode: deliveryMode,
              releaseOutputDir: pkgResult.outputDir,
              releasePackageInfo: pkgResult,
              steps: {
                ...updatedTask.steps,
                [agentId]: stepResult,
              },
            };

            this.callbacks.onLog(
              pkgResult.ok ? 'success' : 'warning',
              pkgResult.summary,
              'GitHubAgent',
              task.id,
            );
          }
        }

        if (deliveryMode === 'github' || deliveryMode === 'both') {
          const ghActivity =
            'Đang tạo Git commit cục bộ & đẩy báo cáo/mã nguồn lên GitHub...';
          this.callbacks.onAgentStateChange(
            agentId,
            'working',
            { id: task.id, title: task.title },
            undefined,
            ghActivity,
          );
          stepResult.liveActivity = ghActivity;

          let localGitCommitted = false;
          let commitHash: string | undefined;
          let branch: string | undefined;
          let localGitMessage = '';

          if (
            this.config.github.autoLocalGitCommit &&
            updatedTask.antigravityExportInfo?.exported &&
            updatedTask.antigravityExportInfo.projectDir
          ) {
            const gitRes = await commitProjectWithLocalGit({
              projectDir: updatedTask.antigravityExportInfo.projectDir,
              task: updatedTask,
              config: this.config,
            });
            localGitCommitted =
              gitRes.ok && (gitRes.committed || Boolean(gitRes.commitHash));
            commitHash = gitRes.commitHash;
            branch = gitRes.branch;
            localGitMessage = gitRes.message;
            this.callbacks.onLog(
              gitRes.ok ? 'success' : 'warning',
              gitRes.message,
              'GitHubAgent',
              task.id,
            );
          }

          const md = buildTaskMarkdown(updatedTask, 'Phiên hiện tại');
          const ghResult = await pushReportToGitHub(
            updatedTask,
            md,
            this.config.github,
            controller.signal,
          );

          let cloudBuildInfo = updatedTask.cloudBuildInfo;
          if (
            this.config.github.enabled &&
            this.config.github.enableCloudBuild &&
            this.config.github.token.trim()
          ) {
            cloudBuildInfo = await triggerGitHubCloudBuild({
              task: updatedTask,
              markdownReport: md,
              github: this.config.github,
              signal: controller.signal,
            });
            this.callbacks.onLog(
              cloudBuildInfo.status === 'failed' ? 'warning' : 'success',
              cloudBuildInfo.message,
              'GitHubAgent',
              task.id,
            );
          }

          const combinedMessage = [
            localGitMessage,
            ghResult.message,
            cloudBuildInfo?.message,
          ]
            .filter(Boolean)
            .join(' · ');

          if (localGitMessage) {
            stepResult.content = `${stepResult.content}\n\n### Kết Quả Git Sau Khi Antigravity Code\n- ${localGitMessage}`;
          }
          if (cloudBuildInfo) {
            stepResult.content = `${stepResult.content}\n\n### Build App Online (GitHub Actions & Releases)\n- ${cloudBuildInfo.message}\n- Actions: ${cloudBuildInfo.runUrl || '--'}\n- Release Tag: ${cloudBuildInfo.releaseTag}`;
          }

          updatedTask = {
            ...updatedTask,
            steps: {
              ...updatedTask.steps,
              [agentId]: stepResult,
            },
            cloudBuildInfo,
            githubPushInfo: {
              ...ghResult,
              message: combinedMessage || ghResult.message,
              localGitCommitted,
              commitHash,
              branch,
            },
          };
          if (this.config.github.enabled) {
            this.callbacks.onLog(
              ghResult.pushed ? 'success' : 'warning',
              ghResult.message,
              'GitHubAgent',
              task.id,
            );
          }
        } else {
          const diskSummary =
            updatedTask.releasePackageInfo?.summary ||
            `Đã lưu gói phát hành về ổ đĩa tại ${outputDir}.`;
          stepResult.summary = diskSummary;
          updatedTask = {
            ...updatedTask,
            steps: {
              ...updatedTask.steps,
              [agentId]: stepResult,
            },
            githubPushInfo: {
              pushed: false,
              message: 'Đã chọn lưu về ổ đĩa & đóng gói tệp thực thi (không đẩy GitHub).',
            },
          };
        }
      }

      if (controller.signal.aborted || this.deletedTaskIds.has(task.id)) {
        throw new DOMException('Aborted', 'AbortError');
      }

      this.tasksById.set(task.id, updatedTask);
      this.callbacks.onTaskUpdated(updatedTask);
      this.callbacks.onStepCompleted(updatedTask, stepResult);
      this.callbacks.onLog(
        'success',
        `[${agent.stepNumber}/${AGENT_PIPELINE_ORDER.length}] ${agent.nameVi}: ${stepResult.summary}`,
        agentId,
        task.id,
      );

      const nextStepIdx =
        overrideNextStepIdx !== null ? overrideNextStepIdx : nextItem.stepIndex + 1;
      if (nextStepIdx < AGENT_PIPELINE_ORDER.length) {
        const nextAgentId = AGENT_PIPELINE_ORDER[nextStepIdx];
        const nextAgentCfg = AGENTS_BY_ID[nextAgentId];
        const packetId = `pkt-${task.id}-${agentId}-${Date.now()}`;

        this.callbacks.onAgentStateChange(
          agentId,
          'handoff',
          { id: task.id, title: task.title },
          stepResult.summary,
          `Đang bàn giao sang ${nextAgentCfg.shortName}: ${stepResult.summary}`,
        );
        this.callbacks.onHandoffStart({
          id: packetId,
          taskId: task.id,
          taskTitle: task.title,
          fromAgent: agentId,
          toAgent: nextAgentId,
          color: agent.color,
          startedAt: Date.now(),
          durationMs: HANDOFF_DURATION_MS,
          payloadSummary: stepResult.summary,
        });

        try {
          await cancellableDelay(HANDOFF_DURATION_MS, controller.signal);
        } finally {
          this.callbacks.onHandoffEnd(packetId);
        }

        if (!controller.signal.aborted && !this.disposed) {
          this.enqueueOnAgent(nextAgentId, {
            taskId: task.id,
            stepIndex: nextStepIdx,
          });
        }
      } else {
        // Hoàn tất cả 9 bước (Thiết kế 1–5 → Antigravity Code 6 → QA 7 → Tổng Duyệt 8 → GitHub 9).
        const finalTask: PipelineTask = {
          ...updatedTask,
          status: 'completed',
          completedAt: Date.now(),
          currentAgentId: null,
        };
        this.tasksById.set(task.id, finalTask);
        this.callbacks.onTaskUpdated(finalTask);
        this.activeTaskIds.delete(task.id);
        this.taskControllers.delete(task.id);
        this.qaFixFeedbackByTask.delete(task.id);
        this.revisionPromptByTask.delete(task.id);
        this.releaseChoiceByTask.delete(task.id);
        this.callbacks.onLog(
          'success',
          `Hoàn tất quy trình ${AGENT_PIPELINE_ORDER.length} bước (Antigravity Code → Kiểm Thử QA → Tổng Duyệt → Phát Hành GitHub) cho "${finalTask.title}"! Điểm QA: ${finalTask.qualityScore ?? '--'}/100.`,
          'GitHubAgent',
          task.id,
        );
        keepDoneBriefly = true;
        this.pumpScheduler();

        const completedProjectDir = finalTask.antigravityExportInfo?.projectDir;
        if (
          this.config.antigravity?.autoOpenOnComplete &&
          finalTask.antigravityExportInfo?.exported &&
          completedProjectDir &&
          !this.disposed &&
          !controller.signal.aborted
        ) {
          const openMode = this.config.antigravity.autoOpenMode || 'antigravity';
          void openAntigravityExportFolder(
            completedProjectDir,
            this.config,
            openMode,
          ).then((openRes) => {
            if (this.disposed) return;
            const cur = this.tasksById.get(task.id);
            if (cur?.antigravityExportInfo) {
              const patched: PipelineTask = {
                ...cur,
                antigravityExportInfo: {
                  ...cur.antigravityExportInfo,
                  autoOpenedAt: Date.now(),
                  autoOpenMessage: openRes.message,
                },
              };
              this.tasksById.set(task.id, patched);
              this.callbacks.onTaskUpdated(patched);
            }
            this.callbacks.onLog(
              openRes.ok ? 'success' : 'warning',
              `Tự động mở dự án sau khi hoàn thành: ${openRes.message}`,
              'AntigravityAgent',
              task.id,
            );
          });
        }
      }
    } catch (err) {
      const latest = this.tasksById.get(task.id);
      const isAborted =
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError');

      if (!isAborted && latest && latest.status !== 'cancelled') {
        const errMsg = err instanceof Error ? err.message : String(err);
        const failedTask: PipelineTask = {
          ...latest,
          status: 'failed',
          completedAt: Date.now(),
          currentAgentId: null,
          errorMessage: errMsg,
          steps: {
            ...latest.steps,
            [agentId]: {
              agentId,
              agentNameVi: agent.nameVi,
              stepNumber: agent.stepNumber,
              status: 'failed',
              providerUsed: this.config.activeProvider,
              modelUsed: '',
              usedFallback: false,
              startedAt: stepStartedAt,
              completedAt: Date.now(),
              durationMs: Date.now() - stepStartedAt,
              summary: `Lỗi: ${errMsg}`,
              inputSummary: inputSnap.inputSummary,
              inputDetail: inputSnap.inputDetail,
              content: '',
              error: errMsg,
            },
          },
        };
        this.tasksById.set(task.id, failedTask);
        this.callbacks.onTaskUpdated(failedTask);
        this.activeTaskIds.delete(task.id);
        this.taskControllers.delete(task.id);
        this.qaFixFeedbackByTask.delete(task.id);
        this.callbacks.onLog(
          'error',
          `[${agent.stepNumber}/${AGENT_PIPELINE_ORDER.length}] ${agent.nameVi} gặp lỗi: ${errMsg}`,
          agentId,
          task.id,
        );
        this.pumpScheduler();
      }
    } finally {
      this.agentBusy[agentId] = false;

      if (this.disposed) return;

      if (this.agentQueues[agentId].length > 0) {
        void this.pumpAgentQueue(agentId);
      } else if (keepDoneBriefly) {
        this.callbacks.onAgentStateChange(
          agentId,
          'done',
          null,
          undefined,
          'Đã hoàn tất công đoạn hiện tại',
        );
        const timer = setTimeout(() => {
          this.doneTimers.delete(agentId);
          if (!this.agentBusy[agentId] && this.agentQueues[agentId].length === 0) {
            this.callbacks.onAgentStateChange(agentId, 'idle', null, undefined, '');
          }
        }, DONE_HOLD_MS);
        this.doneTimers.set(agentId, timer);
      } else {
        this.callbacks.onAgentStateChange(agentId, 'idle', null, undefined, '');
      }
    }
  }
}
