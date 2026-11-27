import { AGENTS_BY_ID } from '../agents/departmentConfig';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AgentRuntimeStatus,
  DepartmentProviderConfig,
  PipelineTask,
  VisualWorkflowSimState,
} from '../types/agent';

export interface TaskProgressMetrics {
  completedSteps: number;
  totalSteps: number;
  progressPct: number;
  elapsedMs: number;
  etaMs: number | null;
  estimatedTotalMs: number;
  estimatedFinishAt: number | null;
  stageLabel: string;
  speedRatio: number;
}

export interface VisualSimProgressMetrics {
  completedSteps: number;
  totalSteps: number;
  progressPct: number;
  etaMs: number;
  stageLabel: string;
}

export function formatDurationVi(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '--';
  if (ms === 0) return '0s';
  if (ms < 1000) return '< 1s';

  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;

  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (hrs > 0) {
    return `${hrs}g ${String(mins).padStart(2, '0')}p`;
  }
  return `${mins}p ${String(secs).padStart(2, '0')}s`;
}

export function formatEtaClockVi(epochMs: number): string {
  if (!Number.isFinite(epochMs) || epochMs <= 0) return '--:--:--';
  return new Date(epochMs).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function estimateBaselineStepMs(
  agentId: AgentId,
  config: DepartmentProviderConfig,
): number {
  const agent = AGENTS_BY_ID[agentId];
  let baseMs: number;

  if (config.activeProvider === 'gemini') {
    baseMs = 7700;
  } else if (config.activeProvider === 'ollama') {
    baseMs = 12700;
  } else {
    baseMs = (agent?.simDurationMs ?? 1500) + 1170;
  }

  if (agentId === 'AntigravityAgent') {
    const agyTimeoutSec = config.antigravity?.agyTimeoutSec || 300;
    baseMs += config.antigravity?.autoInvokeAgy
      ? Math.min(agyTimeoutSec * 200, 28000)
      : 1200;
  } else if (agentId === 'QaAgent') {
    baseMs += 900;
  } else if (agentId === 'ReviewAgent') {
    baseMs += 600;
  } else if (agentId === 'GitHubAgent') {
    baseMs += 900;
  }

  return baseMs;
}

export function computeTaskProgressMetrics(
  task: PipelineTask,
  config: DepartmentProviderConfig,
  nowMs: number,
  options?: {
    agentStatuses?: Record<AgentId, AgentRuntimeStatus>;
    queuePosition?: number;
  },
): TaskProgressMetrics {
  const totalSteps = AGENT_PIPELINE_ORDER.length;
  const completedSteps = AGENT_PIPELINE_ORDER.filter(
    (id) => task.steps[id]?.status === 'completed',
  ).length;

  let actualCompletedMs = 0;
  let baselineCompletedMs = 0;
  for (const id of AGENT_PIPELINE_ORDER) {
    if (id === 'AntigravityAgent') continue;
    const step = task.steps[id];
    if (step?.status === 'completed' && step.durationMs > 0) {
      actualCompletedMs += step.durationMs;
      baselineCompletedMs += estimateBaselineStepMs(id, config);
    }
  }

  const rawRatio =
    baselineCompletedMs > 0 ? actualCompletedMs / baselineCompletedMs : 1;
  const speedRatio =
    baselineCompletedMs > 0
      ? Math.min(3.0, Math.max(0.45, 0.45 + 0.55 * rawRatio))
      : 1;

  const scaledStepMs = (id: AgentId): number => {
    const base = estimateBaselineStepMs(id, config);
    if (id === 'AntigravityAgent' && config.antigravity?.autoInvokeAgy) {
      return Math.round(base * Math.max(0.85, speedRatio));
    }
    return Math.round(base * speedRatio);
  };

  const estimatedTotalMs = AGENT_PIPELINE_ORDER.reduce(
    (sum, id) => sum + scaledStepMs(id),
    0,
  );

  if (task.status === 'completed') {
    const elapsedMs = Math.max(
      0,
      (task.completedAt ?? nowMs) - (task.startedAt ?? task.createdAt ?? nowMs),
    );
    return {
      completedSteps: totalSteps,
      totalSteps,
      progressPct: 100,
      elapsedMs,
      etaMs: 0,
      estimatedTotalMs: elapsedMs > 0 ? elapsedMs : estimatedTotalMs,
      estimatedFinishAt: null,
      stageLabel: `Hoàn thành ${totalSteps}/${totalSteps} bước`,
      speedRatio,
    };
  }

  if (task.status === 'awaiting_qa_decision' || task.status === 'awaiting_approval') {
    const elapsedMs = task.startedAt ? Math.max(0, nowMs - task.startedAt) : 0;
    const errCount =
      task.qaVerification?.errorDetails?.length ||
      task.qaVerification?.issues?.length ||
      0;
    return {
      completedSteps,
      totalSteps,
      progressPct: Math.min(
        95,
        Math.max(10, Math.round((completedSteps / totalSteps) * 100)),
      ),
      elapsedMs,
      etaMs: null,
      estimatedTotalMs,
      estimatedFinishAt: null,
      stageLabel:
        task.status === 'awaiting_qa_decision'
          ? `B7/${totalSteps} · QA phát hiện ${errCount} lỗi · Chờ chọn Sửa hoặc Tổng Duyệt`
          : `B8/${totalSteps} · Tổng Duyệt · Chờ Prompt sửa hoặc Duyệt GitHub`,
      speedRatio,
    };
  }

  if (task.status === 'failed' || task.status === 'cancelled') {
    const elapsedMs = task.startedAt
      ? Math.max(0, (task.completedAt ?? nowMs) - task.startedAt)
      : 0;
    return {
      completedSteps,
      totalSteps,
      progressPct: Math.round((completedSteps / totalSteps) * 100),
      elapsedMs,
      etaMs: null,
      estimatedTotalMs,
      estimatedFinishAt: null,
      stageLabel:
        task.status === 'failed' ? 'Tác vụ gặp lỗi' : 'Đã hủy tác vụ',
      speedRatio,
    };
  }

  if (task.status === 'queued') {
    const concurrency = Math.max(1, config.maxConcurrency || 1);
    const queuePos = Math.max(0, options?.queuePosition ?? 0);
    const queueAheadMs =
      queuePos > 0
        ? Math.round((queuePos / concurrency) * (estimatedTotalMs * 0.45))
        : 0;
    const etaMs = estimatedTotalMs + queueAheadMs;
    return {
      completedSteps: 0,
      totalSteps,
      progressPct: 0,
      elapsedMs: 0,
      etaMs,
      estimatedTotalMs,
      estimatedFinishAt: nowMs + etaMs,
      stageLabel:
        queuePos > 0
          ? `Đang chờ hàng đợi (#${queuePos + 1})`
          : 'Đang chờ điều phối',
      speedRatio,
    };
  }

  // task.status === 'running'
  const startedAt = task.startedAt ?? task.createdAt ?? nowMs;
  const elapsedMs = Math.max(0, nowMs - startedAt);
  const currentAgentId =
    task.currentAgentId ?? AGENT_PIPELINE_ORDER[task.currentStepIndex] ?? null;
  const activeIdx = currentAgentId
    ? AGENT_PIPELINE_ORDER.indexOf(currentAgentId)
    : Math.min(totalSteps - 1, Math.max(0, task.currentStepIndex));

  const activeStep = currentAgentId ? task.steps[currentAgentId] : undefined;
  const activeEstMs = currentAgentId ? scaledStepMs(currentAgentId) : 2500;
  const activeStartedAt = activeStep?.startedAt ?? startedAt;
  const activeElapsedMs = Math.max(0, nowMs - activeStartedAt);
  const ratio = activeEstMs > 0 ? activeElapsedMs / activeEstMs : 0;

  const activeFrac =
    ratio <= 0.85
      ? Math.max(0.05, ratio)
      : 0.85 + 0.09 * (1 - Math.exp(-(ratio - 0.85) * 1.4));

  const effectiveCompleted = Math.min(totalSteps - 1, completedSteps);
  const progressPct = Math.min(
    99,
    Math.max(1, Math.round(((effectiveCompleted + activeFrac) / totalSteps) * 100)),
  );

  const currentRemMs =
    activeElapsedMs < activeEstMs
      ? Math.max(500, activeEstMs - activeElapsedMs)
      : Math.max(1500, Math.round(activeEstMs * 0.25));

  let laterRemMs = 0;
  for (let i = Math.max(0, activeIdx) + 1; i < totalSteps; i += 1) {
    laterRemMs += scaledStepMs(AGENT_PIPELINE_ORDER[i]);
  }
  const etaMs = currentRemMs + laterRemMs;

  let stageLabel = 'Đang xử lý quy trình';
  if (currentAgentId) {
    const ag = AGENTS_BY_ID[currentAgentId];
    const rt = options?.agentStatuses?.[currentAgentId];
    let phaseText = 'Đang xử lý';
    if (
      currentAgentId === 'AntigravityAgent' &&
      task.antigravityExportInfo?.agyStatus === 'running'
    ) {
      phaseText = 'Đang chạy agy CLI';
    } else if (rt?.activeTaskId === task.id && rt.state === 'handoff') {
      phaseText = 'Đang bàn giao';
    } else if (rt?.activeTaskId === task.id && rt.state === 'thinking') {
      phaseText = 'Đang phân tích';
    } else if (rt?.activeTaskId === task.id && rt.state === 'working') {
      phaseText = 'Đang xử lý';
    }
    stageLabel = `B${ag.stepNumber}/${totalSteps} · ${ag.nameVi} · ${phaseText}`;
  }

  return {
    completedSteps,
    totalSteps,
    progressPct,
    elapsedMs,
    etaMs,
    estimatedTotalMs: Math.max(elapsedMs + etaMs, estimatedTotalMs),
    estimatedFinishAt: nowMs + etaMs,
    stageLabel,
    speedRatio,
  };
}

export function computeVisualSimMetrics(
  visualSim: VisualWorkflowSimState,
): VisualSimProgressMetrics {
  const totalSteps = AGENT_PIPELINE_ORDER.length;
  if (!visualSim.active) {
    return {
      completedSteps: 0,
      totalSteps,
      progressPct: 0,
      etaMs: 0,
      stageLabel: 'Sẵn sàng mô phỏng',
    };
  }

  const idx = Math.min(totalSteps - 1, Math.max(0, visualSim.stepIndex));
  const frac = visualSim.phase === 'handoff' ? 0.85 : 0.45;
  const progressPct = Math.min(
    99,
    Math.max(5, Math.round(((idx + frac) / totalSteps) * 100)),
  );
  const perStepMs = Math.round(2050 / (visualSim.speed || 1));
  const etaMs = Math.max(600, Math.round((totalSteps - idx - frac) * perStepMs));
  const ag = AGENTS_BY_ID[AGENT_PIPELINE_ORDER[idx]];

  return {
    completedSteps: idx,
    totalSteps,
    progressPct,
    etaMs,
    stageLabel:
      visualSim.label || `Mô phỏng B${idx + 1}/${totalSteps} · ${ag.nameVi}`,
  };
}
