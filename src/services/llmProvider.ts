import {
  formatSkillsPromptBlock,
  selectRelevantSkillsForTask,
} from '../agents/companySkills';
import {
  AGENTS_BY_ID,
  generateSimulationOutput,
} from '../agents/departmentConfig';
import {
  AGENT_PIPELINE_ORDER,
  AgentApiTestResult,
  AgentConfig,
  AgentId,
  AgentStepResult,
  DepartmentProviderConfig,
  GeminiProviderConfig,
  GitHubReleaseConfig,
  LlmProviderKind,
  PipelineTask,
} from '../types/agent';

export interface ExecuteAgentStepParams {
  agent: AgentConfig;
  task: PipelineTask;
  previousResults: Partial<Record<AgentId, AgentStepResult>>;
  config: DepartmentProviderConfig;
  signal: AbortSignal;
}

export interface ExecuteAgentStepOutput {
  content: string;
  summary: string;
  providerUsed: LlmProviderKind;
  modelUsed: string;
  usedFallback: boolean;
  qualityScore?: number;
  error?: string;
}

export function cancellableDelay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };

    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function linkTimeoutSignal(
  parentSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => controller.abort();
  if (parentSignal?.aborted) {
    controller.abort();
  } else if (parentSignal) {
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(3000, timeoutMs));

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener('abort', onParentAbort);
      }
    },
  };
}

function resolveGeminiApiKey(gemini: GeminiProviderConfig): string {
  return (
    gemini.apiKey.trim() ||
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY
      ? String(import.meta.env.VITE_GEMINI_API_KEY).trim()
      : '')
  );
}

function normalizeGeminiBaseUrl(baseUrl: string): string {
  return (
    baseUrl.trim() || 'https://generativelanguage.googleapis.com/v1beta'
  ).replace(/\/+$/, '');
}

function normalizeOllamaBaseUrl(baseUrl: string): string {
  return (baseUrl.trim() || 'http://localhost:11434').replace(/\/+$/, '');
}

function sanitizeProviderError(message: string, apiKey?: string): string {
  if (!apiKey) return message;
  return message.split(apiKey).join('[REDACTED_KEY]');
}

export function resolveAgentModel(
  config: DepartmentProviderConfig,
  agentId: AgentId,
  provider?: LlmProviderKind,
): string {
  const target = provider ?? config.activeProvider;
  if (target === 'gemini') {
    return (
      config.gemini.agentModels[agentId]?.trim() ||
      config.gemini.defaultModel.trim() ||
      'gemini-2.5-flash'
    );
  }
  if (target === 'ollama') {
    return (
      config.ollama.agentModels[agentId]?.trim() ||
      config.ollama.defaultModel.trim() ||
      'qwen2.5:7b'
    );
  }
  return 'sim-engine-v4';
}

const GEMINI_PRIORITY_MODELS: Record<string, number> = {
  'gemini-2.5-pro': 0,
  'gemini-2.5-flash': 1,
  'gemini-2.5-flash-lite': 2,
  'gemini-2.0-flash': 4,
  'gemini-2.0-flash-lite': 5,
};

function getGeminiModelRank(name: string): number {
  const lower = name.toLowerCase();
  if (lower in GEMINI_PRIORITY_MODELS) {
    return GEMINI_PRIORITY_MODELS[lower];
  }
  if (lower.startsWith('gemini-2.5')) return 3;
  if (lower.startsWith('gemini-2.0')) return 6;
  if (lower.startsWith('gemini-1.5')) return 7;
  return 8;
}

