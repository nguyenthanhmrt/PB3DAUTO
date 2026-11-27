import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Maximize2,
  Minimize2,
  Play,
  Rocket,
  Square,
  Terminal,
  Video,
  X,
} from 'lucide-react';
import {
  AGENTS_BY_ID,
  AGENTS_LIST,
  WORKFLOW_LINK_DESCRIPTIONS,
} from '../agents/departmentConfig';
import { departmentStore } from '../store/departmentStore';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AgentRuntimeStatus,
  DepartmentLogEntry,
  DepartmentProviderConfig,
  HandoffPacket,
  PipelineTask,
  UiCustomizationConfig,
  VisualWorkflowSimState,
} from '../types/agent';
import {
  computeTaskProgressMetrics,
  computeVisualSimMetrics,
  formatDurationVi,
  formatEtaClockVi,
} from '../utils/taskProgressMetrics';

interface WorkflowFlowBarProps {
  agentStatuses: Record<AgentId, AgentRuntimeStatus>;
  handoffPackets: HandoffPacket[];
  selectedTask: PipelineTask | null;
  tasks: PipelineTask[];
  logs: DepartmentLogEntry[];
  config: DepartmentProviderConfig;
  nowMs: number;
  selectedAgentId: AgentId | null;
  visualSim: VisualWorkflowSimState;
  ui: UiCustomizationConfig;
}

type StreamLogFilter = 'all' | 'success' | 'warn_err' | 'task';

