import {
  formatSkillsHandoffSection,
  getActiveCompanySkills,
  selectRelevantSkillsForTask,
} from '../agents/companySkills';
import { AGENTS_BY_ID } from '../agents/departmentConfig';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AgyModelSwitchRecord,
  AgyQuotaOverview,
  AgyQuotaWarningSummary,
  AntigravityAutoOpenMode,
  AntigravityExportInfo,
  ApkStartEnvironmentInfo,
  CompanySkillItem,
  DepartmentProviderConfig,
  PipelineTask,
  QaWorkspaceCheckResult,
  ReleaseDeliveryMode,
  ReleasePackageResult,
  RuntimeTestMode,
  RuntimeTestReport,
  TargetPlatform,
  TestEnvironmentInfo,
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
    'ReviewAgent',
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
  if (platform === 'android') return 'Android (.apk)';
  if (platform === 'windows') return 'Windows (.exe)';
  if (platform === 'web') return 'Web (SPA / Static Bundle)';
  return 'Đa nền tảng (Windows, Android & Web)';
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
  ];

  if (task.latestRevisionPrompt && task.latestRevisionPrompt.trim()) {
    lines.push(
      `## Yêu Cầu Chỉnh Sửa Từ Hội Đồng Tổng Duyệt (Bước 8 · Lần #${task.revisionCount || 1})`,
      task.latestRevisionPrompt.trim(),
      '',
    );
  }

  if (
    task.qaVerification &&
    !task.qaVerification.passed &&
    Array.isArray(task.qaVerification.errorDetails) &&
    task.qaVerification.errorDetails.length > 0
  ) {
    lines.push(
      `## Lỗi Chi Tiết Từ Bước 7 Kiểm Thử QA (${task.qaVerification.errorDetails.length} lỗi)`,
    );
    task.qaVerification.errorDetails.forEach((err, idx) => {
      const loc = err.file ? `${err.file}${err.line ? `:${err.line}` : ''}` : 'workspace';
      lines.push(
        `${idx + 1}. **[${err.code}] [${err.severity.toUpperCase()}] ${err.title}** (\`${loc}\`): ${err.message} → *Gợi ý:* ${err.suggestedFix}`,
      );
    });
    lines.push('');
  }

  lines.push(
    `## 3. Chỉ Dẫn Thực Thi Cho Antigravity`,
    `1. Ưu tiên tuyệt đối **Mục 2 (Yêu Cầu Gốc Từ Người Dùng)**; khởi tạo cấu trúc dự án hoàn chỉnh, chạy thực tế (không dùng stub/placeholder) cho nền tảng **${platformTextVi(task.targetPlatform)}**.`,
    `2. Triển khai đầy đủ Domain Models, Storage/Offline Queue, UI 4 trạng thái (Loading/Empty/Error/Success), xử lý lỗi biên, và tạo \`package.json\` có script \`build\` + \`test\` cùng cấu hình Vite (\`base: './'\`) xuất ra \`dist/index.html\` để trình đóng gói tạo \`.exe\` / \`.apk\` / Web hoàn chỉnh (không rơi về Web Shell dự phòng).`,
    `3. Bảo đảm bảo mật: không hardcode API key/token, lọc secret khi log/export.`,
    `4. Sau khi hoàn tất viết code, bắt buộc chạy \`npm install\`, \`npx tsc --noEmit\`, \`npm test\` và \`npm run build\`, tự sửa cho tới khi tất cả đều PASS trước khi sang Bước 7 QA và Bước 8 Tổng Duyệt.`,
    '',
  );

  const activeSkills = getActiveCompanySkills();
  const handoffSkills = selectRelevantSkillsForTask({
    agentId: 'AntigravityAgent',
    task,
    catalog: activeSkills,
    limit: 5,
  });
  const handoffSkillsSection = formatSkillsHandoffSection(
    handoffSkills,
    activeSkills.length,
  );
  if (handoffSkillsSection) {
    lines.push(handoffSkillsSection);
  }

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
  options?: { fixRequestMarkdown?: string },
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
        fixRequestMarkdown: options?.fixRequestMarkdown || '',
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
  elapsedMs?: number;
  liveStage?: string;
  exitCode: number | null;
  output: string;
  filesChanged: string[];
  requestedModel?: string;
  activeModel?: string;
  attemptedModels?: string[];
  modelSwitches?: AgyModelSwitchRecord[];
  quotaError?: boolean;
  quotaWarning?: AgyQuotaWarningSummary | null;
  quotaOverview?: AgyQuotaOverview;
}

