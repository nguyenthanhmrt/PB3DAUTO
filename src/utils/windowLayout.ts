import {
  HudWindowId,
  HudWindowSizePreset,
  HudWindowState,
} from '../types/agent';

export const STORAGE_KEY_WINDOWS = 'ai_dept_windows_v1';

export const HUD_WINDOW_ORDER: readonly HudWindowId[] = [
  'dispatch',
  'taskMonitor',
  'inspector',
  'logs',
  'youtube',
  'reviewCouncil',
  'afterSales',
  'liveSession',
  'consultation',
] as const;

export interface HudWindowMeta {
  id: HudWindowId;
  label: string;
  shortLabel: string;
  minWidth: number;
  minHeight: number;
  maxWidth: number;
  maxHeight: number;
  presets: Record<HudWindowSizePreset, { width: number; height: number }>;
}

export const HUD_WINDOW_META: Record<HudWindowId, HudWindowMeta> = {
  dispatch: {
    id: 'dispatch',
    label: 'Điều Phối & Hàng Đợi',
    shortLabel: 'Điều Phối',
    minWidth: 260,
    minHeight: 260,
    maxWidth: 520,
    maxHeight: 820,
    presets: {
      sm: { width: 280, height: 420 },
      md: { width: 310, height: 540 },
      lg: { width: 380, height: 680 },
    },
  },
  taskMonitor: {
    id: 'taskMonitor',
    label: 'Nhiệm Vụ & Chi Tiết AI Agents',
    shortLabel: 'Nhiệm Vụ & AI',
    minWidth: 290,
    minHeight: 240,
    maxWidth: 760,
    maxHeight: 820,
    presets: {
      sm: { width: 320, height: 320 },
      md: { width: 410, height: 430 },
      lg: { width: 560, height: 580 },
    },
  },
  inspector: {
    id: 'inspector',
    label: 'Báo Cáo 9 Bước & QA/Duyệt',
    shortLabel: 'Báo Cáo & QA',
    minWidth: 290,
    minHeight: 240,
    maxWidth: 720,
    maxHeight: 820,
    presets: {
      sm: { width: 335, height: 290 },
      md: { width: 385, height: 410 },
      lg: { width: 500, height: 580 },
    },
  },
  logs: {
    id: 'logs',
    label: 'Nhật Ký Hệ Thống Trực Tiếp',
    shortLabel: 'Nhật Ký',
    minWidth: 280,
    minHeight: 200,
    maxWidth: 760,
    maxHeight: 680,
    presets: {
      sm: { width: 340, height: 240 },
      md: { width: 440, height: 310 },
      lg: { width: 600, height: 440 },
    },
  },
  youtube: {
    id: 'youtube',
    label: 'Nhạc YouTube · Mini Player',
    shortLabel: 'Nhạc YouTube',
    minWidth: 260,
    minHeight: 190,
    maxWidth: 560,
    maxHeight: 560,
    presets: {
      sm: { width: 295, height: 215 },
      md: { width: 340, height: 325 },
      lg: { width: 430, height: 420 },
    },
  },
  reviewCouncil: {
    id: 'reviewCouncil',
    label: 'Hội Đồng Tổng Duyệt',
    shortLabel: 'Tổng Duyệt',
    minWidth: 380,
    minHeight: 340,
    maxWidth: 820,
    maxHeight: 780,
    presets: {
      sm: { width: 440, height: 420 },
      md: { width: 560, height: 540 },
      lg: { width: 720, height: 660 },
    },
  },
  afterSales: {
    id: 'afterSales',
    label: 'Bảo Hành & Bảo Trì',
    shortLabel: 'Bảo Hành',
    minWidth: 390,
    minHeight: 350,
    maxWidth: 860,
    maxHeight: 800,
    presets: {
      sm: { width: 460, height: 440 },
      md: { width: 590, height: 560 },
      lg: { width: 760, height: 680 },
    },
  },
  liveSession: {
    id: 'liveSession',
    label: 'Live Local Session · CLI Hooks',
    shortLabel: 'Live Session',
    minWidth: 330,
    minHeight: 360,
    maxWidth: 560,
    maxHeight: 820,
    presets: {
      sm: { width: 340, height: 480 },
      md: { width: 390, height: 580 },
      lg: { width: 480, height: 700 },
    },
  },
  consultation: {
    id: 'consultation',
    label: 'Tư Vấn & Tiếp Nhận (B0)',
    shortLabel: 'Tư Vấn B0',
    minWidth: 400,
    minHeight: 360,
    maxWidth: 880,
    maxHeight: 820,
    presets: {
      sm: { width: 480, height: 460 },
      md: { width: 620, height: 580 },
      lg: { width: 780, height: 700 },
    },
  },
};

const TOP_MIN_Y = 56;
const EDGE_PADDING = 6;
const VISIBLE_HEADER_GUARD_PX = 160;
const BOTTOM_TITLE_GUARD_PX = 44;

