import { describe, expect, it } from 'vitest';
import { HudWindowId, HudWindowState } from '../../types/agent';
import {
  applyWindowSizePreset,
  bringWindowToFront,
  clampWindowToViewport,
  createDefaultWindowLayout,
  HUD_WINDOW_META,
  HUD_WINDOW_ORDER,
} from '../windowLayout';

function rectsOverlap(a: HudWindowState, b: HudWindowState): boolean {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

describe('windowLayout', () => {
  it.each([
    [1440, 900],
    [1280, 720],
  ])(
    'places all default-visible windows inside %dx%d viewport without overlap',
    (vw, vh) => {
      const layout = createDefaultWindowLayout(vw, vh);
      const visibleWins = HUD_WINDOW_ORDER.map((id) => layout[id]).filter(
        (w) => w.visible,
      );

      expect(visibleWins.map((w) => w.id)).toEqual([
        'dispatch',
        'taskMonitor',
        'inspector',
        'youtube',
      ]);
      expect(layout.logs.visible).toBe(false);
      expect(layout.reviewCouncil.visible).toBe(false);
      expect(layout.afterSales.visible).toBe(false);
      expect(layout.liveSession.visible).toBe(false);
      expect(layout.consultation.visible).toBe(false);

      for (const win of visibleWins) {
        expect(win.x).toBeGreaterThanOrEqual(6);
        expect(win.y).toBeGreaterThanOrEqual(56);
        expect(win.x + win.width).toBeLessThanOrEqual(vw - 6);
        expect(win.y + win.height).toBeLessThanOrEqual(vh - 12);
      }

      for (let i = 0; i < visibleWins.length; i += 1) {
        for (let j = i + 1; j < visibleWins.length; j += 1) {
          expect(rectsOverlap(visibleWins[i], visibleWins[j])).toBe(false);
        }
      }
    },
  );

  it('clamps min/max size and pulls out-of-bounds positions back onto screen', () => {
    const meta = HUD_WINDOW_META.youtube;
    const hugeOut: HudWindowState = {
      id: 'youtube',
      visible: true,
      minimized: false,
      x: 1900,
      y: 12,
      width: 9999,
      height: 20,
      zIndex: 1,
    };

    const clamped = clampWindowToViewport(hugeOut, 1280, 720);
    expect(clamped.width).toBeLessThanOrEqual(meta.maxWidth);
    expect(clamped.height).toBe(meta.minHeight);
    expect(clamped.x + clamped.width).toBeLessThanOrEqual(1280 - 6);
    expect(clamped.y).toBeGreaterThanOrEqual(56);
  });

  it('brings target window to top zIndex and normalizes all zIndex values to 1..N', () => {
    const layout = createDefaultWindowLayout(1440, 900);
    const updated = bringWindowToFront(layout, 'dispatch');

    expect(updated.dispatch.zIndex).toBe(HUD_WINDOW_ORDER.length);
    const zValues = HUD_WINDOW_ORDER.map((id: HudWindowId) => updated[id].zIndex).sort(
      (a, b) => a - b,
    );
    expect(zValues).toEqual(HUD_WINDOW_ORDER.map((_, idx) => idx + 1));
  });

  it('applies S/M/L presets, restores minimized/hidden windows, and clamps to viewport', () => {
    const layout = createDefaultWindowLayout(1280, 720);
    layout.logs = {
      ...layout.logs,
      visible: false,
      minimized: true,
      x: 1180,
    };

    const resized = applyWindowSizePreset(layout, 'logs', 'lg', 1280, 720);
    expect(resized.logs.visible).toBe(true);
    expect(resized.logs.minimized).toBe(false);
    expect(resized.logs.zIndex).toBe(HUD_WINDOW_ORDER.length);
    expect(resized.logs.width).toBe(HUD_WINDOW_META.logs.presets.lg.width);
    expect(resized.logs.x + resized.logs.width).toBeLessThanOrEqual(1280 - 6);
  });
});
