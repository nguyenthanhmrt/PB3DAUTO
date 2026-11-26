import { useSyncExternalStore } from 'react';
import {
  AGENTS_BY_ID,
  createDefaultAgentStatuses,
  createDefaultProviderConfig,
  createDefaultUiConfig,
  createDefaultVoiceProfiles,
  SAMPLE_TASK_PROMPTS,
  WORKFLOW_LINK_DESCRIPTIONS,
} from '../agents/departmentConfig';
import { PipelineRunner } from '../agents/pipelineRunner';
import {
  checkBridgeHealth,
  fetchBridgeVoices,
  VoicePlaybackQueue,
} from '../services/ttsProvider';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AgentRuntimeStatus,
  AgentState,
  AntigravityAutoOpenMode,
  AntigravityExportInfo,
  BridgeHealthInfo,
  BuildingViewMode,
  CameraPresetId,
  DepartmentLogEntry,
  DepartmentProviderConfig,
  DepartmentSession,
  HandoffPacket,
  ManagerSummonRequest,
  NowSpeakingState,
  PipelineTask,
  TargetPlatform,
  UiCustomizationConfig,
  VisualWorkflowSimState,
  VoiceOption,
} from '../types/agent';
import {
  cancelAntigravityJob,
  exportTaskToAntigravityDisk,
  openAntigravityExportFolder,
  runAndWaitAntigravityAutoCode,
} from '../utils/antigravityExporter';

export const STORAGE_KEY_SESSIONS = 'ai_factory_7agents_v1';
export const STORAGE_KEY_CONFIG = 'ai_dept_provider_cfg_v1';

export interface DepartmentStoreState {
  config: DepartmentProviderConfig;
  sessions: DepartmentSession[];
  activeSessionId: string;
  agentStatuses: Record<AgentId, AgentRuntimeStatus>;
  handoffPackets: HandoffPacket[];
  selectedAgentId: AgentId | null;
  hoveredAgentId: AgentId | null;
  activeRoomCardAgentId: AgentId | null;
  roomLights: Record<AgentId, boolean>;
  managerSummon: ManagerSummonRequest | null;
  selectedTaskId: string | null;
  cameraPreset: CameraPresetId;
  cameraTriggerNonce: number;
  satelliteDiveNonce: number;
  nowSpeaking: NowSpeakingState;
  bridgeHealth: BridgeHealthInfo | null;
  availableVoices: VoiceOption[];
  visualSim: VisualWorkflowSimState;
}

function createEmptySession(index = 1): DepartmentSession {
  const now = Date.now();
  return {
    id: `sess-${now}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Phiên làm việc #${index}`,
    createdAt: now,
    updatedAt: now,
    tasks: [],
    logs: [
      {
        id: `log-init-${now}`,
        timestamp: now,
        level: 'info',
        message:
          'Phòng Kỹ Thuật Phần Mềm 3D v4.0 đã khởi động với 8 AI Agents (1–5 Thiết kế & Hợp nhất → 6. Antigravity Auto-Code → 7. Kiểm Thử QA → 8. GitHub).',
      },
    ],
  };
}

function safeLoadConfig(): DepartmentProviderConfig {
  const defaults = createDefaultProviderConfig();
  if (typeof window === 'undefined') return defaults;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_CONFIG);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<DepartmentProviderConfig>;

    const defaultProfiles = createDefaultVoiceProfiles();
    const mergedProfiles = { ...defaultProfiles };
    if (parsed.voice?.agentProfiles) {
      for (const id of AGENT_PIPELINE_ORDER) {
        if (parsed.voice.agentProfiles[id]) {
          mergedProfiles[id] = {
            ...defaultProfiles[id],
            ...parsed.voice.agentProfiles[id],
          };
        }
      }
    }

    const concurrency =
      parsed.maxConcurrency === 1 ||
      parsed.maxConcurrency === 2 ||
      parsed.maxConcurrency === 3
        ? parsed.maxConcurrency
        : defaults.maxConcurrency;

    const rawBridgeUrl = parsed.voice?.bridgeUrl || defaults.voice.bridgeUrl;
    const normalizedBridgeUrl =
      rawBridgeUrl === 'http://localhost:5050/api/tts'
        ? 'http://127.0.0.1:5050/api/tts'
        : rawBridgeUrl;

    return {
      ...defaults,
      ...parsed,
      maxConcurrency: concurrency,
      gemini: {
        ...defaults.gemini,
        ...(parsed.gemini || {}),
        availableModels: Array.isArray(parsed.gemini?.availableModels)
          ? parsed.gemini.availableModels.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
          : defaults.gemini.availableModels,
        agentModels: {
          ...(parsed.gemini?.agentModels || {}),
        },
      },
      ollama: {
        ...defaults.ollama,
        ...(parsed.ollama || {}),
        availableModels: Array.isArray(parsed.ollama?.availableModels)
          ? parsed.ollama.availableModels.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
          : defaults.ollama.availableModels,
        agentModels: {
          ...(parsed.ollama?.agentModels || {}),
        },
      },
      github: {
        ...defaults.github,
        ...(parsed.github || {}),
      },
      antigravity: {
        ...defaults.antigravity,
        ...(parsed.antigravity || {}),
        autoFixOnQaFail:
          parsed.antigravity?.autoFixOnQaFail ?? defaults.antigravity.autoFixOnQaFail,
        autoOpenOnComplete:
          parsed.antigravity?.autoOpenOnComplete ??
          defaults.antigravity.autoOpenOnComplete,
        autoOpenMode:
          parsed.antigravity?.autoOpenMode === 'explorer' ||
          parsed.antigravity?.autoOpenMode === 'both' ||
          parsed.antigravity?.autoOpenMode === 'antigravity'
            ? parsed.antigravity.autoOpenMode
            : defaults.antigravity.autoOpenMode,
      },
      voice: {
        ...defaults.voice,
        ...(parsed.voice || {}),
        bridgeUrl: normalizedBridgeUrl,
        agentProfiles: mergedProfiles,
      },
      ui: {
        ...defaults.ui,
        ...(parsed.ui || {}),
        buildingViewMode:
          parsed.ui?.buildingViewMode === 'building' ? 'building' : 'cutaway',
      },
    };
  } catch {
    return defaults;
  }
}

