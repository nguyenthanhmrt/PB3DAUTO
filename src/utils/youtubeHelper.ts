export type YouTubeMediaRef =
  | { kind: 'video'; videoId: string; playlistId?: string }
  | { kind: 'playlist'; playlistId: string };

export interface YouTubeTrack {
  id: string;
  title: string;
  input: string;
  ref: YouTubeMediaRef;
  isCustom?: boolean;
}

export interface PersistedYouTubeState {
  customTracks: YouTubeTrack[];
  activeTrackId: string;
  volume: number;
  audioOnlyMode: boolean;
}

export const STORAGE_KEY_YOUTUBE = 'ai_dept_youtube_player_v1';

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_REGEX = /^[a-zA-Z0-9_-]{10,64}$/;

export const DEFAULT_YOUTUBE_PRESETS: YouTubeTrack[] = [
  {
    id: 'preset-lofi-girl',
    title: 'Lofi Girl · Coding Beats',
    input: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    ref: { kind: 'video', videoId: 'jfKfPfyJRdk' },
  },
  {
    id: 'preset-synthwave',
    title: 'Synthwave Radio · Cyberpunk Focus',
    input: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
    ref: { kind: 'video', videoId: '4xDzrJKXOOY' },
  },
  {
    id: 'preset-chillhop',
    title: 'Chillhop Radio · Jazzy Lofi',
    input: 'https://www.youtube.com/watch?v=7NOSDKb0HlU',
    ref: { kind: 'video', videoId: '7NOSDKb0HlU' },
  },
  {
    id: 'preset-jazz-piano',
    title: 'Relaxing Jazz Piano · Cafe Study',
    input: 'https://www.youtube.com/watch?v=Dx5qFachd3A',
    ref: { kind: 'video', videoId: 'Dx5qFachd3A' },
  },
  {
    id: 'preset-dark-ambient',
    title: 'Lofi Dark Ambient · Deep Work',
    input: 'https://www.youtube.com/watch?v=S_MOd40zlYU',
    ref: { kind: 'video', videoId: 'S_MOd40zlYU' },
  },
];

const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
  'www.youtu.be',
]);

export function parseYouTubeInput(raw: string): YouTubeMediaRef | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (VIDEO_ID_REGEX.test(trimmed)) {
    return { kind: 'video', videoId: trimmed };
  }

  let normalized = trimmed;
  if (
    !/^https?:\/\//i.test(normalized) &&
    (/^(www\.)?(m\.)?(music\.)?youtube(-nocookie)?\.com\//i.test(normalized) ||
      /^(www\.)?youtu\.be\//i.test(normalized))
  ) {
    normalized = `https://${normalized}`;
  }

  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(host)) {
    return null;
  }

  const listParam = url.searchParams.get('list')?.trim() || '';
  const validList = PLAYLIST_ID_REGEX.test(listParam) ? listParam : undefined;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const seg = url.pathname.split('/').filter(Boolean)[0] || '';
    if (VIDEO_ID_REGEX.test(seg)) {
      return validList
        ? { kind: 'video', videoId: seg, playlistId: validList }
        : { kind: 'video', videoId: seg };
    }
    return null;
  }

  const path = url.pathname;
  const vParam = url.searchParams.get('v')?.trim() || '';
  if (VIDEO_ID_REGEX.test(vParam)) {
    return validList
      ? { kind: 'video', videoId: vParam, playlistId: validList }
      : { kind: 'video', videoId: vParam };
  }

  const segments = path.split('/').filter(Boolean);
  if (
    segments.length >= 2 &&
    (segments[0] === 'live' ||
      segments[0] === 'shorts' ||
      segments[0] === 'embed' ||
      segments[0] === 'v')
  ) {
    const candidateId = segments[1];
    if (VIDEO_ID_REGEX.test(candidateId)) {
      return validList
        ? { kind: 'video', videoId: candidateId, playlistId: validList }
        : { kind: 'video', videoId: candidateId };
    }
  }

  if (segments[0] === 'playlist' && validList) {
    return { kind: 'playlist', playlistId: validList };
  }

  if (validList) {
    return { kind: 'playlist', playlistId: validList };
  }

  return null;
}

