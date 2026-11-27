import { describe, expect, it } from 'vitest';
import { PipelineTask } from '../../types/agent';
import { buildStepInputSnapshot, extractAnalysisPreview } from '../stepIoHelper';

function makeTask(overrides: Partial<PipelineTask> = {}): PipelineTask {
  return {
    id: 'task-io-1',
    title: 'Hệ thống Ghi Chú AI',
    prompt: 'Xây dựng ứng dụng ghi chú offline có tìm kiếm ngữ nghĩa trên Android và Windows.',
    targetPlatform: 'both',
    createdAt: 1700000000000,
    startedAt: 1700000000000,
    completedAt: null,
    status: 'running',
    currentStepIndex: 0,
    currentAgentId: 'IdeaAgent',
    steps: {},
    qualityScore: null,
    ...overrides,
  };
}

describe('stepIoHelper', () => {
  it('captures original user prompt and platform for Step 1 IdeaAgent', () => {
    const task = makeTask();
    const snap = buildStepInputSnapshot(task, 'IdeaAgent');

    expect(snap.inputSourceLabel).toBe('Yêu cầu gốc từ Người dùng');
    expect(snap.inputSummary).toContain('ghi chú offline');
    expect(snap.inputDetail).toContain('Android và Windows');
    expect(snap.inputDetail).toContain(task.prompt);
  });

  it('inherits prior step summary for Step 2 EditorAgent', () => {
    const task = makeTask({
      steps: {
        IdeaAgent: {
          agentId: 'IdeaAgent',
          agentNameVi: 'Kiến Trúc Sư Ý Tưởng',
          stepNumber: 1,
          status: 'completed',
          providerUsed: 'simulation',
          modelUsed: 'sim',
          usedFallback: false,
          startedAt: 1,
          completedAt: 2,
          durationMs: 100,
          summary: 'Đã chốt 3 module MVP offline-first và đồng bộ LAN.',
          content: 'Nội dung ý tưởng',
        },
      },
    });

    const snap = buildStepInputSnapshot(task, 'EditorAgent', task.steps);
    expect(snap.inputSourceLabel).toContain('B1');
    expect(snap.inputSummary).toContain('Đầu ra B1');
    expect(snap.inputSummary).toContain('3 module MVP offline-first');
    expect(snap.inputDetail).toContain('Kế thừa từ các bước trước');
    expect(snap.inputDetail).toContain(task.prompt);
  });

  it('highlights revision prompt and failed QA errors for Step 6 AntigravityAgent', () => {
    const task = makeTask({
      revisionCount: 2,
      latestRevisionPrompt: 'Thêm chế độ dark mode mặc định và nút xuất PDF nhanh',
      qaVerification: {
        passed: false,
        score: 68,
        summary: 'Thiếu typecheck',
        checkedAt: 10,
        checks: [],
        issues: ['Lỗi TS2322'],
        errorDetails: [
          {
            id: 'err-1',
            code: 'QA-TSC-01',
            category: 'typecheck',
            severity: 'error',
            title: 'Sai kiểu dữ liệu ThemeMode',
            file: 'src/theme.ts',
            line: 14,
            message: 'Type string is not assignable to ThemeMode',
            suggestedFix: 'Sử dụng union ThemeMode',
          },
        ],
        workspaceFileCount: 5,
        codeFileCount: 3,
      },
    });

    const snap = buildStepInputSnapshot(task, 'AntigravityAgent');
    expect(snap.inputSourceLabel).toBe('Prompt Tổng Duyệt B8 + Lỗi QA B7 → B6');
    expect(snap.inputSummary).toContain('Prompt chỉnh sửa #2');
    expect(snap.inputSummary).toContain('Thêm chế độ dark mode mặc định');
    expect(snap.inputDetail).toContain('QA-TSC-01');
    expect(snap.inputDetail).toContain('src/theme.ts:14');
  });

  it('strips code fences and truncates analysis preview cleanly', () => {
    const raw = [
      '### Phân tích kiến trúc',
      '```typescript',
      'export const x = 1;',
      '```',
      '',
      '- Đề xuất lớp SyncEngine dùng IndexedDB',
      '- Hỗ trợ P2P WebRTC nội bộ',
    ].join('\n');

    const preview = extractAnalysisPreview(raw, 3, 200);
    expect(preview).not.toContain('```');
    expect(preview).toContain('### Phân tích kiến trúc');
    expect(preview).toContain('SyncEngine');
  });
});
