import { AGENTS_BY_ID, CURATED_CIT_VOICES } from '../agents/departmentConfig';
import {
  AgentId,
  AgentVoiceProfile,
  BridgeHealthInfo,
  NowSpeakingState,
  VoiceOption,
  VoiceProviderConfig,
} from '../types/agent';
import { prepareSpeechChunks } from '../utils/viTextNormalizer';

interface SpeechJob {
  id: string;
  agentId: AgentId;
  taskId: string | null;
  chunks: string[];
  profile: AgentVoiceProfile;
}

export interface VoiceQueueCallbacks {
  onAgentSpeakingChange: (agentId: AgentId, isSpeaking: boolean) => void;
  onNowSpeakingChange: (state: NowSpeakingState) => void;
  onVoiceEvent?: (level: 'info' | 'warning', agentId: AgentId, message: string) => void;
}

const IDLE_SPEAKING_STATE: NowSpeakingState = {
  isSpeaking: false,
  agentId: null,
  agentNameVi: null,
  taskId: null,
  chunkIndex: 0,
  totalChunks: 0,
  currentChunkText: '',
  engine: null,
  queueLength: 0,
};

function deriveBridgeOrigin(bridgeUrl: string): string {
  try {
    const parsed = new URL(bridgeUrl);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return 'http://localhost:5050';
  }
}

export async function checkBridgeHealth(bridgeUrl: string): Promise<BridgeHealthInfo> {
  const origin = deriveBridgeOrigin(bridgeUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const resp = await fetch(`${origin}/api/health`, { signal: controller.signal });
    if (!resp.ok) {
      return {
        checkedAt: Date.now(),
        bridgeReachable: false,
        citVoiceDir: 'E:\\New\\SOFT\\cit voice',
        dirExists: false,
        detectedMode: 'http-error',
        detectedEntries: [],
        upstreamUrl: '',
        upstreamReachable: false,
        upstreamStatus: 'error',
        engine: '',
        error: `HTTP ${resp.status}`,
      };
    }
    const data = (await resp.json()) as Record<string, unknown>;
    const agyCli =
      data.agyCli && typeof data.agyCli === 'object'
        ? (data.agyCli as Record<string, unknown>)
        : {};
    const agyIde =
      data.antigravityIde && typeof data.antigravityIde === 'object'
        ? (data.antigravityIde as Record<string, unknown>)
        : {};
    return {
      checkedAt: Date.now(),
      bridgeReachable: true,
      citVoiceDir: String(data.citVoiceDir || 'E:\\New\\SOFT\\cit voice'),
      dirExists: Boolean(data.dirExists),
      detectedMode: String(data.detectedMode || 'unknown'),
      detectedEntries: Array.isArray(data.detectedEntries)
        ? data.detectedEntries.map(String)
        : [],
      upstreamUrl: String(data.upstreamUrl || ''),
      upstreamReachable: Boolean(data.upstreamReachable),
      upstreamStatus: String(data.upstreamStatus || 'offline'),
      engine: String(data.engine || 'CIT Voice Bridge'),
      agyCliAvailable: Boolean(agyCli.available),
      agyCliPath: agyCli.path ? String(agyCli.path) : undefined,
      antigravityIdePath: agyIde.path ? String(agyIde.path) : undefined,
    };
  } catch (err) {
    return {
      checkedAt: Date.now(),
      bridgeReachable: false,
      citVoiceDir: 'E:\\New\\SOFT\\cit voice',
      dirExists: false,
      detectedMode: 'offline',
      detectedEntries: [],
      upstreamUrl: '',
      upstreamReachable: false,
      upstreamStatus: 'offline',
      engine: '',
      error: err instanceof Error ? err.message : 'Bridge không phản hồi',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchBridgeVoices(bridgeUrl: string): Promise<VoiceOption[]> {
  const origin = deriveBridgeOrigin(bridgeUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const resp = await fetch(`${origin}/api/voices`, { signal: controller.signal });
    if (!resp.ok) return CURATED_CIT_VOICES;
    const data = (await resp.json()) as { voices?: Array<Partial<VoiceOption>> };
    if (Array.isArray(data.voices) && data.voices.length > 0) {
      const seen = new Set<string>();
      const cleaned: VoiceOption[] = [];
      for (const item of data.voices) {
        const id = String(item?.id || item?.name || '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        cleaned.push({
          id,
          name: String(item?.name || id),
          gender: item?.gender,
          region: item?.region,
          description: item?.description,
          featured: item?.featured,
          isCloned: item?.isCloned,
        });
      }
      if (cleaned.length > 0) return cleaned;
    }
    return CURATED_CIT_VOICES;
  } catch {
    return CURATED_CIT_VOICES;
  } finally {
    clearTimeout(timer);
  }
}

export async function startCitVoiceBackend(
  bridgeUrl: string,
): Promise<{ ok: boolean; message: string }> {
  const origin = deriveBridgeOrigin(bridgeUrl);
  try {
    const resp = await fetch(`${origin}/api/start-backend`, { method: 'POST' });
    const data = (await resp.json()) as { ok?: boolean; message?: string; error?: string };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        message: data.error || `Không thể khởi động CIT Voice (${resp.status})`,
      };
    }
    return {
      ok: true,
      message: data.message || 'Đang khởi động CIT Voice Backend (port 8001)...',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Chưa chạy bridge scripts/cit-voice-bridge.js',
    };
  }
}

