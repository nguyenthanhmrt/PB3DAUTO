import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  Bot,
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileJson,
  FileText,
  FlaskConical,
  FolderOutput,
  Globe,
  HardDrive,
  History,
  Layers,
  MessageSquarePlus,
  Monitor,
  Music,
  Package,
  Pause,
  Play,
  Printer,
  Radio,
  RefreshCw,
  Rocket,
  RotateCcw,
  Scale,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import { getSkillsForAgent } from '../agents/companySkills';
import {
  AGENTS_BY_ID,
  AGENTS_LIST,
  CAMERA_PRESETS,
  SAMPLE_TASK_PROMPTS,
} from '../agents/departmentConfig';
import { resolveAgentModel, testAgentApiModel } from '../services/llmProvider';
import { departmentStore } from '../store/departmentStore';
import {
  AGENT_PIPELINE_ORDER,
  AfterSalesState,
  AgentApiTestResult,
  AgentId,
  AgentRuntimeStatus,
  AgentState,
  AgyQuotaOverview,
  BridgeHealthInfo,
  CameraPresetId,
  CompanySkillItem,
  ConsultationRecord,
  DepartmentProviderConfig,
  DepartmentSession,
  HandoffPacket,
  HudWindowId,
  HudWindowState,
  LiveSessionState,
  ManagerRuntimeStatus,
  NowSpeakingState,
  PipelineTask,
  ReviewCouncilRecord,
  RuntimeTestMode,
  TargetPlatform,
  TestEnvironmentInfo,
  VisualWorkflowSimState,
} from '../types/agent';
import { HUD_WINDOW_META, HUD_WINDOW_ORDER } from '../utils/windowLayout';
import { buildStepInputSnapshot } from '../utils/stepIoHelper';
import {
  buildTestArtifactUrl,
  copyAntigravityPrompt,
  downloadAntigravityHandoffFile,
  openAntigravityExportFolder,
} from '../utils/antigravityExporter';
import {
  exportTaskAsJson,
  exportTaskAsMarkdown,
  printTaskReport,
} from '../utils/reportExporter';
import {
  computeTaskProgressMetrics,
  formatDurationVi,
  formatEtaClockVi,
} from '../utils/taskProgressMetrics';
import { DepartmentRoomCard } from './DepartmentRoomCard';
import {
  ExecutiveApprovalSection,
  FloatingApprovalQaGateCard,
  QaDetailedErrorsSection,
} from './ApprovalQaGatePanel';
import { FloatingWindow } from './FloatingWindow';
import { LucianAppDock } from './lucian/LucianAppDock';
import { LucianDynamicIsland } from './lucian/LucianDynamicIsland';
import { LucianPipelineProgressCard } from './lucian/LucianPipelineProgressCard';
import { LucianSkyThemeSwitch } from './lucian/LucianSkyThemeSwitch';
import { LucianSplitDispatchButton } from './lucian/LucianSplitDispatchButton';
import { LucianStackingToasts } from './lucian/LucianStackingToasts';
import { emitOfficeToast } from '../utils/officeToastBus';
import { TaskAgentsMonitorPanel } from './TaskAgentsMonitorPanel';
import { UiCustomizerPopover } from './UiCustomizerPopover';
import { WorkflowFlowBar } from './WorkflowFlowBar';
import { YouTubeMiniPlayer } from './YouTubeMiniPlayer';
import { ReviewCouncilPanel } from './ReviewCouncilPanel';
import { AfterSalesWarrantyPanel } from './AfterSalesWarrantyPanel';
import { LiveSessionPanel } from './LiveSessionPanel';
import { ConsultationIntakePanel } from './ConsultationIntakePanel';

interface DepartmentHUDProps {
  config: DepartmentProviderConfig;
  activeSession: DepartmentSession;
  agentStatuses: Record<AgentId, AgentRuntimeStatus>;
  managerStatus: ManagerRuntimeStatus;
  handoffPackets: HandoffPacket[];
  visualSim: VisualWorkflowSimState;
  hudWindows: Record<HudWindowId, HudWindowState>;
  reviewCouncils: Record<string, ReviewCouncilRecord>;
  afterSales: AfterSalesState;
  consultations: ConsultationRecord[];
  liveSession: LiveSessionState;
  selectedAgentId: AgentId | null;
  activeRoomCardAgentId: AgentId | null;
  roomLights: Record<AgentId, boolean>;
  isSatelliteDiving?: boolean;
  selectedTaskId: string | null;
  cameraPreset: CameraPresetId;
  nowSpeaking: NowSpeakingState;
  bridgeHealth: BridgeHealthInfo | null;
  agyQuota: AgyQuotaOverview | null;
  testEnv: TestEnvironmentInfo | null;
  companySkills: CompanySkillItem[];
  onOpenSettings: () => void;
  onOpenHistory: () => void;
}

