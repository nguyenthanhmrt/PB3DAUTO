import { useSyncExternalStore } from 'react';
import {
  BUILTIN_COMPANY_SKILLS,
  mergeCompanySkills,
  setActiveCompanySkills,
} from '../agents/companySkills';
import {
  AGENT_CLI_ALIAS,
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
  ensureCloudBuildWorkflowOnRepo,
  fetchGitHubCloudBuildStatus,
  triggerGitHubCloudBuild,
} from '../services/githubCloudBuild';
import { buildTaskMarkdown } from '../utils/reportExporter';
import {
  AGENT_PIPELINE_ORDER,
  AfterSalesState,
  AgentId,
  AgentRuntimeStatus,
  AgentState,
  AgyQuotaOverview,
  AntigravityAutoOpenMode,
  AntigravityExportInfo,
  BridgeHealthInfo,
  BuildingViewMode,
  CameraPresetId,
  CloudBuildRunInfo,
  CompanySkillItem,
  CompanySkillsConfig,
  ConsultationBudgetTier,
  ConsultationChecklistKey,
  ConsultationRecord,
  ConsultationServiceType,
  ConsultationStage,
  DepartmentLogEntry,
  DepartmentProviderConfig,
  DepartmentSession,
  HandoffPacket,
  HudWindowId,
  HudWindowSizePreset,
  HudWindowState,
  LiveActivityLogItem,
  LiveSessionState,
  MaintenanceTicket,
  MaintenanceTicketCategory,
  MaintenanceTicketPriority,
  MaintenanceTicketStatus,
  ManagerSummonRequest,
  NowSpeakingState,
  PipelineTask,
  ReleaseDeliveryMode,
  ReleasePackageResult,
  ReviewCouncilMemberId,
  ReviewCouncilRecord,
  ReviewCouncilVoteDecision,
  RuntimeTestMode,
  TargetPlatform,
  TestEnvironmentInfo,
  UiCustomizationConfig,
  VisualWorkflowSimState,
  VoiceOption,
  WarrantyCheckId,
  WarrantyPlanTier,
  WarrantyRecord,
} from '../types/agent';
import {
  addMonthsTimestamp,
  buildHotfixPromptFromTicket,
  buildWarrantyFromTask,
  createInitialAfterSalesState,
  WARRANTY_PLAN_META,
} from '../utils/afterSales';
import {
  createDefaultCouncilRecord,
  deriveCouncilStatusFromVotes,
  evaluateCouncilAutomatically,
} from '../utils/reviewCouncil';
import {
  buildDispatchPromptFromConsultation,
  CONSULTATION_SERVICE_META,
  createInitialConsultationState,
  generateConsultationProposal,
} from '../utils/consultationWorkflow';
import {
  applyWindowSizePreset,
  bringWindowToFront,
  clampAllWindowsToViewport,
  clampWindowToViewport,
  createDefaultWindowLayout,
  HUD_WINDOW_ORDER,
  safeLoadWindowLayout,
  saveWindowLayout,
} from '../utils/windowLayout';
import {
  cancelAntigravityJob,
  deleteProjectFilesOnDisk,
  exportTaskToAntigravityDisk,
  fetchAgyModelsAndQuota,
  fetchAgyQuotaOverview,
  fetchTestEnvironment,
  fetchCompanySkillsFromBridge,
  manageAndroidEmulatorViaBridge,
  manageApkStartViaBridge,
  openAntigravityExportFolder,
  packageProjectReleaseOnDisk,
  resetAgyModelQuota,
  runAndWaitAntigravityAutoCode,
  runAndWaitRuntimeTests,
  cancelRuntimeTestJob,
} from '../utils/antigravityExporter';
import { emitOfficeToast } from '../utils/officeToastBus';

export const STORAGE_KEY_SESSIONS = 'ai_factory_7agents_v1';
export const STORAGE_KEY_CONFIG = 'ai_dept_provider_cfg_v1';
export const STORAGE_KEY_REVIEW_COUNCILS = 'ai_dept_review_councils_v1';
export const STORAGE_KEY_AFTER_SALES = 'ai_dept_after_sales_v1';
export const STORAGE_KEY_CONSULTATIONS = 'ai_dept_consultations_v1';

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
  agyQuota: AgyQuotaOverview | null;
  testEnv: TestEnvironmentInfo | null;
  companySkills: CompanySkillItem[];
  availableVoices: VoiceOption[];
  visualSim: VisualWorkflowSimState;
  hudWindows: Record<HudWindowId, HudWindowState>;
  floatingWindowsHidden: boolean;
  reviewCouncils: Record<string, ReviewCouncilRecord>;
  afterSales: AfterSalesState;
  consultations: ConsultationRecord[];
  liveSession: LiveSessionState;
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
          'Phòng Kỹ Thuật Phần Mềm 3D v4.0 đã khởi động với 9 AI Agents (1–5 Thiết kế → 6. Antigravity → 7. Kiểm Thử QA → 8. Tổng Duyệt → 9. GitHub).',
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
        enableCloudBuild:
          parsed.github?.enableCloudBuild ?? defaults.github.enableCloudBuild,
        workflowFile:
          parsed.github?.workflowFile?.trim() || defaults.github.workflowFile,
        autoInstallWorkflow:
          parsed.github?.autoInstallWorkflow ?? defaults.github.autoInstallWorkflow,
        autoCreateRelease:
          parsed.github?.autoCreateRelease ?? defaults.github.autoCreateRelease,
      },
      antigravity: {
        ...defaults.antigravity,
        ...(parsed.antigravity || {}),
        autoFixOnQaFail:
          parsed.antigravity?.autoFixOnQaFail ?? defaults.antigravity.autoFixOnQaFail,
        requireApprovalBeforeGithub:
          parsed.antigravity?.requireApprovalBeforeGithub ??
          defaults.antigravity.requireApprovalBeforeGithub,
        simulateQaErrorOnce:
          parsed.antigravity?.simulateQaErrorOnce ??
          defaults.antigravity.simulateQaErrorOnce,
        autoOpenOnComplete:
          parsed.antigravity?.autoOpenOnComplete ??
          defaults.antigravity.autoOpenOnComplete,
        autoOpenMode:
          parsed.antigravity?.autoOpenMode === 'explorer' ||
          parsed.antigravity?.autoOpenMode === 'both' ||
          parsed.antigravity?.autoOpenMode === 'antigravity'
            ? parsed.antigravity.autoOpenMode
            : defaults.antigravity.autoOpenMode,
        agyMode:
          parsed.antigravity?.agyMode === 'plan'
            ? 'plan'
            : 'auto', // Chuẩn hóa từ 'accept-edits' sang 'auto' để agy.exe tự chạy tsc/test/build không kẹt duyệt shell
        agyTimeoutSec:
          typeof parsed.antigravity?.agyTimeoutSec === 'number' &&
          parsed.antigravity.agyTimeoutSec >= 480
            ? parsed.antigravity.agyTimeoutSec
            : defaults.antigravity.agyTimeoutSec,
        autoSwitchModel:
          parsed.antigravity?.autoSwitchModel ?? defaults.antigravity.autoSwitchModel,
        agyFallbackModels: Array.isArray(parsed.antigravity?.agyFallbackModels)
          ? parsed.antigravity.agyFallbackModels
              .map((m) => String(m || '').trim())
              .filter(Boolean)
          : defaults.antigravity.agyFallbackModels,
        quotaCooldownMin:
          typeof parsed.antigravity?.quotaCooldownMin === 'number' &&
          parsed.antigravity.quotaCooldownMin >= 1
            ? parsed.antigravity.quotaCooldownMin
            : defaults.antigravity.quotaCooldownMin,
        quotaWarnThreshold:
          typeof parsed.antigravity?.quotaWarnThreshold === 'number' &&
          parsed.antigravity.quotaWarnThreshold >= 1
            ? parsed.antigravity.quotaWarnThreshold
            : defaults.antigravity.quotaWarnThreshold,
        apkStartPath:
          typeof parsed.antigravity?.apkStartPath === 'string'
            ? parsed.antigravity.apkStartPath
            : defaults.antigravity.apkStartPath,
        apkStartDevice:
          typeof parsed.antigravity?.apkStartDevice === 'string' &&
          parsed.antigravity.apkStartDevice.trim()
            ? parsed.antigravity.apkStartDevice.trim()
            : defaults.antigravity.apkStartDevice,
        preferApkStart:
          parsed.antigravity?.preferApkStart ?? defaults.antigravity.preferApkStart,
        releaseOutputDir:
          typeof parsed.antigravity?.releaseOutputDir === 'string' &&
          parsed.antigravity.releaseOutputDir.trim()
            ? parsed.antigravity.releaseOutputDir
            : defaults.antigravity.releaseOutputDir,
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
        workflowBarCollapsed:
          parsed.ui?.workflowBarCollapsed ?? defaults.ui.workflowBarCollapsed,
        showWorkflowDiagram:
          parsed.ui?.showWorkflowDiagram ?? defaults.ui.showWorkflowDiagram,
        showWorkflowSimControls:
          parsed.ui?.showWorkflowSimControls ?? defaults.ui.showWorkflowSimControls,
        show3DWorkflowNetwork:
          parsed.ui?.show3DWorkflowNetwork ?? defaults.ui.show3DWorkflowNetwork,
        showNotifications:
          parsed.ui?.showNotifications ?? defaults.ui.showNotifications,
        showDynamicIsland:
          parsed.ui?.showDynamicIsland ?? defaults.ui.showDynamicIsland,
        buildingViewMode:
          parsed.ui?.buildingViewMode === 'building' ? 'building' : 'cutaway',
      },
      skills: {
        enabled: parsed.skills?.enabled ?? defaults.skills.enabled,
        autoMatchByTask:
          parsed.skills?.autoMatchByTask ?? defaults.skills.autoMatchByTask,
        disabledSkillIds: Array.isArray(parsed.skills?.disabledSkillIds)
          ? parsed.skills.disabledSkillIds.filter(
              (id): id is string => typeof id === 'string' && id.trim().length > 0,
            )
          : defaults.skills.disabledSkillIds,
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

    // Dọn dẹp tác vụ đang chạy dở trước khi reload trang (giữ nguyên các tác vụ đang chờ quyết định QA / Tổng Duyệt).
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
                  errorMessage:
                    t.errorMessage ||
                    'Bị gián đoạn do tải lại trang (bấm Tiếp tục để chạy nối từ bước đang dở).',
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

function safeLoadReviewCouncils(): Record<string, ReviewCouncilRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_REVIEW_COUNCILS);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ReviewCouncilRecord>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