export function sortGeminiModels(models: string[]): string[] {
  const unique = Array.from(
    new Set(
      models
        .map((m) => m.replace(/^models\//, '').trim())
        .filter(Boolean),
    ),
  );
  return unique.sort((a, b) => {
    const rankDiff = getGeminiModelRank(a) - getGeminiModelRank(b);
    if (rankDiff !== 0) return rankDiff;
    return a.localeCompare(b);
  });
}

function extractGeminiCandidateText(
  parts?: Array<{ text?: string; thought?: boolean }>,
): string {
  if (!parts || parts.length === 0) return '';
  const visible = parts
    .filter((p) => !p.thought)
    .map((p) => p.text || '')
    .join('')
    .trim();
  if (visible) return visible;
  return parts
    .map((p) => p.text || '')
    .join('')
    .trim();
}

function buildAgentUserPrompt(
  agent: AgentConfig,
  task: PipelineTask,
  previousResults: Partial<Record<AgentId, AgentStepResult>>,
  config?: DepartmentProviderConfig,
): string {
  const platformText =
    task.targetPlatform === 'android'
      ? 'Android (.apk)'
      : task.targetPlatform === 'windows'
        ? 'Windows (.exe)'
        : task.targetPlatform === 'web'
          ? 'Web (SPA / Static Bundle)'
          : 'Đa nền tảng (Windows, Android và Web)';

  const contextSections: string[] = [];
  for (const prevId of AGENT_PIPELINE_ORDER) {
    if (prevId === agent.id) break;
    const prev = previousResults[prevId];
    if (!prev) continue;
    const excerpt =
      prev.content.length > 1400
        ? `${prev.content.slice(0, 1400)}\n...(lược bớt)...`
        : prev.content;
    contextSections.push(
      `--- Đầu ra Bước ${prev.stepNumber} (${prev.agentNameVi}) ---\nTóm tắt: ${prev.summary}\n${excerpt}`,
    );
  }

  const matchedSkills = selectRelevantSkillsForTask({
    agentId: agent.id,
    task,
    skillsConfig: config?.skills,
    limit: 5,
  });
  const skillsSection = formatSkillsPromptBlock(matchedSkills, agent.id);

  const revisionSection =
    task.latestRevisionPrompt &&
    (agent.id === 'AntigravityAgent' ||
      agent.id === 'QaAgent' ||
      agent.id === 'ReviewAgent')
      ? `\nYÊU CẦU CHỈNH SỬA TỪ BƯỚC 8 TỔNG DUYỆT (Lần #${task.revisionCount || 1}):\n${task.latestRevisionPrompt}`
      : '';

  const qaErrorsSection =
    task.qaVerification &&
    !task.qaVerification.passed &&
    task.qaVerification.errorDetails.length > 0 &&
    (agent.id === 'AntigravityAgent' || agent.id === 'ReviewAgent')
      ? `\nDANH SÁCH LỖI QA TỪ BƯỚC 7 (${task.qaVerification.errorDetails.length} lỗi):\n${task.qaVerification.errorDetails
          .map(
            (e, idx) =>
              `${idx + 1}. [${e.code}] ${e.title} (${e.file || 'workspace'}): ${e.message} -> Gợi ý: ${e.suggestedFix}`,
          )
          .join('\n')}`
      : '';

  return [
    `NHIỆM VỤ: ${task.title}`,
    `NỀN TẢNG MỤC TIÊU: ${platformText}`,
    `YÊU CẦU GỐC:\n${task.prompt}`,
    skillsSection ? `\n${skillsSection}` : '',
    revisionSection,
    qaErrorsSection,
    contextSections.length > 0
      ? `\nNGỮ CẢNH TỪ CÁC BƯỚC TRƯỚC:\n${contextSections.join('\n\n')}`
      : '',
    `\nHƯỚNG DẪN ĐẦU RA:\n- Trình bày bằng tiếng Việt rõ ràng, súc tích, có cấu trúc Markdown.\n- Kết thúc bằng một dòng duy nhất bắt đầu với "Tóm tắt báo cáo: " (tối đa 2 câu ngắn gọn để bộ đọc giọng nói báo cáo).${
      agent.id === 'QaAgent'
        ? '\n- Bắt buộc ghi rõ dòng "Điểm chất lượng: XX/100" trong nội dung.'
        : ''
    }`,
  ]
    .filter(Boolean)
    .join('\n');
}

function extractSummaryAndScore(
  agent: AgentConfig,
  rawContent: string,
): { content: string; summary: string; qualityScore?: number } {
  const content = rawContent.trim();

  let qualityScore: number | undefined;
  if (agent.id === 'QaAgent') {
    const scoreMatch = content.match(
      /(?:điểm\s*chất\s*lượng|quality\s*score|điểm\s*qa)[^\d]{0,16}(\d{1,3})\s*(?:\/\s*100|điểm)?/i,
    );
    if (scoreMatch) {
      const parsed = Number.parseInt(scoreMatch[1], 10);
      if (!Number.isNaN(parsed)) {
        qualityScore = Math.min(100, Math.max(0, parsed));
      }
    }
    if (qualityScore === undefined) {
      qualityScore = 90;
    }
  }

  const summaryMatch = content.match(/Tóm tắt(?: báo cáo)?:\s*(.+)/i);
  let summary = summaryMatch ? summaryMatch[1].trim() : '';

  if (!summary) {
    const plainLines = content
      .replace(/```[\s\S]*?```/g, '')
      .split('\n')
      .map((l) => l.replace(/^#+\s*|[-*]\s+|\*\*/g, '').trim())
      .filter((l) => l.length > 18);
    summary =
      plainLines.slice(0, 2).join(' ') ||
      `${agent.nameVi} đã hoàn thành bước xử lý số ${agent.stepNumber}.`;
  }

  if (summary.length > 260) {
    summary = `${summary.slice(0, 257).trim()}...`;
  }

  return { content, summary, qualityScore };
}

async function callGemini(
  agent: AgentConfig,
  userPrompt: string,
  config: DepartmentProviderConfig,
  parentSignal: AbortSignal,
): Promise<{ text: string; modelUsed: string }> {
  const apiKey = resolveGeminiApiKey(config.gemini);

  if (!apiKey) {
    throw new Error('Chưa cấu hình Gemini API Key (trong Cài đặt hoặc VITE_GEMINI_API_KEY).');
  }

  const model = resolveAgentModel(config, agent.id, 'gemini');
  const baseUrl = normalizeGeminiBaseUrl(config.gemini.baseUrl);

  const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const linked = linkTimeoutSignal(parentSignal, config.gemini.timeoutMs);

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: linked.signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: agent.systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: config.gemini.temperature,
        },
      }),
    });

    if (!resp.ok) {
      const errJson = await resp.json().catch(() => null);
      const errMsg = sanitizeProviderError(
        errJson?.error?.message || `Gemini API trả về HTTP ${resp.status}`,
        apiKey,
      );
      throw new Error(errMsg);
    }

    const data = (await resp.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    };

    const text = extractGeminiCandidateText(data.candidates?.[0]?.content?.parts);

    if (!text) {
      throw new Error('Gemini API trả về phản hồi rỗng.');
    }

    return { text, modelUsed: model };
  } catch (err) {
    if (linked.didTimeout() && !parentSignal.aborted) {
      throw new Error(`Gemini API quá thời gian chờ (${config.gemini.timeoutMs}ms).`);
    }
    throw err;
  } finally {
    linked.cleanup();
  }
}

