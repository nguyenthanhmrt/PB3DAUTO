import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  Camera,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  FileSearch,
  Play,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { AGENTS_BY_ID, AGENTS_LIST } from '../agents/departmentConfig';
import { resolveAgentModel } from '../services/llmProvider';
import { departmentStore } from '../store/departmentStore';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AgentRuntimeStatus,
  DepartmentLogEntry,
  DepartmentProviderConfig,
  HandoffPacket,
  ManagerRuntimeStatus,
  PipelineTask,
} from '../types/agent';
import {
  buildStepInputSnapshot,
  extractAnalysisPreview,
} from '../utils/stepIoHelper';
import {
  computeTaskProgressMetrics,
  formatDurationVi,
} from '../utils/taskProgressMetrics';

interface TaskAgentsMonitorPanelProps {
  tasks: PipelineTask[];
  selectedTaskId: string | null;
  agentStatuses: Record<AgentId, AgentRuntimeStatus>;
  managerStatus: ManagerRuntimeStatus;
  handoffPackets: HandoffPacket[];
  logs: DepartmentLogEntry[];
  config: DepartmentProviderConfig;
  nowMs: number;
  onInspectAgentStep: (taskId: string, agentId: AgentId) => void;
  onFocusAgent3D: (agentId: AgentId) => void;
}

type MonitorTab = 'tasks' | 'agents';
type TaskListFilter = 'all' | 'active' | 'completed';
type StepRowFilter = 'all' | 'active_wait' | 'completed';

const TASK_BADGE_MAP: Record<PipelineTask['status'], { label: string; cls: string }> = {
  queued: { label: 'Chờ hàng đợi', cls: 'text-amber-200 bg-amber-500/20 border-amber-400/40' },
  running: { label: 'Đang chạy', cls: 'text-sky-200 bg-sky-500/20 border-sky-400/50' },
  awaiting_qa_decision: { label: 'QA Báo Lỗi', cls: 'text-rose-100 bg-rose-500/25 border-rose-400/55' },
  awaiting_approval: { label: 'Chờ Tổng Duyệt', cls: 'text-amber-100 bg-amber-500/25 border-amber-400/55' },
  completed: { label: 'Hoàn thành', cls: 'text-emerald-200 bg-emerald-500/20 border-emerald-400/45' },
  failed: { label: 'Lỗi', cls: 'text-rose-200 bg-rose-500/20 border-rose-400/45' },
  cancelled: { label: 'Đã hủy', cls: 'text-slate-300 bg-slate-700/30 border-slate-500/35' },
};