export function buildYouTubeEmbedUrl(
  ref: YouTubeMediaRef,
  opts?: {
    autoplay?: boolean;
    loop?: boolean;
    muted?: boolean;
    origin?: string;
  },
): string {
  const params = new URLSearchParams();
  params.set('enablejsapi', '1');
  params.set('rel', '0');
  params.set('modestbranding', '1');
  params.set('playsinline', '1');

  if (opts?.autoplay) {
    params.set('autoplay', '1');
  }
  if (opts?.muted) {
    params.set('mute', '1');
  }

  const resolvedOrigin =
    opts?.origin !== undefined
      ? opts.origin
      : typeof window !== 'undefined' &&
          window.location?.origin &&
          /^https?:\/\//i.test(window.location.origin)
        ? window.location.origin
        : '';
  if (resolvedOrigin) {
    params.set('origin', resolvedOrigin);
  }

  if (ref.kind === 'playlist') {
    params.set('listType', 'playlist');
    params.set('list', ref.playlistId);
    if (opts?.loop) {
      params.set('loop', '1');
    }
    return `https://www.youtube.com/embed/videoseries?${params.toString()}`;
  }

  if (ref.playlistId) {
    params.set('list', ref.playlistId);
  }
  if (opts?.loop) {
    params.set('loop', '1');
    if (!ref.playlistId) {
      params.set('playlist', ref.videoId);
    }
  }

  return `https://www.youtube.com/embed/${ref.videoId}?${params.toString()}`;
}

export function buildYouTubeWatchUrl(ref: YouTubeMediaRef): string {
  if (ref.kind === 'playlist') {
    return `https://www.youtube.com/playlist?list=${encodeURIComponent(ref.playlistId)}`;
  }
  if (ref.playlistId) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(ref.videoId)}&list=${encodeURIComponent(ref.playlistId)}`;
  }
  return `https://www.youtube.com/watch?v=${encodeURIComponent(ref.videoId)}`;
}

export function getYouTubeThumbnailUrl(ref: YouTubeMediaRef): string | null {
  if (ref.kind !== 'video') return null;
  return `https://i.ytimg.com/vi/${ref.videoId}/hqdefault.jpg`;
}

export function safeLoadYouTubeState(): PersistedYouTubeState {
  const defaults: PersistedYouTubeState = {
    customTracks: [],
    activeTrackId: DEFAULT_YOUTUBE_PRESETS[0].id,
    volume: 70,
    audioOnlyMode: false,
  };
  if (typeof window === 'undefined') return defaults;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_YOUTUBE);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedYouTubeState>;

    const customTracks = Array.isArray(parsed.customTracks)
      ? parsed.customTracks.filter(
          (t): t is YouTubeTrack =>
            Boolean(
              t &&
                typeof t.id === 'string' &&
                typeof t.title === 'string' &&
                typeof t.input === 'string' &&
                t.ref &&
                typeof t.ref === 'object',
            ),
        )
      : [];

    const allIds = new Set([
      ...DEFAULT_YOUTUBE_PRESETS.map((t) => t.id),
      ...customTracks.map((t) => t.id),
    ]);

    const activeTrackId =
      typeof parsed.activeTrackId === 'string' && allIds.has(parsed.activeTrackId)
        ? parsed.activeTrackId
        : defaults.activeTrackId;

    const volume =
      typeof parsed.volume === 'number' &&
      Number.isFinite(parsed.volume) &&
      parsed.volume >= 0 &&
      parsed.volume <= 100
        ? Math.round(parsed.volume)
        : defaults.volume;

    return {
      customTracks,
      activeTrackId,
      volume,
      audioOnlyMode: Boolean(parsed.audioOnlyMode),
    };
  } catch {
    return defaults;
  }
}

export function saveYouTubeState(state: PersistedYouTubeState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(STORAGE_KEY_YOUTUBE, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