/**
 * Hàng đợi phát âm thanh tuần tự: bảo đảm các agent ở tác vụ song song
 * không bao giờ nói đè lên nhau, đồng bộ vòng phát sáng 3D theo thời gian thực.
 */
export class VoicePlaybackQueue {
  private config: VoiceProviderConfig;
  private callbacks: VoiceQueueCallbacks;
  private queue: SpeechJob[] = [];
  private isProcessing = false;
  private activeAbort: AbortController | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private currentSpeakingAgent: AgentId | null = null;
  private disposed = false;

  constructor(config: VoiceProviderConfig, callbacks: VoiceQueueCallbacks) {
    this.config = config;
    this.callbacks = callbacks;
  }

  public setConfig(config: VoiceProviderConfig): void {
    const wasMuted = this.config.muted;
    const wasEnabled = this.config.enabled;
    this.config = config;
    if ((config.muted && !wasMuted) || (!config.enabled && wasEnabled)) {
      this.stop();
    }
  }

  public enqueue(agentId: AgentId, rawText: string, taskId: string | null = null): void {
    if (this.disposed || !this.config.enabled || this.config.muted) {
      return;
    }
    const profile =
      this.config.agentProfiles[agentId] || AGENTS_BY_ID[agentId].defaultVoice;
    const prefix = profile.usePrefix ? profile.prefix : '';
    const chunks = prepareSpeechChunks(rawText, prefix, 180);
    if (chunks.length === 0) return;

    // Giới hạn tối đa 16 job trong hàng đợi để tránh tồn đọng quá lâu.
    if (this.queue.length >= 16) {
      this.queue.shift();
    }

    this.queue.push({
      id: `tts-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      agentId,
      taskId,
      chunks,
      profile,
    });

    this.notifyQueueCount();
    if (!this.isProcessing) {
      void this.processLoop();
    }
  }

  public testAgentVoice(agentId: AgentId): void {
    if (this.disposed) return;
    const agent = AGENTS_BY_ID[agentId];
    const sample = `Xin chào, tôi là ${agent.nameVi}. Hệ thống âm thanh tiếng Việt đã sẵn sàng phục vụ quy trình Android và Windows.`;
    this.stop();

    const profile =
      this.config.agentProfiles[agentId] || agent.defaultVoice;
    const prefix = profile.usePrefix ? profile.prefix : '';
    const chunks = prepareSpeechChunks(sample, prefix, 180);
    if (chunks.length === 0) return;

    this.queue.push({
      id: `test-${Date.now()}`,
      agentId,
      taskId: null,
      chunks,
      profile,
    });

    if (!this.isProcessing) {
      void this.processLoop();
    }
  }

  public stop(): void {
    this.queue = [];
    this.abortCurrentPlayback();
    this.clearSpeakingState();
  }

  public revive(): void {
    this.disposed = false;
  }

  public dispose(): void {
    this.disposed = true;
    this.stop();
  }

  private notifyQueueCount(): void {
    if (!this.currentSpeakingAgent) return;
    const agent = AGENTS_BY_ID[this.currentSpeakingAgent];
    // Preserve current chunk state while updating queue count only if idle isn't active
    void agent;
  }

  private abortCurrentPlayback(): void {
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  private clearSpeakingState(): void {
    if (this.currentSpeakingAgent) {
      const prev = this.currentSpeakingAgent;
      this.currentSpeakingAgent = null;
      this.callbacks.onAgentSpeakingChange(prev, false);
    }
    this.callbacks.onNowSpeakingChange({ ...IDLE_SPEAKING_STATE });
  }

  private async processLoop(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      while (!this.disposed && this.queue.length > 0) {
        const job = this.queue.shift()!;
        await this.playJob(job);
      }
    } finally {
      this.isProcessing = false;
      this.clearSpeakingState();
    }
  }

  private async fetchBridgeAudio(
    text: string,
    agentId: AgentId,
    profile: AgentVoiceProfile,
    signal: AbortSignal,
  ): Promise<Blob> {
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), 16000);
    const onAbort = () => timeoutController.abort();
    signal.addEventListener('abort', onAbort, { once: true });

    try {
      const resp = await fetch(this.config.bridgeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voiceId: profile.voiceId,
          speed: profile.speed,
          format: 'wav',
          agentId,
        }),
        signal: timeoutController.signal,
      });

      if (!resp.ok) {
        throw new Error(`Bridge HTTP ${resp.status}`);
      }
      const blob = await resp.blob();
      if (blob.size === 0) {
        throw new Error('Audio blob rỗng');
      }
      return blob;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    }
  }

  private playAudioBlob(blob: Blob, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }

      const objectUrl = URL.createObjectURL(blob);
      const audio = new Audio(objectUrl);
      this.activeObjectUrl = objectUrl;
      this.activeAudio = audio;

      const cleanup = () => {
        signal.removeEventListener('abort', onAbort);
        audio.onended = null;
        audio.onerror = null;
        if (this.activeAudio === audio) this.activeAudio = null;
        if (this.activeObjectUrl === objectUrl) this.activeObjectUrl = null;
        URL.revokeObjectURL(objectUrl);
      };

      const onAbort = () => {
        try {
          audio.pause();
          audio.src = '';
        } catch {
          // ignore
        }
        cleanup();
        reject(new DOMException('Aborted', 'AbortError'));
      };

      signal.addEventListener('abort', onAbort, { once: true });

      audio.onended = () => {
        cleanup();
        resolve();
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error('Không phát được tệp âm thanh từ CIT Voice'));
      };

      audio.play().catch((err) => {
        cleanup();
        reject(err instanceof Error ? err : new Error('Audio play failed'));
      });
    });
  }

  private playWebSpeech(
    text: string,
    profile: AgentVoiceProfile,
    signal: AbortSignal,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }

      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'vi-VN';
      utterance.rate = Math.min(1.5, Math.max(0.75, profile.speed));
      utterance.pitch = Math.min(1.4, Math.max(0.75, profile.pitch || 1.0));

      const voices = synth.getVoices();
      const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
      if (viVoice) {
        utterance.voice = viVoice;
      }

      let finished = false;
      const onAbort = () => {
        if (finished) return;
        finished = true;
        try {
          synth.cancel();
        } catch {
          // ignore
        }
        reject(new DOMException('Aborted', 'AbortError'));
      };

      signal.addEventListener('abort', onAbort, { once: true });

      utterance.onend = () => {
        if (finished) return;
        finished = true;
        signal.removeEventListener('abort', onAbort);
        resolve();
      };

      utterance.onerror = () => {
        if (finished) return;
        finished = true;
        signal.removeEventListener('abort', onAbort);
        resolve();
      };

      synth.speak(utterance);
    });
  }

  private async playJob(job: SpeechJob): Promise<void> {
    if (this.disposed) return;

    const agent = AGENTS_BY_ID[job.agentId];
    const controller = new AbortController();
    this.activeAbort = controller;

    if (this.currentSpeakingAgent && this.currentSpeakingAgent !== job.agentId) {
      this.callbacks.onAgentSpeakingChange(this.currentSpeakingAgent, false);
    }
    this.currentSpeakingAgent = job.agentId;
    this.callbacks.onAgentSpeakingChange(job.agentId, true);

    let useWebSpeechForRest = false;
    type PrefetchOutcome =
      | { ok: true; blob: Blob }
      | { ok: false; err: unknown };
    let prefetchedOutcomePromise: Promise<PrefetchOutcome> | null = null;

    try {
      for (let i = 0; i < job.chunks.length; i += 1) {
        if (this.disposed || controller.signal.aborted) break;
        const chunkText = job.chunks[i];

        if (!useWebSpeechForRest) {
          this.callbacks.onNowSpeakingChange({
            isSpeaking: true,
            agentId: job.agentId,
            agentNameVi: agent.nameVi,
            taskId: job.taskId,
            chunkIndex: i + 1,
            totalChunks: job.chunks.length,
            currentChunkText: chunkText,
            engine: 'cit-voice',
            queueLength: this.queue.length,
          });

          try {
            const currentPromise: Promise<PrefetchOutcome> =
              prefetchedOutcomePromise ||
              this.fetchBridgeAudio(
                chunkText,
                job.agentId,
                job.profile,
                controller.signal,
              ).then(
                (blob) => ({ ok: true as const, blob }),
                (err) => ({ ok: false as const, err }),
              );

            // Prefetch đoạn tiếp theo để giảm độ trễ nối câu (không tạo unhandled rejection).
            if (i + 1 < job.chunks.length) {
              prefetchedOutcomePromise = this.fetchBridgeAudio(
                job.chunks[i + 1],
                job.agentId,
                job.profile,
                controller.signal,
              ).then(
                (blob) => ({ ok: true as const, blob }),
                (err) => ({ ok: false as const, err }),
              );
            } else {
              prefetchedOutcomePromise = null;
            }

            const outcome = await currentPromise;
            if (!outcome.ok) {
              throw outcome.err instanceof Error
                ? outcome.err
                : new Error('Không kết nối được CIT Voice bridge');
            }
            if (controller.signal.aborted) break;
            await this.playAudioBlob(outcome.blob, controller.signal);
            continue;
          } catch (err) {
            prefetchedOutcomePromise = null;
            if (controller.signal.aborted) break;
            if (!this.config.useWebSpeechFallback) {
              this.callbacks.onVoiceEvent?.(
                'warning',
                job.agentId,
                `CIT Voice chưa sẵn sàng (${err instanceof Error ? err.message : 'offline'}).`,
              );
              break;
            }
            useWebSpeechForRest = true;
            this.callbacks.onVoiceEvent?.(
              'info',
              job.agentId,
              'CIT Voice bridge offline — tự động chuyển sang giọng trình duyệt (Web Speech API).',
            );
          }
        }

        if (useWebSpeechForRest && this.config.useWebSpeechFallback) {
          this.callbacks.onNowSpeakingChange({
            isSpeaking: true,
            agentId: job.agentId,
            agentNameVi: agent.nameVi,
            taskId: job.taskId,
            chunkIndex: i + 1,
            totalChunks: job.chunks.length,
            currentChunkText: chunkText,
            engine: 'web-speech',
            queueLength: this.queue.length,
          });
          await this.playWebSpeech(chunkText, job.profile, controller.signal);
        }
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        this.callbacks.onVoiceEvent?.(
          'warning',
          job.agentId,
          `Lỗi phát giọng nói: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    } finally {
      if (this.activeAbort === controller) {
        this.activeAbort = null;
      }
      if (this.currentSpeakingAgent === job.agentId) {
        this.currentSpeakingAgent = null;
        this.callbacks.onAgentSpeakingChange(job.agentId, false);
      }
    }
  }
}