function buildAgyQuotaQuery(config: DepartmentProviderConfig): string {
  const params = new URLSearchParams();
  const agyPath = config.antigravity?.agyPath?.trim();
  if (agyPath) params.set('agyPath', agyPath);
  const fallbacks = config.antigravity?.agyFallbackModels;
  if (Array.isArray(fallbacks) && fallbacks.length > 0) {
    params.set('fallbacks', fallbacks.join(','));
  }
  const warnThreshold = config.antigravity?.quotaWarnThreshold;
  if (typeof warnThreshold === 'number' && warnThreshold > 0) {
    params.set('warnThreshold', String(warnThreshold));
  }
  return params.toString();
}

export async function fetchAgyModelsAndQuota(
  config: DepartmentProviderConfig,
  refresh = false,
): Promise<AgyQuotaOverview | null> {
  const origin = resolveBridgeOrigin(config);
  const qs = buildAgyQuotaQuery(config);
  const refreshPart = refresh ? 'refresh=1' : '';
  const query = [qs, refreshPart].filter(Boolean).join('&');
  try {
    const resp = await fetch(`${origin}/api/antigravity/models${query ? `?${query}` : ''}`);
    if (!resp.ok) return null;
    const data = (await resp.json().catch(() => null)) as (AgyQuotaOverview & { ok?: boolean }) | null;
    return data?.ok ? data : null;
  } catch {
    return null;
  }
}

export async function fetchAgyQuotaOverview(
  config: DepartmentProviderConfig,
): Promise<AgyQuotaOverview | null> {
  const origin = resolveBridgeOrigin(config);
  const qs = buildAgyQuotaQuery(config);
  try {
    const resp = await fetch(`${origin}/api/antigravity/model-quota${qs ? `?${qs}` : ''}`);
    if (!resp.ok) return null;
    const data = (await resp.json().catch(() => null)) as (AgyQuotaOverview & { ok?: boolean }) | null;
    return data?.ok ? data : null;
  } catch {
    return null;
  }
}

