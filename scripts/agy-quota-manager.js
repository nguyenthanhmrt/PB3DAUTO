/**
 * Antigravity CLI (`agy.exe`) model discovery, quota error classification,
 * and automatic model failover tracking.
 */

export const DEFAULT_AGY_FALLBACK_ORDER = [
  'gemini-3.8-flash-high',
  'gemini-4-carbon-medium',
  'claude-sonnet-5-5-medium',
  'gemini-4-argon-medium',
  'gemini-4-neon-medium',
  'gemini-4-hydrogen-medium',
  'gpt-oss-120b-medium',
  'gemini-3.8-flash-medium',
];

function classifyModelFamily(modelId) {
  const id = modelId.toLowerCase();
  if (id.includes('orchestrator')) return 'orchestrator';
  if (id.includes('neon')) return 'gemini-neon';
  if (id.includes('carbon')) return 'gemini-carbon';
  if (id.includes('argon')) return 'gemini-argon';
  if (id.includes('hydrogen')) return 'gemini-hydrogen';
  if (id.includes('flash')) return 'gemini-flash';
  if (id.includes('claude-opus')) return 'claude-opus';
  if (id.includes('claude-sonnet')) return 'claude-sonnet';
  if (id.includes('gpt-oss')) return 'gpt-oss';
  return 'other';
}

function classifyModelTier(modelId) {
  const id = modelId.toLowerCase();
  if (/(?:^|[-_])(?:xhigh|high)$/.test(id) || id.includes('claude-opus')) {
    return 'premium';
  }
  if (
    /(?:^|[-_])medium$/.test(id) ||
    id.includes('orchestrator') ||
    id.includes('claude-sonnet')
  ) {
    return 'balanced';
  }
  if (/(?:^|[-_])low$/.test(id) || id.includes('flash')) {
    return 'fast';
  }
  return 'balanced';
}

/**
 * Parse output from `agy.exe models` into normalized model descriptors.
 */
export function parseAgyModelsOutput(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const seen = new Set();
  const models = [];

  for (const line of lines) {
    if (/^fetching available models/i.test(line)) continue;
    const tabIdx = line.indexOf('\t');
    let id = '';
    let label = '';
    if (tabIdx > 0) {
      id = line.slice(0, tabIdx).trim();
      label = line.slice(tabIdx + 1).trim();
    } else {
      const m = line.match(/^([a-z0-9][a-z0-9._-]+)\s{2,}(.+)$/i);
      if (m) {
        id = m[1].trim();
        label = m[2].trim();
      } else if (/^[a-z0-9][a-z0-9._-]+$/i.test(line)) {
        id = line;
        label = line;
      }
    }
    if (!id || seen.has(id)) continue;
    seen.add(id);
    models.push({
      id,
      label: label || id,
      family: classifyModelFamily(id),
      tier: classifyModelTier(id),
    });
  }

  return models;
}

function parseRetryAfterSec(text) {
  const patterns = [
    /(?:retry|reset|try again)\s+(?:in|after)\s+(\d+)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)/i,
    /\bwait\s+(?:for\s+|in\s+|after\s+)?(\d+)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)/i,
    /(?:after|in)\s+(\d+)\s*(seconds?|minutes?|hours?|s|m|h)\b/i,
  ];
  for (const pat of patterns) {
    const m = text.match(pat);
    if (m) {
      const n = Number(m[1]);
      const unit = (m[2] || 's').toLowerCase();
      if (Number.isFinite(n) && n > 0) {
        if (unit.startsWith('h')) return Math.min(7200, Math.max(30, n * 3600));
        if (unit.startsWith('m')) return Math.min(7200, Math.max(30, n * 60));
        return Math.min(7200, Math.max(30, n));
      }
    }
  }
  return 0;
}

/**
 * Determine whether an `agy.exe` failure was caused by model quota / rate limit / capacity.
 * Normal TypeScript/Vite/Vitest build failures return `{ isQuotaError: false }`.
 */
