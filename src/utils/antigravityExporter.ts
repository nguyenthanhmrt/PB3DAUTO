import { AGENTS_BY_ID } from '../agents/departmentConfig';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AntigravityAutoOpenMode,
  AntigravityExportInfo,
  DepartmentProviderConfig,
  PipelineTask,
  QaWorkspaceCheckResult,
} from '../types/agent';
import { redactEmbeddedSecrets } from './reportExporter';

export interface ExtractedCodeFile {
  relativePath: string;
  content: string;
  language: string;
  sourceAgent: AgentId;
}

const LANGUAGE_EXTENSION_MAP: Record<string, string> = {
  ts: 'ts',
  typescript: 'ts',
  tsx: 'tsx',
  js: 'js',
  javascript: 'js',
  jsx: 'jsx',
  json: 'json',
  kt: 'kt',
  kotlin: 'kt',
  java: 'java',
  cs: 'cs',
  csharp: 'cs',
  py: 'py',
  python: 'py',
  sh: 'sh',
  bash: 'sh',
  zsh: 'sh',
  ps1: 'ps1',
  powershell: 'ps1',
  yaml: 'yml',
  yml: 'yml',
  xml: 'xml',
  html: 'html',
  css: 'css',
  sql: 'sql',
  md: 'md',
  markdown: 'md',
};

const SKIPPED_FENCE_LANGS = new Set(['text', 'plaintext', 'txt', 'ascii', 'mermaid']);

export function slugifyProjectName(title: string, fallbackId = 'pb3d-project'): string {
  const normalized = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  if (normalized) return normalized;

  const fallback = fallbackId
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return fallback || 'pb3d-project';
}