const AGENT_STATE_VI: Record<AgentRuntimeStatus['state'], { text: string; cls: string }> = {
  idle: { text: 'Sẵn sàng', cls: 'bg-slate-800/40 text-slate-300 border-slate-400/25' },
  thinking: { text: 'Đang phân tích', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/45' },
  working: { text: 'Đang thực thi', cls: 'bg-sky-500/25 text-sky-100 border-sky-400/55' },
  handoff: { text: 'Đang bàn giao', cls: 'bg-purple-500/20 text-purple-200 border-purple-400/50' },
  done: { text: 'Vừa xong', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45' },
  speaking: { text: 'Đang báo cáo', cls: 'bg-cyan-500/25 text-cyan-100 border-cyan-400/55' },
  error: { text: 'Sự cố / Lỗi', cls: 'bg-rose-500/25 text-rose-100 border-rose-400/60' },
};

export const TaskAgentsMonitorPanel: React.FC<TaskAgentsMonitorPanelProps> = ({
  tasks,
  selectedTaskId,
  agentStatuses,
  managerStatus,
  handoffPackets,
  logs,
  config,
  nowMs,
  onInspectAgentStep,
  onFocusAgent3D,
}) => {
  const [tab, setTab] = useState<MonitorTab>('tasks');
  const [taskFilter, setTaskFilter] = useState<TaskListFilter>('all');
  const [stepFilter, setStepFilter] = useState<StepRowFilter>('all');
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
  const [expandAllFlag, setExpandAllFlag] = useState(false);
  const [expandedInputs, setExpandedInputs] = useState<Record<string, boolean>>({});
  const [expandedOutputs, setExpandedOutputs] = useState<Record<string, boolean>>({});

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'active') {
      return tasks.filter(
        (t) =>
          t.status === 'running' ||
          t.status === 'queued' ||
          t.status === 'awaiting_qa_decision' ||
          t.status === 'awaiting_approval',
      );
    }
    if (taskFilter === 'completed') {
      return tasks.filter((t) => t.status === 'completed');
    }
    return tasks;
  }, [tasks, taskFilter]);

  const queuedTasks = useMemo(
    () => tasks.filter((t) => t.status === 'queued'),
    [tasks],
  );

  const isTaskExpanded = (task: PipelineTask): boolean => {
    if (expandedOverrides[task.id] !== undefined) {
      return expandedOverrides[task.id];
    }
    if (expandAllFlag) return true;
    return (
      task.id === selectedTaskId ||
      task.status === 'running' ||
      task.status === 'queued' ||
      task.status === 'awaiting_qa_decision' ||
      task.status === 'awaiting_approval'
    );
  };

  const toggleExpandTask = (task: PipelineTask) => {
    const nextVal = !isTaskExpanded(task);
    setExpandedOverrides((prev) => ({ ...prev, [task.id]: nextVal }));
  };

  const toggleExpandAll = () => {
    const next = !expandAllFlag;
    setExpandAllFlag(next);
    const nextMap: Record<string, boolean> = {};
    for (const t of filteredTasks) {
      nextMap[t.id] = next;
    }
    setExpandedOverrides(nextMap);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 p-2.5 overflow-hidden text-xs">
      {/* Thanh chuyển 2 chế độ: Từng Nhiệm Vụ vs 9 AI Agents Live */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('tasks')}
            className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
              tab === 'tasks'
                ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/55'
                : 'glass-subcard text-slate-300 hover:text-white'
            }`}
          >
            <Activity className="w-3 h-3" />
            <span>Từng Nhiệm Vụ ({tasks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('agents')}
            className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
              tab === 'agents'
                ? 'bg-sky-500/25 text-sky-100 border border-sky-400/55'
                : 'glass-subcard text-slate-300 hover:text-white'
            }`}
          >
            <Bot className="w-3 h-3" />
            <span>{AGENT_PIPELINE_ORDER.length} AI Agents Live</span>
          </button>
        </div>

        {tab === 'tasks' && filteredTasks.length > 0 && (
          <button
            type="button"
            onClick={toggleExpandAll}
            className="px-2 py-0.5 rounded glass-subcard hover:border-cyan-400/50 text-[10px] font-semibold text-cyan-200 shrink-0 transition"
          >
            {expandAllFlag ? 'Thu gọn hết' : 'Mở rộng hết'}
          </button>
        )}
      </div>

      {tab === 'tasks' ? (
        <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          {/* Bộ lọc nhiệm vụ & bộ lọc 9 bước */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'active', label: 'Đang chạy/Chờ' },
                  { id: 'completed', label: 'Hoàn thành' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTaskFilter(f.id)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition ${
                    taskFilter === f.id
                      ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/50'
                      : 'glass-subcard text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'Cả 9 Agents' },
                  { id: 'active_wait', label: 'Đang làm/Chờ' },
                  { id: 'completed', label: 'Đã xong' },
                ] as const
              ).map((sf) => (
                <button
                  key={sf.id}
                  type="button"
                  onClick={() => setStepFilter(sf.id)}
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium transition ${
                    stepFilter === sf.id
                      ? 'bg-sky-500/25 text-sky-100 border border-sky-400/50'
                      : 'text-slate-300 hover:text-white bg-white/5'
                  }`}
                >
                  {sf.label}
                </button>
              ))}
            </div>
          </div>

          {/* Danh sách chi tiết từng nhiệm vụ */}
          <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll space-y-2 pr-1">
            {filteredTasks.length === 0 ? (
              <div className="text-center py-8 px-3 rounded-xl border border-dashed border-white/15 text-slate-300 text-[11px] space-y-1">
                <div className="font-semibold text-slate-100">
                  Chưa có nhiệm vụ nào khớp bộ lọc
                </div>
                <div className="text-[10.5px] text-slate-400">
                  Bấm <span className="text-cyan-300 font-semibold">Giao Nhiệm Vụ</span> ở cửa sổ Điều Phối để theo dõi từng AI Agent xử lý theo thời gian thực.
                </div>
              </div>
            ) : (
              filteredTasks.map((task) => {
                const queuePosition =
                  task.status === 'queued'
                    ? Math.max(0, queuedTasks.findIndex((t) => t.id === task.id))
                    : 0;
                const metrics = computeTaskProgressMetrics(task, config, nowMs, {
                  agentStatuses,
                  queuePosition,
                });
                const badge = TASK_BADGE_MAP[task.status];
                const expanded = isTaskExpanded(task);
                const isSelected = task.id === selectedTaskId;

                return (
                  <div
                    key={task.id}
                    className={`rounded-xl border transition ${
                      isSelected
                        ? 'bg-cyan-500/10 border-cyan-400/55'
                        : 'glass-subcard border-white/15'
                    }`}
                  >
                    {/* Header thẻ nhiệm vụ */}
                    <div
                      onClick={() => {
                        departmentStore.selectTask(task.id);
                        toggleExpandTask(task);
                      }}
                      className="p-2.5 cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-1.5 min-w-0">
                          <span className="mt-0.5 text-cyan-300 shrink-0">
                            {expanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-100 truncate">
                              {task.title}
                            </div>
                            <div className="text-[10px] text-slate-300/90 flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="font-mono font-bold text-cyan-200 tabular-nums">
                                {metrics.progressPct}%
                              </span>
                              <span>•</span>
                              <span>
                                {metrics.completedSteps}/{metrics.totalSteps} bước
                              </span>
                              <span>•</span>
                              <span className="text-sky-200 truncate max-w-[200px]">
                                {metrics.stageLabel}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold border ${badge.cls}`}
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
                              className="p-0.5 text-slate-300 hover:text-rose-300"
                              title="Hủy nhiệm vụ này"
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
                              title="Tiếp tục chạy nối từ bước chưa hoàn thành"
                            >
                              <Play className="w-2.5 h-2.5 fill-current" />
                              <span>Tiếp tục</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            task.status === 'completed'
                              ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                              : task.status === 'awaiting_qa_decision'
                                ? 'bg-gradient-to-r from-rose-400 to-amber-400'
                                : task.status === 'awaiting_approval'
                                  ? 'bg-gradient-to-r from-amber-400 to-emerald-400'
                                  : 'bg-gradient-to-r from-cyan-400 to-sky-400'
                          }`}
                          style={{ width: `${metrics.progressPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[9.5px] text-slate-300/85 font-mono tabular-nums">
                        <span className="flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5 text-cyan-300" />
                          {task.status === 'running' && metrics.etaMs !== null
                            ? `Đã chạy ${formatDurationVi(metrics.elapsedMs)} · Còn ~${formatDurationVi(metrics.etaMs)}`
                            : task.status === 'completed'
                              ? `Hoàn thành trong ${formatDurationVi(metrics.elapsedMs)}`
                              : metrics.elapsedMs > 0
                                ? `Thời gian: ${formatDurationVi(metrics.elapsedMs)}`
                                : 'Đang chờ bắt đầu'}
                        </span>
                        {task.qualityScore !== null && (
                          <span className="text-emerald-300 font-bold">
                            QA {task.qualityScore}/100
                          </span>
                        )}
                      </div>
                      {(task.status === 'cancelled' || task.status === 'failed') &&
                        task.errorMessage && (
                          <div className="text-[9.5px] text-amber-200/90 bg-amber-500/10 border border-amber-400/25 rounded px-2 py-1 font-sans">
                            {task.errorMessage}
                          </div>
                        )}
                    </div>

                    {/* Bảng chi tiết 9 AI Agents cho nhiệm vụ này: Đầu vào (Yêu cầu) › Kết quả phân tích */}
                    {expanded && (
                      <div className="px-2 pb-2 pt-1.5 border-t border-white/10 space-y-1.5">
                        {/* Khối Đầu vào gốc của nhiệm vụ */}
                        <div className="p-2 rounded-lg bg-slate-900/45 border border-cyan-400/30 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="font-bold text-cyan-200 uppercase tracking-wide">
                              Đầu vào · Yêu cầu gốc
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 text-[9px] font-semibold">
                              {task.targetPlatform === 'both'
                                ? 'Win · Android · Web'
                                : task.targetPlatform === 'android'
                                  ? 'Android (.apk)'
                                  : task.targetPlatform === 'web'
                                    ? 'Web (.zip)'
                                    : 'Windows (.exe)'}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-100 leading-snug whitespace-pre-wrap break-words">
                            {task.prompt}
                          </div>
                          {task.latestRevisionPrompt && (
                            <div className="px-2 py-1 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-100">
                              <span className="font-bold text-amber-200">
                                Prompt chỉnh sửa Tổng Duyệt B8 (#{task.revisionCount || 1}):{' '}
                              </span>
                              {task.latestRevisionPrompt}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 px-1 text-[9.5px] font-semibold text-slate-300">
                          <span className="text-cyan-300">Đầu vào (Yêu cầu)</span>
                          <ArrowRight className="w-3 h-3 text-amber-300 shrink-0" />
                          <span className="text-emerald-300">
                            Kết quả sau khi phân tích từng AI Agent
                          </span>
                        </div>

                        {AGENTS_LIST.filter((ag) => {
                          const st = task.steps[ag.id];
                          const isAgentWorkingHere =
                            agentStatuses[ag.id]?.activeTaskId === task.id;
                          const isAgentQueuedHere =
                            agentStatuses[ag.id]?.queuedTaskIds.includes(task.id);
                          const isDone = st?.status === 'completed';

                          if (stepFilter === 'completed') return isDone;
                          if (stepFilter === 'active_wait') {
                            return (
                              isAgentWorkingHere ||
                              isAgentQueuedHere ||
                              st?.status === 'running' ||
                              (task.status === 'awaiting_qa_decision' &&
                                ag.id === 'QaAgent') ||
                              (task.status === 'awaiting_approval' &&
                                ag.id === 'ReviewAgent')
                            );
                          }
                          return true;
                        }).map((ag) => {
                          const step = task.steps[ag.id];
                          const agRt = agentStatuses[ag.id];
                          const isCurrentOnAgent =
                            agRt?.activeTaskId === task.id &&
                            (agRt.state === 'thinking' ||
                              agRt.state === 'working' ||
                              agRt.state === 'handoff');
                          const activeHandoff = handoffPackets.find(
                            (p) => p.taskId === task.id && p.fromAgent === ag.id,
                          );
                          const isQueuedHere = agRt?.queuedTaskIds.includes(task.id);
                          const isQaPause =
                            task.status === 'awaiting_qa_decision' &&
                            ag.id === 'QaAgent';
                          const isApprovalPause =
                            task.status === 'awaiting_approval' &&
                            ag.id === 'ReviewAgent';

                          const latestLogForStep = logs.find(
                            (l) => l.taskId === task.id && l.agentId === ag.id,
                          );

                          const ioKey = `${task.id}:${ag.id}`;
                          const ioSnap = buildStepInputSnapshot(task, ag.id, task.steps);
                          const inputSummaryText =
                            step?.inputSummary || ioSnap.inputSummary;
                          const inputDetailText =
                            step?.inputDetail || ioSnap.inputDetail;
                          const isInputExpanded = Boolean(expandedInputs[ioKey]);
                          const isOutputExpanded = Boolean(expandedOutputs[ioKey]);

                          let statusPillText = 'Chưa tới lượt';
                          let statusPillCls =
                            'bg-slate-800/40 text-slate-400 border-slate-500/25';
                          let detailLine = 'Đang chờ các công đoạn trước bàn giao.';

                          if (isQaPause) {
                            const errCount =
                              task.qaVerification?.errorDetails?.length ||
                              task.qaVerification?.issues?.length ||
                              0;
                            statusPillText = `QA Báo ${errCount} Lỗi`;
                            statusPillCls =
                              'bg-rose-500/25 text-rose-100 border-rose-400/60 animate-pulse';
                            detailLine =
                              step?.liveActivity ||
                              `Phát hiện ${errCount} lỗi QA chi tiết — chờ đưa về Antigravity sửa (7→6) hoặc chuyển Tổng Duyệt (7→8).`;
                          } else if (isApprovalPause) {
                            statusPillText = 'Chờ Tổng Duyệt';
                            statusPillCls =
                              'bg-amber-500/25 text-amber-100 border-amber-400/60 animate-pulse';
                            detailLine =
                              step?.liveActivity ||
                              'Đang chờ nhập Prompt chỉnh sửa dự án (8→6) hoặc bấm Duyệt đẩy GitHub (8→9).';
                          } else if (activeHandoff) {
                            const nextCfg = AGENTS_BY_ID[activeHandoff.toAgent];
                            statusPillText = 'Đang bàn giao';
                            statusPillCls =
                              'bg-purple-500/25 text-purple-100 border-purple-400/55';
                            detailLine = `Đang bàn giao sang ${nextCfg.shortName}: ${activeHandoff.payloadSummary}`;
                          } else if (isCurrentOnAgent || step?.status === 'running') {
                            statusPillText =
                              agRt?.state === 'thinking'
                                ? 'Đang phân tích'
                                : 'Đang xử lý';
                            statusPillCls =
                              'bg-sky-500/25 text-sky-100 border-sky-400/60 animate-pulse';
                            detailLine =
                              agRt?.currentActivity ||
                              step?.liveActivity ||
                              step?.summary ||
                              'Đang xử lý công đoạn...';
                          } else if (isQueuedHere) {
                            statusPillText = 'Đang chờ lượt';
                            statusPillCls =
                              'bg-amber-500/20 text-amber-200 border-amber-400/45';
                            detailLine = `Đang xếp hàng tại Phòng 0${ag.stepNumber} (${ag.nameVi}) chờ lượt xử lý.`;
                          } else if (step?.status === 'failed') {
                            statusPillText = 'Gặp lỗi';
                            statusPillCls =
                              'bg-rose-500/25 text-rose-100 border-rose-400/55';
                            detailLine = step.error || step.summary || 'Lỗi thực thi bước này.';
                          } else if (step?.status === 'completed') {
                            statusPillText = 'Hoàn tất';
                            statusPillCls =
                              'bg-emerald-500/20 text-emerald-200 border-emerald-400/45';
                            detailLine =
                              step.summary ||
                              `Đã hoàn thành bước ${ag.stepNumber}.`;
                          }

                          const liveElapsedMs =
                            (isCurrentOnAgent || step?.status === 'running') &&
                            step?.startedAt
                              ? Math.max(0, nowMs - step.startedAt)
                              : step?.durationMs || 0;

                          const outputPreview =
                            step?.status === 'completed' && step.content
                              ? extractAnalysisPreview(step.content)
                              : '';

                          return (
                            <div
                              key={ag.id}
                              className={`p-2 rounded-lg border text-[10.5px] space-y-1.5 transition ${
                                isCurrentOnAgent || step?.status === 'running'
                                  ? 'bg-sky-500/15 border-sky-400/55'
                                  : isQaPause || isApprovalPause
                                    ? 'bg-amber-500/15 border-amber-400/55'
                                    : step?.status === 'completed'
                                      ? 'bg-emerald-500/[0.07] border-emerald-400/25'
                                      : 'bg-black/15 border-white/10'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{
                                      backgroundColor: ag.color,
                                      boxShadow:
                                        isCurrentOnAgent || step?.status === 'running'
                                          ? `0 0 8px ${ag.color}`
                                          : undefined,
                                    }}
                                  />
                                  <span className="font-bold text-slate-100 truncate">
                                    {ag.stepNumber}. {ag.nameVi}
                                  </span>
                                  <span className="px-1 py-0 rounded bg-white/10 text-[9px] font-mono text-cyan-200 hidden sm:inline shrink-0">
                                    {step?.modelUsed || resolveAgentModel(config, ag.id)}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {liveElapsedMs > 0 && (
                                    <span className="font-mono text-[9.5px] text-slate-300 tabular-nums">
                                      {formatDurationVi(liveElapsedMs)}
                                    </span>
                                  )}
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border ${statusPillCls}`}
                                  >
                                    {statusPillText}
                                  </span>
                                </div>
                              </div>

                              {/* 1. ĐẦU VÀO (YÊU CẦU) */}
                              <div className="p-1.5 rounded bg-black/25 border border-white/10 space-y-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-[9.5px] font-bold text-cyan-200 truncate">
                                    Đầu vào · {ioSnap.inputSourceLabel}
                                  </span>
                                  {inputDetailText && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedInputs((prev) => ({
                                          ...prev,
                                          [ioKey]: !prev[ioKey],
                                        }))
                                      }
                                      className="text-[9px] font-semibold text-cyan-300 hover:underline shrink-0"
                                    >
                                      {isInputExpanded ? 'Thu gọn' : 'Xem đủ đầu vào'}
                                    </button>
                                  )}
                                </div>
                                {isInputExpanded ? (
                                  <pre className="whitespace-pre-wrap break-words font-sans text-[10px] text-slate-200 leading-relaxed max-h-36 overflow-y-auto tactical-scroll">
                                    {inputDetailText}
                                  </pre>
                                ) : (
                                  <div className="text-[10px] text-slate-200/90 leading-snug line-clamp-2">
                                    {inputSummaryText}
                                  </div>
                                )}
                              </div>

                              {/* 2. MŨI TÊN CHUYỂN TIẾP (›) + KẾT QUẢ SAU KHI PHÂN TÍCH */}
                              <div className="p-1.5 rounded bg-white/[0.04] border border-white/10 space-y-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="flex items-center gap-1 text-[9.5px] font-bold text-emerald-200">
                                    <ArrowRight className="w-3 h-3 text-amber-300 shrink-0" />
                                    <span>
                                      {isCurrentOnAgent || step?.status === 'running'
                                        ? 'Đang phân tích...'
                                        : step?.status === 'completed' ||
                                            isQaPause ||
                                            isApprovalPause
                                          ? 'Kết quả sau khi phân tích'
                                          : step?.status === 'failed'
                                            ? 'Lỗi khi phân tích'
                                            : 'Chưa phân tích'}
                                    </span>
                                  </span>
                                  {step?.status === 'completed' && step.content && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedOutputs((prev) => ({
                                          ...prev,
                                          [ioKey]: !prev[ioKey],
                                        }))
                                      }
                                      className="text-[9px] font-semibold text-emerald-300 hover:underline shrink-0"
                                    >
                                      {isOutputExpanded
                                        ? 'Thu gọn kết quả'
                                        : 'Xem toàn bộ kết quả'}
                                    </button>
                                  )}
                                </div>

                                <div
                                  className={`text-[10.5px] leading-snug ${
                                    step?.status === 'failed'
                                      ? 'text-rose-200'
                                      : step?.status === 'completed'
                                        ? 'text-slate-100 font-medium'
                                        : 'text-slate-200'
                                  }`}
                                >
                                  {detailLine}
                                </div>

                                {(isCurrentOnAgent || step?.status === 'running') && (
                                  <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                                    <div className="h-full w-2/3 bg-gradient-to-r from-cyan-400 to-sky-300 animate-pulse rounded-full" />
                                  </div>
                                )}

                                {step?.status === 'completed' &&
                                  (isOutputExpanded && step.content ? (
                                    <pre className="whitespace-pre-wrap break-words font-sans text-[10px] text-slate-200/95 leading-relaxed bg-black/25 p-1.5 rounded max-h-48 overflow-y-auto tactical-scroll border border-white/10">
                                      {step.content}
                                    </pre>
                                  ) : (
                                    outputPreview && (
                                      <div className="text-[10px] text-slate-300/90 leading-snug whitespace-pre-line line-clamp-3 bg-black/20 px-1.5 py-1 rounded">
                                        {outputPreview}
                                      </div>
                                    )
                                  ))}
                              </div>

                              {latestLogForStep && (
                                <div className="text-[9.5px] text-slate-300/80 font-mono truncate bg-black/20 px-1.5 py-0.5 rounded">
                                  Log: {latestLogForStep.message}
                                </div>
                              )}

                              <div className="flex items-center justify-between gap-1 pt-0.5">
                                <div className="flex items-center gap-1">
                                  {step?.qualityScore !== undefined && (
                                    <span className="text-[9.5px] font-bold text-emerald-300">
                                      QA: {step.qualityScore}/100
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onInspectAgentStep(task.id, ag.id)}
                                    className="px-1.5 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-100 text-[9.5px] font-semibold flex items-center gap-1"
                                  >
                                    <FileSearch className="w-2.5 h-2.5" />
                                    <span>
                                      {isQaPause
                                        ? 'Xử lý lỗi QA'
                                        : isApprovalPause
                                          ? 'Mở Tổng Duyệt'
                                          : 'Xem chi tiết'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onFocusAgent3D(ag.id)}
                                    className="px-1.5 py-0.5 rounded glass-subcard hover:border-sky-400/50 text-slate-200 text-[9.5px] font-medium flex items-center gap-1"
                                    title="Đưa camera tới phòng ban 3D của Agent này"
                                  >
                                    <Camera className="w-2.5 h-2.5 text-sky-300" />
                                    <span>Soi 3D</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* TAB 2: TẤT CẢ 9 AI AGENTS + QUẢN LÝ DỰ ÁN THEO THỜI GIAN THỰC */
        <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll space-y-2 pr-1">
          {/* Card Quản Lý Dự Án AI */}
          <div className="p-2.5 rounded-xl glass-subcard border border-amber-400/40 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <UserCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="text-xs font-bold text-amber-100 truncate">
                  Quản Lý Dự Án AI · {managerStatus.locationLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => departmentStore.setCameraPreset('manager')}
                className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-100 text-[9.5px] font-semibold flex items-center gap-1 shrink-0"
              >
                <Camera className="w-2.5 h-2.5" />
                <span>Theo dõi 3D</span>
              </button>
            </div>
            <div className="text-[10.5px] text-slate-200">
              {managerStatus.statusText}
            </div>
          </div>

          {AGENTS_LIST.map((ag) => {
            const st = agentStatuses[ag.id];
            const stateMeta =
              AGENT_STATE_VI[st.isSpeaking ? 'speaking' : st.state];
            const elapsedMs = st.activityStartedAt
              ? Math.max(0, nowMs - st.activityStartedAt)
              : 0;

            return (
              <div
                key={ag.id}
                className={`p-2.5 rounded-xl border space-y-1.5 transition ${
                  st.state !== 'idle'
                    ? 'bg-sky-500/15 border-sky-400/55'
                    : 'glass-subcard border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: ag.color,
                        boxShadow:
                          st.state !== 'idle' ? `0 0 8px ${ag.color}` : undefined,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-slate-100 truncate">
                        {ag.stepNumber}. {ag.nameVi}
                      </div>
                      <div className="text-[9.5px] text-slate-400 truncate">
                        {ag.roleSubtitle}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold border shrink-0 ${stateMeta.cls}`}
                  >
                    {stateMeta.text}
                  </span>
                </div>

                {st.activeTaskTitle && (
                  <div className="text-[10px] text-cyan-200 font-semibold truncate">
                    Nhiệm vụ: {st.activeTaskTitle}
                  </div>
                )}

                {(() => {
                  const activeTask = st.activeTaskId
                    ? tasks.find((t) => t.id === st.activeTaskId)
                    : null;
                  if (!activeTask) return null;
                  const liveIo = buildStepInputSnapshot(
                    activeTask,
                    ag.id,
                    activeTask.steps,
                  );
                  return (
                    <div className="text-[10px] text-cyan-100/90 bg-cyan-500/10 border border-cyan-400/25 px-2 py-1 rounded truncate">
                      <span className="font-bold text-cyan-300">Đầu vào › </span>
                      {liveIo.inputSummary}
                    </div>
                  );
                })()}

                <div className="text-[10.5px] text-slate-200 leading-snug bg-black/20 px-2 py-1 rounded">
                  {st.currentActivity
                    ? st.currentActivity
                    : st.state === 'idle'
                      ? `Đang trực tại Phòng 0${ag.stepNumber} — Sẵn sàng tiếp nhận nhiệm vụ.`
                      : ag.roleSubtitle}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[9.5px] text-slate-300">
                  <span>
                    Chờ: <strong className="text-amber-300">{st.queueCount}</strong> ·
                    Xong:{' '}
                    <strong className="text-emerald-300">
                      {st.tasksCompletedCount}
                    </strong>
                    {elapsedMs > 0 && st.state !== 'idle' && (
                      <>
                        {' '}
                        · Đang chạy:{' '}
                        <strong className="text-cyan-200 font-mono">
                          {formatDurationVi(elapsedMs)}
                        </strong>
                      </>
                    )}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onFocusAgent3D(ag.id)}
                      className="px-1.5 py-0.5 rounded glass-subcard hover:border-cyan-400/50 text-[9.5px] font-semibold text-slate-100 flex items-center gap-1"
                    >
                      <Camera className="w-2.5 h-2.5 text-sky-300" />
                      <span>Soi 3D</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => departmentStore.openDepartmentRoom(ag.id)}
                      className="px-1.5 py-0.5 rounded glass-subcard hover:border-amber-400/50 text-[9.5px] font-semibold text-slate-100 flex items-center gap-1"
                    >
                      <Eye className="w-2.5 h-2.5 text-amber-300" />
                      <span>Thẻ Phòng</span>
                    </button>
                    {st.activeTaskId && (
                      <button
                        type="button"
                        onClick={() =>
                          onInspectAgentStep(st.activeTaskId!, ag.id)
                        }
                        className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/45 text-cyan-100 text-[9.5px] font-semibold"
                      >
                        Báo Cáo
                      </button>
                    )}
                  </div>
                </div>

                {st.lastOutputPreview && (
                  <div className="text-[9.5px] text-slate-300/80 italic truncate">
                    Gần nhất: {st.lastOutputPreview}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
