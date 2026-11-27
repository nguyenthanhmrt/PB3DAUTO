export interface OverlayOffset {
  dx: number;
  dy: number;
}

export const OVERLAY_POS_TOASTS = 'ai_dept_toast_portal_pos_v1';
export const OVERLAY_POS_GATE = 'ai_dept_gate_card_pos_v1';
export const OVERLAY_POS_ISLAND = 'ai_dept_island_pos_v1';
export const OVERLAY_RESET_EVENT = 'pb3d-overlay-reset';

export function loadOverlayOffset(storageKey: string): OverlayOffset {
  if (typeof window === 'undefined') return { dx: 0, dy: 0 };
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { dx: 0, dy: 0 };
    const parsed = JSON.parse(raw) as Partial<OverlayOffset>;
    const dx = typeof parsed.dx === 'number' && Number.isFinite(parsed.dx) ? parsed.dx : 0;
    const dy = typeof parsed.dy === 'number' && Number.isFinite(parsed.dy) ? parsed.dy : 0;
    return { dx, dy };
  } catch {
    return { dx: 0, dy: 0 };
  }
}

export function saveOverlayOffset(storageKey: string, offset: OverlayOffset): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        dx: Math.round(offset.dx),
        dy: Math.round(offset.dy),
      }),
    );
  } catch {
    // ignore storage limits
  }
}

export function resetAllOverlayOffsets(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OVERLAY_POS_TOASTS);
    window.localStorage.removeItem(OVERLAY_POS_GATE);
    window.localStorage.removeItem(OVERLAY_POS_ISLAND);
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(OVERLAY_RESET_EVENT));
}

export interface OverlayRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function clampDragDelta(
  nextDx: number,
  nextDy: number,
  rect: OverlayRectLike,
  currentOffset: OverlayOffset,
  viewportW: number,
  viewportH: number,
  padding = 8,
): OverlayOffset {
  const safeW = Math.max(320, viewportW || 1440);
  const safeH = Math.max(320, viewportH || 900);
  const anchorLeft = rect.left - currentOffset.dx;
  const anchorTop = rect.top - currentOffset.dy;

  const minLeft = padding;
  const maxLeft = Math.max(padding, safeW - rect.width - padding);
  const minTop = padding;
  const maxTop = Math.max(padding, safeH - rect.height - padding);

  const clampedLeft = Math.min(maxLeft, Math.max(minLeft, anchorLeft + nextDx));
  const clampedTop = Math.min(maxTop, Math.max(minTop, anchorTop + nextDy));

  return {
    dx: Math.round(clampedLeft - anchorLeft),
    dy: Math.round(clampedTop - anchorTop),
  };
}
