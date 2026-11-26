import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AGENTS_BY_ID,
  createDefaultProviderConfig,
} from '../../agents/departmentConfig';
import {
  resolveAgentModel,
  sortGeminiModels,
  testAgentApiModel,
  testGeminiConnection,
} from '../llmProvider';

const MOCK_GEMINI_KEY = ['AIza', 'TestMockKey00000000000000000'].join('');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('llmProvider', () => {
  it('sorts and deduplicates Gemini models by family priority', () => {
    const sorted = sortGeminiModels([
      'models/gemini-1.5-flash',
      'gemini-2.0-flash',
      'models/gemini-2.5-flash-lite',
      'gemini-2.5-flash',
      'models/gemini-2.5-pro',
      'gemini-2.5-pro',
      'gemini-2.5-flash-preview-05-20',
    ]);

    expect(sorted).toEqual([
      'gemini-2.5-pro',
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.5-flash-preview-05-20',
      'gemini-2.0-flash',
      'gemini-1.5-flash',
    ]);
  });

  it('resolves per-agent override models with provider defaults as fallback', () => {
    const config = createDefaultProviderConfig();
    config.activeProvider = 'gemini';
    config.gemini.defaultModel = 'gemini-2.5-flash';
    config.gemini.agentModels = {
      CoderAgent: 'gemini-2.5-pro',
    };
    config.ollama.defaultModel = 'qwen2.5:7b';
    config.ollama.agentModels = {
      QaAgent: 'deepseek-r1:8b',
    };

    expect(resolveAgentModel(config, 'CoderAgent', 'gemini')).toBe('gemini-2.5-pro');
    expect(resolveAgentModel(config, 'IdeaAgent', 'gemini')).toBe('gemini-2.5-flash');
    expect(resolveAgentModel(config, 'QaAgent', 'ollama')).toBe('deepseek-r1:8b');
    expect(resolveAgentModel(config, 'IdeaAgent', 'ollama')).toBe('qwen2.5:7b');
    expect(resolveAgentModel(config, 'IdeaAgent', 'simulation')).toBe('sim-engine-v4');
  });

  it('testGeminiConnection requests pageSize=100 and filters non-generateContent models', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        models: [
          {
            name: 'models/gemini-2.5-pro',
            supportedGenerationMethods: ['generateContent', 'countTokens'],
          },
          {
            name: 'models/gemini-2.5-flash',
            supportedGenerationMethods: ['generateContent'],
          },
          {
            name: 'models/gemini-embedding-001',
            supportedGenerationMethods: ['embedContent'],
          },
          {
            name: 'models/aqa',
            supportedGenerationMethods: ['generateAnswer'],
          },
          {
            name: 'models/gemini-live-no-generate',
            supportedGenerationMethods: ['bidiGenerateContent'],
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const cfg = createDefaultProviderConfig();
    cfg.gemini.apiKey = MOCK_GEMINI_KEY;

    const res = await testGeminiConnection(cfg.gemini);
    expect(res.ok).toBe(true);
    expect(res.models).toEqual(['gemini-2.5-pro', 'gemini-2.5-flash']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('pageSize=100');
  });

  it('testAgentApiModel tests simulation and validates missing Gemini key safely', async () => {
    const cfg = createDefaultProviderConfig();
    cfg.gemini.apiKey = '';

    const simRes = await testAgentApiModel({
      agent: AGENTS_BY_ID.IdeaAgent,
      provider: 'simulation',
      config: cfg,
    });
    expect(simRes.ok).toBe(true);
    expect(simRes.modelUsed).toBe('sim-engine-v4');

    const missingKeyRes = await testAgentApiModel({
      agent: AGENTS_BY_ID.CoderAgent,
      provider: 'gemini',
      config: cfg,
    });
    expect(missingKeyRes.ok).toBe(false);
    expect(missingKeyRes.modelUsed).toBe('gemini-2.5-flash');
    expect(missingKeyRes.message).toContain('API Key');
  });

  it('testAgentApiModel uses visible non-thought text from Gemini thinking models', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                { text: 'Internal chain-of-thought should be skipped.', thought: true },
                { text: 'Kỹ Sư Lõi Hệ Thống đã sẵn sàng tiếp nhận nhiệm vụ.' },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const cfg = createDefaultProviderConfig();
    cfg.gemini.apiKey = MOCK_GEMINI_KEY;
    cfg.gemini.agentModels = {
      CoderAgent: 'gemini-2.5-pro',
    };

    const res = await testAgentApiModel({
      agent: AGENTS_BY_ID.CoderAgent,
      provider: 'gemini',
      config: cfg,
    });

    expect(res.ok).toBe(true);
    expect(res.modelUsed).toBe('gemini-2.5-pro');
    expect(res.preview).toBe('Kỹ Sư Lõi Hệ Thống đã sẵn sàng tiếp nhận nhiệm vụ.');
    expect(res.preview).not.toContain('chain-of-thought');
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      '/models/gemini-2.5-pro:generateContent',
    );
  });
});
