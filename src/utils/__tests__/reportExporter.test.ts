import { describe, expect, it } from 'vitest';
import { AGENTS_LIST } from '../../agents/departmentConfig';
import { DepartmentSession, PipelineTask } from '../../types/agent';
import {
  buildSessionMarkdown,
  buildTaskMarkdown,
  sanitizeForExport,
} from '../reportExporter';

const FAKE_GEMINI_PROMPT_KEY = ['AIzaSy', 'FakeGeminiKeyValue123456789012'].join('');
const FAKE_GEMINI_SECRET_KEY = ['AIzaSy', 'Secret123456789012345678901234'].join('');
const FAKE_GH_TOKEN = ['ghp', '1234567890abcdefghijklmnopqrstuvwx'].join('_');
const FAKE_OPENAI_KEY = ['sk', 'proj12345678901234567890'].join('-');
const FAKE_VERTEX_KEY = ['AQ', 'FakeVertexKey1234567890123456'].join('.');

function makeSampleTask(): PipelineTask {
  return {
    id: 'task-test-001',
    title: 'Ứng dụng Đồng Bộ Offline Android & Windows',
    prompt: `Thiết kế app đa nền tảng với token ${FAKE_GEMINI_PROMPT_KEY}`,
    targetPlatform: 'both',
    createdAt: 1700000000000,
    startedAt: 1700000001000,
    completedAt: 1700000010000,
    status: 'completed',
    currentStepIndex: 6,
    currentAgentId: null,
    qualityScore: 95,
    steps: {
      IdeaAgent: {
        agentId: 'IdeaAgent',
        agentNameVi: 'Kiến Trúc Sư Ý Tưởng',
        stepNumber: 1,
        status: 'completed',
        providerUsed: 'simulation',
        modelUsed: 'sim-engine-v4',
        usedFallback: false,
        startedAt: 1700000001000,
        completedAt: 1700000002000,
        durationMs: 1000,
        summary: 'Đề xuất kiến trúc xong.',
        content: 'Nội dung chi tiết Bước 1.',
      },
    },
  };
}

describe('reportExporter', () => {
  it('includes all 7 exact Vietnamese agent names in Markdown report', () => {
    const task = makeSampleTask();
    const md = buildTaskMarkdown(task, 'Phiên Kiểm Thử');

    for (const agent of AGENTS_LIST) {
      expect(md).toContain(agent.nameVi);
    }
    expect(md).not.toContain(FAKE_GEMINI_PROMPT_KEY);
    expect(md).toContain('[REDACTED_GEMINI_KEY]');
  });

  it('strips API keys, GitHub tokens, and secrets recursively when sanitizing JSON', () => {
    const payload = {
      gemini: {
        apiKey: FAKE_GEMINI_SECRET_KEY,
      },
      github: {
        token: FAKE_GH_TOKEN,
      },
      nested: {
        authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test',
        note: `Exposed ${FAKE_OPENAI_KEY} inside text and ${FAKE_VERTEX_KEY}`,
      },
    };

    const clean = sanitizeForExport(payload);
    expect(clean.gemini.apiKey).toBe('[REDACTED]');
    expect(clean.github.token).toBe('[REDACTED]');
    expect(clean.nested.authorization).toBe('[REDACTED]');
    expect(clean.nested.note).toContain('[REDACTED_API_KEY]');
    expect(clean.nested.note).toContain('[REDACTED_GEMINI_KEY]');
    expect(JSON.stringify(clean)).not.toContain('AIza');
    expect(JSON.stringify(clean)).not.toContain('AQ.');
    expect(JSON.stringify(clean)).not.toContain('ghp_');
  });

  it('builds full session markdown containing session metadata and tasks', () => {
    const session: DepartmentSession = {
      id: 'sess-1',
      name: 'Phiên Demo v4',
      createdAt: 1700000000000,
      updatedAt: 1700000010000,
      tasks: [makeSampleTask()],
      logs: [],
    };
    const md = buildSessionMarkdown(session);
    expect(md).toContain('Phiên Demo v4');
    expect(md).toContain('Ứng dụng Đồng Bộ Offline Android & Windows');
  });
});