export const WorkflowFlowBar: React.FC<WorkflowFlowBarProps> = ({
  agentStatuses,
  handoffPackets,
  selectedTask,
  tasks,
  logs,
  config,
  nowMs,
  selectedAgentId,
  visualSim,
  ui,
}) => {
  const [logStreamOpen, setLogStreamOpen] = useState(false);
  const [logFilter, setLogFilter] = useState<StreamLogFilter>('all');

  const activePacket = handoffPackets[0] || null;
  const activeMessage = visualSim.active
    ? visualSim.label
    : activePacket
      ? `Đang bàn giao: ${activePacket.payloadSummary}`
      : 'Sơ đồ 9 bước: B1→5 Thiết kế → 6. Antigravity → 7. QA → 8. Tổng Duyệt → 9. GitHub';

  const runningTasks = useMemo(
    () => tasks.filter((t) => t.status === 'running'),
    [tasks],
  );
  const queuedTasks = useMemo(
    () => tasks.filter((t) => t.status === 'queued'),
    [tasks],
  );

  const focusTask = useMemo(() => {
    if (
      selectedTask?.status === 'running' ||
      selectedTask?.status === 'awaiting_qa_decision' ||
      selectedTask?.status === 'awaiting_approval'
    ) {
      return selectedTask;
    }
    if (runningTasks.length > 0) return runningTasks[0];
    const waitingGateTask = tasks.find(
      (t) =>
        t.status === 'awaiting_qa_decision' || t.status === 'awaiting_approval',
    );
    if (waitingGateTask) return waitingGateTask;
    if (selectedTask) return selectedTask;
    return tasks[0] || null;
  }, [selectedTask, runningTasks, tasks]);

  const queuePos =
    focusTask && focusTask.status === 'queued'
      ? Math.max(
          0,
          queuedTasks.findIndex((t) => t.id === focusTask.id),
        )
      : 0;

  const taskMetrics = useMemo(() => {
    if (!focusTask) return null;
    return computeTaskProgressMetrics(focusTask, config, nowMs, {
      agentStatuses,
      queuePosition: queuePos,
    });
  }, [focusTask, config, nowMs, agentStatuses, queuePos]);

  const simMetrics = useMemo(
    () => computeVisualSimMetrics(visualSim),
    [visualSim],
  );

  const filteredLogs = useMemo(() => {
    const base = logs.filter((entry) => {
      if (logFilter === 'success') return entry.level === 'success';
      if (logFilter === 'warn_err') {
        return entry.level === 'warning' || entry.level === 'error';
      }
      if (logFilter === 'task' && focusTask) {
        return entry.taskId === focusTask.id;
      }
      return true;
    });
    return base.slice(0, 60);
  }, [logs, logFilter, focusTask]);

  const latestLog = filteredLogs[0] || logs[0] || null;

  const displayPct = visualSim.active
    ? simMetrics.progressPct
    : taskMetrics
      ? taskMetrics.progressPct
      : 0;

  const isRunningOrSim =
    visualSim.active || focusTask?.status === 'running';
  const isWaitingGate =
    !visualSim.active &&
    (focusTask?.status === 'awaiting_qa_decision' ||
      focusTask?.status === 'awaiting_approval');
  const isCompletedTask =
    !visualSim.active && focusTask?.status === 'completed';

  const stageSummaryText = visualSim.active
    ? simMetrics.stageLabel
    : taskMetrics
      ? `${focusTask!.title}: ${taskMetrics.stageLabel}`
      : `Sẵn sàng điều phối ${AGENT_PIPELINE_ORDER.length} trạm kỹ thuật`;

  const etaSummaryText = visualSim.active
    ? `Mô phỏng · Còn ~${formatDurationVi(simMetrics.etaMs)}`
    : !taskMetrics || !focusTask
      ? 'Chưa có tác vụ đang chạy'
      : focusTask.status === 'running' && taskMetrics.etaMs !== null
        ? `Đã chạy ${formatDurationVi(taskMetrics.elapsedMs)} · Còn ~${formatDurationVi(taskMetrics.etaMs)}${
            taskMetrics.estimatedFinishAt
              ? ` (xong ~${formatEtaClockVi(taskMetrics.estimatedFinishAt)})`
              : ''
          }`
        : focusTask.status === 'queued' && taskMetrics.etaMs !== null
          ? `Hàng đợi · Ước tính ~${formatDurationVi(taskMetrics.etaMs)}`
          : focusTask.status === 'awaiting_qa_decision'
            ? `Chờ xử lý lỗi QA · ${formatDurationVi(taskMetrics.elapsedMs)}`
            : focusTask.status === 'awaiting_approval'
              ? `Chờ Tổng Duyệt B8 · ${formatDurationVi(taskMetrics.elapsedMs)}`
              : focusTask.status === 'completed'
                ? `Tổng thời gian: ${formatDurationVi(taskMetrics.elapsedMs)} · Hoàn tất`
                : `Dừng ở ${formatDurationVi(taskMetrics.elapsedMs)}`;

  return (
    <div className="pointer-events-auto ui-themed-surface tactical-glass rounded-2xl px-3 py-2 max-w-full w-full max-w-[1160px] self-center flex flex-col gap-1.5">
      {/* Ngăn mở rộng: Luồng Log Trực Tiếp & Thời Gian Từng Bước */}
      {logStreamOpen && (
        <div className="rounded-xl glass-subcard p-2.5 flex flex-col gap-2 border border-cyan-400/25">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            <div className="flex items-center gap-2 min-w-0">
              <Terminal className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span className="font-bold text-slate-100">
                Luồng Log Trực Tiếp &amp; Tiến Trình Chi Tiết
              </span>
              {focusTask && (
                <span className="text-cyan-300 truncate max-w-[260px]">
                  ({focusTask.title})
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'success', label: 'Thành công' },
                  { id: 'warn_err', label: 'Cảnh báo/Lỗi' },
                  ...(focusTask ? [{ id: 'task', label: 'Tác vụ này' }] : []),
                ] as Array<{ id: StreamLogFilter; label: string }>
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setLogFilter(chip.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold transition ${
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

          {/* Thời gian từng bước B1..B9 của tác vụ đang theo dõi */}
          {focusTask && (
            <div className="grid grid-cols-5 sm:grid-cols-9 gap-1">
              {AGENT_PIPELINE_ORDER.map((id) => {
                const ag = AGENTS_BY_ID[id];
                const step = focusTask.steps[id];
                const isDoneStep = step?.status === 'completed';
                const isRunningStep =
                  focusTask.status === 'running' &&
                  (focusTask.currentAgentId === id || step?.status === 'running');
                const isGatePauseStep =
                  (focusTask.status === 'awaiting_qa_decision' && id === 'QaAgent') ||
                  (focusTask.status === 'awaiting_approval' && id === 'ReviewAgent');
                const stepElapsed =
                  isDoneStep && step
                    ? formatDurationVi(step.durationMs)
                    : isRunningStep && step?.startedAt
                      ? formatDurationVi(Math.max(0, nowMs - step.startedAt))
                      : '--';

                return (
                  <div
                    key={id}
                    className={`px-1.5 py-1 rounded border text-[9.5px] flex items-center justify-between gap-1 ${
                      isGatePauseStep
                        ? 'bg-amber-500/25 border-amber-400/70 text-amber-100 animate-pulse'
                        : isRunningStep
                          ? 'bg-sky-500/20 border-sky-400/60 text-sky-100 animate-pulse'
                          : isDoneStep
                            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                            : 'glass-subcard text-slate-400'
                    }`}
                    title={`${ag.stepNumber}. ${ag.nameVi}`}
                  >
                    <span className="font-bold">B{ag.stepNumber}</span>
                    <span className="font-mono tabular-nums">{stepElapsed}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Danh sách log mới nhất */}
          <div className="max-h-32 overflow-y-auto tactical-scroll space-y-1 pr-1">
            {filteredLogs.length === 0 ? (
              <div className="text-[10.5px] text-slate-400 py-2 text-center">
                Chưa có bản ghi log phù hợp với bộ lọc.
              </div>
            ) : (
              filteredLogs.map((entry) => {
                const ag = entry.agentId ? AGENTS_BY_ID[entry.agentId] : null;
                const dotCls =
                  entry.level === 'error'
                    ? 'bg-rose-400'
                    : entry.level === 'warning'
                      ? 'bg-amber-400'
                      : entry.level === 'success'
                        ? 'bg-emerald-400'
                        : 'bg-cyan-400';

                return (
                  <div
                    key={entry.id}
                    className="flex items-start gap-2 px-2 py-1 rounded glass-subcard text-[10.5px] leading-snug"
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${dotCls}`}
                    />
                    <span className="font-mono text-[9.5px] text-slate-400 shrink-0 mt-0.5 tabular-nums">
                      {formatEtaClockVi(entry.timestamp)}
                    </span>
                    <span className="font-semibold text-cyan-200 shrink-0 mt-0.5">
                      {ag ? `[B${ag.stepNumber}]` : '[Hệ thống]'}
                    </span>
                    <span className="text-slate-100 break-words min-w-0">
                      {entry.message}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Dải Thông Tin Trực Tiếp: Tiến trình · % hoàn thành · Estimate ETA · Log inline */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl glass-subcard text-[10.5px]">
        {/* 1. Tiến trình */}
        <div className="flex items-center gap-2 min-w-0 flex-1 basis-[220px]">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isRunningOrSim
                ? 'bg-sky-400 animate-pulse'
                : isWaitingGate
                  ? focusTask?.status === 'awaiting_qa_decision'
                    ? 'bg-rose-400 animate-ping'
                    : 'bg-amber-400 animate-ping'
                  : isCompletedTask
                    ? 'bg-emerald-400'
                    : focusTask?.status === 'queued'
                      ? 'bg-amber-400'
                      : 'bg-slate-400'
            }`}
          />
          <Activity className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span
            className="font-semibold text-slate-100 truncate"
            title={stageSummaryText}
          >
            {stageSummaryText}
          </span>
          {runningTasks.length + queuedTasks.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[9.5px] font-semibold shrink-0 tabular-nums">
              Chạy {runningTasks.length}
              {queuedTasks.length > 0 ? ` · Chờ ${queuedTasks.length}` : ''}
            </span>
          )}
        </div>

        {/* 2. % Hoàn thành & 3. Estimate Thời Gian Hoàn Thành */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5">
            <div className="w-20 sm:w-28 h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  isCompletedTask
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                    : focusTask?.status === 'failed'
                      ? 'bg-gradient-to-r from-rose-400 to-amber-400'
                      : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                }`}
                style={{ width: `${displayPct}%` }}
              />
            </div>
            <span className="font-bold font-mono tabular-nums text-cyan-200 min-w-[34px] text-right">
              {displayPct}%
            </span>
          </div>

          <div className="flex items-center gap-1 text-slate-200 font-mono tabular-nums text-[10px]">
            <Clock className="w-3 h-3 text-amber-300 shrink-0" />
            <span>{etaSummaryText}</span>
          </div>
        </div>

        {/* 4. Ticker Log mới nhất & Nút mở rộng Luồng Log */}
        <div className="flex items-center gap-2 min-w-0 justify-end">
          {latestLog && (
            <span
              className="hidden lg:inline-block truncate max-w-[260px] text-[10px] text-slate-300"
              title={latestLog.message}
            >
              [{formatEtaClockVi(latestLog.timestamp)}] {latestLog.message}
            </span>
          )}
          <button
            type="button"
            aria-expanded={logStreamOpen}
            onClick={() => setLogStreamOpen((v) => !v)}
            className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold flex items-center gap-1 transition shrink-0 ${
              logStreamOpen
                ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100'
                : 'glass-subcard border-white/20 text-slate-200 hover:border-cyan-400/50'
            }`}
            title="Mở hoặc thu gọn luồng log chi tiết & thời gian từng bước"
          >
            <Terminal className="w-3 h-3 text-cyan-300" />
            <span>Luồng Log ({logs.length})</span>
            {logStreamOpen ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronUp className="w-3 h-3" />
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              departmentStore.updateUiConfig({
                workflowBarCollapsed: !ui.workflowBarCollapsed,
              })
            }
            className="p-1 rounded-lg glass-subcard border border-white/15 hover:border-cyan-400/50 text-slate-300 hover:text-cyan-200 transition shrink-0"
            title={
              ui.workflowBarCollapsed
                ? 'Mở rộng Sơ Đồ 9 Bước'
                : 'Thu gọn Sơ Đồ 9 Bước xuống 1 dòng'
            }
          >
            {ui.workflowBarCollapsed ? (
              <Maximize2 className="w-3 h-3" />
            ) : (
              <Minimize2 className="w-3 h-3" />
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              departmentStore.updateUiConfig({ showWorkflowBar: false })
            }
            className="p-1 rounded-lg glass-subcard border border-white/15 hover:bg-rose-500/25 hover:border-rose-400/55 text-slate-300 hover:text-rose-100 transition shrink-0"
            title="Đóng Sơ Đồ 9 Bước (có thể mở lại trên Cài đặt View)"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Dòng giữa: Sơ đồ 9 nút liên kết mũi tên động */}
      {!ui.workflowBarCollapsed && ui.showWorkflowDiagram && (
        <div className="flex items-center gap-1 overflow-x-auto tactical-scroll pb-0.5">
        {AGENTS_LIST.map((agent, idx) => {
          const st = agentStatuses[agent.id];
          const stepStatus = focusTask?.steps[agent.id]?.status;
          const isWaitingHere =
            (focusTask?.status === 'awaiting_qa_decision' && agent.id === 'QaAgent') ||
            (focusTask?.status === 'awaiting_approval' && agent.id === 'ReviewAgent');
          const isRunningNow =
            st?.state === 'thinking' ||
            st?.state === 'working' ||
            st?.state === 'handoff';
          const isDone = st?.state === 'done' || stepStatus === 'completed';
          const isSelected = selectedAgentId === agent.id;

          const nextAgent = AGENTS_LIST[idx + 1];
          const isEdgeHandoff =
            nextAgent &&
            handoffPackets.some(
              (p) => p.fromAgent === agent.id && p.toAgent === nextAgent.id,
            );
          const isEdgeDone =
            nextAgent &&
            focusTask?.steps[agent.id]?.status === 'completed' &&
            focusTask?.steps[nextAgent.id]?.status === 'completed';

          return (
            <React.Fragment key={agent.id}>
              <button
                type="button"
                onClick={() => departmentStore.setCameraPreset(agent.id)}
                className={`px-2 py-1 rounded-lg border text-[10.5px] font-semibold shrink-0 flex items-center gap-1.5 transition ${
                  isWaitingHere
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100 shadow-md shadow-amber-500/25 animate-pulse'
                    : isRunningNow
                      ? 'bg-sky-500/25 border-sky-400 text-sky-100 shadow-md shadow-sky-500/20'
                      : isSelected
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                        : isDone
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                          : 'glass-subcard text-slate-200 hover:border-white/40'
                }`}
                title={`${agent.stepNumber}. ${agent.nameVi} — ${agent.roleSubtitle}`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${isRunningNow || isWaitingHere ? 'animate-ping' : ''}`}
                  style={{ backgroundColor: agent.color }}
                />
                {agent.id === 'AntigravityAgent' && (
                  <Rocket className="w-3 h-3 shrink-0 text-violet-300" />
                )}
                {agent.id === 'ReviewAgent' && (
                  <ClipboardCheck className="w-3 h-3 shrink-0 text-amber-300" />
                )}
                <span>{agent.shortName}</span>
                {st && st.queueCount > 0 && (
                  <span className="px-1 rounded bg-amber-400 text-slate-950 text-[9px] font-bold">
                    {st.queueCount}
                  </span>
                )}
              </button>

              {nextAgent && (
                <div
                  className="flex items-center shrink-0 px-0.5"
                  title={WORKFLOW_LINK_DESCRIPTIONS[idx] || ''}
                >
                  <svg width="22" height="12" viewBox="0 0 22 12" className="overflow-visible">
                    <line
                      x1="0"
                      y1="6"
                      x2="16"
                      y2="6"
                      stroke={
                        isEdgeHandoff
                          ? '#38BDF8'
                          : isEdgeDone
                            ? '#10B981'
                            : agent.color
                      }
                      strokeWidth={isEdgeHandoff ? '2.5' : '1.6'}
                      strokeOpacity={isEdgeHandoff ? 1 : isEdgeDone ? 0.9 : 0.45}
                      className={isEdgeHandoff ? 'workflow-dash-active' : ''}
                    />
                  </svg>
                  <ArrowRight
                    className="w-3 h-3 -ml-1.5"
                    style={{
                      color: isEdgeHandoff
                        ? '#38BDF8'
                        : isEdgeDone
                          ? '#10B981'
                          : agent.color,
                    }}
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}
        </div>
      )}

      {/* Dòng dưới: Thanh điều khiển Mô phỏng trực quan & Camera theo luồng */}
      {!ui.workflowBarCollapsed && ui.showWorkflowSimControls && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10 text-[10.5px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() =>
                visualSim.active
                  ? departmentStore.stopVisualWorkflowSim()
                  : void departmentStore.startVisualWorkflowSim()
              }
              className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1.5 transition shrink-0 ${
                visualSim.active
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 hover:from-cyan-300 hover:to-sky-300'
              }`}
            >
              {visualSim.active ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>Dừng mô phỏng</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  <span>Mô Phỏng Luồng</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-0.5 glass-subcard rounded-lg p-0.5 shrink-0">
              {([0.5, 1, 2] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => departmentStore.setVisualSimSpeed(spd)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition ${
                    visualSim.speed === spd
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                departmentStore.updateUiConfig({
                  autoFollowWorkflow: !ui.autoFollowWorkflow,
                })
              }
              className={`px-2 py-1 rounded-lg border flex items-center gap-1 font-medium transition shrink-0 ${
                ui.autoFollowWorkflow
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                  : 'glass-subcard text-slate-300 hover:text-white'
              }`}
              title="Tự động di chuyển camera 3D theo Agent đang làm việc"
            >
              <Video className="w-3 h-3" />
              <span>Camera theo luồng</span>
            </button>
          </div>

          <div className="text-slate-300 truncate max-w-[420px]">
            {activeMessage}
          </div>
        </div>
      )}
    </div>
  );
};