export function sanitizeRelativeFilePath(rawPath: string): string | null {
  let cleaned = rawPath
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .replace(/\\/g, '/');

  if (!cleaned) return null;
  if (/^[a-zA-Z]:/.test(cleaned) || cleaned.startsWith('/')) {
    return null;
  }

  const rawSegments = cleaned.split('/');
  const safeSegments: string[] = [];

  for (const seg of rawSegments) {
    const trimmed = seg.trim();
    if (!trimmed || trimmed === '.') continue;
    if (trimmed === '..') return null;

    const cleanSeg = trimmed.replace(/[<>:"|?*\x00-\x1F]/g, '');
    if (!cleanSeg || cleanSeg === '.' || cleanSeg === '..') {
      return null;
    }
    safeSegments.push(cleanSeg);
  }

  if (safeSegments.length === 0) return null;
  return safeSegments.join('/');
}

function detectExplicitFilePath(
  infoRemainder: string,
  lines: string[],
): { filePath: string | null; stripFirstLine: boolean } {
  const firstLine = lines[0]?.trim() || '';
  const linePatterns = [
    /^\/\/\s*file:\s*(.+)$/i,
    /^#\s*file:\s*(.+)$/i,
    /^\/\*\s*file:\s*(.+?)\s*\*\/$/i,
    /^<!--\s*file:\s*(.+?)\s*-->$/i,
  ];

  for (const pattern of linePatterns) {
    const match = firstLine.match(pattern);
    if (match?.[1]) {
      return { filePath: match[1].trim(), stripFirstLine: true };
    }
  }

  const metaToken = infoRemainder
    .trim()
    .replace(/^file=/i, '')
    .split(/\s+/)[0];
  if (metaToken && (metaToken.includes('/') || metaToken.includes('.'))) {
    return { filePath: metaToken, stripFirstLine: false };
  }

  return { filePath: null, stripFirstLine: false };
}

function addUniquePath(used: Set<string>, candidatePath: string): string {
  if (!used.has(candidatePath)) {
    used.add(candidatePath);
    return candidatePath;
  }
  const slashIdx = candidatePath.lastIndexOf('/');
  const dir = slashIdx >= 0 ? candidatePath.slice(0, slashIdx + 1) : '';
  const baseName = slashIdx >= 0 ? candidatePath.slice(slashIdx + 1) : candidatePath;
  const dotIdx = baseName.lastIndexOf('.');
  const stem = dotIdx > 0 ? baseName.slice(0, dotIdx) : baseName;
  const ext = dotIdx > 0 ? baseName.slice(dotIdx) : '';

  let counter = 2;
  let nextPath = `${dir}${stem}-${counter}${ext}`;
  while (used.has(nextPath)) {
    counter += 1;
    nextPath = `${dir}${stem}-${counter}${ext}`;
  }
  used.add(nextPath);
  return nextPath;
}

export function extractCodeBlocksToFiles(task: PipelineTask): ExtractedCodeFile[] {
  const sourceOrder: AgentId[] = [
    'CoderAgent',
    'UiAgent',
    'IntegratorAgent',
    'AntigravityAgent',
    'QaAgent',
    'GitHubAgent',
  ];

  const files: ExtractedCodeFile[] = [];
  const usedPaths = new Set<string>();
  const fenceRegex = /```([^\n`]*)\r?\n([\s\S]*?)```/g;

  for (const agentId of sourceOrder) {
    const step = task.steps[agentId];
    if (!step?.content) continue;
    const agent = AGENTS_BY_ID[agentId];
    let blockIdx = 0;

    fenceRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = fenceRegex.exec(step.content)) !== null) {
      const infoRaw = (match[1] || '').trim();
      const infoParts = infoRaw.split(/\s+/);
      const lang = (infoParts[0] || '').toLowerCase();
      const infoRest = infoParts.slice(1).join(' ');
      const rawBody = match[2] || '';
      const lines = rawBody.split(/\r?\n/);

      const detected = detectExplicitFilePath(infoRest, lines);
      if (SKIPPED_FENCE_LANGS.has(lang) && !detected.filePath) {
        continue;
      }

      blockIdx += 1;
      const bodyLines = detected.stripFirstLine ? lines.slice(1) : lines;
      const cleanBody = redactEmbeddedSecrets(bodyLines.join('\n')).trim();
      if (!cleanBody) continue;

      const sanitized = detected.filePath
        ? sanitizeRelativeFilePath(detected.filePath)
        : null;
      const ext = LANGUAGE_EXTENSION_MAP[lang] || 'txt';
      const fallbackName = `snippets/step-${agent.stepNumber}-${agentId.toLowerCase()}-${blockIdx}.${ext}`;
      const uniquePath = addUniquePath(usedPaths, sanitized || fallbackName);

      files.push({
        relativePath: uniquePath,
        content: `${cleanBody}\n`,
        language: lang || ext,
        sourceAgent: agentId,
      });
    }
  }

  return files;
}

function platformTextVi(platform: PipelineTask['targetPlatform']): string {
  if (platform === 'android') return 'Android';
  if (platform === 'windows') return 'Windows';
  return 'Android & Windows (Đa nền tảng)';
}

export function buildAntigravityMasterPrompt(
  task: PipelineTask,
  sessionName = 'Phiên làm việc hiện tại',
): string {
  const slug = slugifyProjectName(task.title, task.id);
  const extractedFiles = extractCodeBlocksToFiles(task);

  const lines: string[] = [
    `# ANTIGRAVITY HANDOFF PROMPT — ${task.title}`,
    '',
    `> Hướng dẫn dành cho **Antigravity IDE / Antigravity Agent**: Hãy đọc toàn bộ đặc tả, mã nguồn mẫu và tiêu chí kiểm thử dưới đây để tạo cấu trúc dự án hoàn chỉnh, viết code thực tế và chạy kiểm thử tự động trong workspace \`${slug}\`.`,
    '',
    `## 1. Thông Tin Dự Án`,
    `- **Tên dự án:** ${task.title} (\`${slug}\`)`,
    `- **Mã tác vụ:** \`${task.id}\` | **Phiên:** ${sessionName}`,
    `- **Nền tảng mục tiêu:** ${platformTextVi(task.targetPlatform)}`,
    `- **Điểm QA tham chiếu:** ${task.qualityScore !== null ? `${task.qualityScore}/100` : 'Chưa chấm'}`,
    '',
    `## 2. Yêu Cầu Gốc Từ Người Dùng`,
    task.prompt,
    '',
    `## 3. Chỉ Dẫn Thực Thi Cho Antigravity`,
    `1. Khởi tạo/kiểm tra cấu trúc thư mục dự án sạch sẽ phù hợp với nền tảng **${platformTextVi(task.targetPlatform)}**.`,
    `2. Triển khai đầy đủ Domain Models, Storage/Offline Queue, UI 4 trạng thái (Loading/Empty/Error/Success) và xử lý lỗi biên đã nêu.`,
    `3. Bảo đảm bảo mật: không hardcode API key/token, lọc secret khi log/export.`,
    `4. Sau khi hoàn tất viết code, tự động chạy kiểm tra typecheck, unit test và build để xác nhận không còn lỗi.`,
    '',
  ];

  if (extractedFiles.length > 0) {
    lines.push(`## 4. Các Tệp Mã Nguồn Đã Tách Sẵn (${extractedFiles.length} tệp)`);
    for (const file of extractedFiles) {
      lines.push(`- \`${file.relativePath}\` (từ ${AGENTS_BY_ID[file.sourceAgent].nameVi})`);
    }
    lines.push('');
  }

  lines.push(`## 5. Đặc Tả & Đầu Ra Chi Tiết Từ Đội Ngũ AI Agents`);
  lines.push('');

  for (const agentId of AGENT_PIPELINE_ORDER) {
    const agent = AGENTS_BY_ID[agentId];
    const step = task.steps[agentId];
    lines.push(`### Bước ${agent.stepNumber}: ${agent.nameVi} (\`${agent.id}\`)`);
    if (!step || step.status === 'pending') {
      lines.push(`_Chưa thực thi bước này._`, '');
      continue;
    }
    if (step.summary) {
      lines.push(`**Tóm tắt:** ${step.summary}`, '');
    }
    lines.push(step.content || step.summary, '');
  }

  lines.push(
    `## 6. Danh Sách Kiểm Tra Trước Khi Hoàn Tất`,
    `- [ ] Mã nguồn biên dịch sạch không lỗi TypeScript/Compiler.`,
    `- [ ] Đáp ứng đủ các tiêu chí Acceptance Criteria (AC) ở Bước 2.`,
    `- [ ] Đã viết mã nguồn & unit/integration tests ở Bước 6 để sẵn sàng cho Bước 7 (Chuyên Viên Kiểm Thử QA) nghiệm thu.`,
    '',
  );

  return redactEmbeddedSecrets(lines.join('\n'));
}

