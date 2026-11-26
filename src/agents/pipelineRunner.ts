import { AGENTS_BY_ID } from '../agents/departmentConfig';
import {
  cancellableDelay,
  executeAgentStep,
  pushReportToGitHub,
} from '../services/llmProvider';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AgentState,
  AgentStepResult,
  DepartmentProviderConfig,
  HandoffPacket,
  PipelineTask,
} from '../types/agent';
import { buildTaskMarkdown } from '../utils/reportExporter';
import {
  buildAntigravityMasterPrompt,
  commitProjectWithLocalGit,
  exportTaskToAntigravityDisk,
  openAntigravityExportFolder,
  runAndWaitAntigravityAutoCode,
  verifyWorkspaceWithQa,
} from '../utils/antigravityExporter';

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
}

const HANDOFF_DURATION_MS = 1450;
const DONE_HOLD_MS = 1600;

/**
 * Bộ lập lịch quy trình 7 bước song song (1–3 tác vụ đồng thời).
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
    QaAgent: [],
    GitHubAgent: [],
    AntigravityAgent: [],
  };
  private agentBusy: Record<AgentId, boolean> = {
    IdeaAgent: false,
    EditorAgent: false,
    CoderAgent: false,
    UiAgent: false,
    IntegratorAgent: false,
    QaAgent: false,
    GitHubAgent: false,
    AntigravityAgent: false,
  };
  private doneTimers = new Map<AgentId, ReturnType<typeof setTimeout>>();
  private qaFixFeedbackByTask = new Map<string, string>();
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
    if (task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled') {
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

  public cancelAll(): void {
    const ids = Array.from(this.tasksById.keys());
    for (const id of ids) {
      this.cancelTask(id);
    }
  }

  public revive(): void {
    this.disposed = false;
  }

  public dispose(): void {
    this.disposed = true;
    this.cancelAll();
    this.qaFixFeedbackByTask.clear();
    for (const timer of this.doneTimers.values()) {
      clearTimeout(timer);
    }
    this.doneTimers.clear();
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
            summary: 'Đang phân tích yêu cầu...',
            content: '',
          },
        },
      };
      this.tasksById.set(task.id, runningTask);
      this.callbacks.onTaskUpdated(runningTask);

      this.callbacks.onAgentStateChange(agentId, 'thinking', {
        id: task.id,
        title: task.title,
      });
      await cancellableDelay(320, controller.signal);

      this.callbacks.onAgentStateChange(agentId, 'working', {
        id: task.id,
        title: task.title,
      });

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
        let exportResult = await exportTaskToAntigravityDisk(
          updatedTask,
          this.config,
          'Phiên hiện tại',
        );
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

        const qaFeedback = this.qaFixFeedbackByTask.get(task.id);
        const promptOverride = qaFeedback
          ? [
              `# YÊU CẦU SỬA LỖI TỪ BƯỚC 7 KIỂM THỬ QA (Lần tự sửa ${updatedTask.qaFixAttempts ?? 1})`,
              '',
              qaFeedback,
              '',
              buildAntigravityMasterPrompt(updatedTask, 'Phiên hiện tại'),
            ].join('\n')
          : undefined;

        if (exportResult.exported && this.config.antigravity?.autoInvokeAgy) {
          this.callbacks.onLog(
            'info',
            qaFeedback
              ? `Đang ra lệnh Antigravity CLI (agy) tự sửa lỗi QA tại ${exportResult.projectDir}...`
              : `Đang tự động ra lệnh Antigravity CLI (agy) viết mã nguồn tại ${exportResult.projectDir}...`,
            'AntigravityAgent',
            task.id,
          );
          exportResult = await runAndWaitAntigravityAutoCode({
            baseExport: exportResult,
            task: updatedTask,
            config: this.config,
            promptOverride,
            signal: controller.signal,
            onProgress: (liveInfo) => {
              const cur = this.tasksById.get(task.id);
              if (!cur) return;
              const nextTask: PipelineTask = {
                ...cur,
                antigravityExportInfo: liveInfo,
              };
              this.tasksById.set(task.id, nextTask);
              this.callbacks.onTaskUpdated(nextTask);
            },
          });

          if (controller.signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }

          this.qaFixFeedbackByTask.delete(task.id);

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
              ? `Antigravity CLI đã hoàn thiện mã nguồn tại ${exportResult.projectDir}, chuyển sang Bước 7 Kiểm Thử QA.`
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
        }
      }

      // Bước 7 (Sau khi Antigravity viết code xong): Chuyên Viên Kiểm Thử xác minh workspace thật & chấm QA.
      if (
        agentId === 'QaAgent' &&
        updatedTask.antigravityExportInfo?.exported &&
        updatedTask.antigravityExportInfo.projectDir
      ) {
        const qaRes = await verifyWorkspaceWithQa({
          projectDir: updatedTask.antigravityExportInfo.projectDir,
          config: this.config,
          signal: controller.signal,
        });

        if (controller.signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        const checkLines = qaRes.checks.map(
          (c) => `- ${c.passed ? '[Đạt]' : '[Lỗi]'} **${c.label}:** ${c.detail}`,
        );
        stepResult.content = `${stepResult.content}\n\n### Kết Quả Kiểm Chứng Workspace Thực Tế (Bước 7 QA Gate)\n- **Trạng thái:** ${qaRes.passed ? 'ĐẠT NGHIỆM THU' : 'CHƯA ĐẠT — CẦN SỬA LỖI'} (${qaRes.score}/100)\n${checkLines.join('\n')}`;

        const combinedScore = qaRes.passed
          ? Math.round(((stepResult.qualityScore ?? qaRes.score) + qaRes.score) / 2)
          : Math.min(stepResult.qualityScore ?? qaRes.score, qaRes.score);
        stepResult.qualityScore = combinedScore;

        const fixAttempts = updatedTask.qaFixAttempts ?? 0;
        const canAutoLoopBack =
          !qaRes.passed &&
          this.config.antigravity?.autoInvokeAgy &&
          this.config.antigravity?.autoFixOnQaFail &&
          fixAttempts < 1;

        if (canAutoLoopBack) {
          const feedbackText = [
            `Kiểm Thử QA (${qaRes.score}/100) phát hiện các vấn đề sau trong workspace ${updatedTask.antigravityExportInfo.projectDir}:`,
            ...qaRes.issues.map((iss, idx) => `${idx + 1}. ${iss}`),
            'Hãy sửa triệt để toàn bộ lỗi trên để vòng kiểm thử QA tiếp theo đạt 100%.',
          ].join('\n');
          this.qaFixFeedbackByTask.set(task.id, feedbackText);

          const agyIdx = AGENT_PIPELINE_ORDER.indexOf('AntigravityAgent');
          if (agyIdx >= 0) {
            overrideNextStepIdx = agyIdx;
          }

          stepResult.summary = `QA phát hiện ${qaRes.issues.length} lỗi (${qaRes.score}/100) — tự động phản hồi về Bước 6 Antigravity sửa lỗi (lần ${fixAttempts + 1}).`;
          updatedTask = {
            ...updatedTask,
            qualityScore: combinedScore,
            qaFixAttempts: fixAttempts + 1,
            qaVerification: qaRes,
            steps: {
              ...updatedTask.steps,
              [agentId]: stepResult,
            },
          };
          this.callbacks.onLog('warning', stepResult.summary, 'QaAgent', task.id);
        } else {
          stepResult.summary = qaRes.passed
            ? `${qaRes.summary} Sẵn sàng phát hành Bước 8 GitHub.`
            : `QA cảnh báo (${qaRes.score}/100): ${qaRes.issues[0] || qaRes.summary}. Tiếp tục chuyển Bước 8 với cảnh báo QA.`;
          updatedTask = {
            ...updatedTask,
            qualityScore: combinedScore,
            qaVerification: qaRes,
            steps: {
              ...updatedTask.steps,
              [agentId]: stepResult,
            },
          };
          this.callbacks.onLog(
            qaRes.passed ? 'success' : 'warning',
            stepResult.summary,
            'QaAgent',
            task.id,
          );
        }
      }

      // Bước 8 (Sau khi Antigravity đã code xong & QA kiểm thử): Git commit cục bộ & tùy chọn đẩy GitHub API.
      if (agentId === 'GitHubAgent') {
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
          localGitCommitted = gitRes.ok && (gitRes.committed || Boolean(gitRes.commitHash));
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

        const combinedMessage = [localGitMessage, ghResult.message]
          .filter(Boolean)
          .join(' · ');

        if (localGitMessage) {
          stepResult.content = `${stepResult.content}\n\n### Kết Quả Git Sau Khi Antigravity Code\n- ${localGitMessage}`;
        }

        updatedTask = {
          ...updatedTask,
          steps: {
            ...updatedTask.steps,
            [agentId]: stepResult,
          },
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
        const packetId = `pkt-${task.id}-${agentId}-${Date.now()}`;

        this.callbacks.onAgentStateChange(
          agentId,
          'handoff',
          { id: task.id, title: task.title },
          stepResult.summary,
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
        // Hoàn tất cả 8 bước (Thiết kế 1–5 → Antigravity Code 6 → Kiểm Thử QA 7 → GitHub 8).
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
        this.callbacks.onLog(
          'success',
          `Hoàn tất quy trình ${AGENT_PIPELINE_ORDER.length} bước (Antigravity Code → Kiểm Thử QA → Phát Hành GitHub) cho "${finalTask.title}"! Điểm QA: ${finalTask.qualityScore ?? '--'}/100.`,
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
        this.callbacks.onAgentStateChange(agentId, 'done', null);
        const timer = setTimeout(() => {
          this.doneTimers.delete(agentId);
          if (!this.agentBusy[agentId] && this.agentQueues[agentId].length === 0) {
            this.callbacks.onAgentStateChange(agentId, 'idle', null);
          }
        }, DONE_HOLD_MS);
        this.doneTimers.set(agentId, timer);
      } else {
        this.callbacks.onAgentStateChange(agentId, 'idle', null);
      }
    }
  }
}