function safeLoadAfterSales(): AfterSalesState {
  if (typeof window === 'undefined') return createInitialAfterSalesState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_AFTER_SALES);
    if (!raw) return createInitialAfterSalesState();
    const parsed = JSON.parse(raw) as Partial<AfterSalesState>;
    const warranties = Array.isArray(parsed.warranties) ? parsed.warranties : [];
    const tickets = Array.isArray(parsed.tickets) ? parsed.tickets : [];
    return { warranties, tickets };
  } catch {
    return createInitialAfterSalesState();
  }
}

function safeLoadConsultations(): ConsultationRecord[] {
  if (typeof window === 'undefined') return createInitialConsultationState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_CONSULTATIONS);
    if (!raw) return createInitialConsultationState();
    const parsed = JSON.parse(raw) as ConsultationRecord[];
    return Array.isArray(parsed) ? parsed : createInitialConsultationState();
  } catch {
    return createInitialConsultationState();
  }
}

class DepartmentStore {
  private state: DepartmentStoreState;
  private listeners = new Set<() => void>();
  private runner: PipelineRunner;
  private voiceQueue: VoicePlaybackQueue;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private windowPersistTimer: ReturnType<typeof setTimeout> | null = null;
  private visualSimAbort: AbortController | null = null;
  private agyManualControllers = new Map<string, AbortController>();
  private runtimeTestControllers = new Map<string, AbortController>();
  private deletedTaskIds = new Set<string>();
  private liveEventSource: EventSource | null = null;
  private liveReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private localDemoTimer: ReturnType<typeof setTimeout> | null = null;
  private lastVisibleHudWindows: HudWindowId[] = [
    'dispatch',
    'taskMonitor',
    'inspector',
    'youtube',
  ];