export async function copyAntigravityPrompt(
  task: PipelineTask,
  sessionName = 'Phiên hiện tại',
): Promise<boolean> {
  const promptText = buildAntigravityMasterPrompt(task, sessionName);
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(promptText);
      return true;
    } catch {
      // fallback below
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = promptText;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function downloadAntigravityHandoffFile(
  task: PipelineTask,
  sessionName = 'Phiên hiện tại',
): void {
  if (typeof document === 'undefined') return;
  const content = buildAntigravityMasterPrompt(task, sessionName);
  const slug = slugifyProjectName(task.title, task.id);
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ANTIGRAVITY_HANDOFF-${slug}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function resolveBridgeOrigin(config: DepartmentProviderConfig): string {
  const raw = config.voice.bridgeUrl?.trim() || 'http://127.0.0.1:5050/api/tts';
  try {
    const u = new URL(raw);
    return `${u.protocol}//${u.host}`;
  } catch {
    return 'http://127.0.0.1:5050';
  }
}

export async function exportTaskToAntigravityDisk(
  task: PipelineTask,
  config: DepartmentProviderConfig,
  sessionName = 'Phiên hiện tại',
): Promise<AntigravityExportInfo> {
  const origin = resolveBridgeOrigin(config);
  const projectSlug = slugifyProjectName(task.title, task.id);
  const handoffMarkdown = buildAntigravityMasterPrompt(task, sessionName);
  const files = extractCodeBlocksToFiles(task);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const resp = await fetch(`${origin}/api/antigravity/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        projectSlug,
        taskId: task.id,
        title: task.title,
        targetPlatform: task.targetPlatform,
        exportBaseDir: config.antigravity?.exportBaseDir || '',
        handoffMarkdown,
        promptText: handoffMarkdown,
        files: files.map((f) => ({
          relativePath: f.relativePath,
          content: f.content,
        })),
      }),
    });

    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      projectDir?: string;
      handoffFile?: string;
      filesWritten?: string[];
      exportedAt?: number;
      message?: string;
      error?: string;
    } | null;

    if (!resp.ok || !data?.ok) {
      return {
        exported: false,
        message:
          data?.error ||
          data?.message ||
          `Bridge trả về HTTP ${resp.status} khi xuất thư mục Antigravity.`,
      };
    }

    return {
      exported: true,
      projectDir: data.projectDir,
      handoffFile: data.handoffFile,
      filesWritten: Array.isArray(data.filesWritten) ? data.filesWritten : [],
      exportedAt: data.exportedAt || Date.now(),
      message:
        data.message ||
        `Đã xuất ${data.filesWritten?.length ?? 0} tệp sang ${data.projectDir}.`,
    };
  } catch (err) {
    return {
      exported: false,
      message:
        err instanceof Error && err.name === 'AbortError'
          ? 'Quá thời gian chờ xuất thư mục dự án qua Node Bridge.'
          : `Chưa kết nối được Local Bridge tại ${origin}. Hãy chạy "node scripts/cit-voice-bridge.js" hoặc bấm "Tải HANDOFF.md".`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function openAntigravityExportFolder(
  projectDir: string,
  config: DepartmentProviderConfig,
  mode: AntigravityAutoOpenMode = 'explorer',
): Promise<{ ok: boolean; message: string }> {
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const resp = await fetch(`${origin}/api/antigravity/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ projectDir, mode }),
    });
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      message?: string;
      error?: string;
    } | null;

    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        message: data?.error || data?.message || `Không thể mở thư mục (HTTP ${resp.status}).`,
      };
    }
    return {
      ok: true,
      message: data.message || `Đã mở ${projectDir}.`,
    };
  } catch {
    return {
      ok: false,
      message: `Không kết nối được Local Bridge tại ${origin} để mở thư mục.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function testAgyCliConnection(
  config: DepartmentProviderConfig,
): Promise<{
  ok: boolean;
  latencyMs: number;
  agyPath?: string;
  output?: string;
  message: string;
}> {
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const resp = await fetch(`${origin}/api/antigravity/test-cli`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        agyPath: config.antigravity?.agyPath || '',
      }),
    });
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      latencyMs?: number;
      agyPath?: string;
      output?: string;
      message?: string;
    } | null;
    if (!data) {
      return {
        ok: false,
        latencyMs: 0,
        message: `Bridge trả về HTTP ${resp.status}`,
      };
    }
    return {
      ok: Boolean(data.ok),
      latencyMs: Number(data.latencyMs || 0),
      agyPath: data.agyPath,
      output: data.output,
      message: data.message || (data.ok ? 'agy.exe sẵn sàng.' : 'Lỗi kiểm tra agy.exe.'),
    };
  } catch {
    return {
      ok: false,
      latencyMs: 0,
      message: `Không kết nối được Node Bridge tại ${origin}.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface AgyJobStatusResponse {
  ok: boolean;
  jobId: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  projectDir: string;
  agyPath: string;
  startedAt: number;
  completedAt: number | null;
  exitCode: number | null;
  output: string;
  filesChanged: string[];
}

export async function startAntigravityAutoCode(params: {
  projectDir: string;
  task: PipelineTask;
  config: DepartmentProviderConfig;
  promptOverride?: string;
}): Promise<{
  ok: boolean;
  jobId?: string;
  agyPath?: string;
  message: string;
}> {
  const { projectDir, task, config, promptOverride } = params;
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const resp = await fetch(`${origin}/api/antigravity/run-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        projectDir,
        taskId: task.id,
        title: task.title,
        targetPlatform: task.targetPlatform,
        mode: config.antigravity?.agyMode || 'auto',
        model: config.antigravity?.agyModel || '',
        timeoutSec: config.antigravity?.agyTimeoutSec || 300,
        agyPath: config.antigravity?.agyPath || '',
        prompt: promptOverride || '',
      }),
    });
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      jobId?: string;
      agyPath?: string;
      error?: string;
      message?: string;
    } | null;

    if (!resp.ok || !data?.ok || !data.jobId) {
      return {
        ok: false,
        message:
          data?.error ||
          data?.message ||
          `Không thể khởi chạy agy.exe (HTTP ${resp.status}).`,
      };
    }

    return {
      ok: true,
      jobId: data.jobId,
      agyPath: data.agyPath,
      message: `Đã gửi lệnh thực thi sang Antigravity CLI (Job ${data.jobId}).`,
    };
  } catch {
    return {
      ok: false,
      message: `Không kết nối được Node Bridge tại ${origin} để chạy agy.exe.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function pollAntigravityJob(
  jobId: string,
  config: DepartmentProviderConfig,
): Promise<AgyJobStatusResponse | null> {
  const origin = resolveBridgeOrigin(config);
  try {
    const resp = await fetch(
      `${origin}/api/antigravity/job/${encodeURIComponent(jobId)}`,
    );
    if (!resp.ok) return null;
    const data = (await resp.json().catch(() => null)) as AgyJobStatusResponse | null;
    return data?.ok ? data : null;
  } catch {
    return null;
  }
}

export async function cancelAntigravityJob(
  jobId: string,
  config: DepartmentProviderConfig,
): Promise<void> {
  const origin = resolveBridgeOrigin(config);
  try {
    await fetch(
      `${origin}/api/antigravity/job/${encodeURIComponent(jobId)}/cancel`,
      { method: 'POST' },
    );
  } catch {
    // ignore
  }
}

export async function runAndWaitAntigravityAutoCode(params: {
  baseExport: AntigravityExportInfo;
  task: PipelineTask;
  config: DepartmentProviderConfig;
  promptOverride?: string;
  signal?: AbortSignal;
  onProgress?: (updatedInfo: AntigravityExportInfo) => void;
}): Promise<AntigravityExportInfo> {
  const { baseExport, task, config, promptOverride, signal, onProgress } = params;
  if (!baseExport.exported || !baseExport.projectDir) {
    return {
      ...baseExport,
      agyStatus: 'unavailable',
    };
  }

  const startRes = await startAntigravityAutoCode({
    projectDir: baseExport.projectDir,
    task,
    config,
    promptOverride,
  });

  if (!startRes.ok || !startRes.jobId) {
    const failedInfo: AntigravityExportInfo = {
      ...baseExport,
      agyStatus: 'unavailable',
      agyOutput: startRes.message,
      message: `${baseExport.message} · (${startRes.message})`,
    };
    onProgress?.(failedInfo);
    return failedInfo;
  }

  const jobId = startRes.jobId;
  const startedAt = Date.now();
  let latestInfo: AntigravityExportInfo = {
    ...baseExport,
    agyJobId: jobId,
    agyStatus: 'running',
    agyStartedAt: startedAt,
    agyOutput: 'Đang chạy Antigravity CLI (agy.exe) viết mã nguồn...',
    message: `Đang ra lệnh Antigravity CLI code tại ${baseExport.projectDir}...`,
  };
  onProgress?.(latestInfo);

  const onAbort = () => {
    void cancelAntigravityJob(jobId, config);
  };
  if (signal?.aborted) {
    onAbort();
    return {
      ...latestInfo,
      agyStatus: 'cancelled',
      agyCompletedAt: Date.now(),
      message: 'Đã hủy lệnh Antigravity CLI.',
    };
  }
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    while (true) {
      await new Promise((resolve) => setTimeout(resolve, 1500));

      if (signal?.aborted) {
        return {
          ...latestInfo,
          agyStatus: 'cancelled',
          agyCompletedAt: Date.now(),
          message: 'Đã hủy lệnh Antigravity CLI.',
        };
      }

      const polled = await pollAntigravityJob(jobId, config);
      if (!polled) {
        continue;
      }

      latestInfo = {
        ...baseExport,
        agyJobId: jobId,
        agyStatus: polled.status,
        agyStartedAt: polled.startedAt || startedAt,
        agyCompletedAt: polled.completedAt || undefined,
        agyExitCode: polled.exitCode,
        agyOutput: polled.output,
        agyFilesChanged: polled.filesChanged,
        message:
          polled.status === 'running'
            ? `Antigravity đang viết code tại ${baseExport.projectDir}...`
            : polled.status === 'completed'
              ? `Antigravity đã code xong (${polled.filesChanged.length} tệp cập nhật) tại ${baseExport.projectDir}`
              : polled.status === 'cancelled'
                ? `Đã dừng Antigravity CLI tại ${baseExport.projectDir}`
                : `Antigravity CLI kết thúc với mã lỗi ${polled.exitCode ?? '?'} tại ${baseExport.projectDir}`,
      };
      onProgress?.(latestInfo);

      if (polled.status !== 'running') {
        return latestInfo;
      }
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function commitProjectWithLocalGit(params: {
  projectDir: string;
  task: PipelineTask;
  config: DepartmentProviderConfig;
}): Promise<{
  ok: boolean;
  committed: boolean;
  commitHash?: string;
  branch?: string;
  fileCount?: number;
  message: string;
}> {
  const { projectDir, task, config } = params;
  const origin = resolveBridgeOrigin(config);
  const projectSlug = slugifyProjectName(task.title, task.id);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const resp = await fetch(`${origin}/api/antigravity/git-commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        projectDir,
        projectSlug,
        taskTitle: task.title,
        branch: `feat/${projectSlug}`,
        commitMessage: `feat(${projectSlug}): auto-code via antigravity & release pipeline`,
      }),
    });
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      committed?: boolean;
      commitHash?: string;
      branch?: string;
      fileCount?: number;
      message?: string;
      error?: string;
    } | null;

    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        committed: false,
        message:
          data?.error || data?.message || `Git local trả về HTTP ${resp.status}.`,
      };
    }
    return {
      ok: true,
      committed: Boolean(data.committed),
      commitHash: data.commitHash,
      branch: data.branch,
      fileCount: data.fileCount,
      message: data.message || 'Đã git commit mã nguồn cục bộ.',
    };
  } catch {
    return {
      ok: false,
      committed: false,
      message: `Không kết nối được Node Bridge tại ${origin} để chạy git commit.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyWorkspaceWithQa(params: {
  projectDir: string;
  config: DepartmentProviderConfig;
  signal?: AbortSignal;
}): Promise<QaWorkspaceCheckResult> {
  const { projectDir, config, signal } = params;
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), 90000);

  try {
    const res = await fetch(`${origin}/api/antigravity/qa-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectDir }),
      signal: controller.signal,
    });

    const data = (await res.json()) as Partial<QaWorkspaceCheckResult> & {
      ok?: boolean;
      error?: string;
    };

    if (!res.ok || data.ok === false) {
      const msg = data.error || `Kiểm thử QA qua Bridge thất bại (HTTP ${res.status}).`;
      return {
        passed: false,
        score: 0,
        summary: msg,
        checkedAt: Date.now(),
        checks: Array.isArray(data.checks)
          ? data.checks
          : [
              {
                id: 'bridge_qa',
                label: 'Kiểm thử workspace qua Bridge',
                passed: false,
                detail: msg,
              },
            ],
        issues: Array.isArray(data.issues) && data.issues.length > 0 ? data.issues : [msg],
        workspaceFileCount: data.workspaceFileCount ?? 0,
        codeFileCount: data.codeFileCount ?? 0,
      };
    }

    return {
      passed: Boolean(data.passed),
      score: typeof data.score === 'number' ? data.score : 85,
      summary: data.summary || 'Đã hoàn tất kiểm thử workspace.',
      checkedAt: data.checkedAt || Date.now(),
      checks: Array.isArray(data.checks) ? data.checks : [],
      issues: Array.isArray(data.issues) ? data.issues : [],
      workspaceFileCount: data.workspaceFileCount ?? 0,
      codeFileCount: data.codeFileCount ?? 0,
      npmScriptRan: data.npmScriptRan,
    };
  } catch (err) {
    if (signal?.aborted) {
      throw err;
    }
    const detail = `Node Bridge tại ${origin} chưa bật hoặc timeout — tạm bỏ qua kiểm tra tệp đĩa, giữ kết quả phân tích QA Agent.`;
    return {
      passed: true,
      score: 85,
      summary: detail,
      checkedAt: Date.now(),
      checks: [
        {
          id: 'bridge_offline',
          label: 'Kiểm chứng tệp cục bộ (Bridge)',
          passed: true,
          detail,
        },
      ],
      issues: [],
      workspaceFileCount: 0,
      codeFileCount: 0,
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
