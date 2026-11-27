// Lucian UX/UI Prompt #083 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#083
import React from 'react';
import { AGENTS_BY_ID } from '../../agents/departmentConfig';
import {
  AGENT_PIPELINE_ORDER,
  AgentRuntimeStatus,
  DepartmentProviderConfig,
  PipelineTask,
} from '../../types/agent';
import {
  computeTaskProgressMetrics,
  formatDurationVi,
} from '../../utils/taskProgressMetrics';
import './lucian-083.css';

interface LucianPipelineProgressCardProps {
  task: PipelineTask;
  config: DepartmentProviderConfig;
  agentStatuses: Record<string, AgentRuntimeStatus>;
  nowMs: number;
  queuePosition: number;
  onInspectReport: () => void;
  onDeleteTask?: () => void;
}

export const LucianPipelineProgressCard: React.FC<LucianPipelineProgressCardProps> = ({
  task,
  config,
  agentStatuses,
  nowMs,
  queuePosition,
  onInspectReport,
  onDeleteTask,
}) => {
  const metrics = computeTaskProgressMetrics(task, config, nowMs, {
    agentStatuses,
    queuePosition,
  });

  const isQueued = task.status === 'queued';
  const isDone = task.status === 'completed';
  const isError =
    task.status === 'failed' || task.status === 'awaiting_qa_decision';

  const pillColor = isQueued
    ? 'var(--ux-warn)'
    : isDone
      ? 'var(--ux-mint)'
      : isError
        ? 'var(--ux-danger)'
        : 'var(--ux-accent)';

  const pillText = isQueued
    ? `Hàng đợi #${queuePosition + 1}`
    : isDone
      ? 'Hoàn thành'
      : task.status === 'awaiting_qa_decision'
        ? 'QA Báo Lỗi'
        : task.status === 'awaiting_approval'
          ? 'Chờ B8'
          : isError
          ? 'Lỗi'
          : `${Math.round(metrics.progressPct)}%`;

  const activeSteps = AGENT_PIPELINE_ORDER.map((id, idx) => {
    const step = task.steps[id];
    const ag = AGENTS_BY_ID[id];
    return {
      id,
      stepNo: idx + 1,
      label: ag?.shortName || id,
      done: Boolean(step && step.completedAt > 0),
      active: task.currentAgentId === id && !isDone,
    };
  });

  const visibleSteps = activeSteps
    .filter((s) => s.done || s.active)
    .slice(-3);

  const progressRatio = Math.max(0, Math.min(1, metrics.progressPct / 100));
  const stepHeadline = Math.min(metrics.totalSteps, metrics.completedSteps + (isDone ? 0 : 1));

  return (
    <div
      className={`ux u083 ${!isQueued ? 'is-det' : ''} ${isDone ? 'is-done' : ''} ${
        isError ? 'is-err' : ''
      }`}
    >
      <div className="u083-h">
        <i aria-hidden="true" />
        <span className="min-w-0">
          <b className="truncate">{task.title}</b>
          <small>
            {task.targetPlatform.toUpperCase()} · B{stepHeadline}/{metrics.totalSteps}
          </small>
        </span>
        <span
          className="u083-pill"
          role="status"
          aria-live="polite"
          style={{ '--c': pillColor } as React.CSSProperties}
        >
          {pillText}
        </span>
      </div>

      <div
        className="u083-trk"
        role="progressbar"
        aria-label="Tiến độ xử lý 9 bước"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isQueued ? undefined : Math.round(metrics.progressPct)}
      >
        <span className="u083-seg a" aria-hidden="true" />
        <span className="u083-seg b" aria-hidden="true" />
        <span
          className="u083-fill"
          aria-hidden="true"
          style={{ '--p': String(progressRatio) } as React.CSSProperties}
        />
      </div>

      <div className="u083-meta">
        <span>
          {isQueued
            ? 'Đang chờ luồng trống trong hàng đợi...'
            : isDone
              ? 'Đã hoàn tất toàn bộ 9 bước & sẵn sàng xuất'
              : metrics.stageLabel}
        </span>
        <span>
          {formatDurationVi(metrics.elapsedMs)}
          {!isDone && metrics.etaMs !== null && metrics.etaMs > 0
            ? ` · còn ~${formatDurationVi(metrics.etaMs)}`
            : ''}
        </span>
      </div>

      {visibleSteps.length > 0 && (
        <ol className="u083-log" aria-label="Nhật ký bước xử lý">
          {visibleSteps.map((st) => (
            <li key={st.id} className={st.done ? 'ok' : ''}>
              <span className="u083-st" aria-hidden="true" />
              <time>B{st.stepNo}</time>
              <span className="truncate">
                {st.label} {st.done ? 'hoàn tất' : 'đang xử lý…'}
              </span>
            </li>
          ))}
        </ol>
      )}

      {(isDone || onDeleteTask) && (
        <div className="flex items-center justify-between gap-2">
          {isDone ? (
            <button
              type="button"
              className="u083-re flex-1"
              onClick={onInspectReport}
            >
              Xem Báo Cáo &amp; Xuất Thành Phẩm →
            </button>
          ) : (
            <span />
          )}
          {onDeleteTask && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteTask();
              }}
              className="mt-1 px-2 py-1 rounded-md border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 text-[10px] font-semibold transition shrink-0"
              title={
                task.status === 'running' ||
                task.status === 'queued' ||
                task.status === 'awaiting_qa_decision' ||
                task.status === 'awaiting_approval'
                  ? 'Dừng và xóa dự án này'
                  : 'Xóa dự án này'
              }
            >
              {task.status === 'running' ||
              task.status === 'queued' ||
              task.status === 'awaiting_qa_decision' ||
              task.status === 'awaiting_approval'
                ? 'Dừng & Xóa'
                : 'Xóa'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
