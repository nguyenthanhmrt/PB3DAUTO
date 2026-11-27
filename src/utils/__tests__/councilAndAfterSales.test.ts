import { describe, expect, it } from 'vitest';
import { PipelineTask, WarrantyRecord } from '../../types/agent';
import {
  buildHotfixPromptFromTicket,
  buildWarrantyFromTask,
  computeWarrantyHealth,
  createInitialAfterSalesState,
} from '../afterSales';
import {
  createDefaultCouncilRecord,
  evaluateCouncilAutomatically,
  summarizeCouncilConsensus,
} from '../reviewCouncil';

function makeMockTask(overrides: Partial<PipelineTask> = {}): PipelineTask {
  const now = 1_760_000_000_000;
  return {
    id: 'task-test-1',
    title: 'App Pomodoro Android',
    prompt: 'Xây dựng ứng dụng Pomodoro Kotlin + Jetpack Compose',
    targetPlatform: 'android',
    createdAt: now,
    startedAt: now,
    completedAt: now + 10_000,
    status: 'awaiting_approval',
    currentStepIndex: 7,
    currentAgentId: 'ReviewAgent',
    steps: {
      IdeaAgent: {
        agentId: 'IdeaAgent',
        agentNameVi: 'Ý Tưởng',
        stepNumber: 1,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim',
        usedFallback: false,
        startedAt: now,
        completedAt: now + 1000,
        durationMs: 1000,
        summary: 'Spec xong',
        content: 'Spec',
      },
      EditorAgent: {
        agentId: 'EditorAgent',
        agentNameVi: 'Biên Tập',
        stepNumber: 2,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim',
        usedFallback: false,
        startedAt: now,
        completedAt: now + 1000,
        durationMs: 1000,
        summary: 'Plan xong',
        content: 'Plan',
      },
      CoderAgent: {
        agentId: 'CoderAgent',
        agentNameVi: 'Lập Trình',
        stepNumber: 3,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim',
        usedFallback: false,
        startedAt: now,
        completedAt: now + 1000,
        durationMs: 1000,
        summary: 'Code xong',
        content: 'Code',
      },
      UiAgent: {
        agentId: 'UiAgent',
        agentNameVi: 'Giao Diện UI/UX',
        stepNumber: 4,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim',
        usedFallback: false,
        startedAt: now,
        completedAt: now + 1000,
        durationMs: 1000,
        summary: 'UI xong',
        content: 'UI',
      },
      IntegratorAgent: {
        agentId: 'IntegratorAgent',
        agentNameVi: 'Tích Hợp',
        stepNumber: 5,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim',
        usedFallback: false,
        startedAt: now,
        completedAt: now + 1000,
        durationMs: 1000,
        summary: 'Tích hợp xong',
        content: 'Int',
      },
    },
    qualityScore: 95,
    qaVerification: {
      passed: true,
      score: 96,
      summary: 'QA đạt 96/100',
      checkedAt: now + 5000,
      checks: [],
      issues: [],
      errorDetails: [],
      workspaceFileCount: 12,
      codeFileCount: 8,
    },
    runtimeTestReport: {
      ok: true,
      passed: true,
      score: 100,
      slug: 'app-pomodoro-android',
      title: 'App Pomodoro Android',
      projectDir: 'E:/New/PB3DAUTO/exports/app-pomodoro',
      reportDir: 'E:/New/PB3DAUTO/test-reports/app-pomodoro',
      startedAt: now + 6000,
      completedAt: now + 9000,
      durationMs: 3000,
      modes: ['apk', 'emulator'],
      summary: 'Emulator pass 100/100',
      suites: [],
      screenshots: [],
    },
    ...overrides,
  };
}