export function createDefaultWindowLayout(
  viewportW = 1440,
  viewportH = 900,
): Record<HudWindowId, HudWindowState> {
  const safeW = Math.max(640, viewportW || 1440);
  const safeH = Math.max(540, viewportH || 900);
  const compactViewport = safeW < 1360 || safeH < 780;

  const topY = compactViewport ? 142 : 144;
  const bottomLimit = Math.max(
    topY + 260,
    safeH - (compactViewport ? 84 : 92),
  );
  const usableH = bottomLimit - topY;
  const gap = compactViewport ? 10 : 12;

  const dispatchW = compactViewport ? 280 : 305;
  const dispatchH = Math.min(compactViewport ? 500 : 580, usableH);

  const inspectorW = compactViewport ? 340 : 360;
  const youtubeW = compactViewport ? 306 : 325;
  const youtubeH = Math.min(
    compactViewport ? 202 : 254,
    Math.max(190, Math.floor(usableH * 0.39)),
  );
  const inspectorH = Math.min(
    compactViewport ? 290 : 410,
    Math.max(240, usableH - youtubeH - gap),
  );
  const youtubeY = topY + inspectorH + gap;

  const maxCenterW = Math.max(
    290,
    safeW - dispatchW - inspectorW - gap * 4,
  );
  const taskMonitorW = Math.min(compactViewport ? 330 : 395, maxCenterW);
  const taskMonitorH = Math.min(compactViewport ? 330 : 410, usableH);

  const logsW = Math.min(440, safeW - 48);
  const logsH = Math.min(265, usableH);

  const raw: Record<HudWindowId, HudWindowState> = {
    dispatch: {
      id: 'dispatch',
      visible: true,
      minimized: false,
      x: 12,
      y: topY,
      width: dispatchW,
      height: dispatchH,
      zIndex: 1,
    },
    taskMonitor: {
      id: 'taskMonitor',
      visible: true,
      minimized: false,
      x: 12 + dispatchW + gap,
      y: topY,
      width: taskMonitorW,
      height: taskMonitorH,
      zIndex: 2,
    },
    inspector: {
      id: 'inspector',
      visible: true,
      minimized: false,
      x: safeW - inspectorW - 12,
      y: topY,
      width: inspectorW,
      height: inspectorH,
      zIndex: 3,
    },
    youtube: {
      id: 'youtube',
      visible: true,
      minimized: false,
      x: safeW - youtubeW - 12,
      y: youtubeY,
      width: youtubeW,
      height: youtubeH,
      zIndex: 4,
    },
    logs: {
      id: 'logs',
      visible: false,
      minimized: false,
      x: Math.round((safeW - logsW) / 2),
      y: Math.max(topY, bottomLimit - logsH),
      width: logsW,
      height: logsH,
      zIndex: 5,
    },
    reviewCouncil: {
      id: 'reviewCouncil',
      visible: false,
      minimized: false,
      x: Math.max(16, Math.round((safeW - Math.min(560, safeW - 48)) / 2)),
      y: topY + 10,
      width: Math.min(560, safeW - 48),
      height: Math.min(540, Math.max(360, usableH - 20)),
      zIndex: 6,
    },
    afterSales: {
      id: 'afterSales',
      visible: false,
      minimized: false,
      x: Math.max(16, Math.round((safeW - Math.min(590, safeW - 48)) / 2) + 20),
      y: topY + 22,
      width: Math.min(590, safeW - 48),
      height: Math.min(560, Math.max(370, usableH - 32)),
      zIndex: 7,
    },
    liveSession: {
      id: 'liveSession',
      visible: false,
      minimized: false,
      x: safeW - Math.min(390, safeW - 36) - 12,
      y: topY,
      width: Math.min(390, safeW - 36),
      height: Math.min(580, usableH),
      zIndex: 8,
    },
    consultation: {
      id: 'consultation',
      visible: false,
      minimized: false,
      x: Math.max(16, Math.round((safeW - Math.min(620, safeW - 48)) / 2)),
      y: topY + 8,
      width: Math.min(620, safeW - 48),
      height: Math.min(580, Math.max(380, usableH - 16)),
      zIndex: 9,
    },
  };

  return clampAllWindowsToViewport(raw, safeW, safeH);
}

export function clampWindowToViewport(
  win: HudWindowState,
  viewportW: number,
  viewportH: number,
): HudWindowState {
  const meta = HUD_WINDOW_META[win.id];
  const safeW = Math.max(360, viewportW || 1440);
  const safeH = Math.max(360, viewportH || 900);

  const maxAllowedW = Math.max(
    meta.minWidth,
    Math.min(meta.maxWidth, safeW - EDGE_PADDING * 2),
  );
  const maxAllowedH = Math.max(
    meta.minHeight,
    Math.min(meta.maxHeight, safeH - TOP_MIN_Y - 12),
  );

  const width = Math.round(
    Math.min(maxAllowedW, Math.max(meta.minWidth, win.width)),
  );
  const height = Math.round(
    Math.min(maxAllowedH, Math.max(meta.minHeight, win.height)),
  );

  const maxX = Math.max(
    EDGE_PADDING,
    safeW - Math.min(width, VISIBLE_HEADER_GUARD_PX),
  );
  const maxY = Math.max(TOP_MIN_Y, safeH - BOTTOM_TITLE_GUARD_PX);

  // Pull completely off-screen right/left edges back comfortably into viewport when room exists.
  const preferredMaxX = Math.max(EDGE_PADDING, safeW - width - EDGE_PADDING);
  const clampedX = Math.round(
    Math.min(
      win.x > safeW - 60 ? preferredMaxX : maxX,
      Math.max(EDGE_PADDING, win.x),
    ),
  );
  const clampedY = Math.round(
    Math.min(maxY, Math.max(TOP_MIN_Y, win.y)),
  );

  return {
    ...win,
    width,
    height,
    x: clampedX,
    y: clampedY,
  };
}