function safeLoadSessions(): {
  sessions: DepartmentSession[];
  activeSessionId: string;
} {
  if (typeof window === 'undefined') {
    const s = createEmptySession(1);
    return { sessions: [s], activeSessionId: s.id };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_SESSIONS);
    if (!raw) {
      const s = createEmptySession(1);
      return { sessions: [s], activeSessionId: s.id };
    }
    const parsed = JSON.parse(raw) as {
      sessions?: DepartmentSession[];
      activeSessionId?: string;
    };

    const rawSessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
    if (rawSessions.length === 0) {
      const s = createEmptySession(1);
      return { sessions: [s], activeSessionId: s.id };
    }

    // Dọn dẹp tác vụ đang chạy dở trước khi reload trang.
    const cleanedSessions = rawSessions.map((sess) => ({
      ...sess,
      logs: Array.isArray(sess.logs) ? sess.logs.slice(-120) : [],
      tasks: Array.isArray(sess.tasks)
        ? sess.tasks.map((t) =>
            t.status === 'running' || t.status === 'queued'
              ? {
                  ...t,
                  status: 'cancelled' as const,
                  currentAgentId: null,
                  completedAt: t.completedAt || Date.now(),
                }
              : t,
          )
        : [],
    }));

    const validActive = cleanedSessions.some(
      (s) => s.id === parsed.activeSessionId,
    )
      ? parsed.activeSessionId!
      : cleanedSessions[0].id;

    return { sessions: cleanedSessions, activeSessionId: validActive };
  } catch {
    const s = createEmptySession(1);
    return { sessions: [s], activeSessionId: s.id };
  }
}

function createDefaultRoomLights(): Record<AgentId, boolean> {
  return AGENT_PIPELINE_ORDER.reduce(
    (acc, id) => {
      acc[id] = true;
      return acc;
    },
    {} as Record<AgentId, boolean>,
  );
}

