import { describe, expect, it } from 'vitest';
import {
  AGENTS_BY_ID,
  createDefaultProviderConfig,
} from '../../agents/departmentConfig';
import { AGENT_PIPELINE_ORDER, PipelineTask } from '../../types/agent';
import {
  buildAntigravityMasterPrompt,
  extractCodeBlocksToFiles,
  sanitizeRelativeFilePath,
  slugifyProjectName,
} from '../antigravityExporter';

const FAKE_GEMINI_KEY = ['AIza', 'FakeKey123456789012345678'].join('');
const FAKE_GH_TOKEN = ['ghp', '1234567890abcdefghijklmnopqrstuvwx'].join('_');

function makeSampleTaskWithCode(): PipelineTask {
  return {
    id: 'task-ag-001',
    title: 'Hệ Thống Đồng Bộ Ghi Chú Offline AI',
    prompt: `Xây app Android + Windows đồng bộ ghi chú với ${FAKE_GEMINI_KEY}`,
    targetPlatform: 'both',
    createdAt: 1700000000000,
    startedAt: 1700000001000,
    completedAt: 1700000020000,
    status: 'completed',
    currentStepIndex: 7,
    currentAgentId: null,
    qualityScore: 94,
    steps: {
      CoderAgent: {
        agentId: 'CoderAgent',
        agentNameVi: 'Kỹ Sư Lõi Hệ Thống',
        stepNumber: 3,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim-engine-v4',
        usedFallback: false,
        startedAt: 1700000002000,
        completedAt: 1700000004000,
        durationMs: 2000,
        summary: 'Đã dựng core domain model.',
        content: [
          '### Core Service',
          '```typescript',
          '// file: src/core/syncEngine.ts',
          `const leaked = '${FAKE_GH_TOKEN}';`,
          'export const syncStatus = "ready";',
          '```',
          '```typescript',
          '// file: ../../outside/evil.ts',
          'export const safeFallback = true;',
          '```',
        ].join('\n'),
      },
      AntigravityAgent: {
        agentId: 'AntigravityAgent',
        agentNameVi: 'Antigravity Auto-Code',
        stepNumber: 6,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim-engine-v4',
        usedFallback: false,
        startedAt: 1700000016000,
        completedAt: 1700000018000,
        durationMs: 2000,
        summary: 'Sẵn sàng Antigravity Auto-Code.',
        content: [
          '### Manifest',
          '```json',
          '// file: antigravity.plan.json',
          '{"projectSlug": "he-thong-dong-bo-ghi-chu-offline-ai", "stage": "autocode"}',
          '```',
        ].join('\n'),
      },
    },
  };
}