const STATE_BADGE: Record<AgentState, { text: string; cls: string }> = {
  idle: { text: 'Sẵn sàng', cls: 'bg-slate-800/50 text-slate-200 border-slate-400/25' },
  thinking: { text: 'Phân tích', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40' },
  working: { text: 'Đang xử lý', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/50' },
  handoff: { text: 'Bàn giao', cls: 'bg-purple-500/20 text-purple-200 border-purple-400/50' },
  done: { text: 'Hoàn tất', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50' },
  speaking: { text: 'Đang nói', cls: 'bg-cyan-500/25 text-cyan-100 border-cyan-400/60' },
  error: { text: 'Sự cố', cls: 'bg-rose-500/25 text-rose-100 border-rose-400/60' },
};

const TASK_STATUS_VI: Record<PipelineTask['status'], { label: string; cls: string }> = {
  queued: { label: 'Chờ hàng đợi', cls: 'text-amber-200 bg-amber-500/20 border-amber-400/35' },
  running: { label: 'Đang chạy', cls: 'text-sky-200 bg-sky-500/20 border-sky-400/40' },
  awaiting_qa_decision: {
    label: 'QA Báo Lỗi',
    cls: 'text-rose-100 bg-rose-500/25 border-rose-400/55',
  },
  awaiting_approval: {
    label: 'Chờ Tổng Duyệt',
    cls: 'text-amber-100 bg-amber-500/25 border-amber-400/55',
  },
  completed: { label: 'Hoàn thành', cls: 'text-emerald-200 bg-emerald-500/20 border-emerald-400/40' },
  failed: { label: 'Lỗi', cls: 'text-rose-200 bg-rose-500/20 border-rose-400/40' },
  cancelled: { label: 'Đã hủy', cls: 'text-slate-300 bg-slate-700/30 border-slate-500/30' },
};

export const DepartmentHUD: React.FC<DepartmentHUDProps> = ({
  config,
  activeSession,
  agentStatuses,
  managerStatus,
  handoffPackets,
  visualSim,
  hudWindows,
  reviewCouncils,
  afterSales,
  consultations,
  liveSession,
  selectedAgentId,
  activeRoomCardAgentId,
  roomLights,
  isSatelliteDiving = false,
  selectedTaskId,
  cameraPreset,
  nowSpeaking,
  bridgeHealth,
  agyQuota,
  testEnv,
  companySkills,
  onOpenSettings,
  onOpenHistory,
}) => {
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [dismissedGateKey, setDismissedGateKey] = useState<string | null>(null);
  const [inspectorInputExpanded, setInspectorInputExpanded] = useState(false);
  const [titleInput, setTitleInput] = useState(SAMPLE_TASK_PROMPTS[0].title);
  const [promptInput, setPromptInput] = useState(SAMPLE_TASK_PROMPTS[0].prompt);
  const [platformInput, setPlatformInput] = useState<TargetPlatform>('both');
  const [dispatchCollapsed, setDispatchCollapsed] = useState(false);
  const [youtubePlaying, setYoutubePlaying] = useState<{
    playing: boolean;
    title: string;
  }>({ playing: false, title: '' });
  const handleYoutubePlayingChange = useCallback(
    (playing: boolean, title: string) => {
      setYoutubePlaying({ playing, title });
    },
    [],
  );
  const [hudAgentTests, setHudAgentTests] = useState<
    Partial<Record<AgentId, AgentApiTestResult>>
  >({});
  const [hudTestingAgentId, setHudTestingAgentId] = useState<AgentId | null>(null);
  const [copiedPromptTaskId, setCopiedPromptTaskId] = useState<string | null>(null);
  const [exportingTaskId, setExportingTaskId] = useState<string | null>(null);
  const [packagingTaskId, setPackagingTaskId] = useState<string | null>(null);
  const [creatingAvd, setCreatingAvd] = useState(false);
  const [runningApkStart, setRunningApkStart] = useState(false);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);
  const [refreshingTestEnv, setRefreshingTestEnv] = useState(false);
  const [releaseDirInput, setReleaseDirInput] = useState(
    () => config.antigravity.releaseOutputDir,
  );
  const [openFolderNote, setOpenFolderNote] = useState<{
    taskId: string;
    text: string;
  } | null>(null);
  const [logFilter, setLogFilter] = useState<'all' | 'success' | 'warn_err' | 'task'>('all');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const hasActiveProgress =
    visualSim.active ||
    activeSession.tasks.some(
      (t) =>
        t.status === 'running' ||
        t.status === 'queued' ||
        t.status === 'awaiting_qa_decision' ||
        t.status === 'awaiting_approval',
    );

  useEffect(() => {
    if (!hasActiveProgress) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timer);
  }, [hasActiveProgress]);

  const handleCopyAntigravity = async (task: PipelineTask) => {
    const ok = await copyAntigravityPrompt(task, activeSession.name);
    if (ok) {
      setCopiedPromptTaskId(task.id);
      setTimeout(() => {
        setCopiedPromptTaskId((cur) => (cur === task.id ? null : cur));
      }, 2200);
    }
  };

  const handleExportToAntigravity = async (task: PipelineTask) => {
    setExportingTaskId(task.id);
    setOpenFolderNote(null);
    try {
      await departmentStore.exportTaskToAntigravity(task.id);
    } finally {
      setExportingTaskId((cur) => (cur === task.id ? null : cur));
    }
  };

  const handlePackageRelease = async (task: PipelineTask) => {
    setPackagingTaskId(task.id);
    try {
      await departmentStore.packageTaskRelease(task.id, releaseDirInput);
    } finally {
      setPackagingTaskId((cur) => (cur === task.id ? null : cur));
    }
  };

  const handleOpenProjectDir = async (
    taskId: string,
    projectDir: string,
    mode: 'explorer' | 'antigravity',
  ) => {
    const res = await openAntigravityExportFolder(projectDir, config, mode);
    setOpenFolderNote({ taskId, text: res.message });
  };

  const handleQuickTestAgentApi = async (agentId: AgentId) => {
    const ag = AGENTS_BY_ID[agentId];
    if (!ag) return;
    setHudTestingAgentId(agentId);
    try {
      const res = await testAgentApiModel({
        agent: ag,
        provider: config.activeProvider,
        config,
      });
      setHudAgentTests((prev) => ({ ...prev, [agentId]: res }));
    } finally {
      setHudTestingAgentId((cur) => (cur === agentId ? null : cur));
    }
  };

  const ui = config.ui;
  const visibleWindowCount = HUD_WINDOW_ORDER.filter(
    (winId) => hudWindows[winId]?.visible,
  ).length;
  const anyWindowVisible = visibleWindowCount > 0 || activeRoomCardAgentId !== null;
  const compact = ui.compactMode;

  const selectedTask = useMemo(() => {
    if (selectedTaskId) {
      const found = activeSession.tasks.find((t) => t.id === selectedTaskId);
      if (found) return found;
    }
    return activeSession.tasks[0] || null;
  }, [activeSession.tasks, selectedTaskId]);

  const activeAgentId: AgentId = selectedAgentId || 'IdeaAgent';
  const activeAgentCfg = AGENTS_BY_ID[activeAgentId];
  const activeAgentStatus = agentStatuses[activeAgentId];

  const runningCount = activeSession.tasks.filter((t) => t.status === 'running').length;
  const queuedCount = activeSession.tasks.filter((t) => t.status === 'queued').length;
  const waitingApprovalCount = activeSession.tasks.filter(
    (t) => t.status === 'awaiting_approval',
  ).length;
  const waitingGateCount = activeSession.tasks.filter(
    (t) =>
      t.status === 'awaiting_qa_decision' || t.status === 'awaiting_approval',
  ).length;
  const openMaintenanceTicketCount = afterSales.tickets.filter(
    (t) => t.status === 'open' || t.status === 'in_progress',
  ).length;
  const activeConsultationCount = consultations.filter(
    (c) => c.stage !== 'handed_off',
  ).length;
  const activeAgentsCount = AGENT_PIPELINE_ORDER.filter(
    (id) => (agentStatuses[id]?.state || 'idle') !== 'idle',
  ).length;
  const activeSkillCount = useMemo(
    () =>
      config.skills.enabled
        ? companySkills.filter(
            (s) => !config.skills.disabledSkillIds.includes(s.id),
          ).length
        : 0,
    [companySkills, config.skills.enabled, config.skills.disabledSkillIds],
  );

  // Peak-End toast notifications khi tác vụ vừa hoàn thành hoặc cần duyệt QA
  const prevTaskStatusRef = useRef<Record<string, PipelineTask['status']>>({});
  const taskStatusInitRef = useRef(false);
  useEffect(() => {
    if (!taskStatusInitRef.current) {
      taskStatusInitRef.current = true;
      const initial: Record<string, PipelineTask['status']> = {};
      for (const t of activeSession.tasks) {
        initial[t.id] = t.status;
      }
      prevTaskStatusRef.current = initial;
      return;
    }

    const nextMap: Record<string, PipelineTask['status']> = {};
    for (const t of activeSession.tasks) {
      nextMap[t.id] = t.status;
      const prev = prevTaskStatusRef.current[t.id];
      if (prev && prev !== t.status) {
        if (t.status === 'completed') {
          emitOfficeToast({
            kind: 'ok',
            title: `Hoàn tất: ${t.title}`,
            subtitle:
              t.qualityScore !== null
                ? `Điểm QA ${t.qualityScore}/100 · Sẵn sàng xuất & kiểm thử`
                : '9/9 bước đã hoàn thành',
            actionLabel: 'Mở Báo Cáo',
            onAction: () => {
              departmentStore.selectTask(t.id);
              departmentStore.openHudWindow('inspector');
            },
          });
        } else if (t.status === 'awaiting_qa_decision') {
          emitOfficeToast({
            kind: 'err',
            title: `QA phát hiện lỗi: ${t.title}`,
            subtitle: 'Chọn tự sửa ở B6 hoặc đẩy qua B8 Tổng Duyệt',
            actionLabel: 'Xem Lỗi QA',
            onAction: () => {
              departmentStore.selectTask(t.id);
              departmentStore.openHudWindow('inspector');
            },
          });
        } else if (t.status === 'awaiting_approval') {
          emitOfficeToast({
            kind: 'info',
            title: `Chờ Tổng Duyệt B8: ${t.title}`,
            subtitle: 'Duyệt lên GitHub B9 hoặc gửi yêu cầu chỉnh sửa B6',
            actionLabel: 'Hội Đồng Duyệt',
            onAction: () => {
              departmentStore.selectTask(t.id);
              departmentStore.openHudWindow('reviewCouncil');
            },
          });
        }
      }
    }
    prevTaskStatusRef.current = nextMap;
  }, [activeSession.tasks]);

  const providerLabel =
    config.activeProvider === 'gemini'
      ? `Gemini (${config.gemini.defaultModel})`
      : config.activeProvider === 'ollama'
        ? `Ollama (${config.ollama.defaultModel})`
        : 'Mô phỏng (Simulation)';

  const bridgeBadge = useMemo(() => {
    if (!config.voice.enabled || config.voice.muted) {
      return { text: 'Âm thanh tắt', cls: 'text-slate-300 glass-pill' };
    }
    if (
      bridgeHealth?.bridgeReachable &&
      bridgeHealth.upstreamReachable &&
      bridgeHealth.upstreamStatus === 'ok'
    ) {
      return {
        text: 'CIT Voice Sẵn sàng',
        cls: 'text-emerald-200 border-emerald-400/40 bg-emerald-500/15 backdrop-blur-md',
      };
    }
    if (bridgeHealth?.bridgeReachable) {
      return {
        text: 'CIT Bridge Standby',
        cls: 'text-amber-200 border-amber-400/40 bg-amber-500/15 backdrop-blur-md',
      };
    }
    return {
      text: config.voice.useWebSpeechFallback ? 'Web Speech Dự phòng' : 'CIT Voice Offline',
      cls: 'text-slate-200 glass-pill',
    };
  }, [bridgeHealth, config.voice.enabled, config.voice.muted, config.voice.useWebSpeechFallback]);

  const handleDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    departmentStore.dispatchTask(titleInput, promptInput, platformInput);
  };

  const applySample = (tplId: string) => {
    const found = SAMPLE_TASK_PROMPTS.find((s) => s.id === tplId);
    if (!found) return;
    setTitleInput(found.title);
    setPromptInput(found.prompt);
    setPlatformInput(found.targetPlatform);
  };

  const togglePanelsVisibility = () => {
    setCustomizerOpen(false);
    departmentStore.toggleAllFloatingWindows();
  };

  const stepOutput = selectedTask?.steps[activeAgentId];

  return (
    <div
      className={`pointer-events-none ui-themed-surface hud-safe-inset fixed inset-0 z-10 flex flex-col justify-between overflow-x-hidden ${
        compact ? 'p-2 gap-1.5' : 'p-3 gap-2'
      }`}
    >
      {/* THANH TRẠNG THÁI TRÊN CÙNG + THANH CỬA SỔ + CAMERA PRESETS */}
      <div className="relative z-30 flex flex-col gap-1.5">
        <header
          className={`pointer-events-auto tactical-glass rounded-xl flex flex-wrap items-center justify-between gap-2 ${
            compact ? 'px-3 py-1.5' : 'px-3.5 py-2'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight text-slate-100">
                  Phòng Kỹ Thuật Phần Mềm 3D v4.0
                </h1>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-200 border border-cyan-400/35 font-medium">
                  {activeSession.name}
                </span>
              </div>
              <div className="text-[11px] text-slate-300/85 flex flex-wrap items-center gap-2">
                <span>{AGENT_PIPELINE_ORDER.length} AI Agents + 1 Quản Lý</span>
                <span>•</span>
                <span className="text-sky-300">
                  Đang chạy: {runningCount}/{config.maxConcurrency}
                </span>
                {queuedCount > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-amber-300">Chờ: {queuedCount}</span>
                  </>
                )}
                <span>•</span>
                <button
                  type="button"
                  onClick={() => departmentStore.setCameraPreset('manager')}
                  className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-medium transition max-w-[260px]"
                  title="Bấm để camera đi theo Quản Lý Dự Án AI"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
                  <span className="truncate">Quản Lý: {managerStatus.statusText}</span>
                </button>
              </div>
            </div>
          </div>

          {/* KHU VỰC GIỌNG NÓI & NÚT ĐIỀU KHIỂN */}
          <div className="flex flex-wrap items-center gap-1.5">
            {nowSpeaking.isSpeaking && (
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-cyan-500/15 backdrop-blur-md border border-cyan-400/40 max-w-[280px]">
                <div className="flex items-end gap-0.5 h-3.5 shrink-0">
                  <span className="w-0.5 h-3 bg-cyan-400 rounded-full voice-bar-1" />
                  <span className="w-0.5 h-3 bg-cyan-300 rounded-full voice-bar-2" />
                  <span className="w-0.5 h-3 bg-cyan-400 rounded-full voice-bar-3" />
                  <span className="w-0.5 h-3 bg-cyan-300 rounded-full voice-bar-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-cyan-200 truncate">
                    {nowSpeaking.agentNameVi} ({nowSpeaking.chunkIndex}/{nowSpeaking.totalChunks})
                  </div>
                  <div className="text-[10px] text-slate-200 truncate">
                    {nowSpeaking.currentChunkText}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => departmentStore.toggleMute()}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                config.voice.muted
                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-200 hover:bg-rose-500/30'
                  : 'glass-pill text-slate-100 hover:border-cyan-400/50'
              }`}
              title={config.voice.muted ? 'Bật giọng nói' : 'Tắt tiếng giọng nói'}
            >
              {config.voice.muted ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-300" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
              )}
              <span className="hidden sm:inline">
                {config.voice.muted ? 'Tắt tiếng' : 'Giọng nói'}
              </span>
            </button>

            {nowSpeaking.isSpeaking && (
              <button
                type="button"
                onClick={() => departmentStore.stopVoice()}
                className="px-2 py-1.5 rounded-lg text-xs font-medium bg-amber-500/20 border border-amber-400/40 text-amber-200 hover:bg-amber-500/30 flex items-center gap-1"
                title="Dừng đọc ngay"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Dừng</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSettings}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${bridgeBadge.cls} hover:brightness-110 transition hidden xl:flex items-center gap-1.5`}
              title="Cấu hình CIT Voice & AI Provider"
            >
              <Activity className="w-3 h-3" />
              <span>{bridgeBadge.text}</span>
            </button>

            {agyQuota && (
              <button
                type="button"
                onClick={onOpenSettings}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border flex items-center gap-1.5 transition ${
                  agyQuota.warningLevel === 'exhausted'
                    ? 'bg-rose-500/25 border-rose-400/70 text-rose-100 animate-pulse'
                    : agyQuota.warningLevel === 'low'
                      ? 'bg-amber-500/25 border-amber-400/65 text-amber-100 animate-pulse'
                      : 'glass-pill text-slate-100 hover:border-violet-400/60'
                }`}
                title={
                  agyQuota.warningMessage ||
                  `Hạn mức Antigravity: ${agyQuota.availableCount}/${agyQuota.totalCount} model khả dụng`
                }
              >
                {agyQuota.warningLevel === 'ok' ? (
                  <Zap className="w-3 h-3 text-violet-300" />
                ) : (
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                )}
                <span className="hidden lg:inline truncate max-w-[175px]">
                  {agyQuota.warningLevel === 'exhausted'
                    ? `Hết hạn mức Agy (0/${agyQuota.poolTotalCount || agyQuota.totalCount})`
                    : agyQuota.warningLevel === 'low'
                      ? `Sắp hết hạn mức (${agyQuota.poolAvailableCount}/${agyQuota.poolTotalCount})`
                      : `Agy: ${
                          agyQuota.activeModel ||
                          `${agyQuota.availableCount}/${agyQuota.totalCount} model`
                        }`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSettings}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium glass-pill text-slate-100 hover:border-sky-400/60 flex items-center gap-1.5 transition"
            >
              <Settings className="w-3.5 h-3.5 text-sky-300" />
              <span className="hidden md:inline">{providerLabel}</span>
            </button>

            <button
              type="button"
              onClick={onOpenHistory}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium glass-pill text-slate-100 hover:border-cyan-400/60 flex items-center gap-1.5 transition"
            >
              <History className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline">Lịch sử ({activeSession.tasks.length})</span>
            </button>

            <button
              type="button"
              onClick={() => departmentStore.triggerSatelliteZoomDive()}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                isSatelliteDiving || cameraPreset === 'satellite'
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                  : 'glass-pill text-slate-100 hover:border-cyan-400/60'
              }`}
              title="Hiệu ứng zoom từ quỹ đạo vệ tinh xuống toàn cảnh Tòa Nhà (V)"
            >
              <Globe
                className={`w-3.5 h-3.5 text-cyan-300 ${
                  isSatelliteDiving ? 'animate-spin' : ''
                }`}
              />
              <span className="hidden sm:inline">Zoom Vệ Tinh</span>
            </button>

            <button
              type="button"
              onClick={() => departmentStore.toggleBuildingViewMode()}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                ui.buildingViewMode === 'building'
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                  : 'glass-pill text-slate-100 hover:border-cyan-400/60'
              }`}
              title="Chuyển đổi góc nhìn Toàn Tòa Nhà bên ngoài / Cắt lớp 9 phòng (B)"
            >
              {ui.buildingViewMode === 'building' ? (
                <Layers className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <Building2 className="w-3.5 h-3.5 text-cyan-300" />
              )}
              <span className="hidden sm:inline">
                {ui.buildingViewMode === 'building' ? 'Cắt Lớp' : 'Tòa Nhà'}
              </span>
            </button>

            <LucianSkyThemeSwitch
              colorMode={ui.colorMode}
              scale={0.34}
              onToggle={() => departmentStore.toggleColorMode()}
            />

            <button
              type="button"
              onClick={() => departmentStore.toggleHudWindow('liveSession')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition ${
                liveSession.connected
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.28)]'
                  : 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 hover:border-emerald-300'
              }`}
              title="Mở bảng Live 3D Local Session (Agent Roster & Live CLI Hooks Terminal)"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  liveSession.connected
                    ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#10B981]'
                    : 'bg-emerald-300'
                }`}
              />
              <span className="hidden xl:inline">LIVE 3D LOCAL</span>
              <span className="xl:hidden">LIVE</span>
            </button>

            <button
              type="button"
              onClick={() => void departmentStore.toggleLiveDemoMode()}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                liveSession.simulating
                  ? 'bg-emerald-400 text-slate-950 border-emerald-300 font-bold shadow'
                  : 'glass-pill text-slate-100 hover:border-emerald-400/60'
              }`}
              title="Bật/tắt Demo Mode (tự động giả lập 9 AI Agents mỗi 2–4 giây)"
            >
              {liveSession.simulating ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 text-emerald-300" />
              )}
              <span className="hidden lg:inline">Demo Mode</span>
            </button>

            <button
              type="button"
              onClick={() => departmentStore.resetCameraToIsometric()}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                cameraPreset === 'isometric'
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                  : 'glass-pill text-slate-100 hover:border-emerald-400/60'
              }`}
              title="Đặt lại góc nhìn Isometric 3D vào văn phòng (Phím I)"
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-300" />
              <span className="hidden xl:inline">Reset Camera</span>
            </button>

            <button
              type="button"
              onClick={() => departmentStore.toggleHudWindow('consultation')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                hudWindows.consultation?.visible
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                  : 'glass-pill text-slate-100 hover:border-sky-400/60'
              }`}
              title="Mở quy trình Tư Vấn & Tiếp Nhận Sản Phẩm / Dịch Vụ từ đầu (Bước 0)"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-sky-300" />
              <span className="hidden lg:inline">Tư Vấn Tiếp Nhận</span>
              {activeConsultationCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-sky-400 text-slate-950 text-[10px] font-bold">
                  {activeConsultationCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => departmentStore.toggleHudWindow('reviewCouncil')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                hudWindows.reviewCouncil?.visible
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                  : 'glass-pill text-slate-100 hover:border-amber-400/60'
              }`}
              title="Mở cửa sổ Hội Đồng Tổng Duyệt (4 thành viên biểu quyết & xuất bản)"
            >
              <Scale className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden lg:inline">Hội Đồng Duyệt</span>
              {waitingApprovalCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold animate-pulse">
                  {waitingApprovalCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => departmentStore.toggleHudWindow('afterSales')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                hudWindows.afterSales?.visible
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                  : 'glass-pill text-slate-100 hover:border-emerald-400/60'
              }`}
              title="Mở cửa sổ Bảo Hành & Bảo Trì Sau Bán Hàng"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span className="hidden lg:inline">Bảo Hành &amp; Bảo Trì</span>
              {openMaintenanceTicketCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                  {openMaintenanceTicketCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                const portalsOpen = ui.showNotifications || ui.showDynamicIsland;
                if (portalsOpen) {
                  departmentStore.updateUiConfig({
                    showNotifications: false,
                    showDynamicIsland: false,
                  });
                } else {
                  setDismissedGateKey(null);
                  departmentStore.updateUiConfig({
                    showNotifications: true,
                    showDynamicIsland: true,
                  });
                }
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                ui.showNotifications || ui.showDynamicIsland
                  ? 'glass-pill text-slate-100 hover:border-amber-400/60'
                  : 'bg-rose-500/20 border-rose-400/60 text-rose-100'
              }`}
              title={
                ui.showNotifications || ui.showDynamicIsland
                  ? 'Đóng / tắt nhanh các cổng thông báo nổi'
                  : 'Mở lại các cổng thông báo nổi'
              }
            >
              {ui.showNotifications || ui.showDynamicIsland ? (
                <Bell className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <BellOff className="w-3.5 h-3.5 text-rose-300" />
              )}
              <span className="hidden xl:inline">
                {ui.showNotifications || ui.showDynamicIsland
                  ? 'Cổng TB'
                  : 'Đã tắt TB'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCustomizerOpen((o) => !o)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                customizerOpen
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                  : 'glass-pill text-slate-100 hover:border-cyan-400/60'
              }`}
              title="Cài đặt View: Đóng/mở Sơ đồ 9 bước, cửa sổ nổi, độ trong suốt & cổng thông báo"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline">Cài đặt View</span>
            </button>

            <button
              type="button"
              onClick={togglePanelsVisibility}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                anyWindowVisible
                  ? 'glass-pill text-slate-100 hover:border-rose-400/60'
                  : 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
              }`}
              title={
                anyWindowVisible
                  ? 'Tắt tất cả cửa sổ nổi để ngắm toàn cảnh 3D (Phím F)'
                  : 'Mở lại các cửa sổ nổi (Phím F)'
              }
            >
              {anyWindowVisible ? (
                <EyeOff className="w-3.5 h-3.5 text-rose-300" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-cyan-300" />
              )}
              <span>
                {anyWindowVisible
                  ? `Tắt cửa sổ nổi (${visibleWindowCount})`
                  : 'Hiện cửa sổ nổi'}
              </span>
            </button>
          </div>
        </header>

        {/* CẢNH BÁO HẠN MỨC ANTIGRAVITY KHI SẮP HẾT HOẶC ĐÃ HẾT */}
        {agyQuota &&
          (agyQuota.warningLevel === 'low' || agyQuota.warningLevel === 'exhausted') && (
            <div
              className={`pointer-events-auto rounded-xl px-3 py-1.5 border backdrop-blur-md flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                agyQuota.warningLevel === 'exhausted'
                  ? 'bg-rose-950/85 border-rose-400/65 text-rose-100'
                  : 'bg-amber-950/85 border-amber-400/65 text-amber-100'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="font-medium truncate">{agyQuota.warningMessage}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 font-semibold"
                >
                  Cài đặt Model
                </button>
                <button
                  type="button"
                  onClick={() => void departmentStore.resetAgyQuota()}
                  className="px-2 py-0.5 rounded-md bg-black/30 hover:bg-black/45 border border-white/20 font-semibold flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset hạn mức</span>
                </button>
              </div>
            </div>
          )}

        {/* THANH CAMERA PRESETS TIẾNG VIỆT */}
        {ui.showCameraBar && (
          <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto tactical-scroll pb-0.5">
            <div className="tactical-glass rounded-lg px-2 py-1 flex items-center gap-1.5 shrink-0 text-[11px] text-slate-300">
              <Camera className="w-3.5 h-3.5 text-cyan-300" />
              <span>Góc nhìn:</span>
            </div>
            {CAMERA_PRESETS.map((preset) => {
              const isActive = cameraPreset === preset.id;
              const agentStatus =
                preset.id !== 'topdown' &&
                preset.id !== 'building' &&
                preset.id !== 'satellite' &&
                preset.id !== 'overview' &&
                preset.id !== 'isometric' &&
                preset.id !== 'floor1' &&
                preset.id !== 'floor2' &&
                preset.id !== 'floor3' &&
                preset.id !== 'floor4' &&
                preset.id !== 'hub' &&
                preset.id !== 'manager'
                  ? agentStatuses[preset.id]
                  : null;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => departmentStore.setCameraPreset(preset.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border shrink-0 flex items-center gap-1.5 transition ${
                    isActive
                      ? 'bg-cyan-500/25 backdrop-blur-md border-cyan-400 text-cyan-100 shadow-md shadow-cyan-500/10'
                      : 'glass-pill text-slate-200 hover:border-white/40'
                  }`}
                >
                  {preset.color && (
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: preset.color }}
                    />
                  )}
                  <span>{preset.label}</span>
                  {agentStatus && agentStatus.queueCount > 0 && (
                    <span className="px-1 rounded bg-amber-500/85 text-slate-950 text-[9px] font-bold">
                      {agentStatus.queueCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* BẢNG TÙY CHỈNH GIAO DIỆN NỔI LIVE */}
      <UiCustomizerPopover
        open={customizerOpen}
        ui={ui}
        hudWindows={hudWindows}
        onClose={() => setCustomizerOpen(false)}
      />

      {/* VÙNG TRUNG TÂM: DYNAMIC ISLAND LUCIAN #459, CỔNG QA/DUYỆT & THẺ PHÒNG 3D */}
      <div className="relative flex-1 min-h-0 pointer-events-none overflow-hidden">
          {!activeRoomCardAgentId &&
            (() => {
              const gateTask =
                selectedTask &&
                (selectedTask.status === 'awaiting_qa_decision' ||
                  selectedTask.status === 'awaiting_approval')
                  ? selectedTask
                  : activeSession.tasks.find(
                      (t) =>
                        t.status === 'awaiting_qa_decision' ||
                        t.status === 'awaiting_approval',
                    ) || null;
              const gateKey = gateTask
                ? `${gateTask.id}-${gateTask.status}-${gateTask.qaFixAttempts || 0}-${gateTask.revisionCount || 0}`
                : null;
              const showGateCard = Boolean(
                gateTask && gateKey && dismissedGateKey !== gateKey,
              );
              if (!showGateCard || !gateTask) {
                if (!ui.showDynamicIsland) return null;
                return (
                  <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-0.5 z-[34] flex justify-center w-full px-2">
                    <LucianDynamicIsland
                      selectedTask={selectedTask}
                      config={config}
                      nowMs={nowMs}
                      nowSpeaking={nowSpeaking}
                      youtubePlaying={youtubePlaying.playing}
                      youtubeTrackTitle={youtubePlaying.title}
                      managerStatus={managerStatus}
                      activeSkillCount={activeSkillCount}
                      runningCount={runningCount}
                      queuedCount={queuedCount}
                      isSatelliteDiving={isSatelliteDiving}
                      cameraPreset={cameraPreset}
                      onTriggerSatelliteDive={() =>
                        departmentStore.triggerSatelliteZoomDive()
                      }
                      onInspectTask={() => departmentStore.openHudWindow('inspector')}
                      onFocusHub={() => departmentStore.setCameraPreset('hub')}
                      onFocusManager={() => departmentStore.setCameraPreset('manager')}
                      onToggleMute={() => departmentStore.toggleMute()}
                      onStopVoice={() => departmentStore.stopVoice()}
                      onOpenSkillsSettings={onOpenSettings}
                      onClose={() =>
                        departmentStore.updateUiConfig({ showDynamicIsland: false })
                      }
                    />
                  </div>
                );
              }
              return (
                <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-0.5 w-[min(94vw,540px)] z-[35] flex justify-center">
                  <FloatingApprovalQaGateCard
                    key={gateKey || gateTask.id}
                    task={gateTask}
                    onInspectStep={(agentId) => {
                      departmentStore.selectTask(gateTask.id);
                      departmentStore.selectAgent(agentId);
                      departmentStore.openHudWindow('inspector');
                    }}
                    onClose={() => setDismissedGateKey(gateKey)}
                  />
                </div>
              );
            })()}

          {activeRoomCardAgentId && (
            <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-0.5 w-[min(92vw,495px)] z-[35]">
              <DepartmentRoomCard
                agentId={activeRoomCardAgentId}
                agentStatus={agentStatuses[activeRoomCardAgentId]}
                config={config}
                selectedTask={selectedTask}
                lightOn={roomLights[activeRoomCardAgentId] !== false}
                onOpenInspector={(agentId) => {
                  departmentStore.selectAgent(agentId);
                  departmentStore.openHudWindow('inspector');
                }}
              />
            </div>
          )}
      </div>

      {/* LỚP CÁC CỬA SỔ NỔI TÙY CHỈNH KÍCH THƯỚC & ẨN HIỆN */}
      <div className="fixed inset-0 pointer-events-none z-20">
        {/* CỬA SỔ 1: ĐIỀU PHỐI & HÀNG ĐỢI */}
        <FloatingWindow
          windowState={hudWindows.dispatch}
          title={HUD_WINDOW_META.dispatch.label}
          subtitle={`(${activeSession.tasks.length})`}
          icon={<Sparkles className="w-3.5 h-3.5 text-cyan-300" />}
          onFocus={() => departmentStore.focusHudWindow('dispatch')}
          onMove={(x, y) => departmentStore.moveHudWindow('dispatch', x, y)}
          onResize={(w, h, x, y) =>
            departmentStore.resizeHudWindow('dispatch', w, h, x, y)
          }
          onApplySizePreset={(p) =>
            departmentStore.applyHudWindowSizePreset('dispatch', p)
          }
          onToggleMinimize={() =>
            departmentStore.toggleMinimizeHudWindow('dispatch')
          }
          onClose={() => departmentStore.closeHudWindow('dispatch')}
        >
          <div
            className={`flex-1 min-h-0 flex flex-col gap-2 overflow-hidden ${
              compact ? 'p-2' : 'p-2.5'
            }`}
          >
            <div
              className={`glass-subcard rounded-xl flex flex-col shrink-0 ${
                compact ? 'p-2 gap-1.5' : 'p-2.5 gap-2'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-100">
                  Giao Nhiệm Vụ Mới
                </span>
                <button
                  type="button"
                  onClick={() => setDispatchCollapsed((c) => !c)}
                  className="text-slate-300 hover:text-white p-0.5 flex items-center gap-0.5 text-[10px]"
                  title={dispatchCollapsed ? 'Mở form nhập liệu' : 'Thu gọn form'}
                >
                  {dispatchCollapsed ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {/* Bộ chọn số luồng song song 1-3 */}
              <div className="flex items-center justify-between bg-black/20 rounded-lg px-2 py-1">
                <span className="text-[10.5px] text-slate-200">Luồng song song:</span>
                <div className="flex items-center gap-1">
                  {([1, 2, 3] as const).map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => departmentStore.setConcurrency(slot)}
                      className={`w-6 h-5 rounded text-[11px] font-bold transition ${
                        config.maxConcurrency === slot
                          ? 'bg-cyan-400 text-slate-950 shadow'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>

              {!dispatchCollapsed && (
                <form onSubmit={handleDispatch} className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap gap-1">
                    {SAMPLE_TASK_PROMPTS.map((tpl, idx) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applySample(tpl.id)}
                        className="px-2 py-0.5 rounded glass-subcard hover:border-cyan-400/50 text-[10px] text-slate-200 transition"
                      >
                        Mẫu #{idx + 1}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder="Tên dự án / tác vụ phần mềm..."
                    className="w-full rounded-lg glass-input px-2.5 py-1 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400"
                  />

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                    {(
                      [
                        { id: 'windows', label: 'Win (.exe)' },
                        { id: 'android', label: 'Android (.apk)' },
                        { id: 'web', label: 'Web (.zip)' },
                        { id: 'both', label: 'Tất cả' },
                      ] as const
                    ).map((plat) => (
                      <button
                        key={plat.id}
                        type="button"
                        onClick={() => setPlatformInput(plat.id)}
                        className={`py-1 px-1 rounded-md text-[10px] font-medium border transition ${
                          platformInput === plat.id
                            ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                            : 'glass-subcard text-slate-300 hover:text-white'
                        }`}
                      >
                        {plat.label}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={compact ? 2 : 3}
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    placeholder="Mô tả yêu cầu kỹ thuật, tính năng, quyền thiết bị..."
                    className="w-full rounded-lg glass-input px-2.5 py-1 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 resize-none tactical-scroll"
                  />

                  <label
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg glass-subcard border border-violet-400/25 cursor-pointer text-[10.5px] text-slate-200 hover:border-violet-400/50 transition"
                    title="Khi bật, Bước 6 sẽ tự động xuất workspace và gọi agy.exe viết code thật trước khi Bước 7 QA kiểm thử"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={config.antigravity.autoInvokeAgy}
                        onChange={() => departmentStore.toggleAutoInvokeAgy()}
                        className="rounded border-slate-500 text-violet-400 cursor-pointer"
                      />
                      <span className="truncate font-medium">
                        Tự gọi Antigravity CLI ở B6
                      </span>
                    </span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded font-semibold shrink-0 ${
                        bridgeHealth?.agyCliAvailable
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {bridgeHealth?.agyCliAvailable ? 'agy sẵn sàng' : 'CLI standby'}
                    </span>
                  </label>

                  <div
                    className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg glass-subcard border border-amber-400/25 text-[10.5px] text-slate-200 hover:border-amber-400/50 transition"
                    title="Khi bật, hệ thống sẽ dừng ở Bước 8 Hội Đồng Tổng Duyệt để bạn nhập prompt chỉnh sửa (8→6) hoặc duyệt đẩy lên GitHub (8→9)"
                  >
                    <label className="flex items-center gap-1.5 min-w-0 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={config.antigravity.requireApprovalBeforeGithub}
                        onChange={() =>
                          departmentStore.toggleRequireApprovalBeforeGithub()
                        }
                        className="rounded border-slate-500 text-amber-400 cursor-pointer"
                      />
                      <span className="truncate font-medium">
                        Tổng duyệt B8 trước GitHub
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => departmentStore.toggleSimulateQaErrorOnce()}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border transition shrink-0 ${
                        config.antigravity.simulateQaErrorOnce
                          ? 'bg-rose-500/25 border-rose-400/60 text-rose-100'
                          : 'glass-subcard border-white/15 text-slate-300 hover:text-white'
                      }`}
                      title="Bật để mô phỏng QA phát hiện lỗi chi tiết ở lần chạy đầu (test luồng B7→B6 & B7→B8)"
                    >
                      {config.antigravity.simulateQaErrorOnce
                        ? 'Test Lỗi QA: BẬT'
                        : 'Test Lỗi QA'}
                    </button>
                  </div>

                  <div
                    className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg glass-subcard border border-emerald-400/25 text-[10.5px] text-slate-200 hover:border-emerald-400/50 transition"
                    title="Khi bật, hệ thống sẽ tự mở Antigravity IDE hoặc thư mục dự án ngay khi chạy xong cả 9 bước"
                  >
                    <label className="flex items-center gap-1.5 min-w-0 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={config.antigravity.autoOpenOnComplete}
                        onChange={() => departmentStore.toggleAutoOpenOnComplete()}
                        className="rounded border-slate-500 text-emerald-400 cursor-pointer"
                      />
                      <span className="truncate font-medium">
                        Tự mở khi hoàn thành
                      </span>
                    </label>
                    <select
                      value={config.antigravity.autoOpenMode}
                      disabled={!config.antigravity.autoOpenOnComplete}
                      onChange={(e) => {
                        const v = e.target.value;
                        departmentStore.setAutoOpenMode(
                          v === 'explorer' || v === 'both' ? v : 'antigravity',
                        );
                      }}
                      aria-label="Chế độ tự động mở khi hoàn thành"
                      className="rounded glass-input px-1.5 py-0.5 text-[10px] font-semibold text-slate-100 cursor-pointer disabled:opacity-45 shrink-0"
                    >
                      <option value="antigravity" className="bg-slate-900 text-slate-100">
                        Antigravity
                      </option>
                      <option value="explorer" className="bg-slate-900 text-slate-100">
                        Thư mục
                      </option>
                      <option value="both" className="bg-slate-900 text-slate-100">
                        Cả 2
                      </option>
                    </select>
                  </div>

                  <LucianSplitDispatchButton
                    onDispatchSingle={() =>
                      departmentStore.dispatchTask(
                        titleInput,
                        promptInput,
                        platformInput,
                      )
                    }
                    onDispatchBatch={() => departmentStore.dispatchDemoBatch()}
                    onTriggerSim={() => void departmentStore.startVisualWorkflowSim()}
                  />
                </form>
              )}
            </div>

            {/* Danh sách tiến trình & hàng đợi */}
            <div className="glass-subcard rounded-xl flex-1 min-h-0 flex flex-col gap-1.5 p-2">
              <div className="flex items-center justify-between shrink-0">
                <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-slate-100">
                  Hàng Đợi &amp; Tiến Độ ({activeSession.tasks.length})
                </h3>
                <button
                  type="button"
                  onClick={() => departmentStore.openHudWindow('taskMonitor')}
                  className="text-[10px] font-semibold text-cyan-300 hover:underline"
                >
                  Chi tiết AI →
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll space-y-1.5 pr-1">
                {selectedTask && (
                  <LucianPipelineProgressCard
                    task={selectedTask}
                    config={config}
                    agentStatuses={agentStatuses}
                    nowMs={nowMs}
                    queuePosition={
                      selectedTask.status === 'queued'
                        ? Math.max(
                            0,
                            activeSession.tasks
                              .filter((t) => t.status === 'queued')
                              .findIndex((t) => t.id === selectedTask.id),
                          )
                        : 0
                    }
                    onInspectReport={() => departmentStore.openHudWindow('inspector')}
                    onDeleteTask={() => setConfirmDeleteTaskId(selectedTask.id)}
                  />
                )}
                {activeSession.tasks.length === 0 ? (
                  <div className="text-[11px] text-slate-300 text-center py-5 border border-dashed border-white/15 rounded-lg">
                    Chưa có tác vụ nào. Hãy bấm{' '}
                    <span className="text-cyan-300 font-semibold">Giao Nhiệm Vụ</span> hoặc{' '}
                    <span className="text-amber-300 font-semibold">3 Song Song</span>.
                  </div>
                ) : (
                  activeSession.tasks.map((task) => {
                    const queuePosition =
                      task.status === 'queued'
                        ? Math.max(
                            0,
                            activeSession.tasks
                              .filter((t) => t.status === 'queued')
                              .findIndex((t) => t.id === task.id),
                          )
                        : 0;
                    const metrics = computeTaskProgressMetrics(
                      task,
                      config,
                      nowMs,
                      { agentStatuses, queuePosition },
                    );
                    const badge = TASK_STATUS_VI[task.status];
                    const isSelected = selectedTask?.id === task.id;

                    return (
                      <div
                        key={task.id}
                        onClick={() => departmentStore.selectTask(task.id)}
                        className={`p-2 rounded-lg border cursor-pointer transition ${
                          isSelected
                            ? 'bg-cyan-500/15 border-cyan-400/60'
                            : 'glass-subcard hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-slate-100 truncate">
                              {task.title}
                            </div>
                            <div className="text-[9.5px] text-slate-300/85 mt-0.5 flex items-center gap-1 flex-wrap">
                              <span>
                                {metrics.completedSteps}/{metrics.totalSteps} bước
                              </span>
                              <span>•</span>
                              <span className="font-bold font-mono tabular-nums text-cyan-200">
                                {metrics.progressPct}%
                              </span>
                              {task.qualityScore !== null && (
                                <>
                                  <span>•</span>
                                  <span className="text-emerald-300 font-semibold">
                                    QA {task.qualityScore}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium border ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                            {(task.status === 'running' ||
                              task.status === 'queued' ||
                              task.status === 'awaiting_qa_decision' ||
                              task.status === 'awaiting_approval') && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  departmentStore.cancelTask(task.id);
                                }}
                                className="text-slate-300 hover:text-rose-400 p-0.5"
                                title="Hủy tác vụ"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {(task.status === 'cancelled' ||
                              task.status === 'failed') && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  departmentStore.resumeTask(task.id);
                                }}
                                className="px-1.5 py-0.5 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-[9.5px] font-bold flex items-center gap-0.5 transition"
                                title="Chạy tiếp từ bước chưa hoàn thành"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>Tiếp tục</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteTaskId((prev) =>
                                  prev === task.id ? null : task.id,
                                );
                              }}
                              className="text-slate-400 hover:text-rose-400 p-0.5 transition"
                              title={
                                task.status === 'running' || task.status === 'queued'
                                  ? 'Dừng và xóa dự án đang chạy'
                                  : 'Xóa dự án'
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {confirmDeleteTaskId === task.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mt-1.5 p-1.5 rounded-md bg-rose-950/60 border border-rose-400/50 text-[9.5px] space-y-1.5"
                          >
                            <div className="font-semibold text-rose-100">
                              {task.status === 'running' ||
                              task.status === 'queued' ||
                              task.status === 'awaiting_qa_decision' ||
                              task.status === 'awaiting_approval'
                                ? 'Dừng & xóa dự án này?'
                                : 'Xóa dự án này?'}
                            </div>
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  void departmentStore.deleteTask(task.id, {
                                    deleteDiskFiles: false,
                                  });
                                  setConfirmDeleteTaskId(null);
                                }}
                                className="px-1.5 py-0.5 rounded bg-rose-500/80 hover:bg-rose-500 text-white font-semibold"
                              >
                                Xóa khỏi hàng đợi
                              </button>
                              {task.antigravityExportInfo?.projectDir && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void departmentStore.deleteTask(task.id, {
                                      deleteDiskFiles: true,
                                    });
                                    setConfirmDeleteTaskId(null);
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-rose-700/80 hover:bg-rose-700 text-white font-semibold"
                                >
                                  Xóa cả thư mục
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTaskId(null)}
                                className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 font-semibold"
                              >
                                Hủy
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="mt-1.5 w-full h-1 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              task.status === 'completed'
                                ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                                : task.status === 'awaiting_qa_decision'
                                  ? 'bg-gradient-to-r from-rose-400 to-amber-400'
                                  : task.status === 'awaiting_approval'
                                    ? 'bg-gradient-to-r from-amber-400 to-emerald-400'
                                    : task.status === 'failed'
                                      ? 'bg-gradient-to-r from-rose-400 to-amber-400'
                                      : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                            }`}
                            style={{ width: `${metrics.progressPct}%` }}
                          />
                        </div>

                        {(task.status === 'awaiting_qa_decision' ||
                          task.status === 'awaiting_approval') && (
                          <div className="mt-1.5 flex items-center justify-between gap-1 text-[9.5px] px-1.5 py-1 rounded bg-amber-500/15 border border-amber-400/40 text-amber-100">
                            <span className="truncate font-semibold">
                              {task.status === 'awaiting_qa_decision'
                                ? 'QA Báo Lỗi (B7→B6 / B7→B8)'
                                : 'Chờ Tổng Duyệt B8'}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                departmentStore.selectTask(task.id);
                                departmentStore.selectAgent(
                                  task.status === 'awaiting_qa_decision'
                                    ? 'QaAgent'
                                    : 'ReviewAgent',
                                );
                                departmentStore.openHudWindow('inspector');
                              }}
                              className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-bold shrink-0"
                            >
                              Mở
                            </button>
                          </div>
                        )}

                        <div className="mt-1 flex items-center justify-between gap-1 text-[9.5px]">
                          <span className="text-sky-200 truncate">
                            {metrics.stageLabel}
                          </span>
                          <span className="font-mono tabular-nums text-slate-200 shrink-0">
                            {task.status === 'running' && metrics.etaMs !== null
                              ? `${formatDurationVi(metrics.elapsedMs)} · ~${formatDurationVi(metrics.etaMs)}`
                              : task.status === 'completed'
                                ? `${formatDurationVi(metrics.elapsedMs)}`
                                : metrics.elapsedMs > 0
                                  ? `${formatDurationVi(metrics.elapsedMs)}`
                                  : '--'}
                          </span>
                        </div>
                        {task.status === 'running' && metrics.estimatedFinishAt && (
                          <div className="mt-0.5 text-[9px] text-emerald-300/90 font-mono tabular-nums flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5 shrink-0" />
                            <span>~{formatEtaClockVi(metrics.estimatedFinishAt)}</span>
                          </div>
                        )}
                        {(task.status === 'cancelled' || task.status === 'failed') &&
                          task.errorMessage && (
                            <div className="mt-1 text-[9px] text-amber-200/90 bg-amber-500/10 border border-amber-400/25 rounded px-1.5 py-0.5 line-clamp-2">
                              {task.errorMessage}
                            </div>
                          )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </FloatingWindow>

        {/* CỬA SỔ 2: CHI TIẾT TỪNG NHIỆM VỤ & TỪNG AI AGENT ĐANG LÀM GÌ */}
        <FloatingWindow
          windowState={hudWindows.taskMonitor}
          title={HUD_WINDOW_META.taskMonitor.label}
          subtitle={runningCount > 0 ? `(${runningCount} đang chạy)` : undefined}
          icon={<Bot className="w-3.5 h-3.5 text-sky-300" />}
          onFocus={() => departmentStore.focusHudWindow('taskMonitor')}
          onMove={(x, y) => departmentStore.moveHudWindow('taskMonitor', x, y)}
          onResize={(w, h, x, y) =>
            departmentStore.resizeHudWindow('taskMonitor', w, h, x, y)
          }
          onApplySizePreset={(p) =>
            departmentStore.applyHudWindowSizePreset('taskMonitor', p)
          }
          onToggleMinimize={() =>
            departmentStore.toggleMinimizeHudWindow('taskMonitor')
          }
          onClose={() => departmentStore.closeHudWindow('taskMonitor')}
        >
          <TaskAgentsMonitorPanel
            tasks={activeSession.tasks}
            selectedTaskId={selectedTask?.id ?? null}
            agentStatuses={agentStatuses}
            managerStatus={managerStatus}
            handoffPackets={handoffPackets}
            logs={activeSession.logs}
            config={config}
            nowMs={nowMs}
            onInspectAgentStep={(taskId, agentId) => {
              departmentStore.selectTask(taskId);
              departmentStore.selectAgent(agentId);
              departmentStore.openHudWindow('inspector');
            }}
            onFocusAgent3D={(agentId) => {
              departmentStore.setCameraPreset(agentId);
            }}
          />
        </FloatingWindow>

        {/* CỬA SỔ 3: INSPECTOR BÁO CÁO 9 BƯỚC & CỔNG QA/TỔNG DUYỆT */}
        <FloatingWindow
          windowState={hudWindows.inspector}
          title={HUD_WINDOW_META.inspector.label}
          icon={<ClipboardList className="w-3.5 h-3.5 text-amber-300" />}
          headerActions={
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => departmentStore.openHudWindow('logs')}
                className="px-1.5 py-0.5 rounded glass-subcard hover:border-emerald-400/60 text-[9.5px] font-semibold text-emerald-200 flex items-center gap-1"
                title="Mở cửa sổ Nhật ký trực tiếp"
              >
                <Terminal className="w-2.5 h-2.5" />
                <span className="hidden sm:inline">Nhật ký</span>
              </button>
              {selectedTask && (
                <>
                  <button
                    type="button"
                    onClick={() => exportTaskAsMarkdown(selectedTask, activeSession.name)}
                    className="p-1 rounded glass-subcard hover:border-cyan-400 text-slate-200 hover:text-cyan-200"
                    title="Xuất báo cáo Markdown (.md)"
                  >
                    <FileText className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => exportTaskAsJson(selectedTask, activeSession.name, config)}
                    className="p-1 rounded glass-subcard hover:border-emerald-400 text-slate-200 hover:text-emerald-200"
                    title="Xuất JSON an toàn (đã lọc secret)"
                  >
                    <FileJson className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => printTaskReport(selectedTask, activeSession.name)}
                    className="p-1 rounded glass-subcard hover:border-amber-400 text-slate-200 hover:text-amber-200"
                    title="In / Xuất PDF"
                  >
                    <Printer className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          }
          onFocus={() => departmentStore.focusHudWindow('inspector')}
          onMove={(x, y) => departmentStore.moveHudWindow('inspector', x, y)}
          onResize={(w, h, x, y) =>
            departmentStore.resizeHudWindow('inspector', w, h, x, y)
          }
          onApplySizePreset={(p) =>
            departmentStore.applyHudWindowSizePreset('inspector', p)
          }
          onToggleMinimize={() =>
            departmentStore.toggleMinimizeHudWindow('inspector')
          }
          onClose={() => departmentStore.closeHudWindow('inspector')}
        >
          <div className="flex-1 min-h-0 flex flex-col gap-2 p-2.5 overflow-hidden">
                  {/* Thẻ Agent đang chọn */}
                  <div className="p-2.5 rounded-lg glass-subcard flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{
                            backgroundColor: activeAgentCfg.color,
                            boxShadow: `0 0 10px ${activeAgentCfg.color}`,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-100 truncate">
                            {activeAgentCfg.stepNumber}. {activeAgentCfg.nameVi}
                          </div>
                          <div className="text-[10px] text-slate-300/80 truncate">
                            {activeAgentCfg.roleSubtitle}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${
                          STATE_BADGE[
                            activeAgentStatus.isSpeaking ? 'speaking' : activeAgentStatus.state
                          ].cls
                        }`}
                      >
                        {
                          STATE_BADGE[
                            activeAgentStatus.isSpeaking ? 'speaking' : activeAgentStatus.state
                          ].text
                        }
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-slate-300 pt-1 border-t border-white/10">
                      <span>
                        Hàng đợi:{' '}
                        <strong className="text-amber-300">
                          Chờ: {activeAgentStatus.queueCount}
                        </strong>{' '}
                        · Xong:{' '}
                        <strong className="text-emerald-300">
                          {activeAgentStatus.tasksCompletedCount}
                        </strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickTestAgentApi(activeAgentCfg.id)}
                          disabled={hudTestingAgentId === activeAgentCfg.id}
                          className="text-sky-300 hover:text-sky-200 disabled:opacity-60 font-semibold flex items-center gap-1"
                          title="Kiểm tra nhanh kết nối API của Agent này"
                        >
                          {hudTestingAgentId === activeAgentCfg.id ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <Zap className="w-3 h-3" />
                          )}
                          <span>Test API</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => departmentStore.testAgentVoice(activeAgentCfg.id)}
                          className="text-cyan-300 hover:text-cyan-200 font-semibold flex items-center gap-1"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>Nghe thử</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10px] pt-1 border-t border-white/10">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-slate-400 shrink-0">Model:</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-cyan-200 font-mono truncate">
                          {config.activeProvider} · {resolveAgentModel(config, activeAgentCfg.id)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="text-amber-300 hover:text-amber-200 font-semibold shrink-0"
                      >
                        Đổi Model
                      </button>
                    </div>

                    {(() => {
                      const agentSkills = getSkillsForAgent(
                        activeAgentCfg.id,
                        companySkills,
                        config.skills,
                      );
                      return (
                        <div className="flex items-center justify-between gap-2 text-[9.5px] pt-1 border-t border-white/10">
                          <div className="flex items-center gap-1 min-w-0 flex-wrap">
                            <span className="text-slate-400 shrink-0">Skills:</span>
                            {!config.skills.enabled ? (
                              <span className="text-slate-400 italic">Đang tắt</span>
                            ) : agentSkills.length === 0 ? (
                              <span className="text-slate-400">0 skill</span>
                            ) : (
                              <>
                                {agentSkills.slice(0, 3).map((sk) => (
                                  <span
                                    key={sk.id}
                                    title={sk.description}
                                    className="px-1.5 py-0.5 rounded bg-violet-500/20 border border-violet-400/35 text-violet-200 font-mono truncate max-w-[115px]"
                                  >
                                    {sk.id}
                                  </span>
                                ))}
                                {agentSkills.length > 3 && (
                                  <span className="px-1 py-0.5 rounded bg-white/10 text-cyan-200 font-mono shrink-0">
                                    +{agentSkills.length - 3}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={onOpenSettings}
                            className="text-violet-300 hover:text-violet-200 font-semibold shrink-0"
                          >
                            Quản lý
                          </button>
                        </div>
                      );
                    })()}

                    {hudAgentTests[activeAgentCfg.id] && (
                      <div
                        className={`px-2 py-1 rounded border text-[10px] leading-snug ${
                          hudAgentTests[activeAgentCfg.id]!.ok
                            ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                            : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                        }`}
                      >
                        <div className="font-semibold">
                          {hudAgentTests[activeAgentCfg.id]!.message}
                        </div>
                        {hudAgentTests[activeAgentCfg.id]!.preview && (
                          <div className="opacity-85 italic truncate">
                            “{hudAgentTests[activeAgentCfg.id]!.preview}”
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Bộ chọn 9 bước của tác vụ đang xem */}
                  <div className="grid grid-cols-9 gap-1">
                    {AGENTS_LIST.map((ag) => {
                      const st = selectedTask?.steps[ag.id]?.status;
                      const isActiveStep = activeAgentId === ag.id;
                      const isWaitingGateHere =
                        (selectedTask?.status === 'awaiting_qa_decision' &&
                          ag.id === 'QaAgent') ||
                        (selectedTask?.status === 'awaiting_approval' &&
                          ag.id === 'ReviewAgent');
                      return (
                        <button
                          key={ag.id}
                          type="button"
                          onClick={() => departmentStore.selectAgent(ag.id)}
                          className={`py-1 px-0.5 rounded text-[10px] font-bold border transition ${
                            isWaitingGateHere
                              ? 'border-amber-400 bg-amber-500/30 text-amber-100 animate-pulse'
                              : isActiveStep
                                ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100'
                                : st === 'completed'
                                  ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                                  : st === 'running'
                                    ? 'border-sky-400/50 bg-sky-500/25 text-sky-100 animate-pulse'
                                    : st === 'failed'
                                      ? 'border-rose-400/40 bg-rose-500/20 text-rose-200'
                                      : 'glass-subcard text-slate-300 hover:text-white'
                          }`}
                          title={`${ag.stepNumber}. ${ag.nameVi}`}
                        >
                          B{ag.stepNumber}
                        </button>
                      );
                    })}
                  </div>

                  {/* Nội dung báo cáo chi tiết: Đầu vào (Yêu cầu) › Kết quả sau khi phân tích */}
                  <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll rounded-lg glass-subcard p-3 text-xs">
                    {!selectedTask ? (
                      <div className="text-slate-300 text-center py-8">
                        Chọn hoặc tạo một tác vụ ở cột bên trái để xem báo cáo chi tiết{' '}
                        {AGENT_PIPELINE_ORDER.length} bước.
                      </div>
                    ) : (() => {
                      const stepIo = buildStepInputSnapshot(
                        selectedTask,
                        activeAgentId,
                        selectedTask.steps,
                      );
                      const displayInputSummary =
                        stepOutput?.inputSummary || stepIo.inputSummary;
                      const displayInputDetail =
                        stepOutput?.inputDetail || stepIo.inputDetail;

                      return (
                        <div className="space-y-2.5">
                          {/* Khối Đầu vào (Yêu cầu) của Agent đang xem */}
                          <div className="p-2.5 rounded-lg bg-slate-900/45 border border-cyan-400/35 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <span className="font-bold text-cyan-200 uppercase tracking-wide">
                                Đầu vào (Yêu cầu) · {stepIo.inputSourceLabel}
                              </span>
                              <button
                                type="button"
                                onClick={() => setInspectorInputExpanded((v) => !v)}
                                className="text-cyan-300 hover:underline font-semibold shrink-0"
                              >
                                {inspectorInputExpanded ? 'Thu gọn' : 'Xem chi tiết đầu vào'}
                              </button>
                            </div>
                            <div className="text-[11px] text-slate-100 leading-relaxed">
                              {displayInputSummary}
                            </div>
                            {inspectorInputExpanded && (
                              <pre className="whitespace-pre-wrap break-words font-sans text-[10.5px] text-slate-200 bg-black/30 p-2 rounded border border-white/10 max-h-48 overflow-y-auto tactical-scroll leading-relaxed">
                                {displayInputDetail}
                              </pre>
                            )}
                          </div>

                          {/* Dải phân tách chuyển sang Kết quả sau khi phân tích */}
                          <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[10.5px] font-bold text-emerald-200">
                            <ArrowRight className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            <span>
                              Kết quả sau khi phân tích — Bước {activeAgentCfg.stepNumber} ({activeAgentCfg.nameVi})
                            </span>
                          </div>

                          {!stepOutput ? (
                            <div className="text-slate-300 py-5 text-center space-y-1.5">
                              <div>
                                Bước{' '}
                                <strong className="text-white">
                                  {activeAgentCfg.stepNumber}. {activeAgentCfg.nameVi}
                                </strong>{' '}
                                của tác vụ{' '}
                                <strong className="text-cyan-300">{selectedTask.title}</strong>{' '}
                                chưa thực thi.
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span className="px-2 py-0.5 rounded bg-white/10 text-slate-100 font-mono">
                                    {stepOutput.providerUsed} / {stepOutput.modelUsed || 'sim'}
                                  </span>
                                  {stepOutput.usedFallback && (
                                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/35">
                                      Fallback Mô phỏng
                                    </span>
                                  )}
                                  {stepOutput.qualityScore !== undefined && (
                                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 font-bold">
                                      QA: {stepOutput.qualityScore}/100
                                    </span>
                                  )}
                                </div>
                                {stepOutput.content && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      departmentStore.speakTextForAgent(
                                        activeAgentCfg.id,
                                        config.voice.speakMode === 'full'
                                          ? stepOutput.content
                                          : stepOutput.summary,
                                        selectedTask.id,
                                      )
                                    }
                                    className="px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-100 text-[10px] font-semibold flex items-center gap-1"
                                  >
                                    <Volume2 className="w-3 h-3" />
                                    <span>Đọc báo cáo</span>
                                  </button>
                                )}
                              </div>

                              {stepOutput.summary && (
                                <div className="p-2 rounded bg-cyan-500/15 border border-cyan-400/30 text-[11px] text-cyan-100 leading-relaxed">
                                  <span className="font-semibold text-cyan-200">Tóm tắt: </span>
                                  {stepOutput.summary}
                                </div>
                              )}

                              {selectedTask.qaVerification && activeAgentId === 'QaAgent' && (
                                <QaDetailedErrorsSection
                                  key={`${selectedTask.id}-qa-${selectedTask.qaFixAttempts || 0}-${selectedTask.status}`}
                                  task={selectedTask}
                                />
                              )}

                              {activeAgentId === 'ReviewAgent' && (
                                <ExecutiveApprovalSection
                                  key={`${selectedTask.id}-rev-${selectedTask.revisionCount || 0}-${selectedTask.status}`}
                                  task={selectedTask}
                                />
                              )}

                              {selectedTask.githubPushInfo && activeAgentId === 'GitHubAgent' && (
                                <div
                                  className={`p-2 rounded border text-[11px] space-y-1 ${
                                    selectedTask.githubPushInfo.pushed ||
                                    selectedTask.githubPushInfo.localGitCommitted
                                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                                      : 'glass-subcard text-slate-200'
                                  }`}
                                >
                                  {selectedTask.githubPushInfo.localGitCommitted &&
                                    selectedTask.githubPushInfo.commitHash && (
                                      <div className="flex items-center gap-1.5 font-mono text-[10px] text-emerald-200 font-bold">
                                        <span>
                                          Commit {selectedTask.githubPushInfo.commitHash} ·{' '}
                                          {selectedTask.githubPushInfo.branch || 'main'}
                                        </span>
                                      </div>
                                    )}
                                  <div>{selectedTask.githubPushInfo.message}</div>
                                </div>
                              )}

                              <pre className="whitespace-pre-wrap break-words font-sans text-[11.5px] text-slate-100 leading-relaxed">
                                {stepOutput.content || stepOutput.error || 'Đang xử lý...'}
                              </pre>
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {selectedTask && (
                    <div className="space-y-2 pt-0.5">
                      {/* Tự động ra lệnh & bàn giao Antigravity IDE */}
                      <div className="p-2 rounded-lg glass-subcard border border-violet-400/35 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="font-bold text-violet-200 flex items-center gap-1">
                            <Rocket className="w-3.5 h-3.5 text-violet-300" />
                            <span>Antigravity Auto-Code (Bước 6)</span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              downloadAntigravityHandoffFile(selectedTask, activeSession.name)
                            }
                            className="text-[10px] text-violet-300 hover:underline flex items-center gap-0.5"
                            title="Tải xuống tệp ANTIGRAVITY_HANDOFF.md"
                          >
                            <Download className="w-3 h-3" />
                            <span>Tải HANDOFF.md</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          {selectedTask.antigravityExportInfo?.agyStatus === 'running' ? (
                            <button
                              type="button"
                              onClick={() =>
                                departmentStore.cancelAntigravityAutoCodeForTask(selectedTask.id)
                              }
                              className="col-span-3 sm:col-span-1 px-2 py-1.5 rounded-md bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/50 text-rose-100 text-[10px] font-bold flex items-center justify-center gap-1 transition"
                            >
                              <Square className="w-3 h-3 fill-current" />
                              <span>Dừng agy</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void departmentStore.runAntigravityAutoCodeForTask(selectedTask.id)
                              }
                              className="col-span-3 sm:col-span-1 px-2 py-1.5 rounded-md bg-gradient-to-r from-violet-500/90 to-cyan-500/90 hover:from-violet-400 hover:to-cyan-400 text-slate-950 text-[10px] font-bold flex items-center justify-center gap-1 transition"
                              title="Tự động xuất thư mục & ra lệnh agy.exe code thật"
                            >
                              <Terminal className="w-3 h-3" />
                              <span>Ra Lệnh agy</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleCopyAntigravity(selectedTask)}
                            className="px-2 py-1.5 rounded-md bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/45 text-violet-100 text-[10px] font-semibold flex items-center justify-center gap-1 transition"
                          >
                            {copiedPromptTaskId === selectedTask.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-300" />
                                <span>Đã copy!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy Prompt</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleExportToAntigravity(selectedTask)}
                            disabled={exportingTaskId === selectedTask.id}
                            className="px-2 py-1.5 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-60 border border-white/20 text-slate-100 text-[10px] font-semibold flex items-center justify-center gap-1 transition"
                          >
                            {exportingTaskId === selectedTask.id ? (
                              <>
                                <RefreshCw className="w-3 h-3 animate-spin" />
                                <span>Đang xuất...</span>
                              </>
                            ) : (
                              <>
                                <FolderOutput className="w-3 h-3" />
                                <span>Xuất Thư Mục</span>
                              </>
                            )}
                          </button>
                        </div>

                        {selectedTask.antigravityExportInfo && (
                          <div
                            className={`p-1.5 rounded border text-[10px] space-y-1 ${
                              selectedTask.antigravityExportInfo.agyStatus === 'failed' ||
                              selectedTask.antigravityExportInfo.agyStatus === 'unavailable' ||
                              !selectedTask.antigravityExportInfo.exported
                                ? 'bg-rose-950/40 border-rose-400/40 text-rose-200'
                                : 'bg-violet-950/40 border-violet-400/40 text-violet-100'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-medium break-all">
                                {selectedTask.antigravityExportInfo.message}
                              </span>
                              {selectedTask.antigravityExportInfo.agyStatus === 'running' && (
                                <RefreshCw className="w-3 h-3 animate-spin shrink-0 text-cyan-300" />
                              )}
                            </div>

                            {(selectedTask.antigravityExportInfo.agyActiveModel ||
                              (selectedTask.antigravityExportInfo.agyModelSwitches &&
                                selectedTask.antigravityExportInfo.agyModelSwitches.length > 0)) && (
                              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                {selectedTask.antigravityExportInfo.agyActiveModel && (
                                  <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-100 font-mono text-[9px]">
                                    Model thực thi: {selectedTask.antigravityExportInfo.agyActiveModel}
                                  </span>
                                )}
                                {(selectedTask.antigravityExportInfo.agyModelSwitches || []).map(
                                  (sw, idx) => (
                                    <span
                                      key={`sw-${idx}-${sw.timestamp}`}
                                      title={sw.reason}
                                      className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-amber-100 font-mono text-[9px]"
                                    >
                                      {sw.fromModel} → {sw.toModel}
                                    </span>
                                  ),
                                )}
                              </div>
                            )}

                            {selectedTask.antigravityExportInfo.agyFilesChanged &&
                              selectedTask.antigravityExportInfo.agyFilesChanged.length > 0 && (
                                <div className="text-[9.5px] text-emerald-300 font-mono truncate">
                                  Đã tạo/sửa ({selectedTask.antigravityExportInfo.agyFilesChanged.length}):{' '}
                                  {selectedTask.antigravityExportInfo.agyFilesChanged.join(', ')}
                                </div>
                              )}

                            {selectedTask.antigravityExportInfo.agyOutput && (
                              <pre className="max-h-16 overflow-y-auto tactical-scroll whitespace-pre-wrap break-words rounded bg-black/25 px-1.5 py-1 font-mono text-[9.5px] text-slate-200">
                                {selectedTask.antigravityExportInfo.agyOutput}
                              </pre>
                            )}

                            {selectedTask.antigravityExportInfo.exported &&
                              selectedTask.antigravityExportInfo.projectDir && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleOpenProjectDir(
                                        selectedTask.id,
                                        selectedTask.antigravityExportInfo!.projectDir!,
                                        'explorer',
                                      )
                                    }
                                    className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-100 font-semibold flex items-center gap-1"
                                  >
                                    <ExternalLink className="w-2.5 h-2.5" />
                                    <span>Mở Thư Mục</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleOpenProjectDir(
                                        selectedTask.id,
                                        selectedTask.antigravityExportInfo!.projectDir!,
                                        'antigravity',
                                      )
                                    }
                                    className="px-1.5 py-0.5 rounded bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/40 text-violet-100 font-semibold flex items-center gap-1"
                                  >
                                    <Rocket className="w-2.5 h-2.5" />
                                    <span>Mở Antigravity</span>
                                  </button>
                                </div>
                              )}
                            {openFolderNote?.taskId === selectedTask.id ? (
                              <div className="text-[9.5px] opacity-90">{openFolderNote.text}</div>
                            ) : (
                              selectedTask.antigravityExportInfo.autoOpenMessage && (
                                <div className="text-[9.5px] text-emerald-300 font-medium">
                                  ✓ {selectedTask.antigravityExportInfo.autoOpenMessage}
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>

                      {/* Đóng gói tệp thực thi & lưu về ổ đĩa (.exe / .apk / Web .zip) */}
                      <div className="p-2 rounded-lg glass-subcard border border-emerald-400/35 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="font-bold text-emerald-200 flex items-center gap-1">
                            <Package className="w-3.5 h-3.5 text-emerald-300" />
                            <span>Đóng Gói &amp; Lưu Về Ổ Đĩa</span>
                          </span>
                          <span className="text-[9.5px] font-mono text-cyan-200">
                            {selectedTask.targetPlatform === 'windows'
                              ? 'Win .exe + .zip'
                              : selectedTask.targetPlatform === 'android'
                                ? 'Android .apk + .zip'
                                : selectedTask.targetPlatform === 'web'
                                  ? 'Web dist + .zip'
                                  : '.exe · .apk · Web .zip'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={releaseDirInput}
                            onChange={(e) => {
                              setReleaseDirInput(e.target.value);
                              departmentStore.setReleaseOutputDir(e.target.value);
                            }}
                            placeholder="E:\New\PB3DAUTO\releases"
                            className="flex-1 min-w-0 rounded glass-input px-2 py-1 text-[10px] font-mono text-slate-100 focus:outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            onClick={() => void handlePackageRelease(selectedTask)}
                            disabled={packagingTaskId === selectedTask.id}
                            className="px-2.5 py-1 rounded-md bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 disabled:opacity-60 text-slate-950 text-[10px] font-bold flex items-center gap-1 shrink-0 transition"
                          >
                            {packagingTaskId === selectedTask.id ? (
                              <>
                                <RefreshCw className="w-3 h-3 animate-spin" />
                                <span>Đang đóng gói...</span>
                              </>
                            ) : (
                              <>
                                <HardDrive className="w-3 h-3" />
                                <span>Đóng gói &amp; Lưu</span>
                              </>
                            )}
                          </button>
                        </div>

                        {selectedTask.releasePackageInfo && (
                          <div
                            className={`p-1.5 rounded border text-[10px] space-y-1 ${
                              selectedTask.releasePackageInfo.ok
                                ? selectedTask.releasePackageInfo.buildMode === 'fallback-shell'
                                  ? 'bg-amber-950/35 border-amber-400/50 text-amber-100'
                                  : 'bg-emerald-950/35 border-emerald-400/40 text-emerald-100'
                                : 'bg-rose-950/35 border-rose-400/40 text-rose-100'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="font-medium break-words">
                                {selectedTask.releasePackageInfo.summary}
                              </span>
                              {selectedTask.releasePackageInfo.buildMode && (
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[9px] font-bold shrink-0 ${
                                    selectedTask.releasePackageInfo.buildMode === 'fallback-shell'
                                      ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                                      : selectedTask.releasePackageInfo.buildMode === 'static-html'
                                        ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
                                        : 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100'
                                  }`}
                                >
                                  {selectedTask.releasePackageInfo.buildMode === 'fallback-shell'
                                    ? 'Web Shell Dự Phòng (Chưa có bản build)'
                                    : selectedTask.releasePackageInfo.buildMode === 'static-html'
                                      ? 'Web Tĩnh'
                                      : 'Bản Build Thật'}
                                </span>
                              )}
                            </div>
                            {selectedTask.releasePackageInfo.warnings &&
                              selectedTask.releasePackageInfo.warnings.length > 0 && (
                                <div className="p-1.5 rounded bg-amber-500/15 border border-amber-400/40 text-[9.5px] text-amber-100 space-y-0.5">
                                  {selectedTask.releasePackageInfo.warnings.map((w, wIdx) => (
                                    <div key={wIdx}>⚠ {w}</div>
                                  ))}
                                </div>
                              )}
                            {selectedTask.releasePackageInfo.artifacts.length > 0 && (
                              <div className="space-y-0.5">
                                {selectedTask.releasePackageInfo.artifacts.map((art) => (
                                  <div
                                    key={art.filePath}
                                    className="flex items-center justify-between gap-2 text-[9.5px] font-mono bg-black/25 px-1.5 py-0.5 rounded"
                                  >
                                    <span className="truncate text-cyan-200">
                                      {art.verified ? '✓ ' : '• '}
                                      {art.fileName}
                                    </span>
                                    <span className="text-slate-300 shrink-0">
                                      {Math.max(1, Math.round(art.sizeBytes / 1024))} KB
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {selectedTask.releasePackageInfo.outputDir && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleOpenProjectDir(
                                    selectedTask.id,
                                    selectedTask.releasePackageInfo!.outputDir,
                                    'explorer',
                                  )
                                }
                                className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-100 font-semibold inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-2.5 h-2.5" />
                                <span>Mở Thư Mục Phát Hành</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Build App Online (GitHub Actions) & Lưu Bản Cài Đặt Trên GitHub Releases */}
                      <div className="p-2 rounded-lg glass-subcard border border-cyan-400/35 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                          <span className="font-bold text-cyan-200 flex items-center gap-1">
                            <Rocket className="w-3.5 h-3.5 text-cyan-300" />
                            <span>Build App Online (GitHub Actions) &amp; Releases</span>
                          </span>
                          <div className="flex items-center gap-1">
                            {selectedTask.cloudBuildInfo && (
                              <button
                                type="button"
                                onClick={() =>
                                  void departmentStore.refreshCloudBuildStatusForTask(
                                    selectedTask.id,
                                  )
                                }
                                className="px-2 py-0.5 rounded glass-subcard hover:border-cyan-400/50 text-[10px] text-cyan-200 flex items-center gap-1"
                                title="Kiểm tra trạng thái GitHub Actions & link tải .apk/.exe/.zip"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Cập nhật</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={
                                selectedTask.cloudBuildInfo?.status === 'dispatching'
                              }
                              onClick={() =>
                                void departmentStore.triggerCloudBuildForTask(
                                  selectedTask.id,
                                )
                              }
                              className="px-2 py-1 rounded bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 text-slate-950 font-bold text-[10px] flex items-center gap-1 disabled:opacity-50"
                            >
                              <Rocket className="w-3 h-3" />
                              <span>
                                {selectedTask.cloudBuildInfo?.status === 'dispatching'
                                  ? 'Đang kích hoạt...'
                                  : 'Build Online GitHub'}
                              </span>
                            </button>
                          </div>
                        </div>

                        {!config.github.token.trim() ||
                        !config.github.owner.trim() ||
                        !config.github.repo.trim() ? (
                          <div className="text-[10px] text-slate-300/85 flex items-center justify-between gap-2">
                            <span>
                              Cấu hình GitHub Token + Owner/Repo trong Cài đặt → GitHub để build .apk/.exe/.zip trên cloud và lưu lên GitHub Releases.
                            </span>
                            <button
                              type="button"
                              onClick={onOpenSettings}
                              className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold shrink-0"
                            >
                              Mở Cài đặt
                            </button>
                          </div>
                        ) : selectedTask.cloudBuildInfo ? (
                          <div
                            className={`p-1.5 rounded border text-[10px] space-y-1 ${
                              selectedTask.cloudBuildInfo.status === 'completed'
                                ? 'bg-emerald-950/35 border-emerald-400/45 text-emerald-100'
                                : selectedTask.cloudBuildInfo.status === 'failed'
                                  ? 'bg-rose-950/35 border-rose-400/45 text-rose-100'
                                  : 'bg-sky-950/35 border-sky-400/45 text-sky-100'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="font-semibold">
                                {selectedTask.cloudBuildInfo.message}
                              </span>
                              {selectedTask.cloudBuildInfo.releaseTag && (
                                <span className="px-1.5 py-0.5 rounded bg-black/30 font-mono text-[9.5px] text-cyan-200">
                                  {selectedTask.cloudBuildInfo.releaseTag}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {selectedTask.cloudBuildInfo.runUrl && (
                                <a
                                  href={selectedTask.cloudBuildInfo.runUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-cyan-200 font-semibold inline-flex items-center gap-1"
                                >
                                  <ExternalLink className="w-2.5 h-2.5" />
                                  <span>Xem GitHub Actions</span>
                                </a>
                              )}
                              {selectedTask.cloudBuildInfo.releaseUrl && (
                                <a
                                  href={selectedTask.cloudBuildInfo.releaseUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 font-semibold inline-flex items-center gap-1"
                                >
                                  <Package className="w-2.5 h-2.5" />
                                  <span>Mở GitHub Release</span>
                                </a>
                              )}
                            </div>

                            {selectedTask.cloudBuildInfo.assets.length > 0 && (
                              <div className="space-y-0.5 pt-1">
                                {selectedTask.cloudBuildInfo.assets.map((asset) => (
                                  <a
                                    key={asset.downloadUrl}
                                    href={asset.downloadUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center justify-between gap-2 text-[9.5px] font-mono bg-black/30 hover:bg-black/50 px-2 py-1 rounded text-cyan-200 transition"
                                  >
                                    <span className="flex items-center gap-1 truncate">
                                      <Download className="w-3 h-3 shrink-0" />
                                      <span className="truncate">{asset.name}</span>
                                    </span>
                                    <span className="text-slate-300 shrink-0">
                                      {Math.max(1, Math.round(asset.size / 1024))} KB
                                    </span>
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-300/85">
                            Sẵn sàng đẩy sang <strong>{config.github.owner}/{config.github.repo}</strong> và build online tạo file tải tại GitHub Releases.
                          </div>
                        )}
                      </div>

                      {/* Phòng Lab Kiểm Thử 3 Môi Trường: Trên Máy · APK · Ảo Hóa AVD */}
                      <div className="p-2 rounded-lg glass-subcard border border-sky-400/35 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="font-bold text-sky-200 flex items-center gap-1">
                            <FlaskConical className="w-3.5 h-3.5 text-sky-300" />
                            <span>Phòng Lab Kiểm Thử (Trên Máy · APK · Ảo Hóa)</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setRefreshingTestEnv(true);
                              void departmentStore.refreshTestEnvironment().finally(() => {
                                setRefreshingTestEnv(false);
                              });
                            }}
                            disabled={refreshingTestEnv}
                            className="text-[9.5px] text-sky-300 hover:text-sky-200 flex items-center gap-1"
                            title="Quét lại trình duyệt, Android SDK, AVD & ADB"
                          >
                            <RefreshCw className={`w-3 h-3 ${refreshingTestEnv ? 'animate-spin' : ''}`} />
                            <span>Quét</span>
                          </button>
                        </div>

                        {testEnv && (
                          <div className="flex flex-wrap items-center gap-1 text-[9px] font-mono">
                            <span
                              className={`px-1.5 py-0.5 rounded border ${
                                testEnv.browserAvailable
                                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                                  : 'bg-slate-800/50 border-white/15 text-slate-400'
                              }`}
                            >
                              Browser {testEnv.browserAvailable ? 'OK' : 'N/A'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded border ${
                                testEnv.androidSdkAvailable
                                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                                  : 'bg-slate-800/50 border-white/15 text-slate-400'
                              }`}
                            >
                              SDK {testEnv.androidSdkAvailable ? 'OK' : 'N/A'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded border ${
                                testEnv.avds.length > 0
                                  ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                                  : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                              }`}
                            >
                              AVD ({testEnv.avds.length})
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded border ${
                                testEnv.devices.some((d) => d.state === 'device')
                                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                                  : 'bg-slate-800/50 border-white/15 text-slate-300'
                              }`}
                            >
                              ADB ({testEnv.devices.filter((d) => d.state === 'device').length})
                            </span>
                            {testEnv.apkStart && (
                              <span
                                title={
                                  testEnv.apkStart.exePath ||
                                  testEnv.apkStart.settingsPath ||
                                  `ApkStart (${testEnv.apkStart.device})`
                                }
                                className={`px-1.5 py-0.5 rounded border ${
                                  testEnv.apkStart.adbConnected
                                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                                    : testEnv.apkStart.exeAvailable
                                      ? 'bg-cyan-500/15 border-cyan-400/45 text-cyan-200'
                                      : testEnv.apkStart.status === 'config-only'
                                        ? 'bg-amber-500/15 border-amber-400/45 text-amber-200'
                                        : 'bg-slate-800/50 border-white/15 text-slate-400'
                                }`}
                              >
                                ApkStart{' '}
                                {testEnv.apkStart.adbConnected
                                  ? 'ON'
                                  : testEnv.apkStart.exeAvailable
                                    ? 'OK'
                                    : testEnv.apkStart.status === 'config-only'
                                      ? 'CFG'
                                      : 'N/A'}
                              </span>
                            )}
                          </div>
                        )}

                        {selectedTask.runtimeTestReport?.status === 'running' ? (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 p-1.5 rounded bg-sky-950/40 border border-sky-400/40 text-[10px] text-sky-100">
                              <span className="flex items-center gap-1.5 min-w-0">
                                <RefreshCw className="w-3 h-3 animate-spin text-sky-300 shrink-0" />
                                <span className="truncate">
                                  {selectedTask.runtimeTestReport.liveStage || 'Đang chạy kiểm thử...'}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  departmentStore.cancelRuntimeTestsForTask(selectedTask.id)
                                }
                                className="px-2 py-0.5 rounded bg-rose-500/30 hover:bg-rose-500/45 border border-rose-400/50 text-rose-100 font-bold shrink-0"
                              >
                                Dừng Test
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="grid grid-cols-3 gap-1">
                              {(
                                [
                                  {
                                    mode: 'local' as RuntimeTestMode,
                                    label: 'Trên Máy',
                                    icon: <Monitor className="w-3 h-3" />,
                                  },
                                  {
                                    mode: 'apk' as RuntimeTestMode,
                                    label: 'APK',
                                    icon: <Package className="w-3 h-3" />,
                                  },
                                  {
                                    mode: 'emulator' as RuntimeTestMode,
                                    label: 'Ảo Hóa AVD',
                                    icon: <Smartphone className="w-3 h-3" />,
                                  },
                                ] as const
                              ).map((btn) => (
                                <button
                                  key={btn.mode}
                                  type="button"
                                  onClick={() =>
                                    void departmentStore.runRuntimeTestsForTask(selectedTask.id, [
                                      btn.mode,
                                    ])
                                  }
                                  className="px-1.5 py-1 rounded-md bg-white/10 hover:bg-sky-500/25 border border-white/15 hover:border-sky-400/50 text-slate-100 text-[9.5px] font-semibold flex items-center justify-center gap-1 transition"
                                >
                                  {btn.icon}
                                  <span>{btn.label}</span>
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void departmentStore.runRuntimeTestsForTask(selectedTask.id, [
                                    'local',
                                    'apk',
                                    'emulator',
                                  ])
                                }
                                className="flex-1 px-2 py-1.5 rounded-md bg-gradient-to-r from-sky-400 to-cyan-400 hover:from-sky-300 hover:to-cyan-300 text-slate-950 text-[10px] font-bold flex items-center justify-center gap-1.5 transition"
                              >
                                <FlaskConical className="w-3 h-3" />
                                <span>Chạy Full 3 Môi Trường</span>
                              </button>

                              {testEnv?.apkStart?.detected && (
                                <button
                                  type="button"
                                  disabled={runningApkStart}
                                  onClick={() => {
                                    setRunningApkStart(true);
                                    void departmentStore
                                      .manageApkStart('install-apk', selectedTask.id)
                                      .finally(() => setRunningApkStart(false));
                                  }}
                                  title={`Cài & chạy APK qua ApkStart (${testEnv.apkStart.device})`}
                                  className="px-2 py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-50 border border-emerald-400/50 text-emerald-100 text-[9.5px] font-bold shrink-0 transition flex items-center gap-1"
                                >
                                  <Rocket className="w-3 h-3" />
                                  <span>{runningApkStart ? 'Đang nạp...' : 'Chạy ApkStart'}</span>
                                </button>
                              )}

                              {testEnv && testEnv.avds.length === 0 && (
                                <button
                                  type="button"
                                  disabled={creatingAvd}
                                  onClick={() => {
                                    setCreatingAvd(true);
                                    void departmentStore
                                      .manageEmulator('create', undefined, 'medium_phone')
                                      .finally(() => setCreatingAvd(false));
                                  }}
                                  className="px-2 py-1.5 rounded-md bg-amber-500/25 hover:bg-amber-500/35 disabled:opacity-50 border border-amber-400/50 text-amber-100 text-[9.5px] font-bold shrink-0 transition"
                                >
                                  {creatingAvd ? 'Đang tạo...' : '+ Tạo AVD Ảo Hóa'}
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {selectedTask.runtimeTestReport &&
                          selectedTask.runtimeTestReport.status !== 'running' && (
                            <div
                              className={`p-1.5 rounded border text-[10px] space-y-1.5 ${
                                selectedTask.runtimeTestReport.passed
                                  ? 'bg-emerald-950/35 border-emerald-400/40 text-emerald-100'
                                  : 'bg-rose-950/35 border-rose-400/45 text-rose-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold">
                                  {selectedTask.runtimeTestReport.passed ? '✓ ĐẠT' : '✕ CHƯA ĐẠT'} ·{' '}
                                  {selectedTask.runtimeTestReport.score}/100
                                </span>
                                <span className="font-mono text-[9.5px] opacity-85">
                                  {Math.max(
                                    1,
                                    Math.round(selectedTask.runtimeTestReport.durationMs / 1000),
                                  )}
                                  s
                                </span>
                              </div>
                              <div className="text-[9.5px] leading-snug">
                                {selectedTask.runtimeTestReport.summary}
                              </div>

                              {selectedTask.runtimeTestReport.suites.map((suite) => (
                                <div
                                  key={suite.mode}
                                  className="p-1.5 rounded bg-black/25 border border-white/10 space-y-0.5"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[9.5px] font-bold">
                                    <span>{suite.label}</span>
                                    <span
                                      className={
                                        suite.passed ? 'text-emerald-300' : 'text-rose-300'
                                      }
                                    >
                                      {suite.passed ? 'PASS' : 'FAIL'}
                                    </span>
                                  </div>
                                  {suite.checks.map((chk) => (
                                    <div
                                      key={chk.id}
                                      className="flex items-start gap-1 text-[9px] leading-snug"
                                    >
                                      <span
                                        className={
                                          chk.passed
                                            ? chk.skipped
                                              ? 'text-slate-400'
                                              : 'text-emerald-300'
                                            : 'text-rose-300'
                                        }
                                      >
                                        {chk.passed ? (chk.skipped ? '•' : '✓') : '✕'}
                                      </span>
                                      <span className="opacity-90">
                                        <strong>{chk.label}:</strong> {chk.detail}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ))}

                              {selectedTask.runtimeTestReport.screenshots &&
                                selectedTask.runtimeTestReport.screenshots.length > 0 && (
                                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                                    {selectedTask.runtimeTestReport.screenshots.map((shot) => {
                                      const imgUrl = buildTestArtifactUrl(shot.filePath, config);
                                      return (
                                        <a
                                          key={shot.filePath}
                                          href={imgUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="block rounded border border-white/15 overflow-hidden bg-black/40 hover:border-cyan-400/60 transition"
                                          title={shot.label}
                                        >
                                          <img
                                            src={imgUrl}
                                            alt={shot.label}
                                            className="w-full h-20 object-cover"
                                          />
                                          <div className="px-1 py-0.5 text-[8.5px] truncate text-slate-200">
                                            {shot.label}
                                          </div>
                                        </a>
                                      );
                                    })}
                                  </div>
                                )}

                              {selectedTask.runtimeTestReport.reportDir && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleOpenProjectDir(
                                      selectedTask.id,
                                      selectedTask.runtimeTestReport!.reportDir,
                                      'explorer',
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-100 font-semibold inline-flex items-center gap-1"
                                >
                                  <ExternalLink className="w-2.5 h-2.5" />
                                  <span>Mở Thư Mục Báo Cáo</span>
                                </button>
                              )}
                            </div>
                          )}
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-300">
                        <span>Xuất báo cáo đầy đủ {AGENT_PIPELINE_ORDER.length} bước:</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => exportTaskAsMarkdown(selectedTask, activeSession.name)}
                            className="text-cyan-300 hover:underline flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" /> .md
                          </button>
                          <button
                            type="button"
                            onClick={() => exportTaskAsJson(selectedTask, activeSession.name, config)}
                            className="text-emerald-300 hover:underline flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" /> .json
                          </button>
                          <button
                            type="button"
                            onClick={() => printTaskReport(selectedTask, activeSession.name)}
                            className="text-amber-300 hover:underline flex items-center gap-1"
                          >
                            <Printer className="w-3 h-3" /> In PDF
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
          </div>
        </FloatingWindow>

        {/* CỬA SỔ 4: NHẬT KÝ HỆ THỐNG TRỰC TIẾP */}
        <FloatingWindow
          windowState={hudWindows.logs}
          title={HUD_WINDOW_META.logs.label}
          subtitle={`(${activeSession.logs.length})`}
          icon={<Terminal className="w-3.5 h-3.5 text-emerald-300" />}
          onFocus={() => departmentStore.focusHudWindow('logs')}
          onMove={(x, y) => departmentStore.moveHudWindow('logs', x, y)}
          onResize={(w, h, x, y) =>
            departmentStore.resizeHudWindow('logs', w, h, x, y)
          }
          onApplySizePreset={(p) =>
            departmentStore.applyHudWindowSizePreset('logs', p)
          }
          onToggleMinimize={() =>
            departmentStore.toggleMinimizeHudWindow('logs')
          }
          onClose={() => departmentStore.closeHudWindow('logs')}
        >
          <div className="flex-1 min-h-0 flex flex-col gap-2 p-2.5 overflow-hidden">
            {(() => {
              const logFocusTask =
                selectedTask?.status === 'running'
                  ? selectedTask
                  : activeSession.tasks.find((t) => t.status === 'running') ||
                    selectedTask ||
                    activeSession.tasks[0] ||
                    null;
              const focusMetrics = logFocusTask
                ? computeTaskProgressMetrics(logFocusTask, config, nowMs, {
                    agentStatuses,
                  })
                : null;

              return (
                <div className="p-2 rounded-lg glass-subcard border border-cyan-400/25 space-y-1.5 shrink-0">
                  {focusMetrics && logFocusTask ? (
                    <>
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="font-semibold text-slate-100 truncate">
                          {logFocusTask.title}
                        </span>
                        <span className="font-bold font-mono tabular-nums text-cyan-200 shrink-0">
                          {focusMetrics.progressPct}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                          style={{ width: `${focusMetrics.progressPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[9.5px] text-slate-300">
                        <span className="text-sky-200 truncate">
                          {focusMetrics.stageLabel}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {logFocusTask.status === 'running' &&
                          focusMetrics.etaMs !== null
                            ? `Đã chạy ${formatDurationVi(focusMetrics.elapsedMs)} · Còn ~${formatDurationVi(focusMetrics.etaMs)}`
                            : logFocusTask.status === 'completed'
                              ? `Tổng ${formatDurationVi(focusMetrics.elapsedMs)}`
                              : focusMetrics.etaMs !== null
                                ? `Ước tính ~${formatDurationVi(focusMetrics.etaMs)}`
                                : '--'}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="text-[10.5px] text-slate-300">
                      Luồng nhật ký hệ thống thời gian thực ({activeSession.logs.length})
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-white/10">
                    {(
                      [
                        { id: 'all', label: 'Tất cả' },
                        { id: 'success', label: 'Thành công' },
                        { id: 'warn_err', label: 'Cảnh báo/Lỗi' },
                        ...(selectedTask
                          ? [{ id: 'task', label: 'Chỉ tác vụ này' }]
                          : []),
                      ] as Array<{
                        id: 'all' | 'success' | 'warn_err' | 'task';
                        label: string;
                      }>
                    ).map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setLogFilter(chip.id)}
                        className={`px-2 py-0.5 rounded text-[9.5px] font-semibold transition ${
                          logFilter === chip.id
                            ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/50'
                            : 'glass-subcard text-slate-300 hover:text-white'
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll space-y-1.5 pr-1">
              {activeSession.logs
                .filter((log) => {
                  if (logFilter === 'success') return log.level === 'success';
                  if (logFilter === 'warn_err') {
                    return log.level === 'warning' || log.level === 'error';
                  }
                  if (logFilter === 'task' && selectedTask) {
                    return log.taskId === selectedTask.id;
                  }
                  return true;
                })
                .map((log) => {
                  const ag = log.agentId ? AGENTS_BY_ID[log.agentId] : null;
                  const levelCls =
                    log.level === 'error'
                      ? 'border-rose-400/40 bg-rose-500/15 text-rose-100'
                      : log.level === 'warning'
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-100'
                        : log.level === 'success'
                          ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
                          : 'glass-subcard text-slate-200';
                  return (
                    <div
                      key={log.id}
                      className={`p-2 rounded-lg border text-[11px] leading-snug ${levelCls}`}
                    >
                      <div className="flex items-center justify-between text-[10px] opacity-80 mb-0.5">
                        <span className="font-semibold">
                          {ag ? `${ag.stepNumber}. ${ag.nameVi}` : 'Hệ Thống Điều Phối'}
                        </span>
                        <span className="font-mono">
                          {new Date(log.timestamp).toLocaleTimeString('vi-VN')}
                        </span>
                      </div>
                      <div>{log.message}</div>
                    </div>
                  );
                })}
            </div>
          </div>
        </FloatingWindow>

        {/* CỬA SỔ 5: MINI YOUTUBE MUSIC PLAYER (GIỮ AUDIO CHẠY KHI THU GỌN) */}
        <FloatingWindow
          windowState={hudWindows.youtube}
          title={HUD_WINDOW_META.youtube.label}
          subtitle={youtubePlaying.playing ? 'Đang phát' : undefined}
          icon={<Music className="w-3.5 h-3.5 text-rose-300" />}
          keepMountedWhenMinimized={true}
          onFocus={() => departmentStore.focusHudWindow('youtube')}
          onMove={(x, y) => departmentStore.moveHudWindow('youtube', x, y)}
          onResize={(w, h, x, y) =>
            departmentStore.resizeHudWindow('youtube', w, h, x, y)
          }
          onApplySizePreset={(p) =>
            departmentStore.applyHudWindowSizePreset('youtube', p)
          }
          onToggleMinimize={() =>
            departmentStore.toggleMinimizeHudWindow('youtube')
          }
          onClose={() => departmentStore.closeHudWindow('youtube')}
        >
          <YouTubeMiniPlayer
            minimized={hudWindows.youtube.minimized}
            onPlayingChange={handleYoutubePlayingChange}
          />
        </FloatingWindow>
        {/* CỬA SỔ 6: HỘI ĐỒNG TỔNG DUYỆT (4 THÀNH VIÊN BIỂU QUYẾT & KÝ XUẤT BẢN) */}
        <FloatingWindow
          windowState={hudWindows.reviewCouncil}
          title={HUD_WINDOW_META.reviewCouncil.label}
          subtitle={
            waitingApprovalCount > 0
              ? `${waitingApprovalCount} dự án chờ duyệt`
              : '4 thành viên'
          }
          icon={<Scale className="w-3.5 h-3.5 text-amber-300" />}
          onFocus={() => departmentStore.focusHudWindow('reviewCouncil')}
          onMove={(x, y) => departmentStore.moveHudWindow('reviewCouncil', x, y)}
          onResize={(w, h, x, y) =>
            departmentStore.resizeHudWindow('reviewCouncil', w, h, x, y)
          }
          onApplySizePreset={(p) =>
            departmentStore.applyHudWindowSizePreset('reviewCouncil', p)
          }
          onToggleMinimize={() =>
            departmentStore.toggleMinimizeHudWindow('reviewCouncil')
          }
          onClose={() => departmentStore.closeHudWindow('reviewCouncil')}
        >
          <ReviewCouncilPanel
            tasks={activeSession.tasks}
            selectedTaskId={selectedTask?.id || null}
            reviewCouncils={reviewCouncils}
            config={config}
          />
        </FloatingWindow>

        {/* CỬA SỔ 7: BẢO HÀNH & BẢO TRÌ SAU BÁN HÀNG */}
        <FloatingWindow
          windowState={hudWindows.afterSales}
          title={HUD_WINDOW_META.afterSales.label}
          subtitle={`${afterSales.warranties.length} phiếu BH · ${openMaintenanceTicketCount} sự cố mở`}
          icon={<ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />}
          onFocus={() => departmentStore.focusHudWindow('afterSales')}
          onMove={(x, y) => departmentStore.moveHudWindow('afterSales', x, y)}
          onResize={(w, h, x, y) =>
            departmentStore.resizeHudWindow('afterSales', w, h, x, y)
          }
          onApplySizePreset={(p) =>
            departmentStore.applyHudWindowSizePreset('afterSales', p)
          }
          onToggleMinimize={() =>
            departmentStore.toggleMinimizeHudWindow('afterSales')
          }
          onClose={() => departmentStore.closeHudWindow('afterSales')}
        >
          <AfterSalesWarrantyPanel
            afterSales={afterSales}
            tasks={activeSession.tasks}
          />
        </FloatingWindow>
        {/* CỬA SỔ 8: LIVE 3D LOCAL SESSION (AGENT ROSTER + CLI HOOKS TERMINAL) */}
        <FloatingWindow
          windowState={hudWindows.liveSession}
          title={HUD_WINDOW_META.liveSession.label}
          subtitle={
            liveSession.connected
              ? `SSE Online · ${activeAgentsCount}/${AGENT_PIPELINE_ORDER.length} active`
              : `${activeAgentsCount}/${AGENT_PIPELINE_ORDER.length} active`
          }
          icon={<Radio className="w-3.5 h-3.5 text-emerald-300" />}
          onFocus={() => departmentStore.focusHudWindow('liveSession')}
          onMove={(x, y) => departmentStore.moveHudWindow('liveSession', x, y)}
          onResize={(w, h, x, y) =>
            departmentStore.resizeHudWindow('liveSession', w, h, x, y)
          }
          onApplySizePreset={(p) =>
            departmentStore.applyHudWindowSizePreset('liveSession', p)
          }
          onToggleMinimize={() =>
            departmentStore.toggleMinimizeHudWindow('liveSession')
          }
          onClose={() => departmentStore.closeHudWindow('liveSession')}
        >
          <LiveSessionPanel
            agentStatuses={agentStatuses}
            selectedAgentId={selectedAgentId}
            liveSession={liveSession}
          />
        </FloatingWindow>
        {/* CỬA SỔ 9: QUY TRÌNH TƯ VẤN & TIẾP NHẬN SẢN PHẨM / DỊCH VỤ (BƯỚC 0) */}
        <FloatingWindow
          windowState={hudWindows.consultation}
          title={HUD_WINDOW_META.consultation.label}
          subtitle={`${activeConsultationCount} hồ sơ đang tư vấn`}
          icon={<MessageSquarePlus className="w-3.5 h-3.5 text-sky-300" />}
          onFocus={() => departmentStore.focusHudWindow('consultation')}
          onMove={(x, y) => departmentStore.moveHudWindow('consultation', x, y)}
          onResize={(w, h, x, y) =>
            departmentStore.resizeHudWindow('consultation', w, h, x, y)
          }
          onApplySizePreset={(p) =>
            departmentStore.applyHudWindowSizePreset('consultation', p)
          }
          onToggleMinimize={() =>
            departmentStore.toggleMinimizeHudWindow('consultation')
          }
          onClose={() => departmentStore.closeHudWindow('consultation')}
        >
          <ConsultationIntakePanel consultations={consultations} />
        </FloatingWindow>
      </div>

      {/* THANH DOCK NỔI LUCIAN #208 + SƠ ĐỒ LIÊN KẾT 9 BƯỚC + STATUS BAR */}
      <div className="relative z-30 flex flex-col items-center gap-1.5 w-full pointer-events-none">
        <LucianAppDock
          hudWindows={hudWindows}
          runningTaskCount={runningCount + queuedCount}
          waitingGateCount={waitingGateCount}
          pendingCouncilCount={waitingApprovalCount}
          openTicketCount={openMaintenanceTicketCount}
          activeConsultationCount={activeConsultationCount}
          logCount={activeSession.logs.length}
          youtubePlaying={youtubePlaying.playing}
          youtubeTrackTitle={youtubePlaying.title}
          activeSkillCount={activeSkillCount}
          taskCount={activeSession.tasks.length}
          onOpenSettings={onOpenSettings}
          onOpenHistory={onOpenHistory}
        />

        {ui.showWorkflowBar && (
          <div className="w-full">
            <WorkflowFlowBar
              agentStatuses={agentStatuses}
              handoffPackets={handoffPackets}
              selectedTask={selectedTask}
              tasks={activeSession.tasks}
              logs={activeSession.logs}
              config={config}
              nowMs={nowMs}
              selectedAgentId={selectedAgentId}
              visualSim={visualSim}
              ui={ui}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          {!ui.showWorkflowBar && (
            <button
              type="button"
              onClick={() =>
                departmentStore.updateUiConfig({ showWorkflowBar: true })
              }
              className="pointer-events-auto px-3 py-1 rounded-full tactical-glass border border-cyan-400/50 hover:border-cyan-300 text-[10.5px] font-semibold text-cyan-200 flex items-center gap-1.5 transition shadow"
              title="Mở lại Sơ Đồ 9 Bước"
            >
              <Layers className="w-3 h-3 text-cyan-300" />
              <span>Mở Sơ Đồ 9 Bước</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => departmentStore.toggleHudWindow('liveSession')}
            className="pointer-events-auto px-3 py-1 rounded-full tactical-glass border border-emerald-400/35 hover:border-emerald-300/70 text-[10.5px] font-mono text-slate-200 flex items-center gap-2 transition shadow"
            title="Mở Live Local Session (CLI Hooks & Agent Roster)"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                liveSession.connected
                  ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#10B981]'
                  : 'bg-amber-400'
              }`}
            />
            <span>
              {activeAgentsCount}/{AGENT_PIPELINE_ORDER.length} Agents active • Three.js • Local CLI Hooks
              {liveSession.simulating ? ' • Demo ON' : ''}
            </span>
          </button>
        </div>
      </div>

      {/* THÔNG BÁO XẾP CHỒNG LUCIAN #070 */}
      <LucianStackingToasts
        enabled={ui.showNotifications}
        onDisable={() =>
          departmentStore.updateUiConfig({ showNotifications: false })
        }
      />
    </div>
  );
};