export function clampAllWindowsToViewport(
  layout: Record<HudWindowId, HudWindowState>,
  viewportW: number,
  viewportH: number,
): Record<HudWindowId, HudWindowState> {
  const next = {} as Record<HudWindowId, HudWindowState>;
  for (const id of HUD_WINDOW_ORDER) {
    next[id] = clampWindowToViewport(layout[id], viewportW, viewportH);
  }
  return next;
}

export function normalizeWindowZIndices(
  layout: Record<HudWindowId, HudWindowState>,
): Record<HudWindowId, HudWindowState> {
  const sorted = [...HUD_WINDOW_ORDER].sort(
    (a, b) => (layout[a]?.zIndex ?? 0) - (layout[b]?.zIndex ?? 0),
  );
  const next = { ...layout };
  sorted.forEach((id, idx) => {
    next[id] = {
      ...next[id],
      zIndex: idx + 1,
    };
  });
  return next;
}

export function bringWindowToFront(
  layout: Record<HudWindowId, HudWindowState>,
  id: HudWindowId,
): Record<HudWindowId, HudWindowState> {
  const others = HUD_WINDOW_ORDER.filter((k) => k !== id).sort(
    (a, b) => layout[a].zIndex - layout[b].zIndex,
  );
  const next = { ...layout };
  others.forEach((k, idx) => {
    next[k] = { ...next[k], zIndex: idx + 1 };
  });
  next[id] = { ...next[id], zIndex: HUD_WINDOW_ORDER.length };
  return next;
}

export function applyWindowSizePreset(
  layout: Record<HudWindowId, HudWindowState>,
  id: HudWindowId,
  preset: HudWindowSizePreset,
  viewportW: number,
  viewportH: number,
): Record<HudWindowId, HudWindowState> {
  const size = HUD_WINDOW_META[id].presets[preset];
  const cur = layout[id];
  const safeW = Math.max(360, viewportW || 1440);
  const nextX =
    cur.x + size.width > safeW - EDGE_PADDING
      ? Math.max(EDGE_PADDING, safeW - size.width - EDGE_PADDING)
      : cur.x;

  const updated = clampWindowToViewport(
    {
      ...cur,
      minimized: false,
      visible: true,
      width: size.width,
      height: size.height,
      x: nextX,
    },
    viewportW,
    viewportH,
  );

  return bringWindowToFront(
    {
      ...layout,
      [id]: updated,
    },
    id,
  );
}

export function safeLoadWindowLayout(
  viewportW = 1440,
  viewportH = 900,
): Record<HudWindowId, HudWindowState> {
  const defaults = createDefaultWindowLayout(viewportW, viewportH);
  if (typeof window === 'undefined') return defaults;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_WINDOWS);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<
      Record<HudWindowId, Partial<HudWindowState>>
    >;

    const merged = { ...defaults };
    for (const id of HUD_WINDOW_ORDER) {
      const saved = parsed[id];
      if (!saved || typeof saved !== 'object') continue;
      merged[id] = {
        ...defaults[id],
        visible:
          typeof saved.visible === 'boolean'
            ? saved.visible
            : defaults[id].visible,
        minimized:
          typeof saved.minimized === 'boolean'
            ? saved.minimized
            : defaults[id].minimized,
        x: typeof saved.x === 'number' && Number.isFinite(saved.x) ? saved.x : defaults[id].x,
        y: typeof saved.y === 'number' && Number.isFinite(saved.y) ? saved.y : defaults[id].y,
        width:
          typeof saved.width === 'number' && Number.isFinite(saved.width)
            ? saved.width
            : defaults[id].width,
        height:
          typeof saved.height === 'number' && Number.isFinite(saved.height)
            ? saved.height
            : defaults[id].height,
        zIndex:
          typeof saved.zIndex === 'number' && Number.isFinite(saved.zIndex)
            ? saved.zIndex
            : defaults[id].zIndex,
      };
    }

    return normalizeWindowZIndices(
      clampAllWindowsToViewport(merged, viewportW, viewportH),
    );
  } catch {
    return defaults;
  }
}

export function saveWindowLayout(
  layout: Record<HudWindowId, HudWindowState>,
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(STORAGE_KEY_WINDOWS, JSON.stringify(layout));
    return true;
  } catch {
    return false;
  }
}
