import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ExternalLink,
  Eye,
  EyeOff,
  ListMusic,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeWatchUrl,
  DEFAULT_YOUTUBE_PRESETS,
  getYouTubeThumbnailUrl,
  parseYouTubeInput,
  safeLoadYouTubeState,
  saveYouTubeState,
  YouTubeTrack,
} from '../utils/youtubeHelper';

interface YouTubeMiniPlayerProps {
  minimized: boolean;
  onPlayingChange?: (playing: boolean, trackTitle: string) => void;
}

export const YouTubeMiniPlayer: React.FC<YouTubeMiniPlayerProps> = ({
  minimized,
  onPlayingChange,
}) => {
  const initialState = useMemo(() => safeLoadYouTubeState(), []);

  const [customTracks, setCustomTracks] = useState<YouTubeTrack[]>(
    initialState.customTracks,
  );
  const [activeTrackId, setActiveTrackId] = useState<string>(
    initialState.activeTrackId,
  );
  const [volume, setVolume] = useState<number>(initialState.volume);
  const [muted, setMuted] = useState<boolean>(false);
  const [audioOnlyMode, setAudioOnlyMode] = useState<boolean>(
    initialState.audioOnlyMode,
  );
  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [urlInput, setUrlInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [adHocTrack, setAdHocTrack] = useState<YouTubeTrack | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const allTracks = useMemo(
    () => [...customTracks, ...DEFAULT_YOUTUBE_PRESETS],
    [customTracks],
  );

  const activeTrack = useMemo(() => {
    if (adHocTrack && adHocTrack.id === activeTrackId) {
      return adHocTrack;
    }
    return (
      allTracks.find((t) => t.id === activeTrackId) || DEFAULT_YOUTUBE_PRESETS[0]
    );
  }, [adHocTrack, activeTrackId, allTracks]);

  const sendCommand = useCallback(
    (func: string, args: unknown[] = []) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(
          JSON.stringify({
            event: 'command',
            func,
            args,
          }),
          '*',
        );
      } catch {
        // Ignore cross-origin transient message errors before iframe readiness
      }
    },
    [],
  );

  // Persist user custom tracks, active preset ID, volume & audio-only mode.
  useEffect(() => {
    if (adHocTrack && activeTrackId === adHocTrack.id) return;
    saveYouTubeState({
      customTracks,
      activeTrackId,
      volume,
      audioOnlyMode,
    });
  }, [customTracks, activeTrackId, volume, audioOnlyMode, adHocTrack]);

  // Notify HUD dock pill so user sees active playback even while minimized.
  useEffect(() => {
    onPlayingChange?.(isPlaying, activeTrack.title);
  }, [isPlaying, activeTrack.title, onPlayingChange]);

  // Listen to YouTube IFrame API state messages.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        typeof event.origin === 'string' &&
        !event.origin.includes('youtube.com') &&
        !event.origin.includes('youtube-nocookie.com')
      ) {
        return;
      }
      if (typeof event.data !== 'string') return;
      try {
        const payload = JSON.parse(event.data) as {
          event?: string;
          info?: { playerState?: number } | number;
        };
        if (payload.event === 'onStateChange' && typeof payload.info === 'number') {
          if (payload.info === 1) {
            setIsPlaying(true);
            setHasStarted(true);
          } else if (payload.info === 2 || payload.info === 0) {
            setIsPlaying(false);
          }
        } else if (
          payload.event === 'infoDelivery' &&
          payload.info &&
          typeof payload.info === 'object' &&
          typeof payload.info.playerState === 'number'
        ) {
          if (payload.info.playerState === 1) {
            setIsPlaying(true);
            setHasStarted(true);
          } else if (
            payload.info.playerState === 2 ||
            payload.info.playerState === 0
          ) {
            setIsPlaying(false);
          }
        }
      } catch {
        // Non-JSON message from external frame
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const embedUrl = useMemo(
    () =>
      buildYouTubeEmbedUrl(activeTrack.ref, {
        autoplay: hasStarted,
        loop: true,
        muted: false,
      }),
    [activeTrack.ref, hasStarted],
  );

  const watchUrl = useMemo(
    () => buildYouTubeWatchUrl(activeTrack.ref),
    [activeTrack.ref],
  );

  const thumbUrl = useMemo(
    () => getYouTubeThumbnailUrl(activeTrack.ref),
    [activeTrack.ref],
  );

  const handleIframeLoad = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      try {
        win.postMessage(
          JSON.stringify({ event: 'listening', id: 'pb3d-yt-player' }),
          '*',
        );
      } catch {
        // ignore
      }
    }
    sendCommand('setVolume', [volume]);
    if (muted) {
      sendCommand('mute');
    } else {
      sendCommand('unMute');
    }
    if (hasStarted && isPlaying) {
      sendCommand('playVideo');
    }
  };

  const selectTrack = (track: YouTubeTrack) => {
    setErrorMsg('');
    setAdHocTrack(null);
    setActiveTrackId(track.id);
    setHasStarted(true);
    setIsPlaying(true);
  };

  const parseAndCreateCustomTrack = (): YouTubeTrack | null => {
    const parsed = parseYouTubeInput(urlInput);
    if (!parsed) {
      setErrorMsg(
        'Link hoặc ID YouTube không hợp lệ (hỗ trợ watch?v=, youtu.be/, live/, playlist?list=, hoặc ID 11 ký tự).',
      );
      return null;
    }
    setErrorMsg('');
    const labelSuffix =
      parsed.kind === 'video' ? parsed.videoId : `Playlist ${parsed.playlistId.slice(0, 8)}`;
    return {
      id: `yt-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: `YouTube · ${labelSuffix}`,
      input: urlInput.trim(),
      ref: parsed,
      isCustom: true,
    };
  };

  const handlePlayInput = (e: React.FormEvent) => {
    e.preventDefault();
    const created = parseAndCreateCustomTrack();
    if (!created) return;
    setAdHocTrack(created);
    setActiveTrackId(created.id);
    setHasStarted(true);
    setIsPlaying(true);
  };

  const handleSaveInput = () => {
    const created = parseAndCreateCustomTrack();
    if (!created) return;
    const existing = allTracks.find(
      (t) =>
        t.ref.kind === created.ref.kind &&
        ((t.ref.kind === 'video' &&
          created.ref.kind === 'video' &&
          t.ref.videoId === created.ref.videoId) ||
          (t.ref.kind === 'playlist' &&
            created.ref.kind === 'playlist' &&
            t.ref.playlistId === created.ref.playlistId)),
    );
    if (existing) {
      selectTrack(existing);
      setUrlInput('');
      return;
    }
    setAdHocTrack(null);
    setCustomTracks((prev) => [created, ...prev].slice(0, 12));
    setActiveTrackId(created.id);
    setHasStarted(true);
    setIsPlaying(true);
    setUrlInput('');
  };

  const handleDeleteCustom = (trackId: string) => {
    setCustomTracks((prev) => prev.filter((t) => t.id !== trackId));
    if (activeTrackId === trackId) {
      setActiveTrackId(DEFAULT_YOUTUBE_PRESETS[0].id);
    }
  };

  const handleTogglePlay = () => {
    if (!hasStarted) {
      setHasStarted(true);
      setIsPlaying(true);
      return;
    }
    if (isPlaying) {
      sendCommand('pauseVideo');
      setIsPlaying(false);
    } else {
      sendCommand('playVideo');
      setIsPlaying(true);
    }
  };

  const handleStepTrack = (delta: -1 | 1) => {
    const idx = allTracks.findIndex((t) => t.id === activeTrack.id);
    const nextIdx =
      idx < 0
        ? 0
        : (idx + delta + allTracks.length) % allTracks.length;
    selectTrack(allTracks[nextIdx]);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    sendCommand(next ? 'mute' : 'unMute');
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.min(100, Math.max(0, Math.round(nextVol)));
    setVolume(clamped);
    if (clamped > 0 && muted) {
      setMuted(false);
      sendCommand('unMute');
    }
    sendCommand('setVolume', [clamped]);
  };

  const hideIframeOffscreen = minimized || audioOnlyMode;

  return (
    <div
      className={
        minimized
          ? 'h-0 overflow-visible'
          : 'flex-1 min-h-0 flex flex-col gap-2 p-2.5 overflow-y-auto tactical-scroll text-xs'
      }
    >
      {/* Thanh nhập link hoặc ID YouTube */}
      {!minimized && (
        <form onSubmit={handlePlayInput} className="space-y-1 shrink-0">
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Dán link / ID YouTube (video, live, playlist)..."
              aria-label="URL hoặc ID YouTube"
              className="flex-1 min-w-0 rounded-lg glass-input px-2 py-1 text-[11px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              className="px-2 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[10.5px] font-bold shrink-0 transition"
              title="Phát link vừa dán"
            >
              Phát
            </button>
            <button
              type="button"
              onClick={handleSaveInput}
              className="p-1.5 rounded-lg glass-subcard hover:border-cyan-400/60 text-cyan-200 shrink-0 transition"
              title="Lưu vào danh sách nhạc riêng"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
            </button>
          </div>
          {errorMsg && (
            <div className="text-[10px] text-rose-300 bg-rose-950/40 border border-rose-400/40 rounded px-2 py-1">
              {errorMsg}
            </div>
          )}
        </form>
      )}

      {/* Thẻ Audio-Only gọn nhẹ khi người dùng chọn Ẩn hình */}
      {!minimized && audioOnlyMode && (
        <div className="p-2 rounded-lg glass-subcard border border-rose-400/35 flex items-center gap-2.5 shrink-0">
          {thumbUrl && (
            <img
              src={thumbUrl}
              alt={activeTrack.title}
              className="w-12 h-9 rounded object-cover border border-white/15 shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {isPlaying && (
                <div className="flex items-end gap-0.5 h-3 shrink-0">
                  <span className="w-0.5 h-2.5 bg-rose-400 rounded-full voice-bar-1" />
                  <span className="w-0.5 h-3 bg-cyan-300 rounded-full voice-bar-2" />
                  <span className="w-0.5 h-2 bg-rose-300 rounded-full voice-bar-3" />
                </div>
              )}
              <span className="text-[11px] font-bold text-slate-100 truncate">
                {activeTrack.title}
              </span>
            </div>
            <div className="text-[10px] text-slate-300/80">
              {isPlaying
                ? 'Đang phát chế độ Chỉ Nhạc Nền'
                : 'Sẵn sàng · Bấm Phát để nghe nhạc nền'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAudioOnlyMode(false)}
            className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-slate-100 flex items-center gap-1 shrink-0"
          >
            <Eye className="w-3 h-3" />
            <span>Hiện hình</span>
          </button>
        </div>
      )}

      {/* Khung YouTube IFrame luôn được mount cố định để không ngắt nhạc khi thu nhỏ / ẩn video */}
      <div
        className={
          hideIframeOffscreen
            ? 'fixed -left-[9999px] top-0 w-[200px] h-[112px] opacity-0 pointer-events-none'
            : 'relative w-full aspect-video max-h-[168px] rounded-lg overflow-hidden bg-black/60 border border-white/15 shrink-0'
        }
      >
        <iframe
          ref={iframeRef}
          src={embedUrl}
          title={activeTrack.title}
          onLoad={handleIframeLoad}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>

      {/* Thanh điều khiển phát nhạc & âm lượng */}
      {!minimized && (
        <>
          <div className="p-2 rounded-lg glass-subcard space-y-1.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() => handleStepTrack(-1)}
                  className="p-1 rounded hover:bg-white/15 text-slate-200 transition"
                  title="Bài trước"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="px-2.5 py-1 rounded-md bg-rose-500 hover:bg-rose-400 text-white text-[10.5px] font-bold flex items-center gap-1 transition"
                  title={isPlaying ? 'Tạm dừng' : 'Phát nhạc YouTube'}
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3 h-3 fill-current" />
                      <span>Dừng</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" />
                      <span>Phát</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleStepTrack(1)}
                  className="p-1 rounded hover:bg-white/15 text-slate-200 transition"
                  title="Bài kế tiếp"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAudioOnlyMode((v) => !v)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border flex items-center gap-1 transition ${
                    audioOnlyMode
                      ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100'
                      : 'glass-subcard text-slate-200 hover:text-white'
                  }`}
                  title={
                    audioOnlyMode
                      ? 'Hiện lại khung video YouTube'
                      : 'Ẩn khung video — chỉ giữ tiếng để đỡ rối'
                  }
                >
                  {audioOnlyMode ? (
                    <Eye className="w-3 h-3" />
                  ) : (
                    <EyeOff className="w-3 h-3" />
                  )}
                  <span>{audioOnlyMode ? 'Hiện video' : 'Chỉ tiếng'}</span>
                </button>
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-1.5 py-0.5 rounded glass-subcard hover:border-rose-400/60 text-[10px] text-slate-200 hover:text-rose-200 flex items-center gap-1 transition"
                  title="Mở video gốc trên YouTube (nếu video chặn nhúng iframe)"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>YT</span>
                </a>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5 border-t border-white/10">
              <button
                type="button"
                onClick={handleToggleMute}
                className="text-slate-200 hover:text-cyan-300 p-0.5 shrink-0"
                title={muted ? 'Bật tiếng YouTube' : 'Tắt tiếng YouTube'}
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Âm lượng nhạc YouTube"
                className="flex-1 accent-rose-400 cursor-pointer h-1.5"
              />
              <span className="font-mono text-[10px] text-slate-300 w-7 text-right tabular-nums">
                {muted ? 0 : volume}%
              </span>
            </div>
          </div>

          {/* Kênh nhạc Focus gợi ý & đã lưu */}
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-300">
              <ListMusic className="w-3 h-3 text-rose-300" />
              <span>Kênh nhạc tập trung &amp; đã lưu ({allTracks.length})</span>
            </div>
            <div className="space-y-1">
              {allTracks.map((track) => {
                const isSelected = track.id === activeTrack.id;
                return (
                  <div
                    key={track.id}
                    className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-md border text-[10.5px] transition ${
                      isSelected
                        ? 'bg-rose-500/20 border-rose-400/55 text-rose-100'
                        : 'glass-subcard text-slate-200 hover:border-white/30'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectTrack(track)}
                      className="flex-1 min-w-0 text-left flex items-center gap-1.5 truncate"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isSelected && isPlaying
                            ? 'bg-rose-400 animate-ping'
                            : isSelected
                              ? 'bg-rose-400'
                              : 'bg-slate-400/60'
                        }`}
                      />
                      <span className="truncate font-medium">{track.title}</span>
                    </button>
                    {track.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(track.id)}
                        className="text-slate-400 hover:text-rose-300 p-0.5 shrink-0"
                        title="Xóa khỏi danh sách đã lưu"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