export function classifyAgyQuotaError(output, exitCode) {
  const clean = String(output || '').trim();
  if (exitCode === 0 || !clean) {
    return { isQuotaError: false, kind: 'none', suggestedCooldownSec: 0, reason: '' };
  }

  const exhaustedMatchers = [
    /RESOURCE_EXHAUSTED/i,
    /\bquota\b/i,
    /limit exceeded/i,
    /usage limit/i,
    /\bcredit\b/i,
    /\bexhausted\b/i,
    /hết hạn mức/i,
  ];
  const rateCapacityMatchers = [
    /(?:^|[^\d])429(?:[^\d]|$)/,
    /rate[\s_-]*limit/i,
    /too many requests/i,
    /\bcapacity\b/i,
    /\boverloaded\b/i,
    /model is currently unavailable/i,
    /quá tải/i,
  ];

  const isExhausted = exhaustedMatchers.some((re) => re.test(clean));
  const isRateOrCapacity = rateCapacityMatchers.some((re) => re.test(clean));

  if (!isExhausted && !isRateOrCapacity) {
    return { isQuotaError: false, kind: 'none', suggestedCooldownSec: 0, reason: '' };
  }

  const kind = isExhausted ? 'quota_exhausted' : /capacity|overloaded|quá tải|unavailable/i.test(clean) ? 'capacity' : 'rate_limit';
  const parsedSec = parseRetryAfterSec(clean);
  const suggestedCooldownSec = parsedSec > 0 ? parsedSec : kind === 'quota_exhausted' ? 900 : 180;

  const snippetLine =
    clean
      .split(/\r?\n/)
      .find((line) =>
        exhaustedMatchers.some((re) => re.test(line)) ||
        rateCapacityMatchers.some((re) => re.test(line)),
      ) || clean.slice(0, 180);

  return {
    isQuotaError: true,
    kind,
    suggestedCooldownSec,
    reason: snippetLine.trim().slice(0, 220),
  };
}

function formatResetEta(earliestResetAt, now) {
  if (!earliestResetAt || earliestResetAt <= now) return '';
  const remainMin = Math.max(1, Math.ceil((earliestResetAt - now) / 60000));
  return remainMin >= 60
    ? `~${Math.round(remainMin / 60)} giờ nữa`
    : `~${remainMin} phút nữa`;
}

/**
 * Create a stateful quota & auto-failover tracker shared by Local Bridge endpoints.
 */
