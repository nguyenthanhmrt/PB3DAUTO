import { describe, expect, it } from 'vitest';
import {
  classifyAgyQuotaError,
  createAgyQuotaTracker,
  parseAgyModelsOutput,
} from '../../../scripts/agy-quota-manager.js';

const SAMPLE_AGY_MODELS_OUTPUT = `Fetching available models...
gemini-4-neon-high\tGemini 4 Neon (High)
gemini-4-carbon-medium\tGemini 4 Carbon (Medium)
gemini-4-argon-medium\tGemini 4 Argon (Medium)
gemini-3.8-flash-high\tGemini 3.8 Flash (High)
gemini-3.8-flash-low\tGemini 3.8 Flash (Low)
claude-sonnet-5-5-medium\tClaude Sonnet 5.5 (Medium)
claude-opus-5-5-high\tClaude Opus 5.5 (High)
gpt-oss-120b-medium\tGPT-OSS 120B (Medium)
gemini-pro-orchestrator\tOrchestrator (Carbon)
`;

describe('agy-quota-manager', () => {
  it('parses real agy.exe models output into families and tiers', () => {
    const models = parseAgyModelsOutput(SAMPLE_AGY_MODELS_OUTPUT);
    expect(models.length).toBe(9);
    expect(models[0]).toEqual({
      id: 'gemini-4-neon-high',
      label: 'Gemini 4 Neon (High)',
      family: 'gemini-neon',
      tier: 'premium',
    });
    expect(models.find((m) => m.id === 'claude-opus-5-5-high')).toMatchObject({
      family: 'claude-opus',
      tier: 'premium',
    });
    expect(models.find((m) => m.id === 'gemini-3.8-flash-low')).toMatchObject({
      family: 'gemini-flash',
      tier: 'fast',
    });
    expect(models.find((m) => m.id === 'gpt-oss-120b-medium')).toMatchObject({
      family: 'gpt-oss',
      tier: 'balanced',
    });
  });

  it('classifies quota/rate-limit/capacity errors while ignoring normal compile or test errors', () => {
    const tsError = `src/App.tsx(12,5): error TS2304: Cannot find name 'FooBar'.\nBuild failed.`;
    expect(classifyAgyQuotaError(tsError, 1).isQuotaError).toBe(false);
    expect(classifyAgyQuotaError('429 OK', 0).isQuotaError).toBe(false);

    const quota429 = classifyAgyQuotaError(
      'Error 429: RESOURCE_EXHAUSTED — model quota exceeded, retry in 5m',
      1,
    );
    expect(quota429.isQuotaError).toBe(true);
    expect(quota429.kind).toBe('quota_exhausted');
    expect(quota429.suggestedCooldownSec).toBe(300);

    const overloaded = classifyAgyQuotaError(
      'Model is currently unavailable due to high capacity, wait 90s',
      1,
    );
    expect(overloaded.isQuotaError).toBe(true);
    expect(overloaded.kind).toBe('capacity');
    expect(overloaded.suggestedCooldownSec).toBe(90);

    const viLimit = classifyAgyQuotaError('Tài khoản đã hết hạn mức sử dụng hôm nay', 1);
    expect(viLimit.isQuotaError).toBe(true);
    expect(viLimit.suggestedCooldownSec).toBe(900);
  });

  it('automatically skips cooled-down models, transitions warning levels ok -> low -> exhausted, and recovers after reset or expiry', () => {
    const tracker = createAgyQuotaTracker();
    tracker.setDiscoveredModels(parseAgyModelsOutput(SAMPLE_AGY_MODELS_OUTPUT));
    const configuredFallbacks = ['gemini-3.8-flash-high', 'gemini-4-carbon-medium'];

    const t0 = 1_700_000_000_000;
    const chain = tracker.buildCandidateChain('gemini-3.8-flash-high', configuredFallbacks);
    expect(chain[0]).toBe('gemini-3.8-flash-high');
    expect(chain[1]).toBe('gemini-4-carbon-medium');

    // Hit 1 of 2 pool models -> warningLevel becomes 'low'
    tracker.markModelQuotaHit('gemini-3.8-flash-high', 'HTTP 429 RESOURCE_EXHAUSTED', 900, t0);
    const next = tracker.pickNextAvailableModel(chain, new Set(['gemini-3.8-flash-high']), t0);
    expect(next).toBe('gemini-4-carbon-medium');
    tracker.recordModelSwitch('gemini-3.8-flash-high', next, 'HTTP 429 RESOURCE_EXHAUSTED', t0);

    const lowOverview = tracker.getOverview({
      configuredFallbacks,
      warnThreshold: 1,
      now: t0,
    });
    expect(lowOverview.warningLevel).toBe('low');
    expect(lowOverview.poolAvailableCount).toBe(1);
    expect(lowOverview.poolTotalCount).toBe(2);
    expect(lowOverview.activeModel).toBe('gemini-4-carbon-medium');

    // Hit remaining pool model -> warningLevel becomes 'exhausted'
    tracker.markModelQuotaHit('gemini-4-carbon-medium', 'quota exhausted', 1200, t0 + 1000);
    const exhaustedOverview = tracker.getOverview({
      configuredFallbacks,
      warnThreshold: 1,
      now: t0 + 1000,
    });
    expect(exhaustedOverview.warningLevel).toBe('exhausted');
    expect(exhaustedOverview.poolAvailableCount).toBe(0);
    expect(exhaustedOverview.earliestResetAt).toBe(t0 + 900 * 1000);

    // After first cooldown expires, pool recovers back to available (1/2, plus exhaustedCount=1 so 'low' then after second expires -> 'ok')
    const afterBothOverview = tracker.getOverview({
      configuredFallbacks,
      warnThreshold: 1,
      now: t0 + 1300 * 1000,
    });
    expect(afterBothOverview.warningLevel).toBe('ok');
    expect(afterBothOverview.exhaustedCount).toBe(0);
    expect(afterBothOverview.poolAvailableCount).toBe(2);

    // Explicit reset clears hit model immediately
    tracker.markModelQuotaHit('gemini-3.8-flash-high', 'limit', 900, t0 + 1400 * 1000);
    tracker.resetQuota('gemini-3.8-flash-high', t0 + 1401 * 1000);
    expect(tracker.isModelAvailable('gemini-3.8-flash-high', t0 + 1401 * 1000)).toBe(true);
  });
});
