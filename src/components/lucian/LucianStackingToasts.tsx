// Lucian UX/UI Prompt #070 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#070
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BellOff, GripHorizontal, X } from 'lucide-react';
import {
  OfficeToastEvent,
  OfficeToastKind,
  subscribeOfficeToasts,
} from '../../utils/officeToastBus';
import {
  clampDragDelta,
  loadOverlayOffset,
  OVERLAY_POS_TOASTS,
  OVERLAY_RESET_EVENT,
  OverlayOffset,
  saveOverlayOffset,
} from '../../utils/overlayPosition';
import './lucian-070.css';

interface ActiveToast extends OfficeToastEvent {
  leftMs: number;
  totalMs: number;
  entering?: boolean;
}

interface LucianStackingToastsProps {
  enabled?: boolean;
  onDisable?: () => void;
}

const DEFAULT_DURATION_MS = 4500;

const KIND_COLOR: Record<OfficeToastKind, string> = {
  ok: 'var(--ux-mint)',
  err: 'var(--ux-danger)',
  info: 'var(--ux-accent)',
  wait: 'var(--ux-warn)',
};

export const LucianStackingToasts: React.FC<LucianStackingToastsProps> = ({
  enabled = true,
  onDisable,
}) => {
  const [toasts, setToasts] = useState<ActiveToast[]>([]);
  const [fannedOpen, setFannedOpen] = useState(false);
  const [dragDxById, setDragDxById] = useState<Record<number, number>>({});
  const [portalOffset, setPortalOffset] = useState<OverlayOffset>(() =>
    loadOverlayOffset(OVERLAY_POS_TOASTS),
  );
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const fannedRef = useRef(fannedOpen);
  fannedRef.current = fannedOpen;
  const portalOffsetRef = useRef(portalOffset);
  portalOffsetRef.current = portalOffset;
  const dockRef = useRef<HTMLDivElement>(null);
  const portalDragRef = useRef<{
    startX: number;
    startY: number;
    origOffset: OverlayOffset;
    rect: { left: number; top: number; width: number; height: number };
  } | null>(null);
  const dragStateRef = useRef<{
    id: number;
    startX: number;
    dx: number;
  } | null>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  const timerIdsRef = useRef<number[]>([]);

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    setDragDxById((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  useEffect(() => {
    if (!enabled) {
      setToasts([]);
    }
  }, [enabled]);

  useEffect(() => {
    const onReset = () => {
      setPortalOffset({ dx: 0, dy: 0 });
    };
    window.addEventListener(OVERLAY_RESET_EVENT, onReset);
    return () => window.removeEventListener(OVERLAY_RESET_EVENT, onReset);
  }, []);

  useEffect(() => {
    const unsub = subscribeOfficeToasts((ev) => {
      if (!enabledRef.current) return;
      const dur = ev.durationMs ?? (ev.kind === 'err' ? 6200 : DEFAULT_DURATION_MS);
      const item: ActiveToast = {
        ...ev,
        leftMs: dur,
        totalMs: dur,
        entering: true,
      };
      setToasts((prev) => [item, ...prev].slice(0, 5));
      const tId = window.setTimeout(() => {
        setToasts((prev) =>
          prev.map((t) => (t.id === ev.id ? { ...t, entering: false } : t)),
        );
      }, 24);
      timerIdsRef.current.push(tId);
    });

    return () => {
      unsub();
      for (const id of timerIdsRef.current) {
        window.clearTimeout(id);
      }
      timerIdsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (toasts.length === 0) return;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (!fannedRef.current) {
        setToasts((prev) => {
          if (prev.length === 0) return prev;
          const next: ActiveToast[] = [];
          let changed = false;
          for (let i = 0; i < prev.length; i += 1) {
            const t = prev[i];
            if (i > 0 || t.kind === 'wait') {
              next.push(t);
              continue;
            }
            const nextLeft = t.leftMs - dt;
            if (nextLeft <= 0) {
              changed = true;
              continue;
            }
            changed = true;
            next.push({ ...t, leftMs: nextLeft });
          }
          return changed ? next : prev;
        });
      }
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [toasts.length]);

  if (!enabled || toasts.length === 0) {
    return null;
  }

  return (
    <div
      ref={dockRef}
      className="u070-dock"
      aria-live="polite"
      style={{
        transform: `translate3d(${portalOffset.dx}px, ${portalOffset.dy}px, 0)`,
      }}
    >
      <div className="ux u070">
        <div
          ref={zoneRef}
          className="u070-zone"
          role="region"
          aria-label="Cổng thông báo hệ thống"
          tabIndex={-1}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse' && toasts.length > 1) {
              setFannedOpen(true);
            }
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') {
              setFannedOpen(false);
            }
          }}
          onFocus={() => {
            if (toasts.length > 1) setFannedOpen(true);
          }}
          onBlur={(e) => {
            if (!zoneRef.current?.contains(e.relatedTarget as Node)) {
              setFannedOpen(false);
            }
          }}
        >
          {/* THANH DI CHUYỂN & ĐÓNG CỔNG THÔNG BÁO */}
          <div
            className="u070-portal-bar"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: `${Math.max(72, (fannedOpen ? toasts.length * 74 : 74 + Math.min(2, toasts.length - 1) * 12))}px`,
              zIndex: 60,
              transition: 'bottom 0.3s ease',
            }}
          >
            <div
              className="u070-portal-grip"
              title="Kéo để di chuyển cổng thông báo (Nhấp đúp để đặt lại vị trí)"
              onDoubleClick={() => {
                setPortalOffset({ dx: 0, dy: 0 });
                saveOverlayOffset(OVERLAY_POS_TOASTS, { dx: 0, dy: 0 });
              }}
              onPointerDown={(e) => {
                if (e.button !== 0 || !dockRef.current) return;
                const r = dockRef.current.getBoundingClientRect();
                portalDragRef.current = {
                  startX: e.clientX,
                  startY: e.clientY,
                  origOffset: portalOffsetRef.current,
                  rect: { left: r.left, top: r.top, width: r.width, height: r.height },
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const st = portalDragRef.current;
                if (!st) return;
                const rawDx = st.origOffset.dx + (e.clientX - st.startX);
                const rawDy = st.origOffset.dy + (e.clientY - st.startY);
                const clamped = clampDragDelta(
                  rawDx,
                  rawDy,
                  st.rect,
                  st.origOffset,
                  window.innerWidth,
                  window.innerHeight,
                );
                setPortalOffset(clamped);
              }}
              onPointerUp={() => {
                if (!portalDragRef.current) return;
                portalDragRef.current = null;
                saveOverlayOffset(OVERLAY_POS_TOASTS, portalOffsetRef.current);
              }}
              onPointerCancel={() => {
                portalDragRef.current = null;
              }}
            >
              <GripHorizontal className="w-3.5 h-3.5 text-cyan-300" />
              <span>Cổng thông báo ({toasts.length})</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                className="u070-portal-btn"
                onClick={() => setToasts([])}
                title="Đóng tất cả thông báo hiện tại"
              >
                <X className="w-3 h-3" />
                <span>Đóng hết</span>
              </button>
              {onDisable && (
                <button
                  type="button"
                  className="u070-portal-btn"
                  onClick={() => {
                    setToasts([]);
                    onDisable();
                  }}
                  title="Tắt cổng thông báo nổi"
                >
                  <BellOff className="w-3 h-3" />
                  <span>Tắt</span>
                </button>
              )}
            </div>
          </div>
          {toasts.map((toast, idx) => {
            const dx = dragDxById[toast.id] ?? 0;
            const isBack = !fannedOpen && idx > 0;
            const yOffset = fannedOpen ? -(idx * 74) : -(idx * 12);
            const scaleVal = fannedOpen ? 1 : Number((1 - idx * 0.06).toFixed(2));
            const opacityVal =
              dx !== 0
                ? Math.max(0.2, 1 - Math.abs(dx) / 240)
                : fannedOpen
                  ? 1
                  : idx > 2
                    ? 0
                    : 1;
            const barRatio = Math.max(
              0,
              Math.min(1, toast.leftMs / Math.max(1, toast.totalMs)),
            );

            return (
              <div
                key={toast.id}
                role={toast.kind === 'err' ? 'alert' : 'status'}
                className={`u070-t ${toast.entering ? 'enter' : ''} ${
                  isBack ? 'back' : ''
                } ${dx !== 0 ? 'drag' : ''}`}
                style={
                  {
                    '--c': KIND_COLOR[toast.kind],
                    '--dx': `${dx}px`,
                    '--y': `${yOffset}px`,
                    '--s': String(scaleVal),
                    '--o': String(opacityVal),
                    '--left': barRatio.toFixed(3),
                    zIndex: 50 - idx,
                  } as React.CSSProperties
                }
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest('button')) return;
                  dragStateRef.current = { id: toast.id, startX: e.clientX, dx: 0 };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const st = dragStateRef.current;
                  if (!st || st.id !== toast.id) return;
                  st.dx = e.clientX - st.startX;
                  setDragDxById((prev) => ({ ...prev, [toast.id]: st.dx }));
                }}
                onPointerUp={() => {
                  const st = dragStateRef.current;
                  if (!st || st.id !== toast.id) return;
                  dragStateRef.current = null;
                  if (Math.abs(st.dx) > 85) {
                    removeToast(toast.id);
                  } else {
                    setDragDxById((prev) => ({ ...prev, [toast.id]: 0 }));
                  }
                }}
                onPointerCancel={() => {
                  const st = dragStateRef.current;
                  if (st && st.id === toast.id) {
                    dragStateRef.current = null;
                    setDragDxById((prev) => ({ ...prev, [toast.id]: 0 }));
                  }
                }}
                onClick={(e) => {
                  if (!(e.target as HTMLElement).closest('button') && toasts.length > 1) {
                    setFannedOpen((v) => !v);
                  }
                }}
              >
                <span className="u070-ic" aria-hidden="true">
                  {toast.kind === 'ok' ? (
                    <svg viewBox="0 0 18 18">
                      <path d="M4 9.4l3.2 3.2L14 5.6" />
                    </svg>
                  ) : toast.kind === 'err' ? (
                    <svg viewBox="0 0 18 18">
                      <path d="M9 5v5M9 13h.01" />
                    </svg>
                  ) : toast.kind === 'info' ? (
                    <svg viewBox="0 0 18 18">
                      <path d="M3.5 4.5h11v7h-6l-3 2.5v-2.5h-2z" />
                    </svg>
                  ) : (
                    <i />
                  )}
                </span>
                <span className="u070-tx">
                  <b>{toast.title}</b>
                  {toast.subtitle && <small>{toast.subtitle}</small>}
                </span>
                {toast.actionLabel && toast.onAction && (
                  <button
                    type="button"
                    className="u070-act"
                    onClick={() => {
                      toast.onAction?.();
                      removeToast(toast.id);
                    }}
                  >
                    {toast.actionLabel}
                  </button>
                )}
                <button
                  type="button"
                  className="u070-x"
                  aria-label="Đóng thông báo"
                  onClick={() => removeToast(toast.id)}
                >
                  <svg viewBox="0 0 14 14">
                    <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" />
                  </svg>
                </button>
                <span className="u070-bar" aria-hidden="true" />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