export function createAgyQuotaTracker() {
  let discoveredModels = [];
  const modelStates = new Map();
  let activeModel = '';
  const recentEvents = [];

  function pushEvent(evt) {
    recentEvents.unshift(evt);
    if (recentEvents.length > 20) {
      recentEvents.length = 20;
    }
  }

  function setDiscoveredModels(models) {
    if (!Array.isArray(models)) return;
    const next = [];
    const seen = new Set();
    for (const m of models) {
      if (!m || !m.id || seen.has(m.id)) continue;
      seen.add(m.id);
      next.push({
        id: String(m.id),
        label: String(m.label || m.id),
        family: String(m.family || classifyModelFamily(String(m.id))),
        tier: String(m.tier || classifyModelTier(String(m.id))),
      });
    }
    discoveredModels = next;
  }

  function pruneExpiredCooldowns(now = Date.now()) {
    for (const [modelId, st] of modelStates.entries()) {
      if (st.status !== 'available' && st.cooldownUntil > 0 && st.cooldownUntil <= now) {
        modelStates.set(modelId, {
          ...st,
          status: 'available',
          cooldownUntil: 0,
          lastError: '',
        });
        pushEvent({
          id: `evt-${now}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: now,
          type: 'recovered',
          modelId,
          message: `Model ${modelId} đã hết thời gian chờ và sẵn sàng trở lại.`,
        });
      }
    }
  }

  function isModelAvailable(modelId, now = Date.now()) {
    if (!modelId) return true;
    pruneExpiredCooldowns(now);
    const st = modelStates.get(modelId);
    return !st || st.status === 'available';
  }

  function buildCandidateChain(primaryModel, configuredFallbacks = []) {
    const discoveredIds = discoveredModels.map((m) => m.id);
    const discoveredSet = new Set(discoveredIds);
    const hasCatalog = discoveredSet.size > 0;
    const rawPrimary = String(primaryModel || '').trim();

    const ordered = [];
    const seen = new Set();
    const pushIfNew = (id, requireInCatalog = false) => {
      const cleanId = String(id || '').trim();
      if (!cleanId || seen.has(cleanId)) return;
      if (requireInCatalog && hasCatalog && !discoveredSet.has(cleanId)) return;
      seen.add(cleanId);
      ordered.push(cleanId);
    };

    if (rawPrimary) {
      pushIfNew(rawPrimary, false);
    }
    for (const fb of Array.isArray(configuredFallbacks) ? configuredFallbacks : []) {
      pushIfNew(fb, true);
    }
    for (const fb of DEFAULT_AGY_FALLBACK_ORDER) {
      pushIfNew(fb, true);
    }
    for (const id of discoveredIds) {
      pushIfNew(id, false);
    }

    return ordered;
  }

  function pickNextAvailableModel(candidates, excludeSet = new Set(), now = Date.now()) {
    pruneExpiredCooldowns(now);
    for (const id of Array.isArray(candidates) ? candidates : []) {
      if (!id || excludeSet.has(id)) continue;
      if (isModelAvailable(id, now)) {
        return id;
      }
    }
    return null;
  }

  function markModelQuotaHit(modelId, reason, cooldownSec = 900, now = Date.now()) {
    const cleanId = String(modelId || '').trim() || 'default';
    const prev = modelStates.get(cleanId) || {
      status: 'available',
      cooldownUntil: 0,
      lastError: '',
      failureCount: 0,
      successCount: 0,
      lastUsedAt: 0,
    };
    const safeCooldownSec = Math.max(30, Number(cooldownSec) || 900);
    const nextStatus = safeCooldownSec >= 600 ? 'exhausted' : 'cooldown';
    const cooldownUntil = now + safeCooldownSec * 1000;

    modelStates.set(cleanId, {
      ...prev,
      status: nextStatus,
      cooldownUntil,
      lastError: String(reason || 'Hết hạn mức sử dụng'),
      failureCount: prev.failureCount + 1,
      lastUsedAt: now,
    });

    pushEvent({
      id: `evt-${now}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      type: 'quota_hit',
      modelId: cleanId,
      message: `${cleanId} chạm hạn mức (${Math.ceil(safeCooldownSec / 60)} phút chờ): ${String(reason || '429 / Quota exhausted')}`,
    });
  }

  function markModelSuccess(modelId, now = Date.now()) {
    const cleanId = String(modelId || '').trim();
    if (!cleanId) return;
    const prev = modelStates.get(cleanId) || {
      status: 'available',
      cooldownUntil: 0,
      lastError: '',
      failureCount: 0,
      successCount: 0,
      lastUsedAt: 0,
    };
    modelStates.set(cleanId, {
      ...prev,
      status: 'available',
      cooldownUntil: 0,
      lastError: '',
      successCount: prev.successCount + 1,
      lastUsedAt: now,
    });
    activeModel = cleanId;
  }

  function recordModelSwitch(fromModel, toModel, reason, now = Date.now()) {
    const fromId = String(fromModel || '').trim() || 'default';
    const toId = String(toModel || '').trim();
    if (toId) {
      activeModel = toId;
    }
    pushEvent({
      id: `evt-${now}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      type: 'switched',
      fromModel: fromId,
      toModel: toId,
      modelId: toId,
      message: `Tự động chuyển ${fromId} → ${toId}${reason ? ` (${reason})` : ''}`,
    });
  }

  function resetQuota(modelId, now = Date.now()) {
    const cleanId = String(modelId || '').trim();
    if (cleanId) {
      modelStates.delete(cleanId);
      pushEvent({
        id: `evt-${now}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: now,
        type: 'recovered',
        modelId: cleanId,
        message: `Đã đặt lại hạn mức cho model ${cleanId}.`,
      });
      return;
    }
    modelStates.clear();
    pushEvent({
      id: `evt-${now}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      type: 'recovered',
      message: 'Đã đặt lại toàn bộ bộ đếm hạn mức model Antigravity.',
    });
  }

  function getOverview({ configuredFallbacks = [], warnThreshold = 1, now = Date.now() } = {}) {
    pruneExpiredCooldowns(now);

    const catalogMap = new Map();
    for (const m of discoveredModels) {
      catalogMap.set(m.id, m);
    }
    for (const key of modelStates.keys()) {
      if (!catalogMap.has(key)) {
        catalogMap.set(key, {
          id: key,
          label: key,
          family: classifyModelFamily(key),
          tier: classifyModelTier(key),
        });
      }
    }

    const models = Array.from(catalogMap.values()).map((meta) => {
      const st = modelStates.get(meta.id);
      return {
        id: meta.id,
        label: meta.label,
        family: meta.family,
        tier: meta.tier,
        status: st ? st.status : 'available',
        cooldownUntil: st && st.status !== 'available' ? st.cooldownUntil : undefined,
        lastError: st?.lastError || undefined,
        failureCount: st?.failureCount || 0,
        successCount: st?.successCount || 0,
      };
    });

    const totalCount = models.length;
    const exhaustedModels = models.filter((m) => m.status !== 'available');
    const exhaustedCount = exhaustedModels.length;
    const availableCount = Math.max(0, totalCount - exhaustedCount);

    const hasCatalog = discoveredModels.length > 0;
    const discoveredSet = new Set(discoveredModels.map((m) => m.id));
    const configuredClean = (Array.isArray(configuredFallbacks) ? configuredFallbacks : [])
      .map((s) => String(s || '').trim())
      .filter(Boolean)
      .filter((id) => !hasCatalog || discoveredSet.has(id));

    const poolIds =
      configuredClean.length > 0
        ? Array.from(new Set(configuredClean))
        : hasCatalog
          ? Array.from(
              new Set([
                ...DEFAULT_AGY_FALLBACK_ORDER.filter((id) => discoveredSet.has(id)),
                ...discoveredModels.map((m) => m.id),
              ]),
            )
          : DEFAULT_AGY_FALLBACK_ORDER.slice();

    const poolTotalCount = poolIds.length;
    const poolAvailableCount = poolIds.filter((id) => isModelAvailable(id, now)).length;

    let earliestResetAt = null;
    for (const m of exhaustedModels) {
      if (m.cooldownUntil && (!earliestResetAt || m.cooldownUntil < earliestResetAt)) {
        earliestResetAt = m.cooldownUntil;
      }
    }

    const safeThreshold = Math.max(1, Number(warnThreshold) || 1);
    let warningLevel = 'ok';
    let warningMessage = '';

    if (
      (poolTotalCount > 0 && poolAvailableCount === 0) ||
      (totalCount > 0 && availableCount === 0)
    ) {
      warningLevel = 'exhausted';
      const eta = formatResetEta(earliestResetAt, now);
      warningMessage = `Tất cả model Antigravity trong danh sách đều đã hết hạn mức${eta ? ` (hồi phục ${eta})` : ''}. Vui lòng chờ hồi phục, chuyển API trực tiếp hoặc bấm Reset hạn mức.`;
    } else if (exhaustedCount > 0 && poolAvailableCount <= safeThreshold) {
      warningLevel = 'low';
      const eta = formatResetEta(earliestResetAt, now);
      warningMessage = `Cảnh báo sắp hết hạn mức Antigravity: chỉ còn ${poolAvailableCount}/${poolTotalCount} model khả dụng (${exhaustedCount} model đang chờ${eta ? `, hồi sớm nhất ${eta}` : ''}).`;
    }

    return {
      checkedAt: now,
      activeModel,
      availableCount,
      exhaustedCount,
      totalCount,
      poolAvailableCount,
      poolTotalCount,
      warningLevel,
      warningMessage,
      earliestResetAt,
      models,
      recentEvents: recentEvents.slice(0, 12),
    };
  }

  return {
    setDiscoveredModels,
    pruneExpiredCooldowns,
    isModelAvailable,
    buildCandidateChain,
    pickNextAvailableModel,
    markModelQuotaHit,
    markModelSuccess,
    recordModelSwitch,
    resetQuota,
    getOverview,
  };
}