async function callOllama(
  agent: AgentConfig,
  userPrompt: string,
  config: DepartmentProviderConfig,
  parentSignal: AbortSignal,
): Promise<{ text: string; modelUsed: string }> {
  const baseUrl = normalizeOllamaBaseUrl(config.ollama.baseUrl);
  const model = resolveAgentModel(config, agent.id, 'ollama');

  const linked = linkTimeoutSignal(parentSignal, config.ollama.timeoutMs);

  try {
    const resp = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: linked.signal,
      body: JSON.stringify({
        model,
        stream: false,
        keep_alive: config.ollama.keepAlive || '10m',
        options: {
          num_ctx: config.ollama.numCtx || 8192,
          temperature: config.ollama.temperature,
        },
        messages: [
          { role: 'system', content: agent.systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(errText || `Ollama trả về HTTP ${resp.status}`);
    }

    const data = (await resp.json()) as {
      message?: { content?: string };
      response?: string;
    };
    const text = (data.message?.content || data.response || '').trim();
    if (!text) {
      throw new Error(`Ollama model "${model}" trả về nội dung rỗng.`);
    }

    return { text, modelUsed: model };
  } catch (err) {
    if (linked.didTimeout() && !parentSignal.aborted) {
      throw new Error(`Ollama quá thời gian chờ (${config.ollama.timeoutMs}ms).`);
    }
    if (err instanceof TypeError) {
      throw new Error(
        `Không thể kết nối Ollama tại ${baseUrl}. Hãy kiểm tra Ollama đang chạy và thiết lập OLLAMA_ORIGINS="*" để cho phép CORS trình duyệt.`,
      );
    }
    throw err;
  } finally {
    linked.cleanup();
  }
}

export async function executeAgentStep(
  params: ExecuteAgentStepParams,
): Promise<ExecuteAgentStepOutput> {
  const { agent, task, previousResults, config, signal } = params;

  if (config.activeProvider === 'simulation') {
    await cancellableDelay(agent.simDurationMs, signal);
    const sim = generateSimulationOutput(agent.id, task, previousResults);
    return {
      ...sim,
      providerUsed: 'simulation',
      modelUsed: 'sim-engine-v4',
      usedFallback: false,
    };
  }

  const userPrompt = buildAgentUserPrompt(agent, task, previousResults, config);

  try {
    if (config.activeProvider === 'gemini') {
      const res = await callGemini(agent, userPrompt, config, signal);
      const parsed = extractSummaryAndScore(agent, res.text);
      return {
        ...parsed,
        providerUsed: 'gemini',
        modelUsed: res.modelUsed,
        usedFallback: false,
      };
    }

    const res = await callOllama(agent, userPrompt, config, signal);
    const parsed = extractSummaryAndScore(agent, res.text);
    return {
      ...parsed,
      providerUsed: 'ollama',
      modelUsed: res.modelUsed,
      usedFallback: false,
    };
  } catch (err) {
    if (signal.aborted) {
      throw err;
    }

    const message = err instanceof Error ? err.message : String(err);
    if (!config.fallbackToSimulation) {
      throw new Error(message);
    }

    // Dự phòng an toàn sang Simulation khi LLM thật gặp lỗi / mất kết nối.
    await cancellableDelay(Math.min(900, agent.simDurationMs), signal);
    const sim = generateSimulationOutput(agent.id, task, previousResults);
    return {
      ...sim,
      providerUsed: 'simulation',
      modelUsed: 'sim-fallback-v4',
      usedFallback: true,
      error: message,
    };
  }
}

export async function testOllamaConnection(
  baseUrl: string,
  timeoutMs = 6000,
): Promise<{
  ok: boolean;
  models: string[];
  message: string;
  isCorsLikely: boolean;
}> {
  const normalized = (baseUrl.trim() || 'http://localhost:11434').replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(`${normalized}/api/tags`, { signal: controller.signal });
    if (!resp.ok) {
      return {
        ok: false,
        models: [],
        message: `Ollama trả về HTTP ${resp.status}`,
        isCorsLikely: false,
      };
    }
    const data = (await resp.json()) as {
      models?: Array<{ name?: string; model?: string }>;
    };
    const models = (data.models || [])
      .map((m) => m.name || m.model || '')
      .filter(Boolean);

    return {
      ok: true,
      models,
      message:
        models.length > 0
          ? `Kết nối thành công! Tìm thấy ${models.length} mô hình từ Ollama.`
          : 'Kết nối thành công tới Ollama nhưng chưa có mô hình nào được tải (chạy `ollama pull qwen2.5:7b`).',
      isCorsLikely: false,
    };
  } catch (err) {
    const isCorsLikely = err instanceof TypeError;
    return {
      ok: false,
      models: [],
      message: isCorsLikely
        ? `Trình duyệt bị chặn hoặc không tới được ${normalized}. Kiểm tra Ollama đang chạy và đặt OLLAMA_ORIGINS="*"`
        : err instanceof Error
          ? err.message
          : 'Lỗi kết nối Ollama',
      isCorsLikely,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function testGeminiConnection(
  gemini: GeminiProviderConfig,
): Promise<{ ok: boolean; models: string[]; message: string }> {
  const apiKey = resolveGeminiApiKey(gemini);
  if (!apiKey) {
    return {
      ok: false,
      models: [],
      message: 'Vui lòng nhập Gemini API Key trước khi kiểm tra.',
    };
  }

  const baseUrl = normalizeGeminiBaseUrl(gemini.baseUrl);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const resp = await fetch(
      `${baseUrl}/models?key=${encodeURIComponent(apiKey)}&pageSize=100`,
      { signal: controller.signal },
    );
    if (!resp.ok) {
      const errJson = await resp.json().catch(() => null);
      return {
        ok: false,
        models: [],
        message: sanitizeProviderError(
          errJson?.error?.message || `HTTP ${resp.status}`,
          apiKey,
        ),
      };
    }
    const data = (await resp.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const filtered = (data.models || [])
      .filter((m) => {
        const cleanName = (m.name || '').replace(/^models\//, '').trim();
        if (!cleanName.toLowerCase().includes('gemini')) return false;
        if (/(embedding|aqa|imagen)/i.test(cleanName)) return false;
        if (Array.isArray(m.supportedGenerationMethods)) {
          return m.supportedGenerationMethods.includes('generateContent');
        }
        return true;
      })
      .map((m) => (m.name || '').replace(/^models\//, '').trim());

    const models = sortGeminiModels(filtered);
    return {
      ok: true,
      models,
      message:
        models.length > 0
          ? `Gemini API hợp lệ (${models.length} model khả dụng).`
          : 'Gemini API hợp lệ nhưng không tìm thấy model generateContent nào.',
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Lỗi kết nối Gemini API';
    return {
      ok: false,
      models: [],
      message: sanitizeProviderError(rawMsg, apiKey),
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface TestAgentApiParams {
  agent: AgentConfig;
  provider: LlmProviderKind;
  config: DepartmentProviderConfig;
  overrideModel?: string;
  signal?: AbortSignal;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function truncatePreview(text: string, maxLen = 120): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 3).trim()}...`;
}

export async function testAgentApiModel(
  params: TestAgentApiParams,
): Promise<AgentApiTestResult> {
  const { agent, provider, config, overrideModel, signal } = params;
  const startedAt = nowMs();

  if (provider === 'simulation') {
    const dummyController = new AbortController();
    const waitSignal = signal ?? dummyController.signal;
    try {
      await cancellableDelay(140, waitSignal);
      const latencyMs = Math.max(1, Math.round(nowMs() - startedAt));
      const preview = `[${agent.nameVi}] Sẵn sàng xử lý bước ${agent.stepNumber} trong pipeline ${AGENT_PIPELINE_ORDER.length} bước.`;
      return {
        ok: true,
        provider: 'simulation',
        agentId: agent.id,
        modelUsed: 'sim-engine-v4',
        latencyMs,
        message: `Mô phỏng OK (${latencyMs}ms).`,
        preview,
        testedAt: Date.now(),
      };
    } catch {
      return {
        ok: false,
        provider: 'simulation',
        agentId: agent.id,
        modelUsed: 'sim-engine-v4',
        latencyMs: Math.max(1, Math.round(nowMs() - startedAt)),
        message: 'Đã hủy kiểm tra mô phỏng.',
        testedAt: Date.now(),
      };
    }
  }

  if (provider === 'gemini') {
    const model =
      overrideModel?.trim() || resolveAgentModel(config, agent.id, 'gemini');
    const apiKey = resolveGeminiApiKey(config.gemini);

    if (!apiKey) {
      return {
        ok: false,
        provider: 'gemini',
        agentId: agent.id,
        modelUsed: model,
        latencyMs: 0,
        message:
          'Vui lòng nhập Gemini API Key (hoặc cấu hình VITE_GEMINI_API_KEY) trước khi test Agent.',
        testedAt: Date.now(),
      };
    }

    const baseUrl = normalizeGeminiBaseUrl(config.gemini.baseUrl);
    const timeoutMs = Math.min(config.gemini.timeoutMs || 20000, 20000);
    const linked = linkTimeoutSignal(signal, timeoutMs);

    try {
      const resp = await fetch(
        `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: linked.signal,
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: agent.systemPrompt }],
            },
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Kiểm tra kết nối API cho vai trò "${agent.nameVi}". Hãy trả lời đúng 1 câu ngắn bằng tiếng Việt xác nhận sẵn sàng nhận nhiệm vụ.`,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 512,
            },
          }),
        },
      );

      const latencyMs = Math.max(1, Math.round(nowMs() - startedAt));

      if (!resp.ok) {
        const errJson = await resp.json().catch(() => null);
        const rawErr =
          errJson?.error?.message || `Gemini API trả về HTTP ${resp.status}`;
        return {
          ok: false,
          provider: 'gemini',
          agentId: agent.id,
          modelUsed: model,
          latencyMs,
          message: sanitizeProviderError(rawErr, apiKey),
          testedAt: Date.now(),
        };
      }

      const data = (await resp.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        }>;
      };
      const text = extractGeminiCandidateText(
        data.candidates?.[0]?.content?.parts,
      );
      if (!text) {
        return {
          ok: false,
          provider: 'gemini',
          agentId: agent.id,
          modelUsed: model,
          latencyMs,
          message: `Model "${model}" trả về phản hồi rỗng.`,
          testedAt: Date.now(),
        };
      }

      return {
        ok: true,
        provider: 'gemini',
        agentId: agent.id,
        modelUsed: model,
        latencyMs,
        message: `OK · ${model} (${latencyMs}ms)`,
        preview: truncatePreview(text),
        testedAt: Date.now(),
      };
    } catch (err) {
      const latencyMs = Math.max(1, Math.round(nowMs() - startedAt));
      if (signal?.aborted) {
        return {
          ok: false,
          provider: 'gemini',
          agentId: agent.id,
          modelUsed: model,
          latencyMs,
          message: 'Đã hủy kiểm tra API.',
          testedAt: Date.now(),
        };
      }
      if (linked.didTimeout()) {
        return {
          ok: false,
          provider: 'gemini',
          agentId: agent.id,
          modelUsed: model,
          latencyMs,
          message: `Gemini API quá thời gian chờ (${timeoutMs}ms).`,
          testedAt: Date.now(),
        };
      }
      const rawMsg =
        err instanceof Error ? err.message : 'Lỗi kết nối Gemini API';
      return {
        ok: false,
        provider: 'gemini',
        agentId: agent.id,
        modelUsed: model,
        latencyMs,
        message: sanitizeProviderError(rawMsg, apiKey),
        testedAt: Date.now(),
      };
    } finally {
      linked.cleanup();
    }
  }

  // provider === 'ollama'
  const model =
    overrideModel?.trim() || resolveAgentModel(config, agent.id, 'ollama');
  const baseUrl = normalizeOllamaBaseUrl(config.ollama.baseUrl);
  const timeoutMs = Math.min(config.ollama.timeoutMs || 25000, 25000);
  const linked = linkTimeoutSignal(signal, timeoutMs);

  try {
    const resp = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: linked.signal,
      body: JSON.stringify({
        model,
        stream: false,
        keep_alive: config.ollama.keepAlive || '10m',
        options: {
          num_ctx: config.ollama.numCtx || 8192,
          num_predict: 64,
          temperature: 0.2,
        },
        messages: [
          { role: 'system', content: agent.systemPrompt },
          {
            role: 'user',
            content: `Kiểm tra kết nối cho "${agent.nameVi}". Trả lời ngắn gọn 1 câu bằng tiếng Việt xác nhận đã sẵn sàng.`,
          },
        ],
      }),
    });

    const latencyMs = Math.max(1, Math.round(nowMs() - startedAt));
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        ok: false,
        provider: 'ollama',
        agentId: agent.id,
        modelUsed: model,
        latencyMs,
        message: errText || `Ollama trả về HTTP ${resp.status}`,
        testedAt: Date.now(),
      };
    }

    const data = (await resp.json()) as {
      message?: { content?: string };
      response?: string;
    };
    const text = (data.message?.content || data.response || '').trim();
    if (!text) {
      return {
        ok: false,
        provider: 'ollama',
        agentId: agent.id,
        modelUsed: model,
        latencyMs,
        message: `Ollama model "${model}" trả về nội dung rỗng.`,
        testedAt: Date.now(),
      };
    }

    return {
      ok: true,
      provider: 'ollama',
      agentId: agent.id,
      modelUsed: model,
      latencyMs,
      message: `OK · ${model} (${latencyMs}ms)`,
      preview: truncatePreview(text),
      testedAt: Date.now(),
    };
  } catch (err) {
    const latencyMs = Math.max(1, Math.round(nowMs() - startedAt));
    if (signal?.aborted) {
      return {
        ok: false,
        provider: 'ollama',
        agentId: agent.id,
        modelUsed: model,
        latencyMs,
        message: 'Đã hủy kiểm tra Ollama.',
        testedAt: Date.now(),
      };
    }
    if (linked.didTimeout()) {
      return {
        ok: false,
        provider: 'ollama',
        agentId: agent.id,
        modelUsed: model,
        latencyMs,
        message: `Ollama quá thời gian chờ (${timeoutMs}ms).`,
        testedAt: Date.now(),
      };
    }
    const isCorsLikely = err instanceof TypeError;
    return {
      ok: false,
      provider: 'ollama',
      agentId: agent.id,
      modelUsed: model,
      latencyMs,
      isCorsLikely,
      message: isCorsLikely
        ? `Không thể kết nối Ollama tại ${baseUrl}. Hãy kiểm tra Ollama đang chạy và đặt OLLAMA_ORIGINS="*".`
        : err instanceof Error
          ? err.message
          : 'Lỗi kết nối Ollama',
      testedAt: Date.now(),
    };
  } finally {
    linked.cleanup();
  }
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function pushReportToGitHub(
  task: PipelineTask,
  markdownContent: string,
  github: GitHubReleaseConfig,
  signal: AbortSignal,
): Promise<{ pushed: boolean; message: string; url?: string }> {
  if (!github.enabled || !github.token.trim() || !github.owner.trim() || !github.repo.trim()) {
    return {
      pushed: false,
      message: 'Chưa bật hoặc thiếu cấu hình GitHub Token/Repo — sử dụng gói xuất cục bộ an toàn.',
    };
  }

  const owner = github.owner.trim();
  const repo = github.repo.trim();
  const branch = github.branch.trim() || 'main';
  const dir = (github.targetPath.trim() || 'reports').replace(/^\/+|\/+$/g, '');
  const slug =
    task.title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || task.id;
  const filePath = `${dir}/${slug}-${task.id.slice(-6)}.md`;
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath}`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${github.token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  try {
    let existingSha: string | undefined;
    const headRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
      headers,
      signal,
    });
    if (headRes.ok) {
      const headJson = (await headRes.json()) as { sha?: string };
      existingSha = headJson.sha;
    }

    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers,
      signal,
      body: JSON.stringify({
        message: `docs(${slug}): publish 7-agent engineering report`,
        content: encodeUtf8Base64(markdownContent),
        branch,
        ...(existingSha ? { sha: existingSha } : {}),
      }),
    });

    if (!putRes.ok) {
      const errJson = await putRes.json().catch(() => null);
      return {
        pushed: false,
        message: `GitHub API trả về HTTP ${putRes.status}: ${errJson?.message || 'Fallback sang xuất file cục bộ.'}`,
      };
    }

    const putJson = (await putRes.json()) as {
      content?: { html_url?: string };
    };
    return {
      pushed: true,
      message: `Đã đẩy báo cáo lên GitHub (${owner}/${repo}:${branch}/${filePath}).`,
      url: putJson.content?.html_url,
    };
  } catch (err) {
    if (signal.aborted) throw err;
    return {
      pushed: false,
      message: `Không thể đẩy lên GitHub (${err instanceof Error ? err.message : 'network error'}), giữ bản xuất cục bộ.`,
    };
  }
}

export function describeAgentPreview(agentId: AgentId, summary: string): string {
  const agent = AGENTS_BY_ID[agentId];
  return summary || `${agent.nameVi} đã xử lý xong.`;
}