function safePersistJson(key: string, payload: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

class DepartmentStore {
  private state: DepartmentStoreState;
  private listeners = new Set<() => void>();
  private runner: PipelineRunner;
  private voiceQueue: VoicePlaybackQueue;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private visualSimAbort: AbortController | null = null;
  private agyManualControllers = new Map<string, AbortController>();

  constructor() {
    const config = safeLoadConfig();
    const { sessions, activeSessionId } = safeLoadSessions();
    const activeSess = sessions.find((s) => s.id === activeSessionId);
    const firstTaskId = activeSess?.tasks[0]?.id ?? null;

    this.state = {
      config,
      sessions,
      activeSessionId,
      agentStatuses: createDefaultAgentStatuses(),
      handoffPackets: [],
      selectedAgentId: 'IdeaAgent',
      hoveredAgentId: null,
      activeRoomCardAgentId: null,
      roomLights: createDefaultRoomLights(),
      managerSummon: null,
      selectedTaskId: firstTaskId,
      cameraPreset: 'topdown',
      cameraTriggerNonce: 0,
      satelliteDiveNonce: 1,
      nowSpeaking: {
        isSpeaking: false,
        agentId: null,
        agentNameVi: null,
        taskId: null,
        chunkIndex: 0,
        totalChunks: 0,
        currentChunkText: '',
        engine: null,
        queueLength: 0,
      },
      bridgeHealth: null,
      availableVoices: [],
      visualSim: {
        active: false,
        stepIndex: 0,
        phase: 'working',
        speed: 1,
        label: '',
      },
    };

    this.voiceQueue = new VoicePlaybackQueue(config.voice, {
      onAgentSpeakingChange: (agentId, isSpeaking) => {
        const current = this.state.agentStatuses[agentId];
        if (!current || current.isSpeaking === isSpeaking) return;
        this.setState({
          agentStatuses: {
            ...this.state.agentStatuses,
            [agentId]: {
              ...current,
              isSpeaking,
            },
          },
        });
      },
      onNowSpeakingChange: (nowSpeaking) => {
        this.setState({ nowSpeaking });
      },
      onVoiceEvent: (level, agentId, message) => {
        this.appendLog(level, message, agentId);
      },
    });

    this.runner = new PipelineRunner(config, {
      onTaskUpdated: (updatedTask) => {
        this.upsertTaskInSessions(updatedTask);
      },
      onAgentStateChange: (agentId, nextState, activeTask, lastOutputPreview) => {
        const current = this.state.agentStatuses[agentId];
        if (!current) return;
        this.setState({
          agentStatuses: {
            ...this.state.agentStatuses,
            [agentId]: {
              ...current,
              state: nextState,
              activeTaskId: activeTask ? activeTask.id : null,
              activeTaskTitle: activeTask ? activeTask.title : null,
              lastOutputPreview:
                lastOutputPreview !== undefined
                  ? lastOutputPreview
                  : current.lastOutputPreview,
            },
          },
        });
        if (
          this.state.config.ui.autoFollowWorkflow &&
          (nextState === 'thinking' || nextState === 'working')
        ) {
          this.setCameraPreset(agentId);
        }
      },
      onAgentQueueChange: (agentId, queuedTaskIds) => {
        const current = this.state.agentStatuses[agentId];
        if (!current) return;
        this.setState({
          agentStatuses: {
            ...this.state.agentStatuses,
            [agentId]: {
              ...current,
              queueCount: queuedTaskIds.length,
              queuedTaskIds,
            },
          },
        });
      },
      onStepCompleted: (task, result) => {
        const current = this.state.agentStatuses[result.agentId];
        if (current) {
          this.setState({
            agentStatuses: {
              ...this.state.agentStatuses,
              [result.agentId]: {
                ...current,
                lastOutputPreview: result.summary,
                lastCompletedAt: result.completedAt,
                tasksCompletedCount: current.tasksCompletedCount + 1,
              },
            },
          });
        }

        const spokenBody =
          this.state.config.voice.speakMode === 'full'
            ? result.content
            : result.summary;
        this.voiceQueue.enqueue(result.agentId, spokenBody, task.id);
      },
      onHandoffStart: (packet) => {
        this.setState({
          handoffPackets: [...this.state.handoffPackets, packet],
        });
      },
      onHandoffEnd: (packetId) => {
        this.setState({
          handoffPackets: this.state.handoffPackets.filter(
            (p) => p.id !== packetId,
          ),
        });
      },
      onLog: (level, message, agentId, taskId) => {
        this.appendLog(level, message, agentId, taskId);
      },
    });
  }

  public getSnapshot = (): DepartmentStoreState => this.state;

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private setState(partial: Partial<DepartmentStoreState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private schedulePersistSessions(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
    }
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.persistSessionsNow();
    }, 180);
  }

  private persistSessionsNow(): void {
    const ok = safePersistJson(STORAGE_KEY_SESSIONS, {
      sessions: this.state.sessions,
      activeSessionId: this.state.activeSessionId,
    });
    if (!ok && this.state.sessions.length > 1) {
      // Cắt bớt các phiên cũ nhất nếu chạm giới hạn localStorage.
      const trimmed = this.state.sessions
        .filter((s) => s.id === this.state.activeSessionId)
        .concat(
          this.state.sessions
            .filter((s) => s.id !== this.state.activeSessionId)
            .slice(0, 4),
        );
      safePersistJson(STORAGE_KEY_SESSIONS, {
        sessions: trimmed,
        activeSessionId: this.state.activeSessionId,
      });
    }
  }

  private appendLog(
    level: DepartmentLogEntry['level'],
    message: string,
    agentId?: AgentId,
    taskId?: string,
  ): void {
    const entry: DepartmentLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      level,
      agentId,
      taskId,
      message,
    };

    const sessions = this.state.sessions.map((s) => {
      if (s.id !== this.state.activeSessionId) return s;
      return {
        ...s,
        updatedAt: Date.now(),
        logs: [entry, ...s.logs].slice(0, 120),
      };
    });

    this.setState({ sessions });
    this.schedulePersistSessions();
  }

  private upsertTaskInSessions(task: PipelineTask): void {
    let found = false;
    const sessions = this.state.sessions.map((sess) => {
      const idx = sess.tasks.findIndex((t) => t.id === task.id);
      if (idx === -1) return sess;
      found = true;
      const nextTasks = [...sess.tasks];
      nextTasks[idx] = task;
      return {
        ...sess,
        updatedAt: Date.now(),
        tasks: nextTasks,
      };
    });

    if (!found) {
      const updatedSessions = this.state.sessions.map((sess) => {
        if (sess.id !== this.state.activeSessionId) return sess;
        return {
          ...sess,
          updatedAt: Date.now(),
          tasks: [task, ...sess.tasks],
        };
      });
      this.setState({ sessions: updatedSessions });
    } else {
      this.setState({ sessions });
    }
    this.schedulePersistSessions();
  }

  public dispatchTask(
    title: string,
    prompt: string,
    targetPlatform: TargetPlatform,
  ): string {
    if (this.state.visualSim.active) {
      this.stopVisualWorkflowSim();
    }
    const cleanTitle = title.trim() || 'Dự án Phần mềm Mới';
    const cleanPrompt =
      prompt.trim() ||
      `Phân tích, thiết kế, lập trình và kiểm thử giải pháp ${cleanTitle} cho nền tảng mục tiêu.`;

    const newTask: PipelineTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      prompt: cleanPrompt,
      targetPlatform,
      createdAt: Date.now(),
      startedAt: null,
      completedAt: null,
      status: 'queued',
      currentStepIndex: 0,
      currentAgentId: null,
      steps: {},
      qualityScore: null,
    };

    this.upsertTaskInSessions(newTask);
    this.setState({ selectedTaskId: newTask.id });
    this.runner.enqueueTask(newTask);
    return newTask.id;
  }

  public dispatchDemoBatch(): void {
    const chosen = SAMPLE_TASK_PROMPTS.slice(0, 3);
    for (const item of chosen) {
      this.dispatchTask(item.title, item.prompt, item.targetPlatform);
    }
  }

  public cancelTask(taskId: string): void {
    this.runner.cancelTask(taskId);
  }

  private getActiveSession(): DepartmentSession {
    return (
      this.state.sessions.find((s) => s.id === this.state.activeSessionId) ||
      this.state.sessions[0]
    );
  }

  public async exportTaskToAntigravity(
    taskId: string,
  ): Promise<AntigravityExportInfo> {
    const activeSession = this.getActiveSession();
    const targetTask = activeSession.tasks.find((t) => t.id === taskId);
    if (!targetTask) {
      return {
        exported: false,
        message: 'Không tìm thấy tác vụ cần xuất sang Antigravity.',
      };
    }

    const result = await exportTaskToAntigravityDisk(
      targetTask,
      this.state.config,
      activeSession.name,
    );

    const latestSession = this.getActiveSession();
    const latestTask =
      latestSession.tasks.find((t) => t.id === taskId) || targetTask;
    this.upsertTaskInSessions({
      ...latestTask,
      antigravityExportInfo: result,
    });
    this.appendLog(
      result.exported ? 'success' : 'warning',
      result.message,
      'AntigravityAgent',
      taskId,
    );
    return result;
  }

  public toggleAutoInvokeAgy(): void {
    const nextVal = !this.state.config.antigravity.autoInvokeAgy;
    this.updateConfig({
      ...this.state.config,
      antigravity: {
        ...this.state.config.antigravity,
        autoInvokeAgy: nextVal,
      },
    });
    this.appendLog(
      'info',
      nextVal
        ? 'Đã BẬT tự động ra lệnh Antigravity CLI (agy.exe) viết code ở Bước 6.'
        : 'Đã TẮT tự động gọi agy.exe ở Bước 6 (vẫn xuất workspace sẵn sàng để bạn tự chạy).',
      'AntigravityAgent',
    );
  }

  public toggleAutoOpenOnComplete(): void {
    const nextVal = !this.state.config.antigravity.autoOpenOnComplete;
    this.updateConfig({
      ...this.state.config,
      antigravity: {
        ...this.state.config.antigravity,
        autoOpenOnComplete: nextVal,
      },
    });
    const modeLabel =
      this.state.config.antigravity.autoOpenMode === 'both'
        ? 'Antigravity + Explorer'
        : this.state.config.antigravity.autoOpenMode === 'explorer'
          ? 'Thư mục Explorer'
          : 'Antigravity IDE';
    this.appendLog(
      'info',
      nextVal
        ? `Đã BẬT tự động mở ${modeLabel} ngay khi hoàn tất 8 bước.`
        : 'Đã TẮT tự động mở dự án sau khi hoàn thành.',
      'AntigravityAgent',
    );
  }

  public setAutoOpenMode(mode: AntigravityAutoOpenMode): void {
    this.updateConfig({
      ...this.state.config,
      antigravity: {
        ...this.state.config.antigravity,
        autoOpenMode: mode,
      },
    });
  }

  public cancelAntigravityAutoCodeForTask(taskId: string): void {
    const ctrl = this.agyManualControllers.get(taskId);
    if (ctrl) {
      ctrl.abort();
      this.agyManualControllers.delete(taskId);
    }
    const activeSession = this.getActiveSession();
    const task = activeSession.tasks.find((t) => t.id === taskId);
    const jobId = task?.antigravityExportInfo?.agyJobId;
    if (jobId) {
      void cancelAntigravityJob(jobId, this.state.config);
    }
  }

  public async runAntigravityAutoCodeForTask(
    taskId: string,
  ): Promise<AntigravityExportInfo> {
    if (this.agyManualControllers.has(taskId)) {
      this.cancelAntigravityAutoCodeForTask(taskId);
      return {
        exported: true,
        agyStatus: 'cancelled',
        message: 'Đã hủy lệnh Antigravity CLI.',
      };
    }

    const activeSession = this.getActiveSession();
    let targetTask = activeSession.tasks.find((t) => t.id === taskId);
    if (!targetTask) {
      return {
        exported: false,
        agyStatus: 'failed',
        message: 'Không tìm thấy tác vụ để ra lệnh cho Antigravity.',
      };
    }

    let baseExport = targetTask.antigravityExportInfo;
    if (!baseExport?.exported || !baseExport.projectDir) {
      baseExport = await this.exportTaskToAntigravity(taskId);
    }
    if (!baseExport.exported || !baseExport.projectDir) {
      return baseExport;
    }

    const controller = new AbortController();
    this.agyManualControllers.set(taskId, controller);
    this.appendLog(
      'info',
      `Đang ra lệnh Antigravity CLI (agy.exe) viết mã nguồn tại ${baseExport.projectDir}...`,
      'AntigravityAgent',
      taskId,
    );

    try {
      const latestTask =
        this.getActiveSession().tasks.find((t) => t.id === taskId) || targetTask;
      const finalInfo = await runAndWaitAntigravityAutoCode({
        baseExport,
        task: latestTask,
        config: this.state.config,
        signal: controller.signal,
        onProgress: (liveInfo) => {
          const cur =
            this.getActiveSession().tasks.find((t) => t.id === taskId) ||
            latestTask;
          this.upsertTaskInSessions({
            ...cur,
            antigravityExportInfo: liveInfo,
          });
        },
      });

      const afterTask =
        this.getActiveSession().tasks.find((t) => t.id === taskId) || latestTask;
      this.upsertTaskInSessions({
        ...afterTask,
        antigravityExportInfo: finalInfo,
      });
      this.appendLog(
        finalInfo.agyStatus === 'completed' ? 'success' : 'warning',
        finalInfo.message,
        'AntigravityAgent',
        taskId,
      );
      if (
        finalInfo.agyStatus === 'completed' &&
        finalInfo.projectDir &&
        this.state.config.antigravity.autoOpenOnComplete
      ) {
        const mode = this.state.config.antigravity.autoOpenMode || 'antigravity';
        void openAntigravityExportFolder(
          finalInfo.projectDir,
          this.state.config,
          mode,
        ).then((openRes) => {
          const cur = this.getActiveSession().tasks.find((t) => t.id === taskId);
          if (cur?.antigravityExportInfo) {
            this.upsertTaskInSessions({
              ...cur,
              antigravityExportInfo: {
                ...cur.antigravityExportInfo,
                autoOpenedAt: Date.now(),
                autoOpenMessage: openRes.message,
              },
            });
          }
          this.appendLog(
            openRes.ok ? 'success' : 'warning',
            openRes.message,
            'AntigravityAgent',
            taskId,
          );
        });
      }
      return finalInfo;
    } finally {
      if (this.agyManualControllers.get(taskId) === controller) {
        this.agyManualControllers.delete(taskId);
      }
    }
  }

  public updateConfig(nextConfig: DepartmentProviderConfig): void {
    this.setState({ config: nextConfig });
    this.runner.setConfig(nextConfig);
    this.voiceQueue.setConfig(nextConfig.voice);
    safePersistJson(STORAGE_KEY_CONFIG, nextConfig);
  }

  public setConcurrency(concurrency: 1 | 2 | 3): void {
    const nextConfig: DepartmentProviderConfig = {
      ...this.state.config,
      maxConcurrency: concurrency,
    };
    this.updateConfig(nextConfig);
    this.appendLog(
      'info',
      `Đã điều chỉnh mức chạy song song tối đa thành ${concurrency} luồng.`,
    );
  }

  public selectAgent(agentId: AgentId | null): void {
    this.setState({ selectedAgentId: agentId });
  }

  public hoverAgent(agentId: AgentId | null): void {
    if (this.state.hoveredAgentId === agentId) return;
    this.setState({ hoveredAgentId: agentId });
  }

  public selectTask(taskId: string | null): void {
    this.setState({ selectedTaskId: taskId });
  }

  public setCameraPreset(preset: CameraPresetId): void {
    const nextViewMode =
      preset === 'building' || preset === 'satellite' ? 'building' : 'cutaway';
    const patch: Partial<DepartmentStoreState> = {
      cameraPreset: preset,
      cameraTriggerNonce: this.state.cameraTriggerNonce + 1,
    };

    if (this.state.config.ui.buildingViewMode !== nextViewMode) {
      const nextConfig: DepartmentProviderConfig = {
        ...this.state.config,
        ui: {
          ...this.state.config.ui,
          buildingViewMode: nextViewMode,
        },
      };
      patch.config = nextConfig;
      safePersistJson(STORAGE_KEY_CONFIG, nextConfig);
    }

    if (
      preset === 'topdown' ||
      preset === 'overview' ||
      preset === 'building' ||
      preset === 'satellite' ||
      preset === 'hub' ||
      preset === 'manager'
    ) {
      patch.activeRoomCardAgentId = null;
    } else {
      patch.selectedAgentId = preset;
      patch.activeRoomCardAgentId = preset;
    }
    this.setState(patch);
  }

  public setBuildingViewModeSilent(mode: BuildingViewMode): void {
    if (this.state.config.ui.buildingViewMode === mode) return;
    const nextConfig: DepartmentProviderConfig = {
      ...this.state.config,
      ui: {
        ...this.state.config.ui,
        buildingViewMode: mode,
      },
    };
    this.setState({ config: nextConfig });
  }

  public triggerSatelliteZoomDive(): void {
    const nextConfig: DepartmentProviderConfig = {
      ...this.state.config,
      ui: {
        ...this.state.config.ui,
        buildingViewMode: 'building',
      },
    };
    this.setState({
      config: nextConfig,
      activeRoomCardAgentId: null,
      cameraPreset: 'topdown',
      satelliteDiveNonce: this.state.satelliteDiveNonce + 1,
    });
    this.appendLog(
      'info',
      'Đang thực hiện hiệu ứng zoom từ vệ tinh xuống Tòa Nhà PB3D AI HQ.',
    );
  }

  public openDepartmentRoom(agentId: AgentId): void {
    this.setCameraPreset(agentId);
  }

  public closeDepartmentRoomCard(): void {
    if (this.state.activeRoomCardAgentId === null) return;
    this.setState({ activeRoomCardAgentId: null });
  }

  public toggleBuildingViewMode(): void {
    const isBuilding = this.state.config.ui.buildingViewMode === 'building';
    this.setCameraPreset(isBuilding ? 'overview' : 'building');
  }

  public toggleRoomLight(agentId: AgentId): void {
    const nextVal = !(this.state.roomLights[agentId] !== false);
    this.setState({
      roomLights: {
        ...this.state.roomLights,
        [agentId]: nextVal,
      },
    });
    const ag = AGENTS_BY_ID[agentId];
    this.appendLog(
      'info',
      `Đã ${nextVal ? 'bật' : 'tắt'} đèn Phòng 0${ag.stepNumber} · ${ag.nameVi}.`,
      agentId,
    );
  }

  public summonManagerToAgent(agentId: AgentId): void {
    this.setState({
      managerSummon: { agentId, nonce: Date.now() },
    });
    const ag = AGENTS_BY_ID[agentId];
    this.appendLog(
      'info',
      `Đã triệu tập Quản Lý AI tới Phòng 0${ag.stepNumber} · ${ag.nameVi}.`,
      agentId,
    );
  }

  public createSession(name?: string): void {
    const nextIndex = this.state.sessions.length + 1;
    const session = createEmptySession(nextIndex);
    if (name && name.trim()) {
      session.name = name.trim();
    }
    const sessions = [session, ...this.state.sessions];
    this.setState({
      sessions,
      activeSessionId: session.id,
      selectedTaskId: null,
    });
    this.persistSessionsNow();
  }

  public switchSession(sessionId: string): void {
    const target = this.state.sessions.find((s) => s.id === sessionId);
    if (!target) return;
    this.setState({
      activeSessionId: target.id,
      selectedTaskId: target.tasks[0]?.id ?? null,
    });
    this.persistSessionsNow();
  }

  public renameSession(sessionId: string, newName: string): void {
    const clean = newName.trim();
    if (!clean) return;
    const sessions = this.state.sessions.map((s) =>
      s.id === sessionId ? { ...s, name: clean, updatedAt: Date.now() } : s,
    );
    this.setState({ sessions });
    this.persistSessionsNow();
  }

  public deleteSession(sessionId: string): void {
    const remaining = this.state.sessions.filter((s) => s.id !== sessionId);
    if (remaining.length === 0) {
      const fresh = createEmptySession(1);
      this.setState({
        sessions: [fresh],
        activeSessionId: fresh.id,
        selectedTaskId: null,
      });
      this.persistSessionsNow();
      return;
    }

    const nextActive =
      this.state.activeSessionId === sessionId
        ? remaining[0].id
        : this.state.activeSessionId;
    const activeSess = remaining.find((s) => s.id === nextActive);
    this.setState({
      sessions: remaining,
      activeSessionId: nextActive,
      selectedTaskId: activeSess?.tasks[0]?.id ?? null,
    });
    this.persistSessionsNow();
  }

  public toggleMute(): void {
    const nextConfig: DepartmentProviderConfig = {
      ...this.state.config,
      voice: {
        ...this.state.config.voice,
        muted: !this.state.config.voice.muted,
      },
    };
    this.updateConfig(nextConfig);
  }

  public stopVoice(): void {
    this.voiceQueue.stop();
  }

  public testAgentVoice(agentId: AgentId): void {
    this.voiceQueue.testAgentVoice(agentId);
  }

  public speakTextForAgent(agentId: AgentId, text: string, taskId: string | null = null): void {
    const clean = text.trim();
    if (!clean) return;
    if (this.state.config.voice.muted) {
      this.toggleMute();
    }
    this.voiceQueue.enqueue(agentId, clean, taskId);
  }

  public async refreshBridgeHealth(): Promise<BridgeHealthInfo> {
    const bridgeUrl = this.state.config.voice.bridgeUrl;
    const [health, voices] = await Promise.all([
      checkBridgeHealth(bridgeUrl),
      fetchBridgeVoices(bridgeUrl),
    ]);
    this.setState({
      bridgeHealth: health,
      availableVoices: voices,
    });
    return health;
  }

  public updateUiConfig(patch: Partial<UiCustomizationConfig>): void {
    const nextConfig: DepartmentProviderConfig = {
      ...this.state.config,
      ui: {
        ...this.state.config.ui,
        ...patch,
      },
    };
    this.updateConfig(nextConfig);
  }

  public resetUiConfig(): void {
    this.updateUiConfig(createDefaultUiConfig());
  }

  public toggleColorMode(): void {
    const nextMode = this.state.config.ui.colorMode === 'dark' ? 'light' : 'dark';
    this.updateUiConfig({ colorMode: nextMode });
  }

  public setVisualSimSpeed(speed: 0.5 | 1 | 2): void {
    this.setState({
      visualSim: {
        ...this.state.visualSim,
        speed,
      },
    });
  }

  public stopVisualWorkflowSim(): void {
    if (this.visualSimAbort) {
      this.visualSimAbort.abort();
      this.visualSimAbort = null;
    }
    const resetStatuses = createDefaultAgentStatuses();
    for (const id of AGENT_PIPELINE_ORDER) {
      const prev = this.state.agentStatuses[id];
      resetStatuses[id] = {
        ...prev,
        state: 'idle',
        activeTaskId: null,
        activeTaskTitle: null,
      };
    }
    this.setState({
      agentStatuses: resetStatuses,
      handoffPackets: this.state.handoffPackets.filter(
        (p) => !p.id.startsWith('sim-pkt-'),
      ),
      visualSim: {
        ...this.state.visualSim,
        active: false,
        stepIndex: 0,
        phase: 'working',
        label: '',
      },
    });
  }

  public async startVisualWorkflowSim(): Promise<void> {
    if (this.state.visualSim.active) {
      this.stopVisualWorkflowSim();
      return;
    }

    const controller = new AbortController();
    this.visualSimAbort = controller;

    const waitMs = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        if (controller.signal.aborted) {
          reject(new DOMException('Aborted', 'AbortError'));
          return;
        }
        const t = setTimeout(() => {
          controller.signal.removeEventListener('abort', onAbort);
          resolve();
        }, ms);
        const onAbort = () => {
          clearTimeout(t);
          reject(new DOMException('Aborted', 'AbortError'));
        };
        controller.signal.addEventListener('abort', onAbort, { once: true });
      });

    const setSimAgentState = (
      agentId: AgentId,
      nextState: AgentState,
      label: string,
    ) => {
      const cur = this.state.agentStatuses[agentId];
      if (!cur) return;
      this.setState({
        agentStatuses: {
          ...this.state.agentStatuses,
          [agentId]: {
            ...cur,
            state: nextState,
            activeTaskId: nextState === 'idle' ? null : 'visual-sim',
            activeTaskTitle: nextState === 'idle' ? null : label,
          },
        },
      });
    };

    try {
      for (let i = 0; i < AGENT_PIPELINE_ORDER.length; i += 1) {
        if (controller.signal.aborted) break;
        const agentId = AGENT_PIPELINE_ORDER[i];
        const agent = AGENTS_BY_ID[agentId];
        const speed = this.state.visualSim.speed || 1;
        const workLabel = `${agent.stepNumber}. ${agent.nameVi}`;

        this.setState({
          selectedAgentId: agentId,
          visualSim: {
            active: true,
            stepIndex: i,
            phase: 'working',
            speed,
            label: `Đang xử lý: ${workLabel}`,
          },
        });
        if (this.state.config.ui.autoFollowWorkflow) {
          this.setCameraPreset(agentId);
        }

        setSimAgentState(agentId, 'thinking', 'Mô phỏng luồng 3D');
        await waitMs(Math.round(320 / speed));
        setSimAgentState(agentId, 'working', 'Mô phỏng luồng 3D');
        await waitMs(Math.round(920 / speed));

        if (i < AGENT_PIPELINE_ORDER.length - 1) {
          const nextAgentId = AGENT_PIPELINE_ORDER[i + 1];
          const nextAgent = AGENTS_BY_ID[nextAgentId];
          const handoffMs = Math.round(1350 / this.state.visualSim.speed);
          const packetId = `sim-pkt-${i}-${Date.now()}`;
          const linkDesc = WORKFLOW_LINK_DESCRIPTIONS[i] || 'Bàn giao dữ liệu';

          setSimAgentState(agentId, 'handoff', linkDesc);
          this.setState({
            visualSim: {
              active: true,
              stepIndex: i,
              phase: 'handoff',
              speed: this.state.visualSim.speed,
              label: `Bàn giao: ${agent.shortName} → ${nextAgent.shortName} (${linkDesc})`,
            },
            handoffPackets: [
              ...this.state.handoffPackets,
              {
                id: packetId,
                taskId: 'visual-sim',
                taskTitle: 'Mô phỏng luồng công việc',
                fromAgent: agentId,
                toAgent: nextAgentId,
                color: agent.color,
                startedAt: Date.now(),
                durationMs: handoffMs,
                payloadSummary: `B${agent.stepNumber}→B${nextAgent.stepNumber} · ${linkDesc}`,
              },
            ],
          });

          await waitMs(handoffMs);

          this.setState({
            handoffPackets: this.state.handoffPackets.filter(
              (p) => p.id !== packetId,
            ),
          });
          setSimAgentState(agentId, 'done', 'Đã bàn giao');
          setTimeout(() => {
            if (this.state.agentStatuses[agentId]?.activeTaskId === 'visual-sim') {
              setSimAgentState(agentId, 'idle', '');
            }
          }, 550);
        } else {
          setSimAgentState(agentId, 'done', 'Hoàn tất phát hành');
          this.setState({
            visualSim: {
              active: true,
              stepIndex: i,
              phase: 'working',
              speed: this.state.visualSim.speed,
              label: 'Hoàn tất mô phỏng 8 bước: Thiết kế (1–5) → Antigravity Code (6) → Kiểm Thử QA (7) → GitHub (8)!',
            },
          });
          await waitMs(Math.round(1200 / this.state.visualSim.speed));
          setSimAgentState(agentId, 'idle', '');
        }
      }
      if (this.state.config.ui.autoFollowWorkflow) {
        this.setCameraPreset('overview');
      }
    } catch {
      // aborted cleanly
    } finally {
      if (this.visualSimAbort === controller) {
        this.visualSimAbort = null;
        this.setState({
          visualSim: {
            ...this.state.visualSim,
            active: false,
            label: '',
          },
        });
      }
    }
  }

  public getAgentConfig(agentId: AgentId) {
    return AGENTS_BY_ID[agentId];
  }

  public resetAgentStatusesToIdle(agentState?: AgentState): void {
    void agentState;
    this.setState({ agentStatuses: createDefaultAgentStatuses() });
  }

  public mount(): void {
    this.runner.revive();
    this.voiceQueue.revive();
  }

  public dispose(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    for (const ctrl of this.agyManualControllers.values()) {
      ctrl.abort();
    }
    this.agyManualControllers.clear();
    this.stopVisualWorkflowSim();
    this.runner.dispose();
    this.voiceQueue.dispose();
  }
}

export const departmentStore = new DepartmentStore();

export function useDepartmentStore(): DepartmentStoreState {
  return useSyncExternalStore(
    departmentStore.subscribe,
    departmentStore.getSnapshot,
    departmentStore.getSnapshot,
  );
}
