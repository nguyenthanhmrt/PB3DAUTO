import { describe, expect, it } from 'vitest';
import { createDefaultProviderConfig } from '../../agents/departmentConfig';
import { AGENT_PIPELINE_ORDER, AgentId, PipelineTask } from '../../types/agent';
import {
  computeTaskProgressMetrics,
  estimateBaselineStepMs,
  formatDurationVi,
} from '../taskProgressMetrics';

function makeBaseTask(overrides: Partial<PipelineTask> = {}): PipelineTask {
  return {
    id: 'task-metrics-1',
    title: 'Test Metrics Pipeline',
    prompt: 'Xây dựng ứng dụng mẫu',
    targetPlatform: 'both',
    createdAt: 1700000000000,
    startedAt: 1700000000000,
    completedAt: null,
    status: 'running',
    currentStepIndex: 2,
    currentAgentId: 'CoderAgent',
    steps: {},
    qualityScore: null,
    ...overrides,
  };
}

describe('taskProgressMetrics', () => {
  it('formats durations across <1s, seconds, minutes, and hours in Vietnamese', () => {
    expect(formatDurationVi(0)).toBe('0s');
    expect(formatDurationVi(450)).toBe('< 1s');
    expect(formatDurationVi(14200)).toBe('14s');
    expect(formatDurationVi(85000)).toBe('1p 25s');
    expect(formatDurationVi(3900000)).toBe('1g 05p');
  });

  it('computes queued ETA and 0% progress before execution starts', () => {
    const cfg = createDefaultProviderConfig();
    cfg.antigravity.autoInvokeAgy = false;

    const queuedTask = makeBaseTask({
      status: 'queued',
      startedAt: null,
      currentStepIndex: 0,
      currentAgentId: null,
    });

    const m0 = computeTaskProgressMetrics(queuedTask, cfg, 1700000005000, {
      queuePosition: 0,
    });
    const m2 = computeTaskProgressMetrics(queuedTask, cfg, 1700000005000, {
      queuePosition: 2,
    });

    expect(m0.progressPct).toBe(0);
    expect(m0.elapsedMs).toBe(0);
    expect(m0.etaMs).toBeGreaterThan(0);
    expect(m2.etaMs!).toBeGreaterThan(m0.etaMs!);
  });

  it('computes smooth intra-step progress % and positive ETA while running', () => {
    const cfg = createDefaultProviderConfig();
    cfg.activeProvider = 'simulation';
    cfg.antigravity.autoInvokeAgy = false;

    const task = makeBaseTask({
      currentStepIndex: 2,
      currentAgentId: 'CoderAgent',
      steps: {
        IdeaAgent: {
          agentId: 'IdeaAgent',
          agentNameVi: 'Kiến Trúc Sư Ý Tưởng',
          stepNumber: 1,
          status: 'completed',
          providerUsed: 'simulation',
          modelUsed: 'sim',
          usedFallback: false,
          startedAt: 1700000000000,
          completedAt: 1700000002500,
          durationMs: 2500,
          summary: 'done 1',
          content: '',
        },
        EditorAgent: {
          agentId: 'EditorAgent',
          agentNameVi: 'Biên Tập Viên Yêu Cầu',
          stepNumber: 2,
          status: 'completed',
          providerUsed: 'simulation',
          modelUsed: 'sim',
          usedFallback: false,
          startedAt: 1700000002500,
          completedAt: 1700000005000,
          durationMs: 2500,
          summary: 'done 2',
          content: '',
        },
        CoderAgent: {
          agentId: 'CoderAgent',
          agentNameVi: 'Kỹ Sư Lõi Hệ Thống',
          stepNumber: 3,
          status: 'running',
          providerUsed: 'simulation',
          modelUsed: 'sim',
          usedFallback: false,
          startedAt: 1700000005000,
          completedAt: 1700000005000,
          durationMs: 0,
          summary: '',
          content: '',
        },
      },
    });

    const mEarly = computeTaskProgressMetrics(task, cfg, 1700000005600);
    const mMid = computeTaskProgressMetrics(task, cfg, 1700000007200);

    expect(mEarly.completedSteps).toBe(2);
    expect(mEarly.progressPct).toBeGreaterThanOrEqual(20);
    expect(mEarly.progressPct).toBeLessThan(99);
    expect(mMid.progressPct).toBeGreaterThan(mEarly.progressPct);
    expect(mMid.etaMs).not.toBeNull();
    expect(mMid.etaMs!).toBeGreaterThan(0);
    expect(mMid.estimatedFinishAt).toBe(1700000007200 + mMid.etaMs!);
  });

  it('adapts ETA faster or slower based on completed step durations', () => {
    const cfg = createDefaultProviderConfig();
    cfg.activeProvider = 'gemini';
    cfg.antigravity.autoInvokeAgy = false;

    const makeWithDuration = (durationMs: number) =>
      makeBaseTask({
        currentStepIndex: 1,
        currentAgentId: 'EditorAgent',
        steps: {
          IdeaAgent: {
            agentId: 'IdeaAgent',
            agentNameVi: 'Kiến Trúc Sư Ý Tưởng',
            stepNumber: 1,
            status: 'completed',
            providerUsed: 'gemini',
            modelUsed: 'gemini-2.5-flash',
            usedFallback: false,
            startedAt: 1700000000000,
            completedAt: 1700000000000 + durationMs,
            durationMs,
            summary: 'ok',
            content: '',
          },
          EditorAgent: {
            agentId: 'EditorAgent',
            agentNameVi: 'Biên Tập Viên Yêu Cầu',
            stepNumber: 2,
            status: 'running',
            providerUsed: 'gemini',
            modelUsed: 'gemini-2.5-flash',
            usedFallback: false,
            startedAt: 1700000000000 + durationMs,
            completedAt: 1700000000000 + durationMs,
            durationMs: 0,
            summary: '',
            content: '',
          },
        },
      });

    const fastMetrics = computeTaskProgressMetrics(
      makeWithDuration(2000),
      cfg,
      1700000003000,
    );
    const slowMetrics = computeTaskProgressMetrics(
      makeWithDuration(18000),
      cfg,
      1700000019000,
    );

    expect(fastMetrics.speedRatio).toBeLessThan(1);
    expect(slowMetrics.speedRatio).toBeGreaterThan(1);
    expect(slowMetrics.etaMs!).toBeGreaterThan(fastMetrics.etaMs!);
  });

  it('handles completed, failed, cancelled tasks and agy baseline difference', () => {
    const cfg = createDefaultProviderConfig();
    const withAgy = estimateBaselineStepMs('AntigravityAgent', cfg);
    cfg.antigravity.autoInvokeAgy = false;
    const withoutAgy = estimateBaselineStepMs('AntigravityAgent', cfg);
    expect(withAgy).toBeGreaterThan(withoutAgy);

    const allCompletedSteps = Object.fromEntries(
      AGENT_PIPELINE_ORDER.map((id: AgentId, idx) => [
        id,
        {
          agentId: id,
          agentNameVi: id,
          stepNumber: idx + 1,
          status: 'completed',
          providerUsed: 'simulation',
          modelUsed: 'sim',
          usedFallback: false,
          startedAt: 1700000000000,
          completedAt: 1700000001000,
          durationMs: 1000,
          summary: 'ok',
          content: '',
        },
      ]),
    );

    const doneTask = makeBaseTask({
      status: 'completed',
      startedAt: 1700000000000,
      completedAt: 1700000018000,
      steps: allCompletedSteps,
    });
    const doneMetrics = computeTaskProgressMetrics(doneTask, cfg, 1700000050000);
    expect(doneMetrics.progressPct).toBe(100);
    expect(doneMetrics.etaMs).toBe(0);
    expect(doneMetrics.elapsedMs).toBe(18000);
    expect(doneMetrics.estimatedFinishAt).toBeNull();

    const failedMetrics = computeTaskProgressMetrics(
      makeBaseTask({
        status: 'failed',
        startedAt: 1700000000000,
        completedAt: 1700000009000,
      }),
      cfg,
      1700000050000,
    );
    expect(failedMetrics.etaMs).toBeNull();
    expect(failedMetrics.elapsedMs).toBe(9000);

    const cancelledMetrics = computeTaskProgressMetrics(
      makeBaseTask({
        status: 'cancelled',
        startedAt: 1700000000000,
        completedAt: 1700000004000,
      }),
      cfg,
      1700000050000,
    );
    expect(cancelledMetrics.etaMs).toBeNull();
    expect(cancelledMetrics.elapsedMs).toBe(4000);
  });

  it('computes stage labels and null ETA when paused at QA Errors (B7) or Tổng Duyệt (B8)', () => {
    const cfg = createDefaultProviderConfig();
    const qaPaused = computeTaskProgressMetrics(
      makeBaseTask({
        status: 'awaiting_qa_decision',
        startedAt: 1700000000000,
        currentStepIndex: 6,
        currentAgentId: 'QaAgent',
        qaVerification: {
          passed: false,
          score: 64,
          summary: 'Lỗi',
          checkedAt: 1700000010000,
          checks: [],
          issues: ['e1', 'e2'],
          errorDetails: [
            {
              id: '1',
              code: 'QA-1',
              category: 'test',
              severity: 'error',
              title: 't1',
              message: 'm1',
              suggestedFix: 'f1',
            },
            {
              id: '2',
              code: 'QA-2',
              category: 'typecheck',
              severity: 'warning',
              title: 't2',
              message: 'm2',
              suggestedFix: 'f2',
            },
          ],
          workspaceFileCount: 2,
          codeFileCount: 1,
        },
      }),
      cfg,
      1700000012000,
    );
    expect(qaPaused.etaMs).toBeNull();
    expect(qaPaused.stageLabel).toContain('B7/9');
    expect(qaPaused.stageLabel).toContain('2 lỗi');

    const reviewPaused = computeTaskProgressMetrics(
      makeBaseTask({
        status: 'awaiting_approval',
        startedAt: 1700000000000,
        currentStepIndex: 7,
        currentAgentId: 'ReviewAgent',
      }),
      cfg,
      1700000015000,
    );
    expect(reviewPaused.etaMs).toBeNull();
    expect(reviewPaused.stageLabel).toContain('B8/9');
    expect(reviewPaused.stageLabel).toContain('Tổng Duyệt');
  });
});
