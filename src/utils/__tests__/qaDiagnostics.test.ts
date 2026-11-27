import { describe, expect, it } from 'vitest';
import { createDefaultProviderConfig } from '../../agents/departmentConfig';
import { PipelineTask } from '../../types/agent';
import {
  analyzeTaskQaDiagnostics,
  buildApprovalRevisionPrompt,
  buildQaFixPromptForAntigravity,
} from '../qaDiagnostics';

const SAMPLE_GH_TOKEN = ['ghp', '1234567890abcdefghijklmnopqrstuvwx'].join('_');

function makeTask(overrides: Partial<PipelineTask> = {}): PipelineTask {
  return {
    id: 'task-qa-diag-1',
    title: 'Hệ Thống Đồng Bộ Dữ Liệu',
    prompt: 'Xây dựng ứng dụng đồng bộ Android & Windows offline-first',
    targetPlatform: 'both',
    createdAt: 1700000000000,
    startedAt: 1700000001000,
    completedAt: null,
    status: 'running',
    currentStepIndex: 6,
    currentAgentId: 'QaAgent',
    qualityScore: null,
    steps: {
      AntigravityAgent: {
        agentId: 'AntigravityAgent',
        agentNameVi: 'Antigravity Auto-Code',
        stepNumber: 6,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim-engine-v4',
        usedFallback: false,
        startedAt: 1700000002000,
        completedAt: 1700000003000,
        durationMs: 1000,
        summary: 'Đã tạo mã nguồn.',
        content: [
          '```typescript',
          '// file: src/core/bootstrap.ts',
          'export const READY = true;',
          '```',
          '```json',
          '// file: antigravity.plan.json',
          '{"projectSlug": "he-thong-dong-bo-du-lieu"}',
          '```',
        ].join('\n'),
      },
    },
    ...overrides,
  };
}

describe('qaDiagnostics', () => {
  it('passes static QA checks when valid code & JSON artifacts exist without secrets', () => {
    const cfg = createDefaultProviderConfig();
    const res = analyzeTaskQaDiagnostics({
      task: makeTask(),
      qaContent: 'Điểm chất lượng: 94/100. Không phát hiện lỗi.',
      qaScore: 94,
      config: cfg,
    });

    expect(res.passed).toBe(true);
    expect(res.errorDetails).toEqual([]);
    expect(res.score).toBeGreaterThanOrEqual(82);
  });

  it('detects invalid JSON syntax and unredacted secret tokens with detailed errors', () => {
    const cfg = createDefaultProviderConfig();
    const task = makeTask({
      steps: {
        CoderAgent: {
          agentId: 'CoderAgent',
          agentNameVi: 'Kỹ Sư Lõi Hệ Thống',
          stepNumber: 3,
          status: 'completed',
          providerUsed: 'simulation',
          modelUsed: 'sim',
          usedFallback: false,
          startedAt: 1,
          completedAt: 2,
          durationMs: 1,
          summary: 'done',
          content: `const token = '${SAMPLE_GH_TOKEN}';`,
        },
        AntigravityAgent: {
          agentId: 'AntigravityAgent',
          agentNameVi: 'Antigravity Auto-Code',
          stepNumber: 6,
          status: 'completed',
          providerUsed: 'simulation',
          modelUsed: 'sim',
          usedFallback: false,
          startedAt: 3,
          completedAt: 4,
          durationMs: 1,
          summary: 'done',
          content: [
            '```json',
            '// file: antigravity.plan.json',
            '{ invalid json,',
            '```',
          ].join('\n'),
        },
      },
    });

    const res = analyzeTaskQaDiagnostics({
      task,
      qaContent: 'Điểm chất lượng: 60/100',
      qaScore: 60,
      config: cfg,
    });

    expect(res.passed).toBe(false);
    expect(res.errorDetails.some((e) => e.code === 'QA-JSON-102')).toBe(true);
    expect(res.errorDetails.some((e) => e.code === 'QA-SEC-001')).toBe(true);
  });

  it('injects structured QA errors on first run when simulateQaErrorOnce is enabled and passes after fix attempt', () => {
    const cfg = createDefaultProviderConfig();
    cfg.antigravity.simulateQaErrorOnce = true;

    const firstPass = analyzeTaskQaDiagnostics({
      task: makeTask({ qaFixAttempts: 0 }),
      qaContent: 'Điểm chất lượng: 94/100',
      qaScore: 94,
      config: cfg,
    });

    expect(firstPass.passed).toBe(false);
    expect(firstPass.errorDetails.map((e) => e.code)).toContain('QA-TS-101');
    expect(firstPass.errorDetails.map((e) => e.code)).toContain('QA-TEST-204');

    const qaFixPrompt = buildQaFixPromptForAntigravity(
      makeTask({ qaFixAttempts: 0 }),
      firstPass,
      'Ưu tiên sửa SafeMemoryStorage trước.',
    );
    expect(qaFixPrompt).toContain('QA-TS-101');
    expect(qaFixPrompt).toContain('src/core/bootstrap.ts:24');
    expect(qaFixPrompt).toContain('Ưu tiên sửa SafeMemoryStorage trước.');

    const secondPass = analyzeTaskQaDiagnostics({
      task: makeTask({ qaFixAttempts: 1 }),
      qaContent: 'Điểm chất lượng: 96/100',
      qaScore: 96,
      config: cfg,
    });

    expect(secondPass.passed).toBe(true);
    expect(secondPass.errorDetails).toEqual([]);
  });

  it('builds a structured executive approval revision prompt carrying user changes and open errors', () => {
    const cfg = createDefaultProviderConfig();
    cfg.antigravity.simulateQaErrorOnce = true;
    const qaRes = analyzeTaskQaDiagnostics({
      task: makeTask({ qaFixAttempts: 0 }),
      qaContent: 'Điểm chất lượng: 70/100',
      qaScore: 70,
      config: cfg,
    });
    const task = makeTask({ qaVerification: qaRes });

    const revPrompt = buildApprovalRevisionPrompt(
      task,
      'Thêm biểu đồ thống kê và sửa triệt để các lỗi còn lại',
      2,
    );
    expect(revPrompt).toContain('Lần #2');
    expect(revPrompt).toContain('Thêm biểu đồ thống kê và sửa triệt để các lỗi còn lại');
    expect(revPrompt).toContain('QA-TS-101');
  });

  it('flags QA-AGY-FAIL when Antigravity CLI failed with zero changed files and no npm run', () => {
    const cfg = createDefaultProviderConfig();
    const task = makeTask({
      antigravityExportInfo: {
        exported: true,
        projectDir: 'E:\\New\\PB3DAUTO\\exports\\demo',
        agyStatus: 'failed',
        agyFilesChanged: [],
        message: 'Antigravity CLI kết thúc với mã lỗi 3',
      },
    });

    const res = analyzeTaskQaDiagnostics({
      task,
      qaContent: 'Điểm chất lượng: 90/100',
      qaScore: 90,
      config: cfg,
    });

    expect(res.passed).toBe(false);
    expect(res.errorDetails.some((e) => e.code === 'QA-AGY-FAIL')).toBe(true);
  });
});
