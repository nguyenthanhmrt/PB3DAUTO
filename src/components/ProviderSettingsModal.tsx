import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  FolderOpen,
  GitBranch,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Server,
  Sparkles,
  Square,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  SKILL_CATEGORY_META,
} from '../agents/companySkills';
import {
  AGENTS_BY_ID,
  AGENTS_LIST,
  CURATED_CIT_VOICES,
  CURATED_GEMINI_MODELS,
  CURATED_OLLAMA_MODELS,
} from '../agents/departmentConfig';
import {
  testAgentApiModel,
  testGeminiConnection,
  testOllamaConnection,
} from '../services/llmProvider';
import { startCitVoiceBackend } from '../services/ttsProvider';
import { departmentStore } from '../store/departmentStore';
import { ensureCloudBuildWorkflowOnRepo } from '../services/githubCloudBuild';
import { testAgyCliConnection, manageApkStartViaBridge } from '../utils/antigravityExporter';
import {
  AgentApiTestResult,
  AgentId,
  AgyQuotaOverview,
  BridgeHealthInfo,
  CompanySkillCategory,
  CompanySkillItem,
  DepartmentProviderConfig,
  LlmProviderKind,
  TestEnvironmentInfo,
  VoiceOption,
} from '../types/agent';

const CUSTOM_MODEL_SENTINEL = '__custom__';

interface ModelSelectFieldProps {
  value: string;
  onChange: (nextValue: string) => void;
  apiModels: string[];
  curatedModels: string[];
  allowInheritDefault?: boolean;
  defaultModelLabel?: string;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

const ModelSelectField: React.FC<ModelSelectFieldProps> = ({
  value,
  onChange,
  apiModels,
  curatedModels,
  allowInheritDefault = false,
  defaultModelLabel = '',
  placeholder = 'Nhập tên model...',
  ariaLabel,
  className = '',
}) => {
  const cleanApiModels = Array.from(
    new Set(apiModels.map((m) => m.trim()).filter(Boolean)),
  );
  const apiSet = new Set(cleanApiModels);
  const curatedRemainder = Array.from(
    new Set(curatedModels.map((m) => m.trim()).filter(Boolean)),
  ).filter((m) => !apiSet.has(m));
  const knownSet = new Set([...cleanApiModels, ...curatedRemainder]);
  const apiModelsKey = cleanApiModels.join('|');

  const [customMode, setCustomMode] = useState<boolean>(() =>
    Boolean(value.trim() && !knownSet.has(value.trim())),
  );

  useEffect(() => {
    const trimmed = value.trim();
    if (!trimmed) {
      setCustomMode(false);
    } else if (!knownSet.has(trimmed)) {
      setCustomMode(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, apiModelsKey]);

  if (customMode) {
    return (
      <div className={`flex items-center gap-1.5 ${className}`}>
        <input
          type="text"
          aria-label={ariaLabel}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || defaultModelLabel}
          className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-100 font-mono"
        />
        <button
          type="button"
          onClick={() => {
            const trimmed = value.trim();
            if (trimmed && !knownSet.has(trimmed)) {
              onChange(
                allowInheritDefault
                  ? ''
                  : cleanApiModels[0] || curatedModels[0] || '',
              );
            }
            setCustomMode(false);
          }}
          title="Quay lại danh sách model có sẵn"
          className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-semibold text-slate-200 shrink-0"
        >
          DS
        </button>
      </div>
    );
  }

  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => {
        const picked = e.target.value;
        if (picked === CUSTOM_MODEL_SENTINEL) {
          setCustomMode(true);
          return;
        }
        setCustomMode(false);
        onChange(picked);
      }}
      className={`rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-100 font-mono ${className}`}
    >
      {allowInheritDefault && (
        <option key="opt-default-inherit" value="">
          Mặc định ({defaultModelLabel})
        </option>
      )}
      {cleanApiModels.length > 0 && (
        <optgroup key="grp-api" label={`Model từ API (${cleanApiModels.length})`}>
          {cleanApiModels.map((m) => (
            <option key={`api-${m}`} value={m}>
              {m}
            </option>
          ))}
        </optgroup>
      )}
      {curatedRemainder.length > 0 && (
        <optgroup key="grp-curated" label="Model gợi ý">
          {curatedRemainder.map((m) => (
            <option key={`curated-${m}`} value={m}>
              {m}
            </option>
          ))}
        </optgroup>
      )}
      <option key="opt-custom" value={CUSTOM_MODEL_SENTINEL}>
        ✎ Nhập tên model tùy chỉnh...
      </option>
    </select>
  );
};

interface ProviderSettingsModalProps {
  open: boolean;
  config: DepartmentProviderConfig;
  bridgeHealth: BridgeHealthInfo | null;
  agyQuota: AgyQuotaOverview | null;
  testEnv: TestEnvironmentInfo | null;
  availableVoices: VoiceOption[];
  companySkills: CompanySkillItem[];
  onClose: () => void;
}

