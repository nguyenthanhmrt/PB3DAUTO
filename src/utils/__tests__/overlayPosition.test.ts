import { describe, expect, it } from 'vitest';
import {
  clampDragDelta,
  loadOverlayOffset,
  OVERLAY_POS_TOASTS,
} from '../overlayPosition';

describe('overlayPosition helpers', () => {
  it('returns {dx:0, dy:0} safely when window/localStorage is unavailable', () => {
    expect(loadOverlayOffset(OVERLAY_POS_TOASTS)).toEqual({ dx: 0, dy: 0 });
  });

  it('clamps drag delta cleanly within viewport padding bounds', () => {
    const rect = { left: 500, top: 100, width: 320, height: 60 };
    const currentOffset = { dx: 0, dy: 0 };

    // Pushing far off left/top should clamp to padding (8px)
    const topLeft = clampDragDelta(-900, -500, rect, currentOffset, 1280, 720, 8);
    expect(500 + topLeft.dx).toBe(8);
    expect(100 + topLeft.dy).toBe(8);

    // Pushing far off right/bottom should clamp cleanly inside viewport
    const bottomRight = clampDragDelta(1200, 1000, rect, currentOffset, 1280, 720, 8);
    expect(500 + bottomRight.dx + 320).toBe(1280 - 8);
    expect(100 + bottomRight.dy + 60).toBe(720 - 8);
  });
});
