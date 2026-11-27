import { AGENTS_BY_ID } from '../agents/departmentConfig';
import {
  AGENT_PIPELINE_ORDER,
  DepartmentProviderConfig,
  DepartmentSession,
  ExportReportBundle,
  PipelineTask,
} from '../types/agent';

const SENSITIVE_KEY_PATTERN =
  /api[-_]?key|token|secret|password|authorization|bearer|credential/i;

export function redactEmbeddedSecrets(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_GEMINI_KEY]')
    .replace(/AQ\.[0-9A-Za-z._-]{20,}/g, '[REDACTED_GEMINI_KEY]')
    .replace(/gh[pousr]_[0-9A-Za-z]{20,}/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/github_pat_[0-9A-Za-z_]{20,}/g, '[REDACTED_GITHUB_PAT]')
    .replace(/\bsk-[0-9A-Za-z_-]{16,}/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]{12,}/gi, 'Bearer [REDACTED]');
}

/**
 * Loại bỏ đệ quy mọi API key, token, mật khẩu và chuỗi bí mật trước khi xuất JSON.
 */
export function sanitizeForExport<T>(value: T): T {
  if (typeof value === 'string') {
    return redactEmbeddedSecrets(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForExport(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = v ? '[REDACTED]' : '';
      } else {
        out[k] = sanitizeForExport(v);
      }
    }
    return out as T;
  }
  return value;
}

function formatViDateTime(ts: number | null): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('vi-VN');
}

function platformTextVi(platform: PipelineTask['targetPlatform']): string {
  if (platform === 'android') return 'Android (.apk)';
  if (platform === 'windows') return 'Windows (.exe)';
  if (platform === 'web') return 'Web (.zip / dist)';
  return 'Đa nền tảng (Windows, Android & Web)';
}

export function buildTaskMarkdown(
  task: PipelineTask,
  sessionName = 'Phiên làm việc',
): string {
  const lines: string[] = [
    `# Báo Cáo Quy Trình Kỹ Thuật Phần Mềm ${AGENT_PIPELINE_ORDER.length} Bước (Kèm Bàn Giao Antigravity)`,
    '',
    `- **Phiên làm việc:** ${sessionName}`,
    `- **Tác vụ:** ${task.title}`,
    `- **Mã tác vụ:** \`${task.id}\``,
    `- **Nền tảng mục tiêu:** ${platformTextVi(task.targetPlatform)}`,
    `- **Trạng thái:** ${task.status}`,
    `- **Điểm QA:** ${task.qualityScore !== null ? `${task.qualityScore}/100` : 'Chưa chấm'}`,
    `- **Thời gian tạo:** ${formatViDateTime(task.createdAt)}`,
    `- **Hoàn tất:** ${formatViDateTime(task.completedAt)}`,
    '',
    `## Yêu Cầu Ban Đầu`,
    task.prompt,
    '',
    `---`,
    '',
  ];

  for (const agentId of AGENT_PIPELINE_ORDER) {
    const agent = AGENTS_BY_ID[agentId];
    const step = task.steps[agentId];
    lines.push(`## Bước ${agent.stepNumber}: ${agent.nameVi} (\`${agent.id}\`)`);
    if (!step || step.status === 'pending') {
      lines.push(`_Chưa thực thi._`, '');
      continue;
    }
    lines.push(
      `- **Trạng thái:** ${step.status} | **Engine:** ${step.providerUsed} (\`${step.modelUsed || 'simulation'}\`) | **Thời gian:** ${step.durationMs}ms`,
    );
    if (step.usedFallback) {
      lines.push(`- **Lưu ý:** Đã tự động chuyển sang Mô phỏng dự phòng.`);
    }
    lines.push('', step.content || step.summary, '', `---`, '');
  }

  return redactEmbeddedSecrets(lines.join('\n'));
}