  constructor() {
    const config = safeLoadConfig();
    const { sessions, activeSessionId } = safeLoadSessions();
    const activeSess = sessions.find((s) => s.id === activeSessionId);
    const firstTaskId = activeSess?.tasks[0]?.id ?? null;
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 900;
    const hudWindows = safeLoadWindowLayout(viewportW, viewportH);
    const floatingWindowsHidden = !HUD_WINDOW_ORDER.some(
      (id) => hudWindows[id]?.visible,
    );
    const visibleAtInit = HUD_WINDOW_ORDER.filter(
      (id) => hudWindows[id]?.visible,
    );
    if (visibleAtInit.length > 0) {
      this.lastVisibleHudWindows = visibleAtInit;
    }
    const reviewCouncils = safeLoadReviewCouncils();
    const afterSales = safeLoadAfterSales();
    const consultations = safeLoadConsultations();
    let initialBridgeOrigin = 'http://127.0.0.1:5050';
    try {
      initialBridgeOrigin = new URL(config.voice.bridgeUrl).origin;
    } catch {
      initialBridgeOrigin = 'http://127.0.0.1:5050';
    }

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
      cameraPreset: 'building',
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
      agyQuota: null,
      testEnv: null,
      companySkills: BUILTIN_COMPANY_SKILLS,
      availableVoices: [],
      visualSim: {
        active: false,
        stepIndex: 0,
        phase: 'working',
        speed: 1,
        label: '',
      },
      hudWindows,
      floatingWindowsHidden,
      reviewCouncils,
      afterSales,
      consultations,
      liveSession: {
        connected: false,
        simulating: false,
        bridgeOrigin: initialBridgeOrigin,
        activityLogs: [],
        lastEventAt: null,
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
      onAgentStateChange: (
        agentId,
        nextState,
        activeTask,
        lastOutputPreview,
        currentActivity,
      ) => {
        const current = this.state.agentStatuses[agentId];
        if (!current) return;
        const nextActivity =
          nextState === 'idle'
            ? ''
            : currentActivity !== undefined
              ? currentActivity
              : current.currentActivity;
        const nextStartedAt =
          nextState === 'idle'
            ? null
            : nextState !== current.state || !current.activityStartedAt
              ? Date.now()
              : current.activityStartedAt;
        this.setState({
          agentStatuses: {
            ...this.state.agentStatuses,
            [agentId]: {
              ...current,
              state: nextState,
              activeTaskId: activeTask ? activeTask.id : null,
              activeTaskTitle: activeTask ? activeTask.title : null,
              currentActivity: nextActivity,
              activityStartedAt: nextStartedAt,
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
      onAgyQuotaUpdated: (overview) => {
        this.setState({ agyQuota: overview });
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

  private schedulePersistWindows(): void {
    if (this.windowPersistTimer) {
      clearTimeout(this.windowPersistTimer);
    }
    this.windowPersistTimer = setTimeout(() => {
      this.windowPersistTimer = null;
      saveWindowLayout(this.state.hudWindows);
    }, 180);
  }

  private persistReviewCouncils(): void {
    safePersistJson(STORAGE_KEY_REVIEW_COUNCILS, this.state.reviewCouncils);
  }

  private persistAfterSales(): void {
    safePersistJson(STORAGE_KEY_AFTER_SALES, this.state.afterSales);
  }

  private persistConsultations(): void {
    safePersistJson(STORAGE_KEY_CONSULTATIONS, this.state.consultations);
  }

  private commitHudWindows(
    nextWindows: Record<HudWindowId, HudWindowState>,
    immediate = true,
  ): void {
    const visibleIds = HUD_WINDOW_ORDER.filter((id) => nextWindows[id]?.visible);
    if (visibleIds.length > 0) {
      this.lastVisibleHudWindows = visibleIds;
    }
    this.setState({
      hudWindows: nextWindows,
      floatingWindowsHidden: visibleIds.length === 0,
    });
    if (immediate) {
      if (this.windowPersistTimer) {
        clearTimeout(this.windowPersistTimer);
        this.windowPersistTimer = null;
      }
      saveWindowLayout(nextWindows);
    } else {
      this.schedulePersistWindows();
    }
  }

  private getViewportSize(): { width: number; height: number } {
    return {
      width: typeof window !== 'undefined' ? window.innerWidth : 1440,
      height: typeof window !== 'undefined' ? window.innerHeight : 900,
    };
  }

  public toggleHudWindow(id: HudWindowId): void {
    const cur = this.state.hudWindows[id];
    if (!cur) return;
    if (!cur.visible) {
      const next = bringWindowToFront(
        {
          ...this.state.hudWindows,
          [id]: { ...cur, visible: true, minimized: false },
        },
        id,
      );
      this.commitHudWindows(next, true);
      return;
    }
    if (cur.minimized) {
      const next = bringWindowToFront(
        {
          ...this.state.hudWindows,
          [id]: { ...cur, minimized: false },
        },
        id,
      );
      this.commitHudWindows(next, true);
      return;
    }
    this.commitHudWindows(
      {
        ...this.state.hudWindows,
        [id]: { ...cur, visible: false },
      },
      true,
    );
  }

  public openHudWindow(id: HudWindowId): void {
    const cur = this.state.hudWindows[id];
    if (!cur) return;
    const { width, height } = this.getViewportSize();
    const clamped = clampWindowToViewport(
      { ...cur, visible: true, minimized: false },
      width,
      height,
    );
    const next = bringWindowToFront(
      {
        ...this.state.hudWindows,
        [id]: clamped,
      },
      id,
    );
    this.commitHudWindows(next, true);
  }

  public closeHudWindow(id: HudWindowId): void {
    const cur = this.state.hudWindows[id];
    if (!cur || !cur.visible) return;
    this.commitHudWindows(
      {
        ...this.state.hudWindows,
        [id]: { ...cur, visible: false },
      },
      true,
    );
  }

  public toggleMinimizeHudWindow(id: HudWindowId): void {
    const cur = this.state.hudWindows[id];
    if (!cur) return;
    const nextMin = !cur.minimized;
    let nextLayout: Record<HudWindowId, HudWindowState> = {
      ...this.state.hudWindows,
      [id]: { ...cur, minimized: nextMin },
    };
    if (!nextMin) {
      nextLayout = bringWindowToFront(nextLayout, id);
    }
    this.commitHudWindows(nextLayout, true);
  }

  public focusHudWindow(id: HudWindowId): void {
    const next = bringWindowToFront(this.state.hudWindows, id);
    this.commitHudWindows(next, false);
  }

  public moveHudWindow(id: HudWindowId, x: number, y: number): void {
    const cur = this.state.hudWindows[id];
    if (!cur) return;
    const { width, height } = this.getViewportSize();
    const clamped = clampWindowToViewport({ ...cur, x, y }, width, height);
    this.commitHudWindows(
      {
        ...this.state.hudWindows,
        [id]: clamped,
      },
      false,
    );
  }

  public resizeHudWindow(
    id: HudWindowId,
    nextWidth: number,
    nextHeight: number,
    nextX?: number,
    nextY?: number,
  ): void {
    const cur = this.state.hudWindows[id];
    if (!cur) return;
    const vp = this.getViewportSize();
    const clamped = clampWindowToViewport(
      {
        ...cur,
        width: nextWidth,
        height: nextHeight,
        x: nextX !== undefined ? nextX : cur.x,
        y: nextY !== undefined ? nextY : cur.y,
      },
      vp.width,
      vp.height,
    );
    this.commitHudWindows(
      {
        ...this.state.hudWindows,
        [id]: clamped,
      },
      false,
    );
  }

  public applyHudWindowSizePreset(
    id: HudWindowId,
    preset: HudWindowSizePreset,
  ): void {
    const { width, height } = this.getViewportSize();
    const next = applyWindowSizePreset(
      this.state.hudWindows,
      id,
      preset,
      width,
      height,
    );
    this.commitHudWindows(next, true);
  }

  public clampHudWindowsToViewport(viewportW: number, viewportH: number): void {
    const clamped = clampAllWindowsToViewport(
      this.state.hudWindows,
      viewportW,
      viewportH,
    );
    this.commitHudWindows(clamped, false);
  }

  public showAllHudWindows(mode: 'restore' | 'all' = 'restore'): void {
    const { width, height } = this.getViewportSize();
    const targetIds =
      mode === 'all'
        ? HUD_WINDOW_ORDER
        : this.lastVisibleHudWindows.length > 0
          ? this.lastVisibleHudWindows
          : (['dispatch', 'taskMonitor', 'inspector', 'youtube'] as HudWindowId[]);
    const targetSet = new Set<HudWindowId>(targetIds);
    const next = { ...this.state.hudWindows };
    for (const id of HUD_WINDOW_ORDER) {
      if (targetSet.has(id)) {
        next[id] = clampWindowToViewport(
          { ...next[id], visible: true, minimized: false },
          width,
          height,
        );
      }
    }
    this.commitHudWindows(next, true);
  }

  public hideAllHudWindows(): void {
    const currentlyVisible = HUD_WINDOW_ORDER.filter(
      (id) => this.state.hudWindows[id]?.visible,
    );
    if (currentlyVisible.length > 0) {
      this.lastVisibleHudWindows = currentlyVisible;
    }
    const next = { ...this.state.hudWindows };
    for (const id of HUD_WINDOW_ORDER) {
      next[id] = { ...next[id], visible: false };
    }
    if (this.state.activeRoomCardAgentId !== null) {
      this.setState({ activeRoomCardAgentId: null });
    }
    this.commitHudWindows(next, true);
  }

  public toggleAllFloatingWindows(): void {
    const hasAnyVisible =
      HUD_WINDOW_ORDER.some((id) => this.state.hudWindows[id]?.visible) ||
      this.state.activeRoomCardAgentId !== null;
    if (hasAnyVisible) {
      this.hideAllHudWindows();
      emitOfficeToast({
        kind: 'info',
        title: 'Đã tắt tất cả cửa sổ nổi',
        subtitle: 'Bấm phím F hoặc nút "Hiện cửa sổ nổi" để mở lại',
      });
    } else {
      this.showAllHudWindows('restore');
    }
  }

  public resetHudWindows(): void {
    const { width, height } = this.getViewportSize();
    this.commitHudWindows(createDefaultWindowLayout(width, height), true);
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
    if (this.deletedTaskIds.has(task.id)) return;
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

    if (
      task.status === 'completed' &&
      !this.state.afterSales.warranties.some((w) => w.sourceTaskId === task.id)
    ) {
      const autoWarranty = buildWarrantyFromTask(task);
      this.setState({
        afterSales: {
          ...this.state.afterSales,
          warranties: [autoWarranty, ...this.state.afterSales.warranties],
        },
      });
      this.persistAfterSales();
    }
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

  public async deleteTask(
    taskId: string,
    options?: { deleteDiskFiles?: boolean },
  ): Promise<void> {
    const targetTask =
      this.state.sessions.flatMap((s) => s.tasks).find((t) => t.id === taskId) || null;
    if (!targetTask) return;

    this.deletedTaskIds.add(taskId);

    // 1. Dừng ngay mọi tiến trình đang chạy của dự án (pipeline, agy.exe, runtime tests).
    this.runner.deleteTask(taskId);
    this.cancelAntigravityAutoCodeForTask(taskId);
    this.cancelRuntimeTestsForTask(taskId);

    const isRunningOrQueued =
      targetTask.status === 'running' ||
      targetTask.status === 'queued' ||
      targetTask.status === 'awaiting_qa_decision' ||
      targetTask.status === 'awaiting_approval';

    // 2. Xóa khỏi mọi phiên làm việc, xóa gói bàn giao đang bay & đặt Agent về nhàn rỗi.
    const nextSessions = this.state.sessions.map((sess) => {
      if (!sess.tasks.some((t) => t.id === taskId)) return sess;
      return {
        ...sess,
        updatedAt: Date.now(),
        tasks: sess.tasks.filter((t) => t.id !== taskId),
      };
    });

    const nextActiveSession =
      nextSessions.find((s) => s.id === this.state.activeSessionId) || nextSessions[0];
    const nextSelectedTaskId =
      this.state.selectedTaskId === taskId
        ? nextActiveSession.tasks[0]?.id ?? null
        : this.state.selectedTaskId;

    const nextAgentStatuses = { ...this.state.agentStatuses };
    for (const id of AGENT_PIPELINE_ORDER) {
      const cur = nextAgentStatuses[id];
      if (cur && cur.activeTaskId === taskId) {
        nextAgentStatuses[id] = {
          ...cur,
          state: 'idle',
          activeTaskId: null,
          activeTaskTitle: null,
          currentActivity: '',
          activityStartedAt: null,
        };
      }
    }

    const nextReviewCouncils = { ...this.state.reviewCouncils };
    if (nextReviewCouncils[taskId]) {
      delete nextReviewCouncils[taskId];
    }

    this.setState({
      sessions: nextSessions,
      selectedTaskId: nextSelectedTaskId,
      handoffPackets: this.state.handoffPackets.filter((p) => p.taskId !== taskId),
      agentStatuses: nextAgentStatuses,
      reviewCouncils: nextReviewCouncils,
    });
    this.persistSessionsNow();
    this.persistReviewCouncils();

    this.appendLog(
      'warning',
      `${isRunningOrQueued ? 'Đã dừng và xóa dự án đang chạy' : 'Đã xóa dự án'} "${targetTask.title}".`,
      undefined,
      taskId,
    );
    emitOfficeToast({
      kind: 'info',
      title: `Đã xóa dự án: ${targetTask.title}`,
      subtitle: isRunningOrQueued
        ? 'Đã ngắt luồng AI & tiến trình chạy kèm theo'
        : 'Đã gỡ khỏi danh sách hàng đợi',
    });

    // 3. Tùy chọn xóa luôn thư mục mã nguồn/release/report trên đĩa qua Local Bridge.
    if (options?.deleteDiskFiles) {
      const diskRes = await deleteProjectFilesOnDisk(this.state.config, {
        projectDir: targetTask.antigravityExportInfo?.projectDir,
        releaseDir: targetTask.releasePackageInfo?.outputDir,
        reportDir: targetTask.runtimeTestReport?.reportDir,
      });
      this.appendLog(
        diskRes.ok ? 'info' : 'warning',
        `Dọn thư mục dự án "${targetTask.title}": ${diskRes.message}`,
        undefined,
        taskId,
      );
      if (diskRes.removedPaths.length > 0) {
        emitOfficeToast({
          kind: 'ok',
          title: `Đã xóa ${diskRes.removedPaths.length} thư mục trên đĩa`,
          subtitle: targetTask.title,
        });
      }
    }
  }

  public resumeTask(taskId: string): void {
    const task = this.getActiveSession().tasks.find((t) => t.id === taskId);
    if (!task) return;
    this.runner.resumeInterruptedTask(task);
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
        ? `Đã BẬT tự động mở ${modeLabel} ngay khi hoàn tất ${AGENT_PIPELINE_ORDER.length} bước.`
        : 'Đã TẮT tự động mở dự án sau khi hoàn thành.',
      'AntigravityAgent',
    );
  }

  public toggleRequireApprovalBeforeGithub(): void {
    const nextVal = !this.state.config.antigravity.requireApprovalBeforeGithub;
    this.updateConfig({
      ...this.state.config,
      antigravity: {
        ...this.state.config.antigravity,
        requireApprovalBeforeGithub: nextVal,
      },
    });
    this.appendLog(
      'info',
      nextVal
        ? 'Đã BẬT dừng chờ Tổng Duyệt ở Bước 8 trước khi đẩy lên Bước 9 GitHub.'
        : 'Đã TẮT tạm dừng ở Bước 8 Tổng Duyệt (tự động duyệt thẳng lên GitHub nếu QA đạt).',
      'ReviewAgent',
    );
  }

  public toggleSimulateQaErrorOnce(): void {
    const nextVal = !this.state.config.antigravity.simulateQaErrorOnce;
    this.updateConfig({
      ...this.state.config,
      antigravity: {
        ...this.state.config.antigravity,
        simulateQaErrorOnce: nextVal,
      },
    });
    this.appendLog(
      'info',
      nextVal
        ? 'Đã BẬT chế độ mô phỏng phát hiện lỗi QA ở lần kiểm thử đầu (để test B7→B6 / B7→B8).'
        : 'Đã TẮT chế độ mô phỏng lỗi QA.',
      'QaAgent',
    );
  }

  public sendQaErrorsToAntigravity(taskId: string, extraNote?: string): void {
    const task = this.getActiveSession().tasks.find((t) => t.id === taskId);
    if (!task) return;
    this.runner.sendQaErrorsToAntigravity(task, extraNote);
  }

  public escalateQaToReview(taskId: string, note?: string): void {
    const task = this.getActiveSession().tasks.find((t) => t.id === taskId);
    if (!task) return;
    this.runner.escalateQaToReview(task, note);
  }

  public requestRevisionFromApproval(taskId: string, revisionPrompt: string): void {
    const task = this.getActiveSession().tasks.find((t) => t.id === taskId);
    if (!task) return;
    this.runner.requestRevisionFromApproval(task, revisionPrompt);
  }

  public approveTaskForGitHub(
    taskId: string,
    approvalNote?: string,
    releaseOptions?: {
      deliveryMode?: ReleaseDeliveryMode;
      outputDir?: string;
    },
  ): void {
    const task = this.getActiveSession().tasks.find((t) => t.id === taskId);
    if (!task) return;
    this.runner.approveTaskForGitHub(task, approvalNote, releaseOptions);
  }

  public setReleaseOutputDir(dir: string): void {
    this.updateConfig({
      ...this.state.config,
      antigravity: {
        ...this.state.config.antigravity,
        releaseOutputDir: dir,
      },
    });
  }

  public async packageTaskRelease(
    taskId: string,
    outputDir?: string,
  ): Promise<ReleasePackageResult> {
    const activeSession = this.getActiveSession();
    let task = activeSession.tasks.find((t) => t.id === taskId);
    if (!task) {
      return {
        ok: false,
        deliveryMode: 'disk',
        targetPlatform: 'both',
        outputDir: outputDir || this.state.config.antigravity.releaseOutputDir,
        packagedAt: Date.now(),
        summary: 'Không tìm thấy tác vụ cần đóng gói.',
        artifacts: [],
      };
    }

    let projectDir = task.antigravityExportInfo?.projectDir || '';
    if (!projectDir || !task.antigravityExportInfo?.exported) {
      const exp = await exportTaskToAntigravityDisk(
        task,
        this.state.config,
        activeSession.name,
      );
      const curTask =
        this.getActiveSession().tasks.find((t) => t.id === taskId) || task;
      task = { ...curTask, antigravityExportInfo: exp };
      this.upsertTaskInSessions(task);
      projectDir = exp.projectDir || '';
    }

    if (!projectDir) {
      return {
        ok: false,
        deliveryMode: 'disk',
        targetPlatform: task.targetPlatform,
        outputDir: outputDir || this.state.config.antigravity.releaseOutputDir,
        packagedAt: Date.now(),
        summary: 'Chưa xuất được workspace để đóng gói sản phẩm.',
        artifacts: [],
      };
    }

    const pkgResult = await packageProjectReleaseOnDisk({
      projectDir,
      outputDir:
        outputDir?.trim() ||
        task.releaseOutputDir ||
        this.state.config.antigravity.releaseOutputDir,
      title: task.title,
      targetPlatform: task.targetPlatform,
      deliveryMode: 'disk',
      config: this.state.config,
    });

    const latest =
      this.getActiveSession().tasks.find((t) => t.id === taskId) || task;
    this.upsertTaskInSessions({
      ...latest,
      releaseOutputDir: pkgResult.outputDir,
      releasePackageInfo: pkgResult,
    });

    this.appendLog(
      pkgResult.ok ? 'success' : 'warning',
      pkgResult.summary,
      'GitHubAgent',
      taskId,
    );

    const hasAndroidApk = pkgResult.artifacts.some(
      (a) => a.kind === 'android_apk' && Boolean(a.filePath),
    );
    if (
      pkgResult.ok &&
      hasAndroidApk &&
      this.state.config.antigravity.preferApkStart
    ) {
      const env = this.state.testEnv || (await this.refreshTestEnvironment());
      if (env?.apkStart?.exeAvailable) {
        this.appendLog(
          'info',
          'Tự động nạp & mở giao diện APK trên ApkStart...',
          'QaAgent',
          taskId,
        );
        void this.manageApkStart('install-apk', taskId);
      }
    }

    return pkgResult;
  }

  public async refreshTestEnvironment(): Promise<TestEnvironmentInfo | null> {
    const env = await fetchTestEnvironment(this.state.config);
    if (env) {
      this.setState({ testEnv: env });
    }
    return env;
  }

  public async refreshCompanySkills(): Promise<CompanySkillItem[]> {
    const diskSkills = await fetchCompanySkillsFromBridge(this.state.config);
    if (diskSkills && diskSkills.length > 0) {
      const merged = mergeCompanySkills(BUILTIN_COMPANY_SKILLS, diskSkills);
      setActiveCompanySkills(merged);
      this.setState({ companySkills: merged });
      this.appendLog(
        'success',
        `Đã đồng bộ ${merged.length} skills chuyên môn từ đĩa cho 9 AI Agents & Antigravity.`,
      );
      return merged;
    }
    return this.state.companySkills;
  }

  public setCompanySkillsConfig(patch: Partial<CompanySkillsConfig>): void {
    this.updateConfig({
      ...this.state.config,
      skills: {
        ...this.state.config.skills,
        ...patch,
      },
    });
  }

  public toggleCompanySkill(skillId: string): void {
    const prev = this.state.config.skills.disabledSkillIds || [];
    const exists = prev.includes(skillId);
    const nextDisabled = exists
      ? prev.filter((id) => id !== skillId)
      : [...prev, skillId];
    this.setCompanySkillsConfig({ disabledSkillIds: nextDisabled });
  }

  public enableAllCompanySkills(): void {
    this.setCompanySkillsConfig({ enabled: true, disabledSkillIds: [] });
  }

  public async manageEmulator(
    action: 'list' | 'create' | 'start' | 'stop',
    device?: string,
    profile = 'medium_phone',
    headless = true,
  ): Promise<{ ok: boolean; avds?: string[]; serial?: string; message: string }> {
    const res = await manageAndroidEmulatorViaBridge(this.state.config, {
      action,
      device,
      profile,
      headless,
    });
    this.appendLog(res.ok ? 'success' : 'warning', res.message, 'QaAgent');
    await this.refreshTestEnvironment();
    return res;
  }

  public async manageApkStart(
    action: 'status' | 'start' | 'connect' | 'install-apk' | 'launch-apk',
    taskId?: string,
  ): Promise<{ ok: boolean; device?: string; apkPath?: string; message: string }> {
    const task = taskId
      ? this.getActiveSession().tasks.find((t) => t.id === taskId)
      : undefined;
    const res = await manageApkStartViaBridge(this.state.config, {
      action,
      projectDir: task?.antigravityExportInfo?.projectDir,
      releaseDir: task?.releasePackageInfo?.outputDir,
      title: task?.title,
    });
    this.appendLog(res.ok ? 'success' : 'warning', res.message, 'QaAgent', taskId);
    emitOfficeToast({
      kind: res.ok ? 'ok' : 'err',
      title:
        action === 'install-apk'
          ? 'ApkStart · Chạy APK'
          : action === 'launch-apk'
            ? 'ApkStart · Mở giao diện'
            : action === 'start'
              ? 'ApkStart · Khởi chạy'
              : action === 'connect'
                ? 'ApkStart · Kết nối ADB'
                : 'ApkStart · Trạng thái',
      subtitle: res.message,
    });
    await this.refreshTestEnvironment();
    return res;
  }

  public cancelRuntimeTestsForTask(taskId: string): void {
    const ctrl = this.runtimeTestControllers.get(taskId);
    if (ctrl) {
      ctrl.abort();
      this.runtimeTestControllers.delete(taskId);
    }
    const task = this.getActiveSession().tasks.find((t) => t.id === taskId);
    const jobId = task?.runtimeTestReport?.jobId;
    if (jobId) {
      void cancelRuntimeTestJob(jobId, this.state.config);
    }
  }

  public async runRuntimeTestsForTask(
    taskId: string,
    modes: RuntimeTestMode[],
    options?: {
      headless?: boolean;
      autoCreateAvd?: boolean;
      keepEmulator?: boolean;
    },
  ): Promise<void> {
    if (this.runtimeTestControllers.has(taskId)) {
      this.cancelRuntimeTestsForTask(taskId);
      return;
    }

    const activeSession = this.getActiveSession();
    let task = activeSession.tasks.find((t) => t.id === taskId);
    if (!task) return;

    let projectDir = task.antigravityExportInfo?.projectDir || '';
    if (!projectDir || !task.antigravityExportInfo?.exported) {
      const exp = await exportTaskToAntigravityDisk(
        task,
        this.state.config,
        activeSession.name,
      );
      const latest = this.getActiveSession().tasks.find((t) => t.id === taskId) || task;
      task = { ...latest, antigravityExportInfo: exp };
      this.upsertTaskInSessions(task);
      projectDir = exp.projectDir || '';
    }

    if (!projectDir) {
      this.appendLog('error', 'Chưa xuất được workspace để chạy kiểm thử đa môi trường.', 'QaAgent', taskId);
      return;
    }

    const controller = new AbortController();
    this.runtimeTestControllers.set(taskId, controller);
    this.appendLog(
      'info',
      `Bắt đầu Phòng Lab Kiểm Thử (${modes.join(' + ')}) cho "${task.title}"...`,
      'QaAgent',
      taskId,
    );

    try {
      const latestTask = this.getActiveSession().tasks.find((t) => t.id === taskId) || task;
      const report = await runAndWaitRuntimeTests({
        projectDir,
        releaseDir: latestTask.releasePackageInfo?.outputDir,
        title: latestTask.title,
        modes,
        headless: options?.headless ?? true,
        autoCreateAvd: options?.autoCreateAvd ?? true,
        keepEmulator: options?.keepEmulator ?? false,
        config: this.state.config,
        signal: controller.signal,
        onProgress: (liveReport) => {
          const cur = this.getActiveSession().tasks.find((t) => t.id === taskId) || latestTask;
          this.upsertTaskInSessions({
            ...cur,
            runtimeTestReport: liveReport,
          });
        },
      });

      const afterTask = this.getActiveSession().tasks.find((t) => t.id === taskId) || latestTask;
      this.upsertTaskInSessions({
        ...afterTask,
        runtimeTestReport: report,
      });
      this.appendLog(
        report.passed ? 'success' : 'warning',
        report.summary,
        'QaAgent',
        taskId,
      );
      void this.refreshTestEnvironment();
    } finally {
      if (this.runtimeTestControllers.get(taskId) === controller) {
        this.runtimeTestControllers.delete(taskId);
      }
    }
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
      preset === 'building' ||
      preset === 'satellite' ||
      preset === 'floor2' ||
      preset === 'floor3' ||
      preset === 'floor4'
        ? 'building'
        : 'cutaway';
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
      preset === 'isometric' ||
      preset === 'building' ||
      preset === 'satellite' ||
      preset === 'floor1' ||
      preset === 'floor2' ||
      preset === 'floor3' ||
      preset === 'floor4' ||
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

  public async refreshAgyQuota(forceRefresh = false): Promise<AgyQuotaOverview | null> {
    const prevLevel = this.state.agyQuota?.warningLevel;
    const overview = forceRefresh
      ? await fetchAgyModelsAndQuota(this.state.config, true)
      : await fetchAgyQuotaOverview(this.state.config);
    if (!overview) return null;

    this.setState({ agyQuota: overview });
    if (
      overview.warningLevel === 'exhausted' &&
      prevLevel !== 'exhausted' &&
      overview.warningMessage
    ) {
      emitOfficeToast({
        kind: 'err',
        title: 'Hết hạn mức model Antigravity',
        subtitle: overview.warningMessage,
      });
    } else if (
      overview.warningLevel === 'low' &&
      prevLevel !== 'low' &&
      overview.warningMessage
    ) {
      emitOfficeToast({
        kind: 'info',
        title: 'Sắp hết hạn mức Antigravity',
        subtitle: overview.warningMessage,
      });
    }
    return overview;
  }

  public async resetAgyQuota(modelId?: string): Promise<AgyQuotaOverview | null> {
    const overview = await resetAgyModelQuota(this.state.config, modelId);
    if (!overview) return null;

    this.setState({ agyQuota: overview });
    emitOfficeToast({
      kind: 'ok',
      title: modelId ? `Đã reset hạn mức ${modelId}` : 'Đã reset hạn mức Antigravity',
      subtitle: `${overview.availableCount}/${overview.totalCount} model đang sẵn sàng.`,
    });
    return overview;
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

    if (
      patch.showLeftPanel !== undefined ||
      patch.showRightPanel !== undefined ||
      patch.leftPanelWidth !== undefined ||
      patch.rightPanelWidth !== undefined
    ) {
      const vp = this.getViewportSize();
      const nextWindows = { ...this.state.hudWindows };
      if (patch.showLeftPanel !== undefined) {
        nextWindows.dispatch = {
          ...nextWindows.dispatch,
          visible: patch.showLeftPanel,
          minimized: patch.showLeftPanel ? false : nextWindows.dispatch.minimized,
        };
      }
      if (patch.showRightPanel !== undefined) {
        nextWindows.inspector = {
          ...nextWindows.inspector,
          visible: patch.showRightPanel,
          minimized: patch.showRightPanel ? false : nextWindows.inspector.minimized,
        };
      }
      if (patch.leftPanelWidth !== undefined) {
        nextWindows.dispatch = clampWindowToViewport(
          { ...nextWindows.dispatch, width: patch.leftPanelWidth },
          vp.width,
          vp.height,
        );
      }
      if (patch.rightPanelWidth !== undefined) {
        nextWindows.inspector = clampWindowToViewport(
          { ...nextWindows.inspector, width: patch.rightPanelWidth },
          vp.width,
          vp.height,
        );
      }
      this.commitHudWindows(nextWindows, true);
    }
  }

  public resetUiConfig(): void {
    this.updateUiConfig(createDefaultUiConfig());
    this.resetHudWindows();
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
        currentActivity: '',
        activityStartedAt: null,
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
            currentActivity: nextState === 'idle' ? '' : label,
            activityStartedAt: nextState === 'idle' ? null : Date.now(),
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
              label:
                'Hoàn tất mô phỏng 9 bước: Thiết kế (1–5) → Antigravity (6) → QA (7) → Tổng Duyệt (8) → GitHub (9)!',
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

  // ---------------------------------------------------------------------------
  // HỘI ĐỒNG TỔNG DUYỆT (EXECUTIVE REVIEW COUNCIL)
  // ---------------------------------------------------------------------------

  private findTaskAcrossSessions(taskId: string): PipelineTask | null {
    for (const sess of this.state.sessions) {
      const found = sess.tasks.find((t) => t.id === taskId);
      if (found) return found;
    }
    return null;
  }

  public getOrCreateCouncilRecord(taskId: string): ReviewCouncilRecord {
    return (
      this.state.reviewCouncils[taskId] || createDefaultCouncilRecord(taskId)
    );
  }

  public setCouncilMemberVote(
    taskId: string,
    memberId: ReviewCouncilMemberId,
    decision: ReviewCouncilVoteDecision,
    comment?: string,
    score?: number,
  ): void {
    const existing = this.getOrCreateCouncilRecord(taskId);
    const prevVote = existing.votes[memberId];
    const now = Date.now();
    const resolvedScore =
      typeof score === 'number'
        ? Math.min(100, Math.max(0, Math.round(score)))
        : decision === 'approved'
          ? prevVote.score > 0
            ? prevVote.score
            : 90
          : decision === 'revision'
            ? prevVote.score > 0
              ? Math.min(prevVote.score, 68)
              : 60
            : prevVote.score;

    const nextVotes = {
      ...existing.votes,
      [memberId]: {
        ...prevVote,
        decision,
        score: resolvedScore,
        comment: comment !== undefined ? comment : prevVote.comment,
        updatedAt: now,
      },
    };
    const nextStatus = deriveCouncilStatusFromVotes(nextVotes);
    const nextRecord: ReviewCouncilRecord = {
      ...existing,
      votes: nextVotes,
      status: nextStatus,
      finalizedAt: nextStatus === 'approved' ? existing.finalizedAt : null,
      updatedAt: now,
    };

    this.setState({
      reviewCouncils: {
        ...this.state.reviewCouncils,
        [taskId]: nextRecord,
      },
    });
    this.persistReviewCouncils();
  }

  public updateCouncilExecutiveSummary(taskId: string, summary: string): void {
    const existing = this.getOrCreateCouncilRecord(taskId);
    const nextRecord: ReviewCouncilRecord = {
      ...existing,
      executiveSummary: summary,
      updatedAt: Date.now(),
    };
    this.setState({
      reviewCouncils: {
        ...this.state.reviewCouncils,
        [taskId]: nextRecord,
      },
    });
    this.persistReviewCouncils();
  }

  public autoAuditCouncilForTask(taskId: string): ReviewCouncilRecord | null {
    const task = this.findTaskAcrossSessions(taskId);
    if (!task) return null;
    const audited = evaluateCouncilAutomatically(task);
    this.setState({
      reviewCouncils: {
        ...this.state.reviewCouncils,
        [taskId]: audited,
      },
    });
    this.persistReviewCouncils();
    this.appendLog(
      audited.status === 'approved' ? 'success' : 'info',
      `Hội đồng Tổng duyệt đã chấm tự động hồ sơ "${task.title}": ${
        audited.status === 'approved'
          ? 'Đạt đồng thuận 4/4'
          : audited.status === 'changes_requested'
            ? 'Cần chỉnh sửa trước xuất bản'
            : 'Đang thẩm định'
      }.`,
      'ReviewAgent',
      taskId,
    );
    return audited;
  }

  public finalizeCouncilApproval(
    taskId: string,
    approvalNote?: string,
    releaseOptions?: {
      deliveryMode?: ReleaseDeliveryMode;
      outputDir?: string;
    },
  ): void {
    const task = this.findTaskAcrossSessions(taskId);
    if (!task) return;

    const existing = this.getOrCreateCouncilRecord(taskId);
    const now = Date.now();
    const finalizedVotes = { ...existing.votes };
    (Object.keys(finalizedVotes) as ReviewCouncilMemberId[]).forEach((mId) => {
      const v = finalizedVotes[mId];
      if (v.decision === 'pending') {
        finalizedVotes[mId] = {
          ...v,
          decision: 'approved',
          score: v.score > 0 ? v.score : 88,
          comment: v.comment || 'Đồng thuận thông qua phát hành tại phiên Tổng duyệt.',
          updatedAt: now,
        };
      }
    });

    const summaryText =
      approvalNote?.trim() ||
      existing.executiveSummary.trim() ||
      'Hội đồng Tổng Duyệt đã thông qua phát hành chính thức.';

    const nextRecord: ReviewCouncilRecord = {
      ...existing,
      votes: finalizedVotes,
      status: 'approved',
      executiveSummary: summaryText,
      finalizedAt: now,
      updatedAt: now,
    };

    this.setState({
      reviewCouncils: {
        ...this.state.reviewCouncils,
        [taskId]: nextRecord,
      },
    });
    this.persistReviewCouncils();

    this.appendLog(
      'success',
      `Hội Đồng Tổng Duyệt ĐÃ THÔNG QUA dự án "${task.title}".`,
      'ReviewAgent',
      taskId,
    );

    if (task.status === 'awaiting_approval') {
      this.approveTaskForGitHub(taskId, summaryText, releaseOptions);
    } else {
      emitOfficeToast({
        kind: 'ok',
        title: `Hội đồng đã thông qua: ${task.title}`,
        subtitle: summaryText,
      });
    }
  }

  public finalizeCouncilRevision(taskId: string, revisionPrompt: string): void {
    const task = this.findTaskAcrossSessions(taskId);
    if (!task) return;
    const cleanPrompt =
      revisionPrompt.trim() ||
      'Rà soát và khắc phục các góp ý từ Hội Đồng Tổng Duyệt trước khi xuất bản.';

    const existing = this.getOrCreateCouncilRecord(taskId);
    const now = Date.now();
    const nextRecord: ReviewCouncilRecord = {
      ...existing,
      status: 'changes_requested',
      executiveSummary: cleanPrompt,
      finalizedAt: null,
      updatedAt: now,
    };

    this.setState({
      reviewCouncils: {
        ...this.state.reviewCouncils,
        [taskId]: nextRecord,
      },
    });
    this.persistReviewCouncils();

    this.appendLog(
      'warning',
      `Hội Đồng Tổng Duyệt yêu cầu chỉnh sửa "${task.title}": ${cleanPrompt}`,
      'ReviewAgent',
      taskId,
    );

    if (task.status === 'awaiting_approval') {
      this.requestRevisionFromApproval(taskId, cleanPrompt);
    } else if (task.status === 'awaiting_qa_decision') {
      this.sendQaErrorsToAntigravity(taskId, cleanPrompt);
    } else {
      emitOfficeToast({
        kind: 'info',
        title: `Đã ghi nhận yêu cầu chỉnh sửa: ${task.title}`,
        subtitle: cleanPrompt,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // BẢO HÀNH & BẢO TRÌ SAU BÁN HÀNG (AFTER-SALES WARRANTY & MAINTENANCE)
  // ---------------------------------------------------------------------------

  public syncTasksToWarranty(): number {
    const existingTaskIds = new Set(
      this.state.afterSales.warranties
        .map((w) => w.sourceTaskId)
        .filter((id): id is string => Boolean(id)),
    );
    const additions: WarrantyRecord[] = [];
    for (const sess of this.state.sessions) {
      for (const task of sess.tasks) {
        if (
          (task.status === 'completed' || task.releasePackageInfo?.ok) &&
          !existingTaskIds.has(task.id)
        ) {
          additions.push(buildWarrantyFromTask(task));
          existingTaskIds.add(task.id);
        }
      }
    }

    if (additions.length === 0) {
      emitOfficeToast({
        kind: 'info',
        title: 'Đã đồng bộ đầy đủ',
        subtitle: 'Tất cả dự án đã xuất bản đều đã có phiếu bảo hành.',
      });
      return 0;
    }

    this.setState({
      afterSales: {
        ...this.state.afterSales,
        warranties: [...additions, ...this.state.afterSales.warranties],
      },
    });
    this.persistAfterSales();
    this.appendLog(
      'success',
      `Đã cấp tự động ${additions.length} phiếu bảo hành sau bán hàng từ dự án hoàn thành.`,
    );
    emitOfficeToast({
      kind: 'ok',
      title: `Đã thêm ${additions.length} phiếu bảo hành mới`,
      subtitle: 'Tự động kích hoạt theo dõi SLA sau bán hàng',
    });
    return additions.length;
  }

  public registerWarrantyRecord(input: {
    projectTitle: string;
    platform: TargetPlatform;
    releaseVersion?: string;
    customerName: string;
    contactInfo?: string;
    planTier: WarrantyPlanTier;
    durationMonths?: number;
    notes?: string;
    sourceTaskId?: string;
  }): WarrantyRecord {
    const now = Date.now();
    const months = Math.max(
      1,
      input.durationMonths || WARRANTY_PLAN_META[input.planTier].defaultMonths,
    );
    const record: WarrantyRecord = {
      id: `war-${now}-${Math.random().toString(36).slice(2, 6)}`,
      sourceTaskId: input.sourceTaskId,
      projectTitle: input.projectTitle.trim() || 'Sản phẩm phần mềm',
      platform: input.platform,
      releaseVersion: input.releaseVersion?.trim() || 'v1.0.0',
      customerName: input.customerName.trim() || 'Khách hàng',
      contactInfo: input.contactInfo?.trim() || '',
      planTier: input.planTier,
      durationMonths: months,
      startDate: now,
      endDate: addMonthsTimestamp(now, months),
      notes: input.notes?.trim() || '',
      checksCompleted: {},
      lastMaintenanceAt: null,
      createdAt: now,
    };

    this.setState({
      afterSales: {
        ...this.state.afterSales,
        warranties: [record, ...this.state.afterSales.warranties],
      },
    });
    this.persistAfterSales();
    this.appendLog(
      'success',
      `Đã cấp phiếu bảo hành ${months} tháng (${WARRANTY_PLAN_META[input.planTier].label}) cho "${record.projectTitle}".`,
    );
    return record;
  }

  public extendWarrantyRecord(warrantyId: string, extraMonths = 6): void {
    const now = Date.now();
    const nextWarranties = this.state.afterSales.warranties.map((w) => {
      if (w.id !== warrantyId) return w;
      const baseMs = Math.max(w.endDate, now);
      return {
        ...w,
        durationMonths: w.durationMonths + extraMonths,
        endDate: addMonthsTimestamp(baseMs, extraMonths),
      };
    });
    this.setState({
      afterSales: {
        ...this.state.afterSales,
        warranties: nextWarranties,
      },
    });
    this.persistAfterSales();
    emitOfficeToast({
      kind: 'ok',
      title: `Đã gia hạn thêm ${extraMonths} tháng bảo hành`,
    });
  }

  public updateWarrantyPlan(warrantyId: string, planTier: WarrantyPlanTier): void {
    const nextWarranties = this.state.afterSales.warranties.map((w) =>
      w.id === warrantyId ? { ...w, planTier } : w,
    );
    this.setState({
      afterSales: {
        ...this.state.afterSales,
        warranties: nextWarranties,
      },
    });
    this.persistAfterSales();
  }

  public toggleWarrantyMaintenanceCheck(
    warrantyId: string,
    checkId: WarrantyCheckId,
  ): void {
    const now = Date.now();
    const nextWarranties = this.state.afterSales.warranties.map((w) => {
      if (w.id !== warrantyId) return w;
      const nextChecks = { ...(w.checksCompleted || {}) };
      if (nextChecks[checkId]) {
        delete nextChecks[checkId];
      } else {
        nextChecks[checkId] = now;
      }
      return {
        ...w,
        checksCompleted: nextChecks,
        lastMaintenanceAt: now,
      };
    });
    this.setState({
      afterSales: {
        ...this.state.afterSales,
        warranties: nextWarranties,
      },
    });
    this.persistAfterSales();
  }

  public deleteWarrantyRecord(warrantyId: string): void {
    this.setState({
      afterSales: {
        ...this.state.afterSales,
        warranties: this.state.afterSales.warranties.filter(
          (w) => w.id !== warrantyId,
        ),
      },
    });
    this.persistAfterSales();
  }

  public createMaintenanceTicket(input: {
    warrantyId: string | null;
    projectTitle: string;
    platform: TargetPlatform;
    title: string;
    description: string;
    category: MaintenanceTicketCategory;
    priority: MaintenanceTicketPriority;
    reporterName?: string;
  }): MaintenanceTicket {
    const now = Date.now();
    const ticket: MaintenanceTicket = {
      id: `tkt-${now}-${Math.random().toString(36).slice(2, 6)}`,
      warrantyId: input.warrantyId,
      projectTitle: input.projectTitle.trim() || 'Sản phẩm đang bảo hành',
      platform: input.platform,
      title: input.title.trim() || 'Yêu cầu bảo trì sau bán hàng',
      description: input.description.trim(),
      category: input.category,
      priority: input.priority,
      status: 'open',
      reporterName: input.reporterName?.trim() || 'Khách hàng',
      createdAt: now,
      updatedAt: now,
      resolvedAt: null,
    };

    this.setState({
      afterSales: {
        ...this.state.afterSales,
        tickets: [ticket, ...this.state.afterSales.tickets],
      },
    });
    this.persistAfterSales();
    this.appendLog(
      'info',
      `Tiếp nhận phiếu bảo trì [${ticket.priority}] "${ticket.title}" cho "${ticket.projectTitle}".`,
    );
    emitOfficeToast({
      kind: 'info',
      title: `Đã tạo phiếu bảo trì ${ticket.priority}`,
      subtitle: ticket.title,
    });
    return ticket;
  }

  public updateMaintenanceTicketStatus(
    ticketId: string,
    status: MaintenanceTicketStatus,
    resolutionNote?: string,
  ): void {
    const now = Date.now();
    const nextTickets = this.state.afterSales.tickets.map((t) => {
      if (t.id !== ticketId) return t;
      return {
        ...t,
        status,
        resolutionNote:
          resolutionNote !== undefined ? resolutionNote : t.resolutionNote,
        updatedAt: now,
        resolvedAt:
          status === 'patched' || status === 'closed'
            ? t.resolvedAt || now
            : null,
      };
    });
    this.setState({
      afterSales: {
        ...this.state.afterSales,
        tickets: nextTickets,
      },
    });
    this.persistAfterSales();
  }

  public deleteMaintenanceTicket(ticketId: string): void {
    this.setState({
      afterSales: {
        ...this.state.afterSales,
        tickets: this.state.afterSales.tickets.filter((t) => t.id !== ticketId),
      },
    });
    this.persistAfterSales();
  }

  public dispatchHotfixFromTicket(ticketId: string): string | null {
    const ticket = this.state.afterSales.tickets.find((t) => t.id === ticketId);
    if (!ticket) return null;
    const warranty = ticket.warrantyId
      ? this.state.afterSales.warranties.find((w) => w.id === ticket.warrantyId) ||
        null
      : null;

    const hotfixPrompt = buildHotfixPromptFromTicket(ticket, warranty);
    const hotfixTaskId = this.dispatchTask(
      `[Hotfix] ${ticket.title}`,
      hotfixPrompt,
      ticket.platform,
    );

    const now = Date.now();
    const nextTickets = this.state.afterSales.tickets.map((t) =>
      t.id === ticketId
        ? {
            ...t,
            status: 'in_progress' as const,
            linkedHotfixTaskId: hotfixTaskId,
            resolutionNote:
              t.resolutionNote ||
              `Đã đẩy vào pipeline 9 AI Agents (${hotfixTaskId}).`,
            updatedAt: now,
          }
        : t,
    );

    this.setState({
      afterSales: {
        ...this.state.afterSales,
        tickets: nextTickets,
      },
    });
    this.persistAfterSales();

    if (!this.state.floatingWindowsHidden) {
      this.openHudWindow('taskMonitor');
    }
    emitOfficeToast({
      kind: 'ok',
      title: `Đã khởi chạy Hotfix cho "${ticket.projectTitle}"`,
      subtitle: '9 AI Agents đang xử lý bản vá bảo trì sau bán hàng',
    });
    return hotfixTaskId;
  }

  // ---------------------------------------------------------------------------
  // TƯ VẤN & TIẾP NHẬN SẢN PHẨM / DỊCH VỤ TỪ ĐẦU (BƯỚC 0)
  // ---------------------------------------------------------------------------

  public createConsultationRecord(input: {
    customerName: string;
    contactInfo?: string;
    projectTitle: string;
    serviceType: ConsultationServiceType;
    budgetTier: ConsultationBudgetTier;
    desiredWeeks?: number;
    targetUsers?: string;
    problemStatement?: string;
    consultantNotes?: string;
  }): ConsultationRecord {
    const now = Date.now();
    const svcMeta = CONSULTATION_SERVICE_META[input.serviceType];
    const nextNumber = 2601 + this.state.consultations.length;
    const record: ConsultationRecord = {
      id: `cons-${now}-${Math.random().toString(36).slice(2, 6)}`,
      code: `TV-${nextNumber}`,
      customerName: input.customerName.trim() || 'Khách hàng mới',
      contactInfo: input.contactInfo?.trim() || '',
      projectTitle: input.projectTitle.trim() || 'Sản phẩm / Dịch vụ mới',
      serviceType: input.serviceType,
      targetPlatform: svcMeta.platform,
      problemStatement: input.problemStatement?.trim() || '',
      targetUsers: input.targetUsers?.trim() || 'Người dùng cuối',
      budgetTier: input.budgetTier,
      desiredWeeks: Math.max(1, input.desiredWeeks || 4),
      stage: 'intake',
      checklist: {},
      consultantNotes: input.consultantNotes?.trim() || '',
      proposal: null,
      createdAt: now,
      updatedAt: now,
    };

    this.setState({
      consultations: [record, ...this.state.consultations],
    });
    this.persistConsultations();
    this.appendLog(
      'info',
      `Đã tiếp nhận hồ sơ tư vấn mới [${record.code}] "${record.projectTitle}" (${record.customerName}).`,
      'IdeaAgent',
    );
    emitOfficeToast({
      kind: 'ok',
      title: `Đã tạo hồ sơ tư vấn ${record.code}`,
      subtitle: record.projectTitle,
    });
    return record;
  }

  public updateConsultationRecord(
    id: string,
    patch: Partial<ConsultationRecord>,
  ): void {
    const now = Date.now();
    const nextList = this.state.consultations.map((rec) => {
      if (rec.id !== id) return rec;
      const nextServiceType = patch.serviceType || rec.serviceType;
      const resolvedPlatform =
        patch.serviceType && !patch.targetPlatform
          ? CONSULTATION_SERVICE_META[patch.serviceType].platform
          : patch.targetPlatform || rec.targetPlatform;
      return {
        ...rec,
        ...patch,
        serviceType: nextServiceType,
        targetPlatform: resolvedPlatform,
        updatedAt: now,
      };
    });
    this.setState({ consultations: nextList });
    this.persistConsultations();
  }

  public toggleConsultationChecklistItem(
    id: string,
    key: ConsultationChecklistKey,
  ): void {
    const now = Date.now();
    const nextList = this.state.consultations.map((rec) => {
      if (rec.id !== id) return rec;
      const nextChecklist = {
        ...(rec.checklist || {}),
        [key]: !rec.checklist?.[key],
      };
      const anyChecked = Object.values(nextChecklist).some(Boolean);
      const nextStage: ConsultationStage =
        rec.stage === 'intake' && anyChecked ? 'discovery' : rec.stage;
      return {
        ...rec,
        checklist: nextChecklist,
        stage: nextStage,
        updatedAt: now,
      };
    });
    this.setState({ consultations: nextList });
    this.persistConsultations();
  }

  public advanceConsultationStage(
    id: string,
    stage: ConsultationStage,
  ): void {
    const now = Date.now();
    const nextList = this.state.consultations.map((rec) =>
      rec.id === id ? { ...rec, stage, updatedAt: now } : rec,
    );
    this.setState({ consultations: nextList });
    this.persistConsultations();
  }

  public generateProposalForConsultation(id: string): void {
    const now = Date.now();
    let updatedTitle = '';
    const nextList = this.state.consultations.map((rec) => {
      if (rec.id !== id) return rec;
      updatedTitle = rec.projectTitle;
      const proposal = generateConsultationProposal(rec, now);
      const nextStage: ConsultationStage =
        rec.stage === 'intake' || rec.stage === 'discovery'
          ? 'proposal'
          : rec.stage;
      return {
        ...rec,
        proposal,
        stage: nextStage,
        updatedAt: now,
      };
    });
    this.setState({ consultations: nextList });
    this.persistConsultations();
    if (updatedTitle) {
      this.appendLog(
        'success',
        `Đã lập đề xuất giải pháp & lộ trình tư vấn cho "${updatedTitle}".`,
        'IdeaAgent',
      );
      emitOfficeToast({
        kind: 'ok',
        title: 'Đã lập Đề xuất & Báo giá sơ bộ',
        subtitle: updatedTitle,
      });
    }
  }

  public deleteConsultationRecord(id: string): void {
    this.setState({
      consultations: this.state.consultations.filter((rec) => rec.id !== id),
    });
    this.persistConsultations();
  }

  public handoffConsultationToProduction(id: string): string | null {
    const rec = this.state.consultations.find((c) => c.id === id);
    if (!rec) return null;

    const now = Date.now();
    const ensuredRecord: ConsultationRecord = rec.proposal
      ? rec
      : {
          ...rec,
          proposal: generateConsultationProposal(rec, now),
        };
    const prompt = buildDispatchPromptFromConsultation(ensuredRecord);
    const taskId = this.dispatchTask(
      ensuredRecord.projectTitle,
      prompt,
      ensuredRecord.targetPlatform,
    );

    const nextList = this.state.consultations.map((item) =>
      item.id === id
        ? {
            ...ensuredRecord,
            stage: 'handed_off' as const,
            linkedTaskId: taskId,
            updatedAt: now,
          }
        : item,
    );
    this.setState({ consultations: nextList });
    this.persistConsultations();

    this.appendLog(
      'success',
      `Đã chốt hồ sơ tư vấn [${ensuredRecord.code}] và bàn giao sang dây chuyền 9 AI Agents (${taskId}).`,
      'IdeaAgent',
      taskId,
    );
    if (!this.state.floatingWindowsHidden) {
      this.openHudWindow('taskMonitor');
    }
    emitOfficeToast({
      kind: 'ok',
      title: `Đã bàn giao ${ensuredRecord.code} sang 9 AI Agents`,
      subtitle: ensuredRecord.projectTitle,
    });
    return taskId;
  }

  public handoffConsultationToAfterSales(id: string): string | null {
    const rec = this.state.consultations.find((c) => c.id === id);
    if (!rec) return null;

    const now = Date.now();
    const ensuredProposal = rec.proposal || generateConsultationProposal(rec, now);
    const warranty = this.registerWarrantyRecord({
      projectTitle: rec.projectTitle,
      platform: rec.targetPlatform,
      customerName: rec.customerName,
      contactInfo: rec.contactInfo,
      planTier: ensuredProposal.suggestedWarrantyTier,
      notes: `Chuyển tiếp từ hồ sơ tư vấn ${rec.code}: ${rec.problemStatement}`,
    });

    this.createMaintenanceTicket({
      warrantyId: warranty.id,
      projectTitle: rec.projectTitle,
      platform: rec.targetPlatform,
      title: `[Tiếp nhận dịch vụ ${rec.code}] ${rec.projectTitle}`,
      description: rec.problemStatement || 'Tiếp nhận bảo trì / tối ưu hệ thống.',
      category: rec.serviceType === 'maintenance_service' ? 'upgrade' : 'support',
      priority: 'P1',
      reporterName: rec.customerName,
    });

    const nextList = this.state.consultations.map((item) =>
      item.id === id
        ? {
            ...item,
            proposal: ensuredProposal,
            stage: 'handed_off' as const,
            linkedWarrantyId: warranty.id,
            updatedAt: now,
          }
        : item,
    );
    this.setState({ consultations: nextList });
    this.persistConsultations();

    if (!this.state.floatingWindowsHidden) {
      this.openHudWindow('afterSales');
    }
    emitOfficeToast({
      kind: 'ok',
      title: `Đã chuyển ${rec.code} sang Bảo Hành & Bảo Trì`,
      subtitle: `${rec.projectTitle} · Gói ${ensuredProposal.suggestedWarrantyTier.toUpperCase()}`,
    });
    return warranty.id;
  }

  // ---------------------------------------------------------------------------
  // BUILD APP ONLINE (GITHUB ACTIONS) & GITHUB RELEASES
  // ---------------------------------------------------------------------------

  public async installCloudBuildWorkflowToRepo(): Promise<{
    ok: boolean;
    message: string;
    url?: string;
  }> {
    const res = await ensureCloudBuildWorkflowOnRepo(this.state.config.github);
    this.appendLog(
      res.ok ? 'success' : 'warning',
      res.message,
      'GitHubAgent',
    );
    emitOfficeToast({
      kind: res.ok ? 'ok' : 'err',
      title: res.ok
        ? 'Đã cài Workflow Build Online lên GitHub'
        : 'Chưa cài được Workflow GitHub Actions',
      subtitle: res.message,
    });
    return res;
  }

  public async triggerCloudBuildForTask(
    taskId: string,
    platformOverride?: TargetPlatform,
  ): Promise<CloudBuildRunInfo | null> {
    const task = this.findTaskAcrossSessions(taskId);
    if (!task) return null;

    const md = buildTaskMarkdown(task, this.getActiveSession().name);
    const dispatchingInfo: CloudBuildRunInfo = {
      status: 'dispatching',
      provider: 'github-actions',
      owner: this.state.config.github.owner.trim(),
      repo: this.state.config.github.repo.trim(),
      branch: this.state.config.github.branch.trim() || 'main',
      workflowFile:
        this.state.config.github.workflowFile.trim() || 'pb3d-cloud-build.yml',
      platform: platformOverride || task.targetPlatform,
      projectSlug: task.id,
      releaseTag: '',
      assets: [],
      message: 'Đang đẩy mã nguồn & kích hoạt GitHub Actions...',
      triggeredAt: Date.now(),
      updatedAt: Date.now(),
    };
    this.upsertTaskInSessions({
      ...task,
      cloudBuildInfo: dispatchingInfo,
    });

    const result = await triggerGitHubCloudBuild({
      task,
      markdownReport: md,
      github: this.state.config.github,
      platformOverride,
    });

    const latest = this.findTaskAcrossSessions(taskId) || task;
    this.upsertTaskInSessions({
      ...latest,
      cloudBuildInfo: result,
    });
    this.appendLog(
      result.status === 'failed' ? 'warning' : 'success',
      result.message,
      'GitHubAgent',
      taskId,
    );
    emitOfficeToast({
      kind: result.status === 'failed' ? 'err' : 'ok',
      title:
        result.status === 'failed'
          ? 'Build Online GitHub Actions gặp lỗi'
          : `Đã kích hoạt Build Online (${result.releaseTag})`,
      subtitle: result.message,
    });
    return result;
  }

  public async refreshCloudBuildStatusForTask(
    taskId: string,
  ): Promise<CloudBuildRunInfo | null> {
    const task = this.findTaskAcrossSessions(taskId);
    if (!task || !task.cloudBuildInfo) return null;

    const updated = await fetchGitHubCloudBuildStatus({
      github: this.state.config.github,
      currentInfo: task.cloudBuildInfo,
    });
    this.upsertTaskInSessions({
      ...task,
      cloudBuildInfo: updated,
    });
    return updated;
  }

  public getAgentConfig(agentId: AgentId) {
    return AGENTS_BY_ID[agentId];
  }

  public resetAgentStatusesToIdle(agentState?: AgentState): void {
    void agentState;
    this.setState({ agentStatuses: createDefaultAgentStatuses() });
  }

  // ---------------------------------------------------------------------------
  // LIVE 3D LOCAL SESSION (SSE STREAM, CLI HOOKS, DEMO MODE & ISOMETRIC RESET)
  // ---------------------------------------------------------------------------

  private resolveBridgeOrigin(): string {
    try {
      return new URL(this.state.config.voice.bridgeUrl).origin;
    } catch {
      return 'http://127.0.0.1:5050';
    }
  }

  private applyIncomingLiveAgentUpdate(
    agentId: AgentId,
    status: AgentState,
    task: string,
    logEntry?: LiveActivityLogItem,
    simulating?: boolean,
  ): void {
    const cur = this.state.agentStatuses[agentId];
    if (!cur) return;

    const validStates: AgentState[] = [
      'idle',
      'thinking',
      'working',
      'handoff',
      'done',
      'speaking',
      'error',
    ];
    const nextState: AgentState = validStates.includes(status) ? status : 'working';

    const nextStatuses = {
      ...this.state.agentStatuses,
      [agentId]: {
        ...cur,
        state: nextState,
        activeTaskId: nextState === 'idle' ? null : `live-${agentId}`,
        activeTaskTitle: nextState === 'idle' ? null : task,
        currentActivity: nextState === 'idle' ? '' : task,
        activityStartedAt: nextState === 'idle' ? null : Date.now(),
        lastOutputPreview: task || cur.lastOutputPreview,
      },
    };

    const nextLogs = logEntry
      ? [
          logEntry,
          ...this.state.liveSession.activityLogs.filter((l) => l.id !== logEntry.id),
        ].slice(0, 50)
      : this.state.liveSession.activityLogs;

    this.setState({
      agentStatuses: nextStatuses,
      liveSession: {
        ...this.state.liveSession,
        simulating:
          typeof simulating === 'boolean'
            ? simulating
            : this.state.liveSession.simulating,
        activityLogs: nextLogs,
        lastEventAt: Date.now(),
      },
    });
  }

  public connectLiveSessionStream(): void {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return;
    }
    this.disconnectLiveSessionStream(false);
    const origin = this.resolveBridgeOrigin();
    this.setState({
      liveSession: {
        ...this.state.liveSession,
        bridgeOrigin: origin,
      },
    });

    try {
      const es = new EventSource(`${origin}/api/live-session/stream`);
      this.liveEventSource = es;

      es.addEventListener('snapshot', (ev) => {
        try {
          const snap = JSON.parse((ev as MessageEvent).data) as {
            simulating?: boolean;
            agents?: Array<{
              id: AgentId;
              status: AgentState;
              task: string;
            }>;
            logs?: LiveActivityLogItem[];
          };

          const nextStatuses = { ...this.state.agentStatuses };
          if (Array.isArray(snap.agents)) {
            for (const item of snap.agents) {
              const cur = nextStatuses[item.id];
              if (!cur) continue;
              // Do not clobber an active local 9-agent pipeline run.
              if (cur.activeTaskId && !cur.activeTaskId.startsWith('live-')) {
                continue;
              }
              if (item.status !== 'idle' || cur.activeTaskId?.startsWith('live-')) {
                nextStatuses[item.id] = {
                  ...cur,
                  state: item.status,
                  activeTaskId: item.status === 'idle' ? null : `live-${item.id}`,
                  activeTaskTitle: item.status === 'idle' ? null : item.task,
                  currentActivity: item.status === 'idle' ? '' : item.task,
                  activityStartedAt: item.status === 'idle' ? null : Date.now(),
                };
              }
            }
          }

          this.setState({
            agentStatuses: nextStatuses,
            liveSession: {
              ...this.state.liveSession,
              connected: true,
              simulating: Boolean(snap.simulating),
              activityLogs: Array.isArray(snap.logs)
                ? snap.logs.slice(0, 50)
                : this.state.liveSession.activityLogs,
              lastEventAt: Date.now(),
            },
          });
        } catch {
          // ignore malformed SSE snapshot
        }
      });

      es.addEventListener('agent_update', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            agent?: { id: AgentId; status: AgentState; task: string };
            logEntry?: LiveActivityLogItem;
            simulating?: boolean;
          };
          if (!payload.agent) return;
          this.applyIncomingLiveAgentUpdate(
            payload.agent.id,
            payload.agent.status,
            payload.agent.task,
            payload.logEntry,
            payload.simulating,
          );
        } catch {
          // ignore malformed event
        }
      });

      es.addEventListener('simulate_state', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            simulating?: boolean;
          };
          this.setState({
            liveSession: {
              ...this.state.liveSession,
              simulating: Boolean(payload.simulating),
            },
          });
        } catch {
          // ignore
        }
      });

      es.onerror = () => {
        if (this.liveEventSource === es) {
          es.close();
          this.liveEventSource = null;
        }
        this.setState({
          liveSession: {
            ...this.state.liveSession,
            connected: false,
          },
        });
        if (!this.liveReconnectTimer) {
          this.liveReconnectTimer = setTimeout(() => {
            this.liveReconnectTimer = null;
            this.connectLiveSessionStream();
          }, 5000);
        }
      };
    } catch {
      this.setState({
        liveSession: {
          ...this.state.liveSession,
          connected: false,
        },
      });
    }
  }

  public disconnectLiveSessionStream(stopDemo = true): void {
    if (this.liveEventSource) {
      this.liveEventSource.close();
      this.liveEventSource = null;
    }
    if (this.liveReconnectTimer) {
      clearTimeout(this.liveReconnectTimer);
      this.liveReconnectTimer = null;
    }
    if (stopDemo && this.localDemoTimer) {
      clearTimeout(this.localDemoTimer);
      this.localDemoTimer = null;
    }
  }

  private scheduleLocalDemoTick(): void {
    if (this.localDemoTimer) {
      clearTimeout(this.localDemoTimer);
      this.localDemoTimer = null;
    }
    if (!this.state.liveSession.simulating || this.state.liveSession.connected) {
      return;
    }

    const demoTasks: Record<AgentId, string[]> = {
      IdeaAgent: [
        'Đang phân tích luồng nghiệp vụ & User Story...',
        'Chốt đặc tả tính năng cho Android & Web',
      ],
      EditorAgent: [
        'Chuẩn hóa Acceptance Criteria & Edge Cases...',
        'Đang rà soát yêu cầu giao diện mới',
      ],
      CoderAgent: [
        'Đang tối ưu REST API & State Store...',
        'Build module lõi & kiểm tra TypeScript',
      ],
      UiAgent: [
        'Tinh chỉnh glassmorphism & Responsive HUD 3D...',
        'Kiểm tra tỷ lệ khung hình Mobile/Desktop',
      ],
      IntegratorAgent: [
        'Kết nối Webhook Local CLI với không gian 3D...',
        'Đồng bộ dữ liệu 9 phòng ban thời gian thực',
      ],
      AntigravityAgent: [
        'Đang điều phối Antigravity CLI sinh mã nguồn...',
        'Xác minh workspace exports sạch sẽ',
      ],
      QaAgent: [
        'Đang chạy bộ test Vitest & ApkStart Emulator...',
        'Cảnh báo giả lập: kiểm tra lại timeout API',
      ],
      ReviewAgent: [
        'Hội Đồng Tổng Duyệt đang chấm điểm hồ sơ...',
        'Kiểm tra Clean Architecture trước phát hành',
      ],
      GitHubAgent: [
        'Đang đóng gói APK / EXE / Web Release...',
        'Chuẩn bị đồng bộ commit & release notes',
      ],
    };
    const pool: AgentState[] = ['working', 'working', 'thinking', 'done', 'idle', 'error'];
    const delayMs = 2000 + Math.floor(Math.random() * 1900);

    this.localDemoTimer = setTimeout(() => {
      if (!this.state.liveSession.simulating) return;
      const agentId =
        AGENT_PIPELINE_ORDER[
          Math.floor(Math.random() * AGENT_PIPELINE_ORDER.length)
        ];
      const status = pool[Math.floor(Math.random() * pool.length)];
      const cfg = AGENTS_BY_ID[agentId];
      const choices = demoTasks[agentId];
      const task =
        status === 'error'
          ? `Cảnh báo sự cố tại ${cfg.shortName} — đang tự kiểm tra`
          : status === 'idle'
            ? 'Hoàn tất phiên ngắn — tạm nghỉ tại bàn'
            : choices[Math.floor(Math.random() * choices.length)];

      const now = Date.now();
      this.applyIncomingLiveAgentUpdate(agentId, status, task, {
        id: `demo-local-${now}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now,
        agentId,
        alias: AGENT_CLI_ALIAS[agentId],
        agentName: cfg.nameVi,
        status,
        task,
        source: 'local-demo',
      });
      this.scheduleLocalDemoTick();
    }, delayMs);
  }

  public async toggleLiveDemoMode(): Promise<void> {
    const nextSim = !this.state.liveSession.simulating;
    const origin = this.resolveBridgeOrigin();

    if (this.state.liveSession.connected) {
      try {
        const resp = await fetch(`${origin}/api/simulate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: nextSim }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { simulating?: boolean };
          const resolvedSim = Boolean(data.simulating);
          this.setState({
            liveSession: {
              ...this.state.liveSession,
              simulating: resolvedSim,
            },
          });
          emitOfficeToast({
            kind: 'info',
            title: resolvedSim ? 'Đã BẬT Demo Mode (Bridge)' : 'Đã TẮT Demo Mode',
            subtitle: resolvedSim
              ? '9 AI Agents đang giả lập sự kiện real-time mỗi 2–4 giây'
              : 'Đã dừng luồng giả lập tự động',
          });
          return;
        }
      } catch {
        // fallback to local demo loop below
      }
    }

    this.setState({
      liveSession: {
        ...this.state.liveSession,
        simulating: nextSim,
      },
    });
    if (nextSim) {
      this.scheduleLocalDemoTick();
    } else if (this.localDemoTimer) {
      clearTimeout(this.localDemoTimer);
      this.localDemoTimer = null;
    }
    emitOfficeToast({
      kind: 'info',
      title: nextSim ? 'Đã BẬT Demo Mode (Cục bộ)' : 'Đã TẮT Demo Mode',
      subtitle: nextSim
        ? 'Mô phỏng ngẫu nhiên trạng thái 9 AI Agents mỗi 2–4 giây'
        : 'Đã dừng mô phỏng',
    });
  }

  public async sendLiveHookEvent(
    agentId: AgentId,
    status: AgentState,
    task: string,
  ): Promise<void> {
    const origin = this.resolveBridgeOrigin();
    const cfg = AGENTS_BY_ID[agentId];
    if (this.state.liveSession.connected) {
      try {
        const resp = await fetch(`${origin}/hook/agent-event`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agentId: AGENT_CLI_ALIAS[agentId] || agentId,
            status,
            task,
            source: 'hud-quick-hook',
          }),
        });
        if (resp.ok) return;
      } catch {
        // fallback locally
      }
    }

    const now = Date.now();
    this.applyIncomingLiveAgentUpdate(agentId, status, task, {
      id: `local-hook-${now}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: now,
      agentId,
      alias: AGENT_CLI_ALIAS[agentId],
      agentName: cfg.nameVi,
      status,
      task,
      source: 'local-hook',
    });
  }

  public resetCameraToIsometric(): void {
    if (this.state.config.ui.buildingViewMode === 'building') {
      this.updateUiConfig({ buildingViewMode: 'cutaway' });
    }
    this.setCameraPreset('isometric');
  }

  public mount(): void {
    this.runner.revive();
    this.voiceQueue.revive();
    this.connectLiveSessionStream();
  }

  public dispose(): void {
    this.disconnectLiveSessionStream(true);
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (this.windowPersistTimer) {
      clearTimeout(this.windowPersistTimer);
      this.windowPersistTimer = null;
    }
    for (const ctrl of this.agyManualControllers.values()) {
      ctrl.abort();
    }
    this.agyManualControllers.clear();
    for (const ctrl of this.runtimeTestControllers.values()) {
      ctrl.abort();
    }
    this.runtimeTestControllers.clear();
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