export const ProviderSettingsModal: React.FC<ProviderSettingsModalProps> = ({
  open,
  config,
  bridgeHealth,
  agyQuota,
  testEnv,
  availableVoices,
  companySkills,
  onClose,
}) => {
  const [tab, setTab] = useState<'llm' | 'voice' | 'github' | 'skills'>('llm');
  const [skillQuery, setSkillQuery] = useState('');
  const [skillCategoryFilter, setSkillCategoryFilter] = useState<
    CompanySkillCategory | 'all'
  >('all');
  const [skillAgentFilter, setSkillAgentFilter] = useState<AgentId | 'all'>('all');
  const [refreshingSkills, setRefreshingSkills] = useState(false);
  const [draft, setDraft] = useState<DepartmentProviderConfig>(config);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showGhToken, setShowGhToken] = useState(false);
  const [ollamaTestResult, setOllamaTestResult] = useState<{
    ok: boolean;
    message: string;
    isCorsLikely?: boolean;
  } | null>(null);
  const [ollamaTesting, setOllamaTesting] = useState(false);
  const [geminiTestResult, setGeminiTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [geminiTesting, setGeminiTesting] = useState(false);
  const [geminiAgentResults, setGeminiAgentResults] = useState<
    Partial<Record<AgentId, AgentApiTestResult>>
  >({});
  const [ollamaAgentResults, setOllamaAgentResults] = useState<
    Partial<Record<AgentId, AgentApiTestResult>>
  >({});
  const [testingAgents, setTestingAgents] = useState<Record<string, boolean>>({});
  const [batchTestingProvider, setBatchTestingProvider] = useState<
    'gemini' | 'ollama' | null
  >(null);
  const batchAbortRef = useRef<AbortController | null>(null);
  const draftRef = useRef<DepartmentProviderConfig>(draft);
  draftRef.current = draft;

  const [bridgeActionMsg, setBridgeActionMsg] = useState<string>('');
  const [checkingBridge, setCheckingBridge] = useState(false);
  const [agyTesting, setAgyTesting] = useState(false);
  const [agyTestResult, setAgyTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [agyActionBusy, setAgyActionBusy] = useState(false);

  const handleTestAgyCli = async () => {
    setAgyTesting(true);
    setAgyTestResult(null);
    const res = await testAgyCliConnection(draft);
    setAgyTesting(false);
    setAgyTestResult({
      ok: res.ok,
      message: res.message,
    });
  };

  const handleRefreshAgyModels = async () => {
    setAgyActionBusy(true);
    await departmentStore.refreshAgyQuota(true);
    setAgyActionBusy(false);
  };

  const handleResetAgyQuota = async (modelId?: string) => {
    setAgyActionBusy(true);
    await departmentStore.resetAgyQuota(modelId);
    setAgyActionBusy(false);
  };

  const [apkStartBusy, setApkStartBusy] = useState(false);
  const [apkStartFeedback, setApkStartFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [installingWorkflow, setInstallingWorkflow] = useState(false);
  const [workflowInstallFeedback, setWorkflowInstallFeedback] = useState<{
    ok: boolean;
    message: string;
    url?: string;
  } | null>(null);

  const handleInstallCloudWorkflow = async () => {
    setInstallingWorkflow(true);
    setWorkflowInstallFeedback(null);
    const res = await ensureCloudBuildWorkflowOnRepo(draft.github);
    setInstallingWorkflow(false);
    setWorkflowInstallFeedback(res);
  };

  const handleApkStartAction = async (action: 'status' | 'start' | 'connect') => {
    setApkStartBusy(true);
    setApkStartFeedback(null);
    const res = await manageApkStartViaBridge(draft, { action });
    await departmentStore.refreshTestEnvironment();
    setApkStartBusy(false);
    setApkStartFeedback({
      ok: res.ok,
      message: res.message,
    });
  };

  const toggleAgyFallbackModel = (modelId: string) => {
    setDraft((prev) => {
      const current = prev.antigravity.agyFallbackModels || [];
      const exists = current.includes(modelId);
      return {
        ...prev,
        antigravity: {
          ...prev.antigravity,
          agyFallbackModels: exists
            ? current.filter((m) => m !== modelId)
            : [...current, modelId],
        },
      };
    });
  };

  const moveAgyFallbackUp = (idx: number) => {
    if (idx <= 0) return;
    setDraft((prev) => {
      const current = [...(prev.antigravity.agyFallbackModels || [])];
      if (idx >= current.length) return prev;
      const tmp = current[idx - 1];
      current[idx - 1] = current[idx];
      current[idx] = tmp;
      return {
        ...prev,
        antigravity: {
          ...prev.antigravity,
          agyFallbackModels: current,
        },
      };
    });
  };

  useEffect(() => {
    if (open) {
      setDraft(config);
    } else {
      batchAbortRef.current?.abort();
      batchAbortRef.current = null;
      setBatchTestingProvider(null);
    }
  }, [open, config]);

  useEffect(() => {
    return () => {
      batchAbortRef.current?.abort();
      batchAbortRef.current = null;
    };
  }, []);

  if (!open) return null;

  const voiceChoices: VoiceOption[] =
    availableVoices.length > 0 ? availableVoices : CURATED_CIT_VOICES;

  const saveAndApply = () => {
    departmentStore.updateConfig(draft);
    onClose();
  };

  const handleTestOllama = async () => {
    setOllamaTesting(true);
    setOllamaTestResult(null);
    const res = await testOllamaConnection(draft.ollama.baseUrl, 6000);
    setOllamaTesting(false);
    setOllamaTestResult({
      ok: res.ok,
      message: res.message,
      isCorsLikely: res.isCorsLikely,
    });
    if (res.ok && res.models.length > 0) {
      setDraft((prev) => ({
        ...prev,
        ollama: {
          ...prev.ollama,
          availableModels: res.models,
          defaultModel: res.models.includes(prev.ollama.defaultModel)
            ? prev.ollama.defaultModel
            : res.models[0],
        },
      }));
    }
  };

  const handleTestGemini = async () => {
    setGeminiTesting(true);
    setGeminiTestResult(null);
    const res = await testGeminiConnection(draft.gemini);
    setGeminiTesting(false);
    setGeminiTestResult({ ok: res.ok, message: res.message });
    if (res.ok && res.models.length > 0) {
      setDraft((prev) => {
        const currentDefault = prev.gemini.defaultModel.trim();
        return {
          ...prev,
          gemini: {
            ...prev.gemini,
            availableModels: res.models,
            defaultModel: currentDefault || res.models[0],
          },
        };
      });
    }
  };

  const handleTestSingleAgentApi = async (
    provider: 'gemini' | 'ollama',
    agentId: AgentId,
  ) => {
    const agent = AGENTS_BY_ID[agentId];
    if (!agent) return;
    const key = `${provider}:${agentId}`;
    setTestingAgents((prev) => ({ ...prev, [key]: true }));
    try {
      const res = await testAgentApiModel({
        agent,
        provider,
        config: draftRef.current,
      });
      if (provider === 'gemini') {
        setGeminiAgentResults((prev) => ({ ...prev, [agentId]: res }));
      } else {
        setOllamaAgentResults((prev) => ({ ...prev, [agentId]: res }));
      }
    } finally {
      setTestingAgents((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleTestAllAgentsApi = async (provider: 'gemini' | 'ollama') => {
    if (batchTestingProvider === provider && batchAbortRef.current) {
      batchAbortRef.current.abort();
      batchAbortRef.current = null;
      setBatchTestingProvider(null);
      return;
    }

    batchAbortRef.current?.abort();
    const controller = new AbortController();
    batchAbortRef.current = controller;
    setBatchTestingProvider(provider);

    try {
      for (const ag of AGENTS_LIST) {
        if (controller.signal.aborted) break;
        const key = `${provider}:${ag.id}`;
        setTestingAgents((prev) => ({ ...prev, [key]: true }));
        const res = await testAgentApiModel({
          agent: ag,
          provider,
          config: draftRef.current,
          signal: controller.signal,
        });
        setTestingAgents((prev) => ({ ...prev, [key]: false }));
        if (controller.signal.aborted) break;
        if (provider === 'gemini') {
          setGeminiAgentResults((prev) => ({ ...prev, [ag.id]: res }));
        } else {
          setOllamaAgentResults((prev) => ({ ...prev, [ag.id]: res }));
        }
      }
    } finally {
      if (batchAbortRef.current === controller) {
        batchAbortRef.current = null;
        setBatchTestingProvider(null);
      }
    }
  };

  const handleCheckBridge = async () => {
    setCheckingBridge(true);
    setBridgeActionMsg('');
    departmentStore.updateConfig(draft);
    const info = await departmentStore.refreshBridgeHealth();
    setCheckingBridge(false);
    setBridgeActionMsg(
      info.bridgeReachable
        ? info.upstreamReachable
          ? `Bridge OK · Backend CIT Voice (${info.upstreamStatus}): ${info.engine}`
          : `Bridge OK tại ${draft.voice.bridgeUrl} nhưng CIT Voice backend (port 8001) chưa chạy.`
        : `Không kết nối được bridge tại ${draft.voice.bridgeUrl}. Hãy chạy: node scripts/cit-voice-bridge.js`,
    );
  };

  const handleStartCitBackend = async () => {
    setBridgeActionMsg('Đang gửi lệnh khởi động CIT Voice Backend...');
    const res = await startCitVoiceBackend(draft.voice.bridgeUrl);
    setBridgeActionMsg(res.message);
    setTimeout(() => {
      void departmentStore.refreshBridgeHealth();
    }, 2500);
  };

  const handleVoiceProfileField = (
    agentId: AgentId,
    field: 'voiceId' | 'speed' | 'prefix' | 'usePrefix',
    value: string | number | boolean,
  ) => {
    setDraft((prev) => ({
      ...prev,
      voice: {
        ...prev.voice,
        agentProfiles: {
          ...prev.voice.agentProfiles,
          [agentId]: {
            ...prev.voice.agentProfiles[agentId],
            [field]: value,
          },
        },
      },
    }));
  };

  const handleTestSingleVoice = (agentId: AgentId) => {
    departmentStore.updateConfig(draft);
    departmentStore.testAgentVoice(agentId);
  };

  const activeSkillCount = draft.skills.enabled
    ? companySkills.filter((s) => !(draft.skills.disabledSkillIds || []).includes(s.id)).length
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="ui-themed-surface w-full max-w-4xl max-h-[90vh] tactical-glass-modal rounded-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-100">
              Cài Đặt AI Provider &amp; Giọng Nói CIT Voice
            </h2>
            <p className="text-xs text-slate-400">
              Chuyển đổi Simulation / Gemini API / Ollama và tùy chỉnh giọng đọc tiếng Việt từng Agent
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 flex flex-wrap gap-2 border-b border-slate-800">
          {(
            [
              { id: 'llm', label: 'AI Engine (Simulation / Gemini / Ollama)', icon: Cpu },
              { id: 'voice', label: 'Giọng Nói CIT Voice (E:\\New\\SOFT\\cit voice)', icon: Volume2 },
              { id: 'github', label: 'GitHub & Antigravity', icon: GitBranch },
              {
                id: 'skills',
                label: `Kỹ Năng Công Ty (${activeSkillCount}/${companySkills.length})`,
                icon: Sparkles,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 flex items-center gap-1.5 transition ${
                  active
                    ? 'border-cyan-400 text-cyan-200 bg-cyan-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto tactical-scroll p-5 space-y-5 text-xs">
          {tab === 'llm' && (
            <>
              {/* Chọn Provider */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: 'simulation',
                      title: 'Mô phỏng (Mặc định)',
                      desc: 'Chạy ổn định ngay lập tức không cần khóa API hay mạng.',
                    },
                    {
                      id: 'gemini',
                      title: 'Google Gemini API',
                      desc: 'Gọi trực tiếp REST generateContent, hỗ trợ chọn model từng Agent.',
                    },
                    {
                      id: 'ollama',
                      title: 'Local Ollama',
                      desc: 'Chạy mô hình cục bộ (/api/chat) với keepAlive & numCtx.',
                    },
                  ] as Array<{ id: LlmProviderKind; title: string; desc: string }>
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, activeProvider: p.id }))}
                    className={`p-3 rounded-xl border text-left transition ${
                      draft.activeProvider === p.id
                        ? 'bg-cyan-500/15 border-cyan-400 text-slate-100'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    <div className="font-bold text-slate-100">{p.title}</div>
                    <div className="text-[11px] mt-1 opacity-85">{p.desc}</div>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={draft.fallbackToSimulation}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        fallbackToSimulation: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-600 bg-slate-900 text-cyan-400"
                  />
                  <span>
                    Tự động fallback sang <strong>Mô phỏng</strong> nếu Gemini/Ollama gặp lỗi
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Số tác vụ song song:</span>
                  {([1, 2, 3] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, maxConcurrency: n }))}
                      className={`w-7 h-6 rounded font-bold ${
                        draft.maxConcurrency === n
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Gemini Settings */}
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-100 flex items-center gap-1.5">
                    <Bot className="w-4 h-4 text-sky-400" />
                    <span>Cấu hình Google Gemini REST API</span>
                  </h3>
                  <button
                    type="button"
                    onClick={handleTestGemini}
                    disabled={geminiTesting}
                    className="px-3 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-semibold"
                  >
                    {geminiTesting ? 'Đang kiểm tra...' : 'Kiểm tra Gemini API'}
                  </button>
                </div>

                {geminiTestResult && (
                  <div
                    className={`p-2 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                      geminiTestResult.ok
                        ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {geminiTestResult.ok ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{geminiTestResult.message}</span>
                    </div>
                    {geminiTestResult.ok && draft.activeProvider !== 'gemini' && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, activeProvider: 'gemini' }))
                        }
                        className="px-2.5 py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-100 font-semibold shrink-0"
                      >
                        Kích hoạt Gemini ngay
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">
                      Gemini API Key (hoặc biến môi trường VITE_GEMINI_API_KEY)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type={showGeminiKey ? 'text' : 'password'}
                        value={draft.gemini.apiKey}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            gemini: { ...prev.gemini, apiKey: e.target.value },
                          }))
                        }
                        placeholder="AIza..."
                        className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowGeminiKey((s) => !s)}
                        className="px-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                      >
                        {showGeminiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Model mặc định</label>
                    <ModelSelectField
                      ariaLabel="Gemini Model mặc định"
                      value={draft.gemini.defaultModel}
                      onChange={(nextVal) =>
                        setDraft((prev) => ({
                          ...prev,
                          gemini: { ...prev.gemini, defaultModel: nextVal },
                        }))
                      }
                      apiModels={draft.gemini.availableModels}
                      curatedModels={CURATED_GEMINI_MODELS}
                      placeholder="gemini-2.5-flash"
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Base URL</label>
                    <input
                      type="text"
                      value={draft.gemini.baseUrl}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          gemini: { ...prev.gemini, baseUrl: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400 mb-1">Temperature</label>
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        max="1.5"
                        value={draft.gemini.temperature}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            gemini: {
                              ...prev.gemini,
                              temperature: Number(e.target.value) || 0.45,
                            },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Timeout (ms)</label>
                      <input
                        type="number"
                        step="1000"
                        min="5000"
                        value={draft.gemini.timeoutMs}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            gemini: {
                              ...prev.gemini,
                              timeoutMs: Number(e.target.value) || 45000,
                            },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Chọn model & Test API Gemini riêng cho từng Agent */}
                <div className="pt-2.5 border-t border-slate-800/80 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold text-slate-300">
                      Chọn Model &amp; Test API Gemini cho từng Agent (mặc định: {draft.gemini.defaultModel})
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDraft((prev) => ({
                            ...prev,
                            gemini: { ...prev.gemini, agentModels: {} },
                          }));
                          setGeminiAgentResults({});
                        }}
                        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] text-slate-200 flex items-center gap-1"
                        title="Xóa toàn bộ ghi đè, dùng chung model mặc định"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Đặt về mặc định</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTestAllAgentsApi('gemini')}
                        disabled={batchTestingProvider === 'ollama'}
                        className={`px-2.5 py-1 rounded border text-[11px] font-semibold flex items-center gap-1 ${
                          batchTestingProvider === 'gemini'
                            ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/50 text-rose-200'
                            : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/40 text-sky-200'
                        }`}
                      >
                        {batchTestingProvider === 'gemini' ? (
                          <>
                            <Square className="w-3 h-3" />
                            <span>Hủy test</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3 h-3" />
                            <span>Test API tất cả ({AGENTS_LIST.length})</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {AGENTS_LIST.map((ag) => {
                      const isTesting = Boolean(testingAgents[`gemini:${ag.id}`]);
                      const agentRes = geminiAgentResults[ag.id];
                      return (
                        <div
                          key={ag.id}
                          className="p-2 rounded-lg bg-slate-900/75 border border-slate-800 space-y-1.5"
                        >
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                            <div className="flex items-center gap-2 w-48 shrink-0 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: ag.color }}
                              />
                              <span className="truncate font-medium text-slate-200">
                                {ag.stepNumber}. {ag.nameVi}
                              </span>
                            </div>
                            <ModelSelectField
                              ariaLabel={`Model Gemini cho ${ag.nameVi}`}
                              value={draft.gemini.agentModels[ag.id] || ''}
                              onChange={(val) => {
                                setDraft((prev) => ({
                                  ...prev,
                                  gemini: {
                                    ...prev.gemini,
                                    agentModels: {
                                      ...prev.gemini.agentModels,
                                      [ag.id]: val,
                                    },
                                  },
                                }));
                                setGeminiAgentResults((prev) => {
                                  const next = { ...prev };
                                  delete next[ag.id];
                                  return next;
                                });
                              }}
                              apiModels={draft.gemini.availableModels}
                              curatedModels={CURATED_GEMINI_MODELS}
                              allowInheritDefault
                              defaultModelLabel={draft.gemini.defaultModel || 'gemini-2.5-flash'}
                              placeholder={draft.gemini.defaultModel || 'gemini-2.5-flash'}
                              className="flex-1 min-w-[180px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleTestSingleAgentApi('gemini', ag.id)}
                              disabled={isTesting}
                              className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-60 border border-sky-400/40 text-sky-200 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                            >
                              {isTesting ? (
                                <>
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                  <span>Đang test...</span>
                                </>
                              ) : (
                                <>
                                  <Zap className="w-3 h-3" />
                                  <span>Test API</span>
                                </>
                              )}
                            </button>
                          </div>
                          {agentRes && (
                            <div
                              className={`px-2 py-1.5 rounded border text-[11px] flex flex-wrap items-center gap-1.5 ${
                                agentRes.ok
                                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                                  : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                              }`}
                            >
                              {agentRes.ok ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span className="font-semibold">{agentRes.message}</span>
                              {agentRes.preview && (
                                <span className="opacity-85 italic truncate max-w-full">
                                  “{agentRes.preview}”
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Ollama Settings */}
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-100 flex items-center gap-1.5">
                    <Server className="w-4 h-4 text-emerald-400" />
                    <span>Cấu hình Local Ollama (/api/chat &amp; /api/tags)</span>
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, activeProvider: 'simulation' }))
                      }
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[11px]"
                    >
                      Chuyển về Mô phỏng ngay
                    </button>
                    <button
                      type="button"
                      onClick={handleTestOllama}
                      disabled={ollamaTesting}
                      className="px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-semibold flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${ollamaTesting ? 'animate-spin' : ''}`} />
                      <span>Kiểm Tra Kết Nối &amp; Tải Model</span>
                    </button>
                  </div>
                </div>

                {ollamaTestResult && (
                  <div
                    className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
                      ollamaTestResult.ok
                        ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{ollamaTestResult.message}</span>
                      {ollamaTestResult.ok && draft.activeProvider !== 'ollama' && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, activeProvider: 'ollama' }))
                          }
                          className="px-2.5 py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-100 font-semibold shrink-0"
                        >
                          Kích hoạt Ollama ngay
                        </button>
                      )}
                    </div>
                    {ollamaTestResult.isCorsLikely && (
                      <div className="font-mono text-[10px] bg-slate-950/80 p-2 rounded border border-rose-500/30 text-amber-200">
                        Mẹo sửa CORS trên Windows: chạy <code>set OLLAMA_ORIGINS=* &amp;&amp; ollama serve</code> (CMD) hoặc <code>$env:OLLAMA_ORIGINS="*"; ollama serve</code> (PowerShell).
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Ollama Base URL</label>
                    <input
                      type="text"
                      value={draft.ollama.baseUrl}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          ollama: { ...prev.ollama, baseUrl: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Model mặc định</label>
                    <ModelSelectField
                      ariaLabel="Ollama Model mặc định"
                      value={draft.ollama.defaultModel}
                      onChange={(nextVal) =>
                        setDraft((prev) => ({
                          ...prev,
                          ollama: { ...prev.ollama, defaultModel: nextVal },
                        }))
                      }
                      apiModels={draft.ollama.availableModels}
                      curatedModels={CURATED_OLLAMA_MODELS}
                      placeholder="qwen2.5:7b"
                      className="w-full"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400 mb-1">keepAlive</label>
                      <input
                        type="text"
                        value={draft.ollama.keepAlive}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            ollama: { ...prev.ollama, keepAlive: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">numCtx</label>
                      <input
                        type="number"
                        step="1024"
                        min="2048"
                        value={draft.ollama.numCtx}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            ollama: {
                              ...prev.ollama,
                              numCtx: Number(e.target.value) || 8192,
                            },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Chọn model & Test API Ollama riêng cho từng Agent */}
                <div className="pt-2.5 border-t border-slate-800/80 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold text-slate-300">
                      Chọn Model &amp; Test API Ollama cho từng Agent (mặc định: {draft.ollama.defaultModel})
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDraft((prev) => ({
                            ...prev,
                            ollama: { ...prev.ollama, agentModels: {} },
                          }));
                          setOllamaAgentResults({});
                        }}
                        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] text-slate-200 flex items-center gap-1"
                        title="Xóa toàn bộ ghi đè, dùng chung model mặc định"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Đặt về mặc định</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTestAllAgentsApi('ollama')}
                        disabled={batchTestingProvider === 'gemini'}
                        className={`px-2.5 py-1 rounded border text-[11px] font-semibold flex items-center gap-1 ${
                          batchTestingProvider === 'ollama'
                            ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/50 text-rose-200'
                            : 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/40 text-emerald-200'
                        }`}
                      >
                        {batchTestingProvider === 'ollama' ? (
                          <>
                            <Square className="w-3 h-3" />
                            <span>Hủy test</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3 h-3" />
                            <span>Test API tất cả ({AGENTS_LIST.length})</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {AGENTS_LIST.map((ag) => {
                      const isTesting = Boolean(testingAgents[`ollama:${ag.id}`]);
                      const agentRes = ollamaAgentResults[ag.id];
                      return (
                        <div
                          key={ag.id}
                          className="p-2 rounded-lg bg-slate-900/75 border border-slate-800 space-y-1.5"
                        >
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                            <div className="flex items-center gap-2 w-48 shrink-0 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: ag.color }}
                              />
                              <span className="truncate font-medium text-slate-200">
                                {ag.stepNumber}. {ag.nameVi}
                              </span>
                            </div>
                            <ModelSelectField
                              ariaLabel={`Model Ollama cho ${ag.nameVi}`}
                              value={draft.ollama.agentModels[ag.id] || ''}
                              onChange={(val) => {
                                setDraft((prev) => ({
                                  ...prev,
                                  ollama: {
                                    ...prev.ollama,
                                    agentModels: {
                                      ...prev.ollama.agentModels,
                                      [ag.id]: val,
                                    },
                                  },
                                }));
                                setOllamaAgentResults((prev) => {
                                  const next = { ...prev };
                                  delete next[ag.id];
                                  return next;
                                });
                              }}
                              apiModels={draft.ollama.availableModels}
                              curatedModels={CURATED_OLLAMA_MODELS}
                              allowInheritDefault
                              defaultModelLabel={draft.ollama.defaultModel || 'qwen2.5:7b'}
                              placeholder={draft.ollama.defaultModel || 'qwen2.5:7b'}
                              className="flex-1 min-w-[180px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleTestSingleAgentApi('ollama', ag.id)}
                              disabled={isTesting}
                              className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-60 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                            >
                              {isTesting ? (
                                <>
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                  <span>Đang test...</span>
                                </>
                              ) : (
                                <>
                                  <Zap className="w-3 h-3" />
                                  <span>Test API</span>
                                </>
                              )}
                            </button>
                          </div>
                          {agentRes && (
                            <div
                              className={`px-2 py-1.5 rounded border text-[11px] space-y-1 ${
                                agentRes.ok
                                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                                  : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                {agentRes.ok ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="font-semibold">{agentRes.message}</span>
                                {agentRes.preview && (
                                  <span className="opacity-85 italic truncate max-w-full">
                                    “{agentRes.preview}”
                                  </span>
                                )}
                              </div>
                              {agentRes.isCorsLikely && (
                                <div className="font-mono text-[10px] bg-slate-950/70 px-2 py-1 rounded border border-rose-500/30 text-amber-200">
                                  Mẹo CORS: chạy <code>set OLLAMA_ORIGINS=* &amp;&amp; ollama serve</code>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'voice' && (
            <>
              {/* Bridge & CIT Voice Status */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-100 flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-cyan-400" />
                    <span>Kết Nối E:\New\SOFT\cit voice (CIT Voice Bridge)</span>
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCheckBridge}
                      disabled={checkingBridge}
                      className="px-3 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 font-semibold flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingBridge ? 'animate-spin' : ''}`} />
                      <span>Kiểm tra Bridge &amp; Tải Giọng</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartCitBackend}
                      className="px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-semibold flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Khởi động Backend CIT Voice</span>
                    </button>
                  </div>
                </div>

                {bridgeActionMsg && (
                  <div className="p-2 rounded-lg bg-slate-900 border border-cyan-500/30 text-cyan-200 text-[11px]">
                    {bridgeActionMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Bridge Endpoint URL</label>
                    <input
                      type="text"
                      value={draft.voice.bridgeUrl}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          voice: { ...prev.voice, bridgeUrl: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Thư mục CIT Voice trên máy</label>
                    <input
                      type="text"
                      value={draft.voice.citVoiceDir}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          voice: { ...prev.voice, citVoiceDir: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-300 font-mono"
                    />
                  </div>
                </div>

                {bridgeHealth && (
                  <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      Bridge:{' '}
                      <strong className={bridgeHealth.bridgeReachable ? 'text-emerald-300' : 'text-rose-300'}>
                        {bridgeHealth.bridgeReachable ? 'Đang chạy' : 'Offline'}
                      </strong>
                    </span>
                    <span>
                      Thư mục CIT Voice:{' '}
                      <strong className={bridgeHealth.dirExists ? 'text-emerald-300' : 'text-amber-300'}>
                        {bridgeHealth.dirExists ? 'Tìm thấy' : 'Chưa xác nhận'}
                      </strong>
                    </span>
                    <span>
                      Chế độ phát hiện: <strong className="font-mono text-cyan-300">{bridgeHealth.detectedMode}</strong>
                    </span>
                    <span>
                      Backend 8001:{' '}
                      <strong className={bridgeHealth.upstreamReachable ? 'text-emerald-300' : 'text-amber-300'}>
                        {bridgeHealth.upstreamStatus}
                      </strong>
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.voice.enabled}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          voice: { ...prev.voice, enabled: e.target.checked },
                        }))
                      }
                    />
                    <span>Bật phản hồi giọng nói khi hoàn thành từng bước</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.voice.useWebSpeechFallback}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          voice: { ...prev.voice, useWebSpeechFallback: e.target.checked },
                        }))
                      }
                    />
                    <span>Dùng Web Speech API trình duyệt nếu CIT Voice offline</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">Chế độ đọc:</span>
                    <select
                      value={draft.voice.speakMode}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          voice: {
                            ...prev.voice,
                            speakMode: e.target.value === 'full' ? 'full' : 'summary',
                          },
                        }))
                      }
                      className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-slate-200"
                    >
                      <option value="summary">Tóm tắt báo cáo (Nhanh)</option>
                      <option value="full">Toàn bộ nội dung đã chuẩn hóa</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Cấu hình giọng từng Agent + Nghe thử */}
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                <h3 className="font-bold text-slate-100">
                  Hồ Sơ Giọng Đọc Riêng Cho {AGENTS_LIST.length} AI Agents
                </h3>
                <div className="space-y-2.5">
                  {AGENTS_LIST.map((ag) => {
                    const profile = draft.voice.agentProfiles[ag.id];
                    return (
                      <div
                        key={ag.id}
                        className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-2 items-center"
                      >
                        <div className="lg:col-span-3 flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: ag.color }}
                          />
                          <span className="font-semibold text-slate-100 truncate">
                            {ag.stepNumber}. {ag.nameVi}
                          </span>
                        </div>

                        <div className="lg:col-span-3">
                          <select
                            value={profile.voiceId}
                            onChange={(e) =>
                              handleVoiceProfileField(ag.id, 'voiceId', e.target.value)
                            }
                            className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-[11px] text-slate-200"
                          >
                            {voiceChoices.map((v, vIdx) => (
                              <option key={`${v.id || 'voice'}-${vIdx}`} value={v.id}>
                                {v.name} {v.region ? `(${v.region})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="lg:col-span-2 flex items-center gap-1.5">
                          <input
                            type="range"
                            min="0.8"
                            max="1.4"
                            step="0.02"
                            value={profile.speed}
                            onChange={(e) =>
                              handleVoiceProfileField(
                                ag.id,
                                'speed',
                                Number(e.target.value),
                              )
                            }
                            className="w-full accent-cyan-400"
                          />
                          <span className="font-mono text-[10px] text-cyan-300 w-9 text-right">
                            {profile.speed.toFixed(2)}x
                          </span>
                        </div>

                        <div className="lg:col-span-3 flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={profile.usePrefix}
                            onChange={(e) =>
                              handleVoiceProfileField(ag.id, 'usePrefix', e.target.checked)
                            }
                            title="Bật/tắt tiền tố danh xưng khi đọc"
                          />
                          <input
                            type="text"
                            value={profile.prefix}
                            onChange={(e) =>
                              handleVoiceProfileField(ag.id, 'prefix', e.target.value)
                            }
                            className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-[11px] text-slate-300"
                          />
                        </div>

                        <div className="lg:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleTestSingleVoice(ag.id)}
                            className="px-2.5 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-200 font-semibold whitespace-nowrap"
                          >
                            Nghe thử
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'github' && (
            <div className="space-y-4">
              {/* Cấu Hình Antigravity Auto-Code (Bước 6) */}
              <div className="p-4 rounded-xl bg-slate-950/60 border border-violet-500/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-100 flex items-center gap-1.5">
                    <Rocket className="w-4 h-4 text-violet-300" />
                    <span>Cấu Hình Antigravity Auto-Code (Bước 6 — Trước Kiểm Thử QA)</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => void handleTestAgyCli()}
                    disabled={agyTesting}
                    className="px-3 py-1 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-violet-100 font-semibold flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${agyTesting ? 'animate-spin' : ''}`} />
                    <span>{agyTesting ? 'Đang test agy.exe...' : 'Kiểm tra agy.exe'}</span>
                  </button>
                </div>

                {bridgeHealth && (
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      Antigravity CLI (agy):{' '}
                      <strong className={bridgeHealth.agyCliAvailable ? 'text-emerald-300' : 'text-amber-300'}>
                        {bridgeHealth.agyCliAvailable ? 'Tìm thấy' : 'Chưa phát hiện'}
                      </strong>
                    </span>
                    {bridgeHealth.agyCliPath && (
                      <span className="font-mono text-[10px] text-cyan-300 truncate max-w-full">
                        {bridgeHealth.agyCliPath}
                      </span>
                    )}
                    {bridgeHealth.antigravityIdePath && (
                      <span className="text-[10px] text-violet-300">
                        IDE: Có sẵn
                      </span>
                    )}
                  </div>
                )}

                {agyTestResult && (
                  <div
                    className={`p-2 rounded-lg border text-[11px] flex items-center gap-2 ${
                      agyTestResult.ok
                        ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    {agyTestResult.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{agyTestResult.message}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.antigravity.autoInvokeAgy}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          antigravity: {
                            ...prev.antigravity,
                            autoInvokeAgy: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>
                      Tự động ra lệnh Antigravity CLI (<code>agy.exe</code>) viết code thật ở Bước 6 (trước khi sang Bước 7 Kiểm Thử QA)
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.antigravity.autoExportOnComplete}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          antigravity: {
                            ...prev.antigravity,
                            autoExportOnComplete: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>
                      Tự động xuất thư mục dự án, <code>ANTIGRAVITY_HANDOFF.md</code> và tách các file code khởi tạo ở Bước 6
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.antigravity.autoFixOnQaFail}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          antigravity: {
                            ...prev.antigravity,
                            autoFixOnQaFail: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>
                      Tự động vòng lại Bước 6 (<code>7→6</code>) sửa lỗi ngay khi Bước 7 QA thất bại (bỏ chọn để tạm dừng cho phép bạn chọn tự sửa hoặc chuyển Tổng Duyệt)
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.antigravity.requireApprovalBeforeGithub}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          antigravity: {
                            ...prev.antigravity,
                            requireApprovalBeforeGithub: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>
                      Dừng ở <strong>Bước 8: Hội Đồng Tổng Duyệt</strong> để nhập Prompt chỉnh sửa dự án (<code>8→6</code>) hoặc duyệt đẩy lên GitHub (<code>8→9</code>)
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.antigravity.simulateQaErrorOnce}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          antigravity: {
                            ...prev.antigravity,
                            simulateQaErrorOnce: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>
                      Thử nghiệm QA phát hiện lỗi chi tiết ở lần chạy đầu (để kiểm thử trực tiếp luồng <code>7→6</code> &amp; <code>7→8</code> trong chế độ Mô phỏng)
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                      <input
                        type="checkbox"
                        checked={draft.antigravity.autoOpenOnComplete}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            antigravity: {
                              ...prev.antigravity,
                              autoOpenOnComplete: e.target.checked,
                            },
                          }))
                        }
                      />
                      <span>Tự động mở dự án ngay khi hoàn tất đủ 9 bước</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">
                        Chế độ tự động mở khi hoàn thành:
                      </span>
                      <select
                        value={draft.antigravity.autoOpenMode}
                        disabled={!draft.antigravity.autoOpenOnComplete}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDraft((prev) => ({
                            ...prev,
                            antigravity: {
                              ...prev.antigravity,
                              autoOpenMode:
                                v === 'explorer' || v === 'both' ? v : 'antigravity',
                            },
                          }));
                        }}
                        className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-[11px] text-slate-100 disabled:opacity-50"
                      >
                        <option value="antigravity">Antigravity IDE (mặc định)</option>
                        <option value="explorer">Thư mục Windows Explorer</option>
                        <option value="both">Cả 2 (Antigravity + Explorer)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Chế độ thực thi agy (--mode)</label>
                    <select
                      value={draft.antigravity.agyMode}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          antigravity: {
                            ...prev.antigravity,
                            agyMode:
                              e.target.value === 'accept-edits' || e.target.value === 'plan'
                                ? e.target.value
                                : 'auto',
                          },
                        }))
                      }
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                    >
                      <option value="auto">auto (Khuyên dùng · Tự sửa file &amp; chạy lệnh build/test)</option>
                      <option value="accept-edits">accept-edits (Tự sửa file + bỏ qua hỏi quyền)</option>
                      <option value="plan">plan (Chỉ lập kế hoạch kiểm thử)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Model agy (trống = mặc định CLI)</label>
                    <input
                      type="text"
                      list="agy-model-catalog-list"
                      value={draft.antigravity.agyModel}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          antigravity: {
                            ...prev.antigravity,
                            agyModel: e.target.value,
                          },
                        }))
                      }
                      placeholder="vd: gemini-3.8-flash-high"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                    />
                    <datalist id="agy-model-catalog-list">
                      {(agyQuota?.models || []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Timeout agy (giây)</label>
                    <input
                      type="number"
                      min="30"
                      max="900"
                      step="30"
                      value={draft.antigravity.agyTimeoutSec}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          antigravity: {
                            ...prev.antigravity,
                            agyTimeoutSec: Number(e.target.value) || 300,
                          },
                        }))
                      }
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">
                      Thư mục xuất dự án Antigravity trên máy
                    </label>
                    <input
                      type="text"
                      value={draft.antigravity.exportBaseDir}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          antigravity: {
                            ...prev.antigravity,
                            exportBaseDir: e.target.value,
                          },
                        }))
                      }
                      placeholder="E:\New\PB3DAUTO\exports"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">
                      Đường dẫn agy.exe tùy chọn (để trống = tự tìm)
                    </label>
                    <input
                      type="text"
                      value={draft.antigravity.agyPath}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          antigravity: {
                            ...prev.antigravity,
                            agyPath: e.target.value,
                          },
                        }))
                      }
                      placeholder="C:\Users\...\agy.exe"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                    />
                  </div>
                </div>

                {/* Quản lý Hạn Mức & Chuyển Model Linh Hoạt */}
                <div className="p-3 rounded-xl bg-slate-900/75 border border-violet-500/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-violet-300" />
                      <span className="font-semibold text-slate-100 text-[11.5px]">
                        Quản lý Hạn Mức &amp; Chuyển Model Linh Hoạt (Antigravity)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={agyActionBusy}
                        onClick={() => void handleRefreshAgyModels()}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10.5px] text-slate-100 flex items-center gap-1 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3 h-3 text-cyan-300 ${agyActionBusy ? 'animate-spin' : ''}`}
                        />
                        <span>Tải model từ agy.exe</span>
                      </button>
                      <button
                        type="button"
                        disabled={agyActionBusy}
                        onClick={() => void handleResetAgyQuota()}
                        className="px-2 py-1 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-[10.5px] text-violet-100 flex items-center gap-1 disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset hạn mức</span>
                      </button>
                    </div>
                  </div>

                  {agyQuota && agyQuota.warningLevel !== 'ok' && (
                    <div
                      className={`p-2 rounded-lg border text-[11px] flex items-start gap-2 ${
                        agyQuota.warningLevel === 'exhausted'
                          ? 'bg-rose-950/60 border-rose-500/50 text-rose-100'
                          : 'bg-amber-950/50 border-amber-500/50 text-amber-100'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="font-semibold">{agyQuota.warningMessage}</div>
                        {agyQuota.earliestResetAt && (
                          <div className="text-[10px] opacity-85">
                            Dự kiến hồi phục sớm nhất:{' '}
                            {new Date(agyQuota.earliestResetAt).toLocaleTimeString('vi-VN')}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-end">
                    <label className="md:col-span-1 flex items-center gap-2 cursor-pointer text-slate-200 pb-1">
                      <input
                        type="checkbox"
                        checked={draft.antigravity.autoSwitchModel}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            antigravity: {
                              ...prev.antigravity,
                              autoSwitchModel: e.target.checked,
                            },
                          }))
                        }
                      />
                      <span className="text-[11px]">
                        Tự động chuyển sang model dự phòng khi 429 / hết hạn mức
                      </span>
                    </label>
                    <div>
                      <label className="block text-slate-400 mb-1 text-[10.5px]">
                        Thời gian chờ hồi (phút)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="120"
                        value={draft.antigravity.quotaCooldownMin}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            antigravity: {
                              ...prev.antigravity,
                              quotaCooldownMin: Math.max(1, Number(e.target.value) || 15),
                            },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1 text-[10.5px]">
                        Cảnh báo khi còn ≤ (model)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={draft.antigravity.quotaWarnThreshold}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            antigravity: {
                              ...prev.antigravity,
                              quotaWarnThreshold: Math.max(1, Number(e.target.value) || 1),
                            },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100 font-mono text-[11px]"
                      />
                    </div>
                  </div>

                  {/* Chuỗi model dự phòng ưu tiên */}
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] text-slate-300 font-medium">
                      Chuỗi model dự phòng ưu tiên ({draft.antigravity.agyFallbackModels.length}):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.antigravity.agyFallbackModels.map((mId, idx) => (
                        <span
                          key={`fb-${mId}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-[10.5px] font-mono text-violet-100"
                        >
                          <span className="text-violet-300 font-bold">{idx + 1}.</span>
                          <span>{mId}</span>
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => moveAgyFallbackUp(idx)}
                              title="Ưu tiên cao hơn"
                              className="text-slate-300 hover:text-white ml-0.5"
                            >
                              ↑
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleAgyFallbackModel(mId)}
                            title="Bỏ khỏi chuỗi dự phòng"
                            className="text-rose-300 hover:text-rose-100 ml-0.5"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Trạng thái các model trên máy */}
                  {agyQuota && agyQuota.models.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10.5px] text-slate-400">
                        Bấm để bật/tắt vào chuỗi dự phòng ({agyQuota.availableCount}/{agyQuota.totalCount} khả dụng
                        {agyQuota.activeModel ? ` · Đang dùng: ${agyQuota.activeModel}` : ''}):
                      </div>
                      <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto tactical-scroll p-1 rounded-lg bg-slate-950/60 border border-slate-800">
                        {agyQuota.models.map((m) => {
                          const inChain = draft.antigravity.agyFallbackModels.includes(m.id);
                          const remainMin =
                            m.cooldownUntil && m.cooldownUntil > Date.now()
                              ? Math.max(1, Math.ceil((m.cooldownUntil - Date.now()) / 60000))
                              : 0;
                          const statusCls =
                            m.status === 'exhausted'
                              ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                              : m.status === 'cooldown'
                                ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                                : inChain
                                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500';
                          return (
                            <button
                              key={`cat-${m.id}`}
                              type="button"
                              onClick={() => toggleAgyFallbackModel(m.id)}
                              title={m.lastError || `${m.label} (${m.family} · ${m.tier})`}
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-mono transition ${statusCls}`}
                            >
                              {inChain ? '✓ ' : '+ '}
                              {m.id}
                              {remainMin > 0 ? ` (${remainMin}m)` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Nhật ký chuyển model gần đây */}
                  {agyQuota && agyQuota.recentEvents.length > 0 && (
                    <div className="text-[10px] text-slate-300 bg-slate-950/70 border border-slate-800 rounded-lg p-2 space-y-0.5 max-h-20 overflow-y-auto tactical-scroll">
                      <div className="font-semibold text-slate-400">Sự kiện hạn mức gần đây:</div>
                      {agyQuota.recentEvents.slice(0, 5).map((ev) => (
                        <div key={ev.id} className="truncate font-mono">
                          [{new Date(ev.timestamp).toLocaleTimeString('vi-VN')}] {ev.message}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Liên kết ApkStart (Chạy & Kiểm thử APK trên Windows) */}
                <div className="p-3 rounded-xl bg-slate-900/75 border border-emerald-500/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Rocket className="w-3.5 h-3.5 text-emerald-300" />
                      <span className="font-semibold text-slate-100 text-[11.5px]">
                        Liên kết ApkStart (Chạy &amp; Kiểm thử APK trên Windows)
                      </span>
                    </div>
                    {testEnv?.apkStart && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          testEnv.apkStart.adbConnected
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                            : testEnv.apkStart.exeAvailable
                              ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
                              : testEnv.apkStart.status === 'config-only'
                                ? 'bg-amber-500/20 border-amber-400/50 text-amber-100'
                                : 'bg-slate-800 border-slate-700 text-slate-400'
                        }`}
                      >
                        {testEnv.apkStart.adbConnected
                          ? `Đã kết nối ADB (${testEnv.apkStart.device})`
                          : testEnv.apkStart.exeAvailable
                            ? `Sẵn sàng (${testEnv.apkStart.device})`
                            : testEnv.apkStart.status === 'config-only'
                              ? 'Đã thấy cấu hình (chưa thấy ApkStart.exe)'
                              : 'Chưa tìm thấy'}
                      </span>
                    )}
                  </div>

                  {testEnv?.apkStart?.settingsPath && (
                    <div className="text-[10px] font-mono text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg px-2.5 py-1.5 truncate">
                      Cấu hình: {testEnv.apkStart.settingsPath}
                      {testEnv.apkStart.exePath ? ` · Exe: ${testEnv.apkStart.exePath}` : ''}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-400 mb-1 text-[10.5px]">
                        Đường dẫn ApkStart.exe (trống = tự dò)
                      </label>
                      <input
                        type="text"
                        value={draft.antigravity.apkStartPath}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            antigravity: {
                              ...prev.antigravity,
                              apkStartPath: e.target.value,
                            },
                          }))
                        }
                        placeholder="C:\Users\...\ApkStart.exe"
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-slate-100 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1 text-[10.5px]">
                        Địa chỉ ADB ApkStart
                      </label>
                      <input
                        type="text"
                        value={draft.antigravity.apkStartDevice}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            antigravity: {
                              ...prev.antigravity,
                              apkStartDevice: e.target.value,
                            },
                          }))
                        }
                        placeholder="127.0.0.1:5555"
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-slate-100 font-mono text-[11px]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer text-slate-200 text-[11px]">
                      <input
                        type="checkbox"
                        checked={draft.antigravity.preferApkStart}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            antigravity: {
                              ...prev.antigravity,
                              preferApkStart: e.target.checked,
                            },
                          }))
                        }
                      />
                      <span>Ưu tiên dùng ApkStart khi chạy Test Ảo Hóa / APK</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={apkStartBusy}
                        onClick={() => void handleApkStartAction('status')}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10.5px] text-slate-100 disabled:opacity-50"
                      >
                        Quét ApkStart
                      </button>
                      <button
                        type="button"
                        disabled={apkStartBusy}
                        onClick={() => void handleApkStartAction('start')}
                        className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[10.5px] text-cyan-100 disabled:opacity-50"
                      >
                        Mở ApkStart
                      </button>
                      <button
                        type="button"
                        disabled={apkStartBusy}
                        onClick={() => void handleApkStartAction('connect')}
                        className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[10.5px] text-emerald-100 disabled:opacity-50"
                      >
                        Kết nối ADB
                      </button>
                    </div>
                  </div>

                  {apkStartFeedback && (
                    <div
                      className={`text-[10.5px] px-2.5 py-1.5 rounded-lg border ${
                        apkStartFeedback.ok
                          ? 'bg-emerald-950/45 border-emerald-500/45 text-emerald-100'
                          : 'bg-amber-950/45 border-amber-500/45 text-amber-100'
                      }`}
                    >
                      {apkStartFeedback.message}
                    </div>
                  )}
                </div>
              </div>

              {/* GitHub & Git Cục Bộ (Bước 9 — Sau khi QA & Tổng Duyệt thông qua) */}
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-100">
                    GitHub &amp; Git Cục Bộ (Bước 9 — Sau khi QA &amp; Tổng Duyệt thông qua)
                  </h3>
                </div>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.github.autoLocalGitCommit}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          github: {
                            ...prev.github,
                            autoLocalGitCommit: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>
                      Tự động chạy <code>git init &amp;&amp; git commit</code> toàn bộ mã nguồn trong thư mục dự án ở Bước 9 sau khi Bước 7 QA &amp; Bước 8 Tổng Duyệt thông qua
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.github.enabled}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          github: { ...prev.github, enabled: e.target.checked },
                        }))
                      }
                    />
                    <span>Bật đẩy báo cáo tự động lên GitHub REST API (khi có Token + Repo)</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">GitHub Personal Access Token</label>
                    <div className="flex gap-1.5">
                      <input
                        type={showGhToken ? 'text' : 'password'}
                        value={draft.github.token}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            github: { ...prev.github, token: e.target.value },
                          }))
                        }
                        placeholder="ghp_... hoặc github_pat_..."
                        className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowGhToken((s) => !s)}
                        className="px-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                      >
                        {showGhToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Owner / Organization</label>
                    <input
                      type="text"
                      value={draft.github.owner}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          github: { ...prev.github, owner: e.target.value },
                        }))
                      }
                      placeholder="vd: nguyenthanhmrt"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Repository</label>
                    <input
                      type="text"
                      value={draft.github.repo}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          github: { ...prev.github, repo: e.target.value },
                        }))
                      }
                      placeholder="vd: PB3DAUTO"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400 mb-1">Branch</label>
                      <input
                        type="text"
                        value={draft.github.branch}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            github: { ...prev.github, branch: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Thư mục lưu báo cáo</label>
                      <input
                        type="text"
                        value={draft.github.targetPath}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            github: { ...prev.github, targetPath: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-100 font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* CẤU HÌNH BUILD APP ONLINE (GITHUB ACTIONS + GITHUB RELEASES) */}
                <div className="p-3 rounded-xl bg-slate-950/70 border border-cyan-500/30 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-cyan-200 flex items-center gap-1.5">
                        <Rocket className="w-3.5 h-3.5 text-cyan-300" />
                        <span>Build App Online (GitHub Actions) &amp; Lưu GitHub Releases</span>
                      </div>
                      <p className="text-[10.5px] text-slate-400 mt-0.5">
                        Khi chạy Bước 9 (hoặc bấm Build Online), hệ thống đẩy mã nguồn lên repo và chạy GitHub Actions build .apk / .exe / Web rồi lưu file tải trực tiếp tại GitHub Releases.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={installingWorkflow}
                      onClick={() => void handleInstallCloudWorkflow()}
                      className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      <span>
                        {installingWorkflow
                          ? 'Đang cài Workflow...'
                          : 'Cài Workflow Build Online lên Repo'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                      <input
                        type="checkbox"
                        checked={draft.github.enableCloudBuild}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            github: { ...prev.github, enableCloudBuild: e.target.checked },
                          }))
                        }
                      />
                      <span>Tự động Build Online (GitHub Actions) ở Bước 9</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                      <input
                        type="checkbox"
                        checked={draft.github.autoInstallWorkflow}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            github: { ...prev.github, autoInstallWorkflow: e.target.checked },
                          }))
                        }
                      />
                      <span>Tự cài file workflow nếu repo chưa có</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                      <input
                        type="checkbox"
                        checked={draft.github.autoCreateRelease}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            github: { ...prev.github, autoCreateRelease: e.target.checked },
                          }))
                        }
                      />
                      <span>Tự tạo GitHub Release &amp; đính kèm .apk/.exe/.zip</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 shrink-0">Workflow YAML:</span>
                      <input
                        type="text"
                        value={draft.github.workflowFile}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            github: { ...prev.github, workflowFile: e.target.value },
                          }))
                        }
                        className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100 font-mono text-[11px]"
                      />
                    </div>
                  </div>

                  {workflowInstallFeedback && (
                    <div
                      className={`p-2 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                        workflowInstallFeedback.ok
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                          : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                      }`}
                    >
                      <span>{workflowInstallFeedback.message}</span>
                      {workflowInstallFeedback.url && (
                        <a
                          href={workflowInstallFeedback.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-cyan-300 underline font-mono"
                        >
                          Xem file trên GitHub
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'skills' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-violet-200 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-violet-300" />
                      <span>
                        Thư Viện Kỹ Năng Công Ty ({activeSkillCount}/{companySkills.length} đang bật)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Toàn bộ 50 skills đã cài (Android Skills + Mobile App UI Design + DevOps/QA) tự động cấp cho 9 AI Agents &amp; ANTIGRAVITY_HANDOFF.md.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          skills: {
                            ...prev.skills,
                            enabled: true,
                            disabledSkillIds: [],
                          },
                        }))
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold"
                    >
                      Bật tất cả ({companySkills.length})
                    </button>
                    <button
                      type="button"
                      disabled={refreshingSkills}
                      onClick={() => {
                        setRefreshingSkills(true);
                        void departmentStore.refreshCompanySkills().finally(() => {
                          setRefreshingSkills(false);
                        });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${refreshingSkills ? 'animate-spin' : ''}`}
                      />
                      <span>Quét lại từ đĩa</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.skills.enabled}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          skills: { ...prev.skills, enabled: e.target.checked },
                        }))
                      }
                    />
                    <span>Bật áp dụng toàn bộ Skills cho 9 AI Agents &amp; Antigravity Auto-Code</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.skills.autoMatchByTask}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          skills: {
                            ...prev.skills,
                            autoMatchByTask: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>Tự động định tuyến Skill phù hợp nhất theo yêu cầu bài toán</span>
                  </label>
                </div>
              </div>

              {/* Bộ lọc tìm kiếm, nhóm & trạm Agent */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={skillQuery}
                      onChange={(e) => setSkillQuery(e.target.value)}
                      placeholder="Tìm skill theo tên, từ khóa (vd: compose, security, camera, ui)..."
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 pl-8 pr-2.5 py-1.5 text-xs text-slate-100"
                    />
                  </div>
                  <select
                    value={skillAgentFilter}
                    onChange={(e) =>
                      setSkillAgentFilter(e.target.value as AgentId | 'all')
                    }
                    className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="all">Tất cả 9 AI Agents</option>
                    {AGENTS_LIST.map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        {ag.stepNumber}. {ag.nameVi}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSkillCategoryFilter('all')}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition ${
                      skillCategoryFilter === 'all'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    Tất cả ({companySkills.length})
                  </button>
                  {(
                    Object.entries(SKILL_CATEGORY_META) as Array<
                      [CompanySkillCategory, { label: string; badgeCls: string }]
                    >
                  ).map(([catId, meta]) => {
                    const count = companySkills.filter((s) => s.category === catId).length;
                    return (
                      <button
                        key={catId}
                        type="button"
                        onClick={() => setSkillCategoryFilter(catId)}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition ${
                          skillCategoryFilter === catId
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        {meta.label} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Danh sách Skills */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                {companySkills
                  .filter((skill) => {
                    if (
                      skillCategoryFilter !== 'all' &&
                      skill.category !== skillCategoryFilter
                    ) {
                      return false;
                    }
                    if (
                      skillAgentFilter !== 'all' &&
                      !skill.assignedAgents.includes(skillAgentFilter)
                    ) {
                      return false;
                    }
                    const q = skillQuery.trim().toLowerCase();
                    if (q) {
                      const hay = `${skill.id} ${skill.description} ${skill.keywords.join(' ')}`.toLowerCase();
                      if (!hay.includes(q)) return false;
                    }
                    return true;
                  })
                  .map((skill) => {
                    const disabledSet = new Set(draft.skills.disabledSkillIds || []);
                    const isChecked = draft.skills.enabled && !disabledSet.has(skill.id);
                    const catMeta = SKILL_CATEGORY_META[skill.category];

                    return (
                      <label
                        key={skill.id}
                        className={`p-2.5 rounded-xl border text-xs space-y-1.5 cursor-pointer transition ${
                          isChecked
                            ? 'bg-slate-900/80 border-slate-700 hover:border-cyan-500/50'
                            : 'bg-slate-950/60 border-slate-800/80 opacity-65'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={!draft.skills.enabled}
                              onChange={() => {
                                setDraft((prev) => {
                                  const prevDisabled = prev.skills.disabledSkillIds || [];
                                  const nextDisabled = prevDisabled.includes(skill.id)
                                    ? prevDisabled.filter((id) => id !== skill.id)
                                    : [...prevDisabled, skill.id];
                                  return {
                                    ...prev,
                                    skills: {
                                      ...prev.skills,
                                      disabledSkillIds: nextDisabled,
                                    },
                                  };
                                });
                              }}
                            />
                            <span className="font-mono font-bold text-slate-100 truncate">
                              {skill.id}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold ${catMeta.badgeCls}`}
                            >
                              {catMeta.label}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[9.5px] text-slate-300 font-mono">
                              {skill.source === 'disk' ? 'Disk' : 'Built-in'}
                            </span>
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-300 leading-snug line-clamp-2">
                          {skill.description}
                        </div>

                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {skill.assignedAgents.map((aid) => {
                            const ag = AGENTS_BY_ID[aid];
                            return (
                              <span
                                key={aid}
                                className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-[9.5px] text-cyan-200"
                              >
                                B{ag.stepNumber}. {ag.shortName.replace(/^\d+\.\s*/, '')}
                              </span>
                            );
                          })}
                        </div>
                      </label>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-end gap-2 bg-slate-950/60">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-slate-100 text-xs font-medium"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={saveAndApply}
            className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 text-slate-950 text-xs font-bold shadow-lg shadow-cyan-500/20"
          >
            Lưu &amp; Áp Dụng
          </button>
        </div>
      </div>
    </div>
  );
};