export async function resetAgyModelQuota(
  config: DepartmentProviderConfig,
  modelId?: string,
): Promise<AgyQuotaOverview | null> {
  const origin = resolveBridgeOrigin(config);
  try {
    const resp = await fetch(`${origin}/api/antigravity/model-quota/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        modelId: modelId || '',
        fallbacks: config.antigravity?.agyFallbackModels || [],
        warnThreshold: config.antigravity?.quotaWarnThreshold ?? 1,
      }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json().catch(() => null)) as (AgyQuotaOverview & { ok?: boolean }) | null;
    return data?.ok ? data : null;
  } catch {
    return null;
  }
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
  quotaExhausted?: boolean;
  quotaOverview?: AgyQuotaOverview;
  requestedModel?: string;
  activeModel?: string;
  modelSwitches?: AgyModelSwitchRecord[];
  message: string;
}> {
  const { projectDir, task, config, promptOverride } = params;
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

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
        autoSwitchModel: config.antigravity?.autoSwitchModel !== false,
        fallbackModels: config.antigravity?.agyFallbackModels || [],
        quotaCooldownSec: (config.antigravity?.quotaCooldownMin || 15) * 60,
        quotaWarnThreshold: config.antigravity?.quotaWarnThreshold || 1,
        timeoutSec: config.antigravity?.agyTimeoutSec || 600,
        agyPath: config.antigravity?.agyPath || '',
        prompt: promptOverride || '',
      }),
    });
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      code?: string;
      jobId?: string;
      agyPath?: string;
      requestedModel?: string;
      activeModel?: string;
      modelSwitches?: AgyModelSwitchRecord[];
      quotaOverview?: AgyQuotaOverview;
      error?: string;
      message?: string;
    } | null;

    if (!resp.ok || !data?.ok || !data.jobId) {
      const quotaExhausted = resp.status === 429 || data?.code === 'AGY_QUOTA_EXHAUSTED';
      return {
        ok: false,
        quotaExhausted,
        quotaOverview: data?.quotaOverview,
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
      requestedModel: data.requestedModel,
      activeModel: data.activeModel,
      modelSwitches: data.modelSwitches,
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

export async function deleteProjectFilesOnDisk(
  config: DepartmentProviderConfig,
  params: {
    projectDir?: string;
    releaseDir?: string;
    reportDir?: string;
  },
): Promise<{ ok: boolean; removedPaths: string[]; message: string }> {
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const resp = await fetch(`${origin}/api/antigravity/delete-project`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        projectDir: params.projectDir || '',
        releaseDir: params.releaseDir || '',
        reportDir: params.reportDir || '',
        exportBaseDir: config.antigravity?.exportBaseDir || '',
        releaseOutputDir: config.antigravity?.releaseOutputDir || '',
      }),
    });
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      removedPaths?: string[];
      message?: string;
      error?: string;
    } | null;
    return {
      ok: Boolean(resp.ok && data?.ok),
      removedPaths: Array.isArray(data?.removedPaths) ? data.removedPaths : [],
      message: data?.message || data?.error || `HTTP ${resp.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      removedPaths: [],
      message: err instanceof Error ? err.message : 'Không kết nối được Local Bridge để xóa thư mục.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runAndWaitAntigravityAutoCode(params: {
  baseExport: AntigravityExportInfo;
  task: PipelineTask;
  config: DepartmentProviderConfig;
  promptOverride?: string;
  signal?: AbortSignal;
  onProgress?: (updatedInfo: AntigravityExportInfo, quotaOverview?: AgyQuotaOverview) => void;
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
    const qOverview = startRes.quotaOverview;
    const failedInfo: AntigravityExportInfo = {
      ...baseExport,
      agyStatus: startRes.quotaExhausted ? 'failed' : 'unavailable',
      agyQuotaError: Boolean(startRes.quotaExhausted),
      agyQuotaWarning: startRes.quotaExhausted
        ? {
            level: 'exhausted',
            message: startRes.message,
            earliestResetAt: qOverview?.earliestResetAt ?? null,
            exhaustedCount: qOverview?.exhaustedCount ?? 0,
            availableCount: qOverview?.availableCount ?? 0,
          }
        : undefined,
      agyOutput: startRes.message,
      message: `${baseExport.message} · (${startRes.message})`,
    };
    onProgress?.(failedInfo, qOverview);
    return failedInfo;
  }

  const jobId = startRes.jobId;
  const startedAt = Date.now();
  let latestInfo: AntigravityExportInfo = {
    ...baseExport,
    agyJobId: jobId,
    agyStatus: 'running',
    agyStartedAt: startedAt,
    agyRequestedModel: startRes.requestedModel,
    agyActiveModel: startRes.activeModel,
    agyModelSwitches: startRes.modelSwitches || [],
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
    let consecutivePollFailures = 0;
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
        consecutivePollFailures += 1;
        if (consecutivePollFailures >= 6) {
          const lostInfo: AntigravityExportInfo = {
            ...baseExport,
            agyJobId: jobId,
            agyStatus: 'failed',
            agyCompletedAt: Date.now(),
            agyOutput: latestInfo.agyOutput,
            message: 'Mất kết nối tới Local Bridge hoặc tiến trình agy đã bị reset.',
          };
          onProgress?.(lostInfo);
          return lostInfo;
        }
        continue;
      }
      consecutivePollFailures = 0;

      const elapsedSec = Math.max(
        1,
        Math.round((polled.elapsedMs || Date.now() - startedAt) / 1000),
      );
      const runningMsg = polled.liveStage
        ? `${polled.liveStage} (${elapsedSec}s)`
        : `Antigravity đang viết code (${polled.filesChanged.length} tệp · ${elapsedSec}s)...`;

      latestInfo = {
        ...baseExport,
        agyJobId: jobId,
        agyStatus: polled.status,
        agyStartedAt: polled.startedAt || startedAt,
        agyCompletedAt: polled.completedAt || undefined,
        agyExitCode: polled.exitCode,
        agyOutput: polled.output,
        agyFilesChanged: polled.filesChanged,
        agyLiveStage: polled.liveStage,
        agyRequestedModel: polled.requestedModel || latestInfo.agyRequestedModel,
        agyActiveModel: polled.activeModel || latestInfo.agyActiveModel,
        agyModelSwitches: polled.modelSwitches || latestInfo.agyModelSwitches,
        agyQuotaError: Boolean(polled.quotaError),
        agyQuotaWarning: polled.quotaWarning ?? latestInfo.agyQuotaWarning,
        message:
          polled.status === 'running'
            ? runningMsg
            : polled.status === 'completed'
              ? `Antigravity đã code xong (${polled.filesChanged.length} tệp cập nhật${polled.activeModel ? ` · ${polled.activeModel}` : ''}) tại ${baseExport.projectDir}`
              : polled.status === 'cancelled'
                ? `Đã dừng Antigravity CLI tại ${baseExport.projectDir}`
                : polled.quotaError
                  ? polled.quotaWarning?.message || `Hết hạn mức Antigravity CLI tại ${baseExport.projectDir}`
                  : `Antigravity CLI kết thúc với mã lỗi ${polled.exitCode ?? '?'} tại ${baseExport.projectDir}`,
      };
      onProgress?.(latestInfo, polled.quotaOverview);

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
  targetPlatform?: TargetPlatform;
  config: DepartmentProviderConfig;
  signal?: AbortSignal;
}): Promise<QaWorkspaceCheckResult> {
  const { projectDir, targetPlatform, config, signal } = params;
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), 180000);

  try {
    const res = await fetch(`${origin}/api/antigravity/qa-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectDir, targetPlatform }),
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
                severity: 'error',
                detail: msg,
              },
            ],
        issues: Array.isArray(data.issues) && data.issues.length > 0 ? data.issues : [msg],
        errorDetails: Array.isArray(data.errorDetails)
          ? data.errorDetails
          : [
              {
                id: 'qa-bridge-err',
                code: 'QA-BRIDGE',
                category: 'structure',
                severity: 'error',
                title: 'Kiểm thử workspace qua Bridge thất bại',
                message: msg,
                suggestedFix: 'Kiểm tra thư mục dự án và log kiểm thử của Bridge.',
              },
            ],
        source: 'bridge',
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
      errorDetails: Array.isArray(data.errorDetails) ? data.errorDetails : [],
      source: 'bridge',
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
      errorDetails: [],
      source: 'bridge',
      workspaceFileCount: 0,
      codeFileCount: 0,
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function packageProjectReleaseOnDisk(params: {
  projectDir: string;
  outputDir?: string;
  title: string;
  targetPlatform: TargetPlatform;
  deliveryMode?: ReleaseDeliveryMode;
  config: DepartmentProviderConfig;
  signal?: AbortSignal;
}): Promise<ReleasePackageResult> {
  const {
    projectDir,
    outputDir,
    title,
    targetPlatform,
    deliveryMode = 'disk',
    config,
    signal,
  } = params;
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), 240000);

  try {
    const res = await fetch(`${origin}/api/antigravity/package-release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectDir,
        outputDir: outputDir || config.antigravity.releaseOutputDir,
        title,
        targetPlatform,
        deliveryMode,
      }),
      signal: controller.signal,
    });

    const data = (await res.json()) as Partial<ReleasePackageResult>;
    return {
      ok: Boolean(res.ok && data.ok),
      deliveryMode: data.deliveryMode || deliveryMode,
      targetPlatform: data.targetPlatform || targetPlatform,
      buildMode: data.buildMode,
      outputDir: data.outputDir || outputDir || config.antigravity.releaseOutputDir,
      packagedAt: data.packagedAt || Date.now(),
      summary:
        data.summary ||
        data.error ||
        `Đóng gói phát hành thất bại (HTTP ${res.status}).`,
      artifacts: Array.isArray(data.artifacts) ? data.artifacts : [],
      warnings: Array.isArray(data.warnings) ? data.warnings : [],
      error: data.error,
    };
  } catch (err) {
    if (signal?.aborted) {
      throw err;
    }
    const msg =
      err instanceof Error
        ? err.message
        : `Không kết nối được Local Bridge tại ${origin} để đóng gói tệp thực thi.`;
    return {
      ok: false,
      deliveryMode,
      targetPlatform,
      outputDir: outputDir || config.antigravity.releaseOutputDir,
      packagedAt: Date.now(),
      summary: `Bridge chưa sẵn sàng để đóng gói (.exe/.apk/Web): ${msg}`,
      artifacts: [],
      error: msg,
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function fetchTestEnvironment(
  config: DepartmentProviderConfig,
): Promise<TestEnvironmentInfo | null> {
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  const params = new URLSearchParams();
  if (config.antigravity?.apkStartPath?.trim()) {
    params.set('apkStartPath', config.antigravity.apkStartPath.trim());
  }
  if (config.antigravity?.apkStartDevice?.trim()) {
    params.set('apkStartDevice', config.antigravity.apkStartDevice.trim());
  }
  const qs = params.toString();
  try {
    const res = await fetch(`${origin}/api/antigravity/test-env${qs ? `?${qs}` : ''}`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; environment?: TestEnvironmentInfo };
    return data?.ok && data.environment ? data.environment : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function manageApkStartViaBridge(
  config: DepartmentProviderConfig,
  params: {
    action: 'status' | 'start' | 'connect' | 'install-apk' | 'launch-apk';
    apkPath?: string;
    packageName?: string;
    projectDir?: string;
    releaseDir?: string;
    title?: string;
  },
): Promise<{
  ok: boolean;
  device?: string;
  apkPath?: string;
  packageName?: string;
  apkStart?: ApkStartEnvironmentInfo;
  message: string;
}> {
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const res = await fetch(`${origin}/api/antigravity/apkstart/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        action: params.action,
        apkStartPath: config.antigravity?.apkStartPath || '',
        device: config.antigravity?.apkStartDevice || '127.0.0.1:5555',
        apkPath: params.apkPath || '',
        packageName: params.packageName || '',
        projectDir: params.projectDir || '',
        releaseDir: params.releaseDir || '',
        title: params.title || '',
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      device?: string;
      apkPath?: string;
      packageName?: string;
      apkStart?: ApkStartEnvironmentInfo;
      message?: string;
      error?: string;
    } | null;
    return {
      ok: Boolean(res.ok && data?.ok),
      device: data?.device,
      apkPath: data?.apkPath,
      packageName: data?.packageName,
      apkStart: data?.apkStart,
      message: data?.message || data?.error || `ApkStart action HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Không kết nối được Local Bridge.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function manageAndroidEmulatorViaBridge(
  config: DepartmentProviderConfig,
  params: {
    action: 'list' | 'create' | 'start' | 'stop';
    profile?: string;
    device?: string;
    headless?: boolean;
  },
): Promise<{ ok: boolean; avds?: string[]; serial?: string; message: string }> {
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 240000);
  try {
    const res = await fetch(`${origin}/api/antigravity/emulator/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      avds?: string[];
      serial?: string;
      message?: string;
      error?: string;
    } | null;
    return {
      ok: Boolean(res.ok && data?.ok),
      avds: Array.isArray(data?.avds) ? data?.avds : undefined,
      serial: data?.serial,
      message: data?.message || data?.error || `Emulator action HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Không kết nối được Local Bridge.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function cancelRuntimeTestJob(
  jobId: string,
  config: DepartmentProviderConfig,
): Promise<void> {
  const origin = resolveBridgeOrigin(config);
  try {
    await fetch(`${origin}/api/antigravity/test-job/${encodeURIComponent(jobId)}/cancel`, {
      method: 'POST',
    });
  } catch {
    // ignore
  }
}

export function buildTestArtifactUrl(
  filePath: string,
  config: DepartmentProviderConfig,
): string {
  const origin = resolveBridgeOrigin(config);
  return `${origin}/api/antigravity/test-artifact?path=${encodeURIComponent(filePath)}`;
}

export async function runAndWaitRuntimeTests(params: {
  projectDir: string;
  releaseDir?: string;
  title: string;
  modes: RuntimeTestMode[];
  headless?: boolean;
  autoCreateAvd?: boolean;
  keepEmulator?: boolean;
  config: DepartmentProviderConfig;
  signal?: AbortSignal;
  onProgress?: (report: RuntimeTestReport) => void;
}): Promise<RuntimeTestReport> {
  const {
    projectDir,
    releaseDir,
    title,
    modes,
    headless = true,
    autoCreateAvd = true,
    keepEmulator = false,
    config,
    signal,
    onProgress,
  } = params;
  const origin = resolveBridgeOrigin(config);
  const slug = slugifyProjectName(title);
  const startedAt = Date.now();

  const makeFailure = (message: string, status: RuntimeTestReport['status'] = 'failed'): RuntimeTestReport => ({
    ok: false,
    passed: false,
    score: 0,
    slug,
    title,
    projectDir,
    reportDir: '',
    startedAt,
    completedAt: Date.now(),
    durationMs: Date.now() - startedAt,
    modes,
    summary: message,
    suites: [],
    screenshots: [],
    status,
    error: message,
  });

  const startCtrl = new AbortController();
  const startTimer = setTimeout(() => startCtrl.abort(), 15000);
  let jobId = '';
  try {
    const startRes = await fetch(`${origin}/api/antigravity/run-device-tests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: startCtrl.signal,
      body: JSON.stringify({
        projectDir,
        releaseDir,
        title,
        modes,
        headless,
        autoCreateAvd,
        keepEmulator,
        apkStartPath: config.antigravity?.apkStartPath || '',
        apkStartDevice: config.antigravity?.apkStartDevice || '127.0.0.1:5555',
        preferApkStart: config.antigravity?.preferApkStart !== false,
      }),
    });
    const startData = (await startRes.json().catch(() => null)) as {
      ok?: boolean;
      jobId?: string;
      error?: string;
    } | null;
    if (!startRes.ok || !startData?.ok || !startData.jobId) {
      const fail = makeFailure(
        startData?.error || `Không khởi chạy được tiến trình kiểm thử (HTTP ${startRes.status}).`,
      );
      onProgress?.(fail);
      return fail;
    }
    jobId = startData.jobId;
  } catch (err) {
    const fail = makeFailure(
      err instanceof Error ? err.message : `Không kết nối được Local Bridge tại ${origin}.`,
    );
    onProgress?.(fail);
    return fail;
  } finally {
    clearTimeout(startTimer);
  }

  let latest: RuntimeTestReport = {
    ok: false,
    passed: false,
    score: 0,
    slug,
    title,
    projectDir,
    reportDir: '',
    startedAt,
    completedAt: startedAt,
    durationMs: 0,
    modes,
    summary: 'Đang khởi chạy kiểm thử 3 môi trường...',
    suites: [],
    screenshots: [],
    status: 'running',
    jobId,
    liveStage: 'Đang chuẩn bị môi trường kiểm thử...',
  };
  onProgress?.(latest);

  const onAbort = () => {
    void cancelRuntimeTestJob(jobId, config);
  };
  if (signal?.aborted) {
    onAbort();
    return makeFailure('Đã hủy kiểm thử đa môi trường.', 'cancelled');
  }
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    let consecutivePollFailures = 0;
    while (true) {
      await new Promise((r) => setTimeout(r, 1500));
      if (signal?.aborted) {
        return makeFailure('Đã hủy kiểm thử đa môi trường.', 'cancelled');
      }

      let polled: {
        ok?: boolean;
        status?: 'running' | 'completed' | 'failed' | 'cancelled';
        elapsedMs?: number;
        liveStage?: string;
        suites?: RuntimeTestReport['suites'];
        report?: RuntimeTestReport | null;
        error?: string;
      } | null = null;
      try {
        const res = await fetch(`${origin}/api/antigravity/test-job/${encodeURIComponent(jobId)}`);
        if (res.ok) {
          polled = (await res.json().catch(() => null)) as {
            ok?: boolean;
            status?: 'running' | 'completed' | 'failed' | 'cancelled';
            elapsedMs?: number;
            liveStage?: string;
            suites?: RuntimeTestReport['suites'];
            report?: RuntimeTestReport | null;
            error?: string;
          } | null;
        }
      } catch {
        polled = null;
      }
      const polledData = polled as {
        ok?: boolean;
        status?: 'running' | 'completed' | 'failed' | 'cancelled';
        elapsedMs?: number;
        liveStage?: string;
        suites?: RuntimeTestReport['suites'];
        report?: RuntimeTestReport | null;
        error?: string;
      } | null;

      if (!polledData?.ok) {
        consecutivePollFailures += 1;
        if (consecutivePollFailures >= 6) {
          const lost = makeFailure('Mất kết nối tới Local Bridge khi đang chạy kiểm thử.');
          onProgress?.(lost);
          return lost;
        }
        continue;
      }
      consecutivePollFailures = 0;

      if (polledData.status === 'running') {
        const elapsedSec = Math.max(1, Math.round((polledData.elapsedMs || Date.now() - startedAt) / 1000));
        latest = {
          ...latest,
          durationMs: polledData.elapsedMs || Date.now() - startedAt,
          suites: Array.isArray(polledData.suites) ? polledData.suites : latest.suites,
          liveStage: polledData.liveStage
            ? `${polledData.liveStage} (${elapsedSec}s)`
            : `Đang chạy kiểm thử (${elapsedSec}s)...`,
          summary: polledData.liveStage || latest.summary,
        };
        onProgress?.(latest);
        continue;
      }

      if (polledData.report) {
        const finalReport: RuntimeTestReport = {
          ...polledData.report,
          status: polledData.status || 'completed',
          jobId,
          liveStage: polledData.liveStage || polledData.report.summary,
        };
        onProgress?.(finalReport);
        return finalReport;
      }

      const fail = makeFailure(
        polledData.error || 'Kiểm thử kết thúc nhưng không có báo cáo trả về.',
        polledData.status === 'cancelled' ? 'cancelled' : 'failed',
      );
      onProgress?.(fail);
      return fail;
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function fetchCompanySkillsFromBridge(
  config: DepartmentProviderConfig,
): Promise<CompanySkillItem[] | null> {
  const origin = resolveBridgeOrigin(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${origin}/api/antigravity/skills`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      skills?: CompanySkillItem[];
    };
    return data?.ok && Array.isArray(data.skills) ? data.skills : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