describe('antigravityExporter', () => {
  it('enforces SDLC order: Integrator (5) -> Antigravity (6) -> QA (7) -> Tổng Duyệt (8) -> GitHub (9)', () => {
    expect(AGENT_PIPELINE_ORDER.indexOf('IntegratorAgent')).toBe(4);
    expect(AGENT_PIPELINE_ORDER.indexOf('AntigravityAgent')).toBe(5);
    expect(AGENT_PIPELINE_ORDER.indexOf('QaAgent')).toBe(6);
    expect(AGENT_PIPELINE_ORDER.indexOf('ReviewAgent')).toBe(7);
    expect(AGENT_PIPELINE_ORDER.indexOf('GitHubAgent')).toBe(8);
    expect(AGENTS_BY_ID.IntegratorAgent.stepNumber).toBe(5);
    expect(AGENTS_BY_ID.AntigravityAgent.stepNumber).toBe(6);
    expect(AGENTS_BY_ID.AntigravityAgent.nameVi).toBe('Antigravity Auto-Code');
    expect(AGENTS_BY_ID.QaAgent.stepNumber).toBe(7);
    expect(AGENTS_BY_ID.ReviewAgent.stepNumber).toBe(8);
    expect(AGENTS_BY_ID.ReviewAgent.nameVi).toBe('Hội Đồng Tổng Duyệt');
    expect(AGENTS_BY_ID.GitHubAgent.stepNumber).toBe(9);
  });

  it('normalizes Vietnamese titles into safe project slugs', () => {
    expect(slugifyProjectName('Hệ Thống Đồng Bộ Ghi Chú Đám Mây')).toBe(
      'he-thong-dong-bo-ghi-chu-dam-may',
    );
    expect(slugifyProjectName('   ', 'task-fallback-123')).toBe('task-fallback-123');
  });

  it('sanitizes relative file paths and rejects path traversal', () => {
    expect(sanitizeRelativeFilePath('src\\core\\app.ts')).toBe('src/core/app.ts');
    expect(sanitizeRelativeFilePath('../../etc/passwd')).toBeNull();
    expect(sanitizeRelativeFilePath('C:\\Windows\\system32\\cmd.exe')).toBeNull();
    expect(sanitizeRelativeFilePath('/root/.ssh/id_rsa')).toBeNull();
  });

  it('extracts code blocks, honors // file: paths, blocks traversal, and redacts secrets', () => {
    const task = makeSampleTaskWithCode();
    const files = extractCodeBlocksToFiles(task);

    const paths = files.map((f) => f.relativePath);
    expect(paths).toContain('src/core/syncEngine.ts');
    expect(paths).toContain('antigravity.plan.json');
    expect(paths.some((p) => p.includes('..') || p.includes('outside'))).toBe(false);
    expect(paths.some((p) => p.startsWith('snippets/step-3-coderagent-'))).toBe(true);

    const syncFile = files.find((f) => f.relativePath === 'src/core/syncEngine.ts')!;
    expect(syncFile.content).not.toContain('// file:');
    expect(syncFile.content).not.toContain('ghp_');
    expect(syncFile.content).toContain('[REDACTED_GITHUB_TOKEN]');

    const jsonFile = files.find((f) => f.relativePath === 'antigravity.plan.json')!;
    expect(() => JSON.parse(jsonFile.content)).not.toThrow();
  });

  it('builds a clean Antigravity Master Prompt containing all steps and no raw secrets', () => {
    const task = makeSampleTaskWithCode();
    const prompt = buildAntigravityMasterPrompt(task, 'Phiên Demo');

    expect(prompt).toContain('ANTIGRAVITY HANDOFF PROMPT');
    expect(prompt).toContain('Hệ Thống Đồng Bộ Ghi Chú Offline AI');
    expect(prompt).toContain('Antigravity Auto-Code');
    expect(prompt).toContain('src/core/syncEngine.ts');
    expect(prompt).not.toContain(FAKE_GEMINI_KEY);
    expect(prompt).not.toContain(FAKE_GH_TOKEN);
    expect(prompt).toContain('[REDACTED_GEMINI_KEY]');
    expect(prompt).toContain('[REDACTED_GITHUB_TOKEN]');
  });

  it('defaults Antigravity auto-open on completion to Antigravity IDE', () => {
    const defaults = createDefaultProviderConfig();
    expect(defaults.antigravity.autoOpenOnComplete).toBe(true);
    expect(defaults.antigravity.autoOpenMode).toBe('antigravity');
    expect(defaults.antigravity.requireApprovalBeforeGithub).toBe(true);
  });

  it('includes latestRevisionPrompt and unresolved QA errors in Antigravity Master Prompt', () => {
    const task = makeSampleTaskWithCode();
    task.revisionCount = 1;
    task.latestRevisionPrompt = 'Thêm biểu đồ thống kê và dark mode';
    task.qaVerification = {
      passed: false,
      score: 68,
      summary: 'Phát hiện 1 lỗi',
      checkedAt: Date.now(),
      checks: [],
      issues: ['Lỗi thiếu kiểu dữ liệu'],
      errorDetails: [
        {
          id: 'err-1',
          code: 'QA-TS-101',
          category: 'typecheck',
          severity: 'error',
          title: 'Lỗi TypeScript',
          file: 'src/core/syncEngine.ts',
          line: 12,
          message: 'Thiếu kiểu trả về',
          suggestedFix: 'Bổ sung Promise<void>',
        },
      ],
      workspaceFileCount: 2,
      codeFileCount: 1,
    };

    const prompt = buildAntigravityMasterPrompt(task, 'Phiên Gate');
    expect(prompt).toContain('Thêm biểu đồ thống kê và dark mode');
    expect(prompt).toContain('QA-TS-101');
    expect(prompt).toContain('src/core/syncEngine.ts:12');
  });
});