export function buildSessionMarkdown(session: DepartmentSession): string {
  const header = [
    `# Báo Cáo Tổng Hợp Phiên — ${session.name}`,
    '',
    `- **Mã phiên:** \`${session.id}\``,
    `- **Tạo lúc:** ${formatViDateTime(session.createdAt)}`,
    `- **Cập nhật gần nhất:** ${formatViDateTime(session.updatedAt)}`,
    `- **Tổng số tác vụ:** ${session.tasks.length}`,
    '',
    `============================================================`,
    '',
  ].join('\n');

  if (session.tasks.length === 0) {
    return `${header}_Phiên làm việc hiện chưa có tác vụ nào._\n`;
  }

  const body = session.tasks
    .map((task) => buildTaskMarkdown(task, session.name))
    .join('\n\n============================================================\n\n');

  return `${header}${body}`;
}

function triggerBrowserDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFilenameSlug(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'bao-cao'
  );
}

export function exportTaskAsMarkdown(
  task: PipelineTask,
  sessionName: string,
): void {
  const md = buildTaskMarkdown(task, sessionName);
  triggerBrowserDownload(
    `${safeFilenameSlug(task.title)}.md`,
    md,
    'text/markdown;charset=utf-8',
  );
}

export function exportSessionAsMarkdown(session: DepartmentSession): void {
  const md = buildSessionMarkdown(session);
  triggerBrowserDownload(
    `${safeFilenameSlug(session.name)}-full-report.md`,
    md,
    'text/markdown;charset=utf-8',
  );
}

export function exportTaskAsJson(
  task: PipelineTask,
  sessionName: string,
  config: DepartmentProviderConfig,
): void {
  const sanitized = sanitizeForExport({
    exportedAt: new Date().toISOString(),
    department: 'Phòng Kỹ Thuật Phần Mềm 3D v4.0',
    sessionName,
    providerSummary: {
      activeProvider: config.activeProvider,
      fallbackToSimulation: config.fallbackToSimulation,
      maxConcurrency: config.maxConcurrency,
      voiceBridgeUrl: config.voice.bridgeUrl,
    },
    task,
  });

  triggerBrowserDownload(
    `${safeFilenameSlug(task.title)}.json`,
    JSON.stringify(sanitized, null, 2),
    'application/json;charset=utf-8',
  );
}

export function exportSessionAsJson(
  session: DepartmentSession,
  config: DepartmentProviderConfig,
): void {
  const bundle: ExportReportBundle = sanitizeForExport({
    exportedAt: new Date().toISOString(),
    department: 'Phòng Kỹ Thuật Phần Mềm 3D v4.0',
    version: '4.0.0',
    session,
    providerSummary: {
      activeProvider: config.activeProvider,
      fallbackToSimulation: config.fallbackToSimulation,
      maxConcurrency: config.maxConcurrency,
      voiceBridgeUrl: config.voice.bridgeUrl,
    },
  });

  triggerBrowserDownload(
    `${safeFilenameSlug(session.name)}-session.json`,
    JSON.stringify(bundle, null, 2),
    'application/json;charset=utf-8',
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openPrintDocument(title: string, markdownText: string): void {
  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; padding: 28px; line-height: 1.55; max-width: 920px; margin: 0 auto; }
    h1 { font-size: 20px; border-bottom: 2px solid #0ea5e9; padding-bottom: 8px; }
    pre { white-space: pre-wrap; word-break: break-word; font-family: 'Consolas', monospace; font-size: 12.5px; background: #f8fafc; padding: 16px; border: 1px solid #cbd5e1; border-radius: 8px; }
    @media print { body { padding: 12px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <pre>${escapeHtml(markdownText)}</pre>
</body>
</html>`;

  const popup = window.open('', '_blank', 'width=980,height=760');
  if (popup) {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 250);
    return;
  }

  // Fallback bằng iframe ẩn nếu trình duyệt chặn popup.
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1200);
    }, 250);
  }
}

export function printTaskReport(task: PipelineTask, sessionName: string): void {
  const md = buildTaskMarkdown(task, sessionName);
  openPrintDocument(`Báo cáo — ${task.title}`, md);
}

export function printSessionReport(session: DepartmentSession): void {
  const md = buildSessionMarkdown(session);
  openPrintDocument(`Báo cáo Phiên — ${session.name}`, md);
}
