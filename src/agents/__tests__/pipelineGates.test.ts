import { afterEach, describe, expect, it, vi } from 'vitest';
import { AGENTS_BY_ID, createDefaultProviderConfig } from '../departmentConfig';
import { PipelineRunner } from '../pipelineRunner';
import { AgentId, PipelineTask } from '../../types/agent';

vi.mock('../../services/llmProvider', async () => {
  const { AGENTS_BY_ID: byId } = await import('../departmentConfig');
  return {
    cancellableDelay: vi.fn().mockResolvedValue(undefined),
    pushReportToGitHub: vi.fn().mockResolvedValue({
      pushed: false,
      message: 'GitHub REST push đang tắt trong test.',
    }),
    executeAgentStep: vi.fn().mockImplementation(async ({ agent, task }) => {
      const codeSnippet =
        agent.id === 'AntigravityAgent'
          ? '\n```typescript\n// file: src/core/bootstrap.ts\nexport const OK = true;\n```\n```json\n// file: antigravity.plan.json\n{"ok":true}\n```'
          : '';
      const revEcho = task.latestRevisionPrompt
        ? `\nĐã áp dụng Prompt: ${task.latestRevisionPrompt}`
        : '';
      return {
        content: `Báo cáo ${byId[agent.id as AgentId].nameVi}${revEcho}${codeSnippet}`,
        summary: `Hoàn tất ${byId[agent.id as AgentId].shortName}`,
        providerUsed: 'simulation' as const,
        modelUsed: 'sim-test',
        usedFallback: false,
        qualityScore: agent.id === 'QaAgent' ? 95 : undefined,
      };
    }),
  };
});

vi.mock('../../utils/antigravityExporter', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/antigravityExporter')>();
  return {
    ...actual,
    exportTaskToAntigravityDisk: vi.fn().mockResolvedValue({
      exported: true,
      projectDir: 'E:\\New\\PB3DAUTO\\exports\\_mock_proj',
      message: 'Mock exported workspace',
    }),
    packageProjectReleaseOnDisk: vi.fn().mockResolvedValue({
      ok: true,
      deliveryMode: 'disk',
      targetPlatform: 'both',
      outputDir: 'E:\\New\\PB3DAUTO\\releases\\_mock_proj',
      packagedAt: 1700000000000,
      summary: 'Mock đã đóng gói .exe, .apk, web .zip',
      artifacts: [],
    }),
  };
});

async function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 3000,
): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('Timed out waiting for pipeline state condition');
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

function makeTestTask(id: string, prompt = 'Tạo app đồng bộ mẫu'): PipelineTask {
  return {
    id,
    title: 'Dự Án Kiểm Thử Gate',
    prompt,
    targetPlatform: 'both',
    createdAt: Date.now(),
    startedAt: null,
    completedAt: null,
    status: 'queued',
    currentStepIndex: 0,
    currentAgentId: null,
    steps: {},
    qualityScore: null,
  };
}

const activeRunners: PipelineRunner[] = [];

afterEach(() => {
  while (activeRunners.length > 0) {
    activeRunners.pop()?.dispose();
  }
});

function setupRunner(overrides?: {
  simulateQaErrorOnce?: boolean;
  requireApprovalBeforeGithub?: boolean;
}) {
  const cfg = createDefaultProviderConfig();
  cfg.antigravity.autoExportOnComplete = false;
  cfg.antigravity.autoInvokeAgy = false;
  cfg.antigravity.autoFixOnQaFail = false;
  cfg.antigravity.autoOpenOnComplete = false;
  cfg.antigravity.simulateQaErrorOnce = overrides?.simulateQaErrorOnce ?? false;
  cfg.antigravity.requireApprovalBeforeGithub =
    overrides?.requireApprovalBeforeGithub ?? true;

  let latestTask: PipelineTask | null = null;
  const capturedActivities: Array<{
    agentId: AgentId;
    state: string;
    activity: string;
  }> = [];
  const runner = new PipelineRunner(cfg, {
    onTaskUpdated: (t) => {
      latestTask = t;
    },
    onAgentStateChange: (agentId, state, _activeTask, _preview, currentActivity) => {
      if (currentActivity) {
        capturedActivities.push({
          agentId,
          state,
          activity: currentActivity,
        });
      }
    },
    onAgentQueueChange: () => {},
    onStepCompleted: () => {},
    onHandoffStart: () => {},
    onHandoffEnd: () => {},
    onLog: () => {},
  });
  activeRunners.push(runner);
  return { runner, getTask: () => latestTask, capturedActivities };
}