describe('reviewCouncil helpers', () => {
  it('approves all 4 council members when QA and runtime tests pass', () => {
    const task = makeMockTask();
    const record = evaluateCouncilAutomatically(task, 1_760_000_050_000);
    const consensus = summarizeCouncilConsensus(record);

    expect(record.status).toBe('approved');
    expect(consensus.approvedCount).toBe(4);
    expect(consensus.revisionCount).toBe(0);
    expect(consensus.quorumReached).toBe(true);
    expect(consensus.averageScore).toBeGreaterThanOrEqual(85);
  });

  it('requests changes when QA verification fails', () => {
    const task = makeMockTask({
      qualityScore: 48,
      qaVerification: {
        passed: false,
        score: 48,
        summary: '2 lỗi TypeScript',
        checkedAt: 1_760_000_005_000,
        checks: [],
        issues: ['TS2304'],
        errorDetails: [
          {
            id: 'e1',
            code: 'TS2304',
            category: 'typecheck',
            severity: 'error',
            title: 'Missing symbol',
            message: 'Cannot find name Foo',
            suggestedFix: 'Import Foo',
          },
        ],
        workspaceFileCount: 5,
        codeFileCount: 3,
      },
    });
    const record = evaluateCouncilAutomatically(task, 1_760_000_050_000);
    const consensus = summarizeCouncilConsensus(record);

    expect(record.status).toBe('changes_requested');
    expect(record.votes.qa_security.decision).toBe('revision');
    expect(consensus.quorumReached).toBe(false);
  });

  it('creates pending default record for any taskId', () => {
    const rec = createDefaultCouncilRecord('t-99');
    const consensus = summarizeCouncilConsensus(rec);
    expect(rec.status).toBe('pending');
    expect(consensus.pendingCount).toBe(4);
    expect(consensus.approvedCount).toBe(0);
  });
});

describe('afterSales warranty and maintenance helpers', () => {
  const dayMs = 24 * 60 * 60 * 1000;

  it('computes active, expiring, and expired warranty health accurately', () => {
    const now = 1_760_000_000_000;
    const activeRecord: WarrantyRecord = {
      id: 'w1',
      projectTitle: 'App A',
      platform: 'android',
      releaseVersion: 'v1.0.0',
      customerName: 'Khách A',
      planTier: 'vip',
      durationMonths: 12,
      startDate: now - 30 * dayMs,
      endDate: now + 335 * dayMs,
      checksCompleted: {},
      lastMaintenanceAt: null,
      createdAt: now - 30 * dayMs,
    };
    expect(computeWarrantyHealth(activeRecord, now).status).toBe('active');

    const expiringRecord: WarrantyRecord = {
      ...activeRecord,
      endDate: now + 10 * dayMs,
    };
    const expiringHealth = computeWarrantyHealth(expiringRecord, now);
    expect(expiringHealth.status).toBe('expiring');
    expect(expiringHealth.daysRemaining).toBe(10);

    const expiredRecord: WarrantyRecord = {
      ...activeRecord,
      endDate: now - 2 * dayMs,
    };
    const expiredHealth = computeWarrantyHealth(expiredRecord, now);
    expect(expiredHealth.status).toBe('expired');
    expect(expiredHealth.daysRemaining).toBe(0);
  });

  it('builds warranty from completed task and builds hotfix prompt from ticket', () => {
    const task = makeMockTask({ status: 'completed' });
    const warranty = buildWarrantyFromTask(task, {
      customerName: 'CTY ABC',
      planTier: 'business',
    });
    expect(warranty.sourceTaskId).toBe(task.id);
    expect(warranty.projectTitle).toBe(task.title);
    expect(warranty.durationMonths).toBe(12);

    const initial = createInitialAfterSalesState();
    expect(initial.warranties.length).toBeGreaterThanOrEqual(2);
    expect(initial.tickets.length).toBeGreaterThanOrEqual(2);

    const prompt = buildHotfixPromptFromTicket(initial.tickets[0], warranty);
    expect(prompt).toContain('HOTFIX');
    expect(prompt).toContain(initial.tickets[0].title);
  });
});
