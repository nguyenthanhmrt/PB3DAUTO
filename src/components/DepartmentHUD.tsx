import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileJson,
  FileText,
  FolderOutput,
  Globe,
  History,
  Layers,
  Moon,
  Play,
  Printer,
  RefreshCw,
  Rocket,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Terminal,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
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
  AgentApiTestResult,
  AgentId,
  AgentRuntimeStatus,
  AgentState,
  BridgeHealthInfo,
  CameraPresetId,
  DepartmentProviderConfig,
  DepartmentSession,
  HandoffPacket,
  ManagerRuntimeStatus,
  NowSpeakingState,
  PipelineTask,
  TargetPlatform,
  VisualWorkflowSimState,
} from '../types/agent';
import {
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
import { UiCustomizerPopover } from './UiCustomizerPopover';
import { WorkflowFlowBar } from './WorkflowFlowBar';

interface DepartmentHUDProps {
  config: DepartmentProviderConfig;
  activeSession: DepartmentSession;
  agentStatuses: Record<AgentId, AgentRuntimeStatus>;
  managerStatus: ManagerRuntimeStatus;
  handoffPackets: HandoffPacket[];
  visualSim: VisualWorkflowSimState;
  selectedAgentId: AgentId | null;
  activeRoomCardAgentId: AgentId | null;
  roomLights: Record<AgentId, boolean>;
  isSatelliteDiving?: boolean;
  selectedTaskId: string | null;
  cameraPreset: CameraPresetId;
  nowSpeaking: NowSpeakingState;
  bridgeHealth: BridgeHealthInfo | null;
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
};

const TASK_STATUS_VI: Record<PipelineTask['status'], { label: string; cls: string }> = {
  queued: { label: 'Chờ hàng đợi', cls: 'text-amber-200 bg-amber-500/20 border-amber-400/35' },
  running: { label: 'Đang chạy', cls: 'text-sky-200 bg-sky-500/20 border-sky-400/40' },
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
  selectedAgentId,
  activeRoomCardAgentId,
  roomLights,
  isSatelliteDiving = false,
  selectedTaskId,
  cameraPreset,
  nowSpeaking,
  bridgeHealth,
  onOpenSettings,
  onOpenHistory,
}) => {
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [titleInput, setTitleInput] = useState(SAMPLE_TASK_PROMPTS[0].title);
  const [promptInput, setPromptInput] = useState(SAMPLE_TASK_PROMPTS[0].prompt);
  const [platformInput, setPlatformInput] = useState<TargetPlatform>('both');
  const [rightTab, setRightTab] = useState<'inspector' | 'logs'>('inspector');
  const [dispatchCollapsed, setDispatchCollapsed] = useState(false);
  const [hudAgentTests, setHudAgentTests] = useState<
    Partial<Record<AgentId, AgentApiTestResult>>
  >({});
  const [hudTestingAgentId, setHudTestingAgentId] = useState<AgentId | null>(null);
  const [copiedPromptTaskId, setCopiedPromptTaskId] = useState<string | null>(null);
  const [exportingTaskId, setExportingTaskId] = useState<string | null>(null);
  const [openFolderNote, setOpenFolderNote] = useState<{
    taskId: string;
    text: string;
  } | null>(null);
  const [logFilter, setLogFilter] = useState<'all' | 'success' | 'warn_err' | 'task'>('all');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const hasActiveProgress =
    visualSim.active ||
    activeSession.tasks.some(
      (t) => t.status === 'running' || t.status === 'queued',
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
  const anySidePanelVisible = ui.showLeftPanel || ui.showRightPanel;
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
    const next = !anySidePanelVisible;
    departmentStore.updateUiConfig({
      showLeftPanel: next,
      showRightPanel: next,
    });
  };

  const stepOutput = selectedTask?.steps[activeAgentId];

  return (
    <div
      className={`pointer-events-none ui-themed-surface fixed inset-0 z-10 flex flex-col justify-between ${
        compact ? 'p-2 gap-1.5' : 'p-3 gap-2'
      }`}
    >
      {/* THANH TRẠNG THÁI TRÊN CÙNG + CAMERA PRESETS */}
      <div className="flex flex-col gap-1.5">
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
              title="Chuyển đổi góc nhìn Toàn Tòa Nhà bên ngoài / Cắt lớp 8 phòng (B)"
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

            <button
              type="button"
              onClick={() => departmentStore.toggleColorMode()}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium glass-pill text-slate-100 hover:border-cyan-400/60 flex items-center gap-1.5 transition"
              title={
                ui.colorMode === 'dark'
                  ? 'Chuyển sang Giao diện Sáng (Ban ngày)'
                  : 'Chuyển sang Giao diện Tối'
              }
            >
              {ui.colorMode === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-sky-600" />
              )}
              <span className="hidden sm:inline">
                {ui.colorMode === 'dark' ? 'Sáng' : 'Tối'}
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
              title="Tùy chỉnh độ trong suốt, màu kính và các vùng hiển thị"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline">Tùy chỉnh UI</span>
            </button>

            <button
              type="button"
              onClick={togglePanelsVisibility}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition ${
                anySidePanelVisible
                  ? 'glass-pill text-slate-100 hover:border-cyan-400/50'
                  : 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
              }`}
              title={
                anySidePanelVisible
                  ? 'Thu gọn bảng điều khiển để ngắm 3D'
                  : 'Hiện bảng điều khiển'
              }
            >
              {anySidePanelVisible ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              <span>{anySidePanelVisible ? 'Ngắm 3D' : 'Hiện bảng'}</span>
            </button>
          </div>
        </header>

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
        onClose={() => setCustomizerOpen(false)}
      />

      {/* KHU VỰC HAI CỘT ĐIỀU KHIỂN TRÁI & PHẢI + THẺ PHÒNG TƯƠNG TÁC GIỮA MÀN HÌNH */}
      <div className="relative flex-1 min-h-0 flex justify-between items-stretch gap-3 overflow-hidden">
        {/* CỘT TRÁI: GIAO TÁC VỤ & DANH SÁCH PIPELINE SONG SONG */}
        {ui.showLeftPanel && (
            <aside
              style={{ width: `${ui.leftPanelWidth}px` }}
              className="pointer-events-auto max-w-[44vw] flex flex-col gap-2 min-h-0"
            >
              <div
                className={`tactical-glass rounded-xl flex flex-col ${
                  compact ? 'p-2.5 gap-2' : 'p-3 gap-2.5'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-300" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                      Điều Phối Tác Vụ Song Song
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDispatchCollapsed((c) => !c)}
                    className="text-slate-300 hover:text-white p-0.5"
                  >
                    {dispatchCollapsed ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronUp className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Bộ chọn số luồng song song 1-3 */}
                <div className="flex items-center justify-between glass-subcard rounded-lg px-2.5 py-1.5">
                  <span className="text-[11px] text-slate-200">Luồng chạy song song:</span>
                  <div className="flex items-center gap-1">
                    {([1, 2, 3] as const).map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => departmentStore.setConcurrency(slot)}
                        className={`w-7 h-6 rounded text-xs font-bold transition ${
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
                  <form onSubmit={handleDispatch} className="flex flex-col gap-2">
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
                      className="w-full rounded-lg glass-input px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400"
                    />

                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'both', label: 'Android & Win' },
                          { id: 'android', label: 'Android' },
                          { id: 'windows', label: 'Windows' },
                        ] as const
                      ).map((plat) => (
                        <button
                          key={plat.id}
                          type="button"
                          onClick={() => setPlatformInput(plat.id)}
                          className={`py-1 rounded-md text-[11px] font-medium border transition ${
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
                      className="w-full rounded-lg glass-input px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 resize-none tactical-scroll"
                    />

                    <label
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg glass-subcard border border-violet-400/25 cursor-pointer text-[11px] text-slate-200 hover:border-violet-400/50 transition"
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
                          Tự ra lệnh Antigravity CLI (agy) ở B6
                        </span>
                      </span>
                      <span
                        className={`text-[9.5px] px-1.5 py-0.5 rounded font-semibold shrink-0 ${
                          bridgeHealth?.agyCliAvailable
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {bridgeHealth?.agyCliAvailable ? 'agy sẵn sàng' : 'CLI standby'}
                      </span>
                    </label>

                    <div
                      className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg glass-subcard border border-emerald-400/25 text-[11px] text-slate-200 hover:border-emerald-400/50 transition"
                      title="Khi bật, hệ thống sẽ tự mở Antigravity IDE hoặc thư mục dự án ngay khi chạy xong cả 8 bước"
                    >
                      <label className="flex items-center gap-1.5 min-w-0 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={config.antigravity.autoOpenOnComplete}
                          onChange={() => departmentStore.toggleAutoOpenOnComplete()}
                          className="rounded border-slate-500 text-emerald-400 cursor-pointer"
                        />
                        <span className="truncate font-medium">
                          Tự động mở khi hoàn thành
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

                    <div className="flex gap-1.5">
                      <button
                        type="submit"
                        className="flex-1 py-1.5 px-3 rounded-lg bg-gradient-to-r from-cyan-400 to-sky-400 hover:from-cyan-300 hover:to-sky-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-cyan-500/20 transition"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Giao Nhiệm Vụ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => departmentStore.dispatchDemoBatch()}
                        className="py-1.5 px-2.5 rounded-lg glass-subcard hover:border-amber-400/60 text-slate-100 text-[11px] font-semibold flex items-center gap-1 transition"
                        title="Gửi cùng lúc 3 tác vụ để thử chạy song song & hàng đợi"
                      >
                        <Layers className="w-3.5 h-3.5 text-amber-300" />
                        <span>3 Song Song</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* DẢI PIPELINE ĐANG CHẠY & HÀNG ĐỢI */}
              <div
                className={`tactical-glass rounded-xl flex-1 min-h-0 flex flex-col gap-2 ${
                  compact ? 'p-2.5' : 'p-3'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                    Tiến Trình &amp; Hàng Đợi ({activeSession.tasks.length})
                  </h3>
                  {runningCount + queuedCount > 0 && (
                    <span className="text-[10px] text-cyan-300 animate-pulse">
                      Đang điều phối...
                    </span>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto tactical-scroll space-y-2 pr-1">
                  {activeSession.tasks.length === 0 ? (
                    <div className="text-xs text-slate-300 text-center py-6 border border-dashed border-white/15 rounded-lg">
                      Chưa có tác vụ nào trong phiên này. Hãy bấm{' '}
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
                          className={`p-2.5 rounded-lg border cursor-pointer transition ${
                            isSelected
                              ? 'bg-cyan-500/15 border-cyan-400/60'
                              : 'glass-subcard hover:border-white/30'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-100 truncate">
                                {task.title}
                              </div>
                              <div className="text-[10px] text-slate-300/85 mt-0.5 flex items-center gap-1.5 flex-wrap">
                                <span>
                                  {task.targetPlatform === 'both'
                                    ? 'Android & Win'
                                    : task.targetPlatform === 'android'
                                      ? 'Android'
                                      : 'Windows'}
                                </span>
                                <span>•</span>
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
                                      QA {task.qualityScore}/100
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                              {(task.status === 'running' || task.status === 'queued') && (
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
                            </div>
                          </div>

                          <div className="mt-2 w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                task.status === 'completed'
                                  ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                                  : task.status === 'failed'
                                    ? 'bg-gradient-to-r from-rose-400 to-amber-400'
                                    : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                              }`}
                              style={{ width: `${metrics.progressPct}%` }}
                            />
                          </div>

                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
                            <span className="text-sky-200 truncate">
                              {metrics.stageLabel}
                            </span>
                            <span className="font-mono tabular-nums text-[9.5px] text-slate-200 shrink-0">
                              {task.status === 'running' && metrics.etaMs !== null
                                ? `${formatDurationVi(metrics.elapsedMs)} · Còn ~${formatDurationVi(metrics.etaMs)}`
                                : task.status === 'queued' && metrics.etaMs !== null
                                  ? `Ước tính ~${formatDurationVi(metrics.etaMs)}`
                                  : task.status === 'completed'
                                    ? `Xong trong ${formatDurationVi(metrics.elapsedMs)}`
                                    : metrics.elapsedMs > 0
                                      ? `Dừng ở ${formatDurationVi(metrics.elapsedMs)}`
                                      : '--'}
                            </span>
                          </div>

                          {task.status === 'running' && metrics.estimatedFinishAt && (
                            <div className="mt-0.5 text-[9.5px] text-emerald-300/90 font-mono tabular-nums flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5 shrink-0" />
                              <span>
                                Dự kiến xong ~{formatEtaClockVi(metrics.estimatedFinishAt)}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </aside>
          )}

          {/* GIỮA MÀN HÌNH: TRẠNG THÁI ZOOM VỆ TINH HOẶC THẺ TƯƠNG TÁC PHÒNG BAN */}
          {!activeRoomCardAgentId &&
            (isSatelliteDiving || cameraPreset === 'satellite') && (
              <div className="pointer-events-auto ui-themed-surface tactical-glass rounded-full px-3.5 py-1.5 absolute left-1/2 -translate-x-1/2 top-0.5 z-20 flex items-center gap-2 text-[11px] shadow-xl whitespace-nowrap">
                {isSatelliteDiving ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                    <span className="font-semibold text-cyan-100">
                      Đang zoom từ vệ tinh xuống Tòa Nhà AI Tech Tower...
                    </span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5 text-cyan-300" />
                    <span className="font-semibold text-slate-100">
                      Góc nhìn Vệ Tinh · Toàn khu đô thị AI Tech
                    </span>
                    <button
                      type="button"
                      onClick={() => departmentStore.triggerSatelliteZoomDive()}
                      className="px-2 py-0.5 rounded-full bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[10px] transition"
                    >
                      Zoom xuống Tòa Nhà
                    </button>
                  </>
                )}
              </div>
            )}

          {activeRoomCardAgentId && (
            <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-0.5 w-[min(92vw,495px)] z-20">
              <DepartmentRoomCard
                agentId={activeRoomCardAgentId}
                agentStatus={agentStatuses[activeRoomCardAgentId]}
                config={config}
                selectedTask={selectedTask}
                lightOn={roomLights[activeRoomCardAgentId] !== false}
                onOpenInspector={(agentId) => {
                  departmentStore.selectAgent(agentId);
                  setRightTab('inspector');
                  if (!ui.showRightPanel) {
                    departmentStore.updateUiConfig({ showRightPanel: true });
                  }
                }}
              />
            </div>
          )}

          {/* CỘT PHẢI: INSPECTOR BÁO CÁO 8 BƯỚC & NHẬT KÝ TRỰC TIẾP */}
          {ui.showRightPanel && (
            <aside
              style={{ width: `${ui.rightPanelWidth}px` }}
              className={`pointer-events-auto ml-auto max-w-[46vw] tactical-glass rounded-xl flex flex-col min-h-0 ${
                compact ? 'p-2.5 gap-2' : 'p-3 gap-2.5'
              }`}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRightTab('inspector')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                      rightTab === 'inspector'
                        ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/50'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>Agent &amp; Báo Cáo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('logs')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                      rightTab === 'logs'
                        ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/50'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>Nhật ký ({activeSession.logs.length})</span>
                  </button>
                </div>

                {selectedTask && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => exportTaskAsMarkdown(selectedTask, activeSession.name)}
                      className="p-1.5 rounded-md glass-subcard hover:border-cyan-400 text-slate-200 hover:text-cyan-200"
                      title="Xuất báo cáo Markdown (.md)"
                    >
                      <FileText className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => exportTaskAsJson(selectedTask, activeSession.name, config)}
                      className="p-1.5 rounded-md glass-subcard hover:border-emerald-400 text-slate-200 hover:text-emerald-200"
                      title="Xuất JSON an toàn (đã lọc secret)"
                    >
                      <FileJson className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => printTaskReport(selectedTask, activeSession.name)}
                      className="p-1.5 rounded-md glass-subcard hover:border-amber-400 text-slate-200 hover:text-amber-200"
                      title="In / Xuất PDF"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {rightTab === 'inspector' ? (
                <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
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

                  {/* Bộ chọn 8 bước của tác vụ đang xem */}
                  <div className="grid grid-cols-8 gap-1">
                    {AGENTS_LIST.map((ag) => {
                      const st = selectedTask?.steps[ag.id]?.status;
                      const isActiveStep = activeAgentId === ag.id;
                      return (
                        <button
                          key={ag.id}
                          type="button"
                          onClick={() => departmentStore.selectAgent(ag.id)}
                          className={`py-1 px-0.5 rounded text-[10px] font-bold border transition ${
                            isActiveStep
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

                  {/* Nội dung báo cáo chi tiết */}
                  <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll rounded-lg glass-subcard p-3 text-xs">
                    {!selectedTask ? (
                      <div className="text-slate-300 text-center py-8">
                        Chọn hoặc tạo một tác vụ ở cột bên trái để xem báo cáo chi tiết{' '}
                        {AGENT_PIPELINE_ORDER.length} bước.
                      </div>
                    ) : !stepOutput ? (
                      <div className="text-slate-300 py-6 text-center space-y-2">
                        <div>
                          Bước{' '}
                          <strong className="text-white">
                            {activeAgentCfg.stepNumber}. {activeAgentCfg.nameVi}
                          </strong>{' '}
                          của tác vụ <strong className="text-cyan-300">{selectedTask.title}</strong>{' '}
                          chưa thực thi.
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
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
                          <div
                            className={`p-2 rounded border text-[11px] space-y-1.5 ${
                              selectedTask.qaVerification.passed
                                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                                : 'bg-amber-500/15 border-amber-400/40 text-amber-100'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 font-bold text-[10.5px]">
                              <span>
                                Kiểm Chứng Workspace Thực Tế · {selectedTask.qaVerification.score}/100
                              </span>
                              {(selectedTask.qaFixAttempts ?? 0) > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-violet-500/25 border border-violet-400/40 text-[9.5px] text-violet-100">
                                  Đã vòng sửa 7→6 ({selectedTask.qaFixAttempts}x)
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] opacity-90">
                              {selectedTask.qaVerification.summary}
                            </div>
                            <div className="space-y-0.5 pt-0.5">
                              {selectedTask.qaVerification.checks.map((chk) => (
                                <div key={chk.id} className="flex items-start gap-1.5 text-[10px]">
                                  <span
                                    className={
                                      chk.passed
                                        ? 'text-emerald-300 font-bold'
                                        : 'text-rose-300 font-bold'
                                    }
                                  >
                                    {chk.passed ? '✓' : '✕'}
                                  </span>
                                  <div className="min-w-0">
                                    <span className="font-semibold">{chk.label}: </span>
                                    <span className="opacity-85">{chk.detail}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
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
                      </div>
                    )}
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
              ) : (
                /* TAB NHẬT KÝ TRỰC TIẾP */
                <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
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
              )}
            </aside>
          )}
      </div>

      {/* THANH SƠ ĐỒ LIÊN KẾT & MÔ PHỎNG LUỒNG CÔNG VIỆC 8 BƯỚC */}
      {ui.showWorkflowBar && (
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
      )}
    </div>
  );
};