describe('PipelineRunner QA & Tổng Duyệt gates', () => {
  it('pauses at Step 8 Tổng Duyệt, loops 8->6 on revision prompt, and releases 8->9 on approval', async () => {
    const { runner, getTask, capturedActivities } = setupRunner({
      simulateQaErrorOnce: false,
      requireApprovalBeforeGithub: true,
    });

    runner.enqueueTask(makeTestTask('task-gate-1'));
    await waitForCondition(() => getTask()?.status === 'awaiting_approval');

    expect(
      capturedActivities.some(
        (c) => c.agentId === 'IdeaAgent' && c.state === 'working' && c.activity.length > 5,
      ),
    ).toBe(true);
    expect(
      capturedActivities.some(
        (c) => c.agentId === 'QaAgent' && c.activity.includes('QA'),
      ),
    ).toBe(true);

    const pausedAtReview = getTask()!;
    expect(pausedAtReview.currentAgentId).toBe('ReviewAgent');
    expect(pausedAtReview.steps.IdeaAgent?.inputSummary).toContain(
      'Tạo app đồng bộ mẫu',
    );
    expect(pausedAtReview.steps.ReviewAgent?.status).toBe('completed');
    expect(pausedAtReview.steps.GitHubAgent).toBeUndefined();
    expect(AGENTS_BY_ID.ReviewAgent.stepNumber).toBe(8);

    runner.requestRevisionFromApproval(
      pausedAtReview,
      'Bổ sung tính năng xuất Excel và tối ưu cache',
    );
    await waitForCondition(
      () =>
        getTask()?.status === 'awaiting_approval' &&
        (getTask()?.revisionCount ?? 0) === 1,
    );

    const afterRevision = getTask()!;
    expect(afterRevision.latestRevisionPrompt).toBe(
      'Bổ sung tính năng xuất Excel và tối ưu cache',
    );
    expect(afterRevision.steps.AntigravityAgent?.inputDetail).toContain(
      'Bổ sung tính năng xuất Excel và tối ưu cache',
    );
    expect(afterRevision.steps.AntigravityAgent?.content).toContain(
      'Bổ sung tính năng xuất Excel và tối ưu cache',
    );

    runner.approveTaskForGitHub(afterRevision, 'Đạt chuẩn, cho phát hành');
    await waitForCondition(() => getTask()?.status === 'completed');

    const finalTask = getTask()!;
    expect(finalTask.steps.GitHubAgent?.status).toBe('completed');
    expect(finalTask.revisionHistory?.some((r) => r.action === 'request_changes')).toBe(
      true,
    );
    expect(finalTask.revisionHistory?.some((r) => r.action === 'approve')).toBe(
      true,
    );
  });

  it('pauses at Step 7 QA on errors, sends to Antigravity 7->6, then advances cleanly to Step 8', async () => {
    const { runner, getTask } = setupRunner({
      simulateQaErrorOnce: true,
      requireApprovalBeforeGithub: true,
    });

    runner.enqueueTask(makeTestTask('task-gate-2'));
    await waitForCondition(() => getTask()?.status === 'awaiting_qa_decision');

    const pausedAtQa = getTask()!;
    expect(pausedAtQa.currentAgentId).toBe('QaAgent');
    expect(pausedAtQa.qaVerification?.passed).toBe(false);
    expect(pausedAtQa.qaVerification?.errorDetails.length).toBeGreaterThanOrEqual(2);

    runner.sendQaErrorsToAntigravity(pausedAtQa, 'Sửa kỹ các lỗi null adapter');
    await waitForCondition(() => getTask()?.status === 'awaiting_approval');

    const atReviewAfterFix = getTask()!;
    expect(atReviewAfterFix.qaFixAttempts).toBe(1);
    expect(atReviewAfterFix.qaVerification?.passed).toBe(true);
    expect(atReviewAfterFix.revisionHistory?.some((r) => r.action === 'qa_to_antigravity')).toBe(
      true,
    );
  });

  it('escalates directly from Step 7 QA errors to Step 8 Tổng Duyệt (7->8)', async () => {
    const { runner, getTask } = setupRunner({
      simulateQaErrorOnce: true,
      requireApprovalBeforeGithub: true,
    });

    runner.enqueueTask(makeTestTask('task-gate-3'));
    await waitForCondition(() => getTask()?.status === 'awaiting_qa_decision');

    runner.escalateQaToReview(getTask()!, 'Xin Hội Đồng xem xét ngoại lệ');
    await waitForCondition(() => getTask()?.status === 'awaiting_approval');

    const escalatedTask = getTask()!;
    expect(escalatedTask.qaEscalatedToReview).toBe(true);
    expect(escalatedTask.revisionHistory?.some((r) => r.action === 'qa_escalate_review')).toBe(
      true,
    );

    runner.approveTaskForGitHub(escalatedTask);
    await waitForCondition(() => getTask()?.status === 'completed');
    expect(getTask()?.steps.GitHubAgent?.status).toBe('completed');
  });

  it('resumes an interrupted/cancelled task from the first incomplete step without re-running completed steps', async () => {
    const { runner, getTask } = setupRunner({
      simulateQaErrorOnce: false,
      requireApprovalBeforeGithub: true,
    });

    const interruptedTask = makeTestTask('task-resume-1');
    interruptedTask.status = 'cancelled';
    interruptedTask.completedAt = Date.now();
    interruptedTask.errorMessage = 'Bị gián đoạn do tải lại trang';
    interruptedTask.steps = {
      IdeaAgent: {
        agentId: 'IdeaAgent',
        agentNameVi: AGENTS_BY_ID.IdeaAgent.nameVi,
        stepNumber: 1,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim-test',
        usedFallback: false,
        startedAt: 1000,
        completedAt: 1100,
        durationMs: 100,
        summary: 'KEEP_STEP_1_SUMMARY',
        content: 'KEEP_STEP_1_CONTENT',
      },
      EditorAgent: {
        agentId: 'EditorAgent',
        agentNameVi: AGENTS_BY_ID.EditorAgent.nameVi,
        stepNumber: 2,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim-test',
        usedFallback: false,
        startedAt: 1100,
        completedAt: 1200,
        durationMs: 100,
        summary: 'KEEP_STEP_2_SUMMARY',
        content: 'KEEP_STEP_2_CONTENT',
      },
    };

    runner.resumeInterruptedTask(interruptedTask);
    await waitForCondition(() => getTask()?.status === 'awaiting_approval');

    const resumed = getTask()!;
    expect(resumed.steps.IdeaAgent?.summary).toBe('KEEP_STEP_1_SUMMARY');
    expect(resumed.steps.EditorAgent?.summary).toBe('KEEP_STEP_2_SUMMARY');
    expect(resumed.steps.CoderAgent?.status).toBe('completed');
    expect(resumed.steps.ReviewAgent?.status).toBe('completed');
  });

  it('supports disk delivery choice on Step 8 approval without requiring GitHub push', async () => {
    const { runner, getTask } = setupRunner({
      simulateQaErrorOnce: false,
      requireApprovalBeforeGithub: true,
    });

    runner.enqueueTask(makeTestTask('task-disk-release-1'));
    await waitForCondition(() => getTask()?.status === 'awaiting_approval');

    runner.approveTaskForGitHub(getTask()!, 'Lưu bản build nội bộ về ổ đĩa', {
      deliveryMode: 'disk',
      outputDir: 'E:\\New\\PB3DAUTO\\releases',
    });
    await waitForCondition(() => getTask()?.status === 'completed');

    const finalTask = getTask()!;
    expect(finalTask.releaseDeliveryMode).toBe('disk');
    expect(finalTask.githubPushInfo?.pushed).toBe(false);
    expect(finalTask.githubPushInfo?.message).toContain('lưu về ổ đĩa');
  });

  it('deletes a running task immediately, frees concurrency slot, and blocks late updates', async () => {
    const updates: string[] = [];
    const config = createDefaultProviderConfig();
    config.activeProvider = 'simulation';
    config.maxConcurrency = 1;
    config.antigravity.autoExportOnComplete = false;
    config.antigravity.autoInvokeAgy = false;
    const tasks = new Map<string, ReturnType<typeof makeTestTask>>();

    const runner = new PipelineRunner(config, {
      onTaskUpdated: (t) => {
        updates.push(`${t.id}:${t.status}`);
        tasks.set(t.id, t);
      },
      onAgentStateChange: () => {},
      onAgentQueueChange: () => {},
      onStepCompleted: () => {},
      onHandoffStart: () => {},
      onHandoffEnd: () => {},
      onLog: () => {},
    });

    runner.enqueueTask(makeTestTask('task-del-running-1'));
    runner.enqueueTask(makeTestTask('task-del-queued-2'));
    await new Promise((r) => setTimeout(r, 80));

    updates.length = 0;
    runner.deleteTask('task-del-running-1');
    await new Promise((r) => setTimeout(r, 120));

    expect(updates.some((u) => u.startsWith('task-del-running-1:'))).toBe(false);
    await waitForCondition(() => tasks.get('task-del-queued-2')?.status === 'awaiting_approval');
    expect(tasks.get('task-del-queued-2')?.status).toBe('awaiting_approval');
  });
});
