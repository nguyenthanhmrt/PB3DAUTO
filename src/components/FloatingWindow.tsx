import React, { useEffect, useRef } from 'react';
import { Maximize2, Minus, X } from 'lucide-react';
import { HudWindowSizePreset, HudWindowState } from '../types/agent';
import { HUD_WINDOW_META } from '../utils/windowLayout';

interface FloatingWindowProps {
  windowState: HudWindowState;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  headerActions?: React.ReactNode;
  keepMountedWhenMinimized?: boolean;
  onFocus: () => void;
  onMove: (x: number, y: number) => void;
  onResize: (width: number, height: number, x?: number, y?: number) => void;
  onApplySizePreset: (preset: HudWindowSizePreset) => void;
  onToggleMinimize: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

type ResizeDirection = 'right' | 'left' | 'bottom' | 'bottom-right';

const PRESET_BUTTONS: Array<{ id: HudWindowSizePreset; label: string; title: string }> = [
  { id: 'sm', label: 'S', title: 'Cỡ nhỏ (Small)' },
  { id: 'md', label: 'M', title: 'Cỡ vừa (Medium)' },
  { id: 'lg', label: 'L', title: 'Cỡ lớn (Large)' },
];

export const FloatingWindow: React.FC<FloatingWindowProps> = ({
  windowState,
  title,
  subtitle,
  icon,
  headerActions,
  keepMountedWhenMinimized = false,
  onFocus,
  onMove,
  onResize,
  onApplySizePreset,
  onToggleMinimize,
  onClose,
  children,
}) => {
  const cleanupInteractionRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupInteractionRef.current?.();
      cleanupInteractionRef.current = null;
      document.body.classList.remove('hud-window-dragging');
    };
  }, []);

  if (!windowState.visible) {
    return null;
  }

  const meta = HUD_WINDOW_META[windowState.id];

  const startWindowDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      target.closest('button, input, textarea, select, a, label')
    ) {
      return;
    }

    e.preventDefault();
    onFocus();

    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const startX = windowState.x;
    const startY = windowState.y;

    document.body.classList.add('hud-window-dragging');

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startMouseX;
      const dy = ev.clientY - startMouseY;
      onMove(startX + dx, startY + dy);
    };

    const stop = () => {
      document.body.classList.remove('hud-window-dragging');
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      cleanupInteractionRef.current = null;
    };

    cleanupInteractionRef.current?.();
    cleanupInteractionRef.current = stop;
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  const startWindowResize = (
    dir: ResizeDirection,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus();

    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const startX = windowState.x;
    const startY = windowState.y;
    const startW = windowState.width;
    const startH = windowState.height;

    document.body.classList.add('hud-window-dragging');

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startMouseX;
      const dy = ev.clientY - startMouseY;

      let nextW = startW;
      let nextH = startH;
      let nextX = startX;

      if (dir === 'right' || dir === 'bottom-right') {
        nextW = Math.min(meta.maxWidth, Math.max(meta.minWidth, startW + dx));
      } else if (dir === 'left') {
        nextW = Math.min(meta.maxWidth, Math.max(meta.minWidth, startW - dx));
        nextX = startX + (startW - nextW);
      }

      if (dir === 'bottom' || dir === 'bottom-right') {
        nextH = Math.min(meta.maxHeight, Math.max(meta.minHeight, startH + dy));
      }

      onResize(nextW, nextH, nextX, startY);
    };

    const stop = () => {
      document.body.classList.remove('hud-window-dragging');
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      cleanupInteractionRef.current = null;
    };

    cleanupInteractionRef.current?.();
    cleanupInteractionRef.current = stop;
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  const activePreset = ((): HudWindowSizePreset | null => {
    for (const p of PRESET_BUTTONS) {
      const sz = meta.presets[p.id];
      if (
        Math.abs(windowState.width - sz.width) <= 14 &&
        Math.abs(windowState.height - sz.height) <= 22
      ) {
        return p.id;
      }
    }
    return null;
  })();

  const keepVisibleUnclipped =
    windowState.minimized && keepMountedWhenMinimized;

  return (
    <section
      data-window-id={windowState.id}
      onPointerDown={() => onFocus()}
      style={{
        left: `${windowState.x}px`,
        top: `${windowState.y}px`,
        width: `${windowState.width}px`,
        height: windowState.minimized ? 'auto' : `${windowState.height}px`,
        zIndex: windowState.zIndex,
      }}
      className={`pointer-events-auto ui-themed-surface tactical-glass fixed rounded-xl flex flex-col shadow-2xl transition-shadow ${
        keepVisibleUnclipped ? 'overflow-visible' : 'overflow-hidden'
      }`}
    >
      {/* Thanh tiêu đề cửa sổ (Kéo thả + Nút S/M/L + Thu gọn + Ẩn) */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={() => onToggleMinimize()}
        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-white/10 bg-white/[0.04] cursor-grab active:cursor-grabbing select-none shrink-0 ${
          windowState.minimized ? 'rounded-xl border-b-0' : 'rounded-t-xl'
        }`}
        title="Kéo để di chuyển cửa sổ · Nhấp đúp để thu gọn/mở rộng"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="shrink-0">{icon}</span>
          <span className="text-[11px] font-bold tracking-wide text-slate-100 truncate">
            {title}
          </span>
          {subtitle && (
            <span className="text-[10px] text-cyan-300/90 font-mono truncate hidden sm:inline">
              {subtitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {headerActions}

          <div
            className="flex items-center rounded border border-white/15 bg-black/20 overflow-hidden"
            title="Chọn nhanh kích thước cửa sổ"
          >
            {PRESET_BUTTONS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onApplySizePreset(p.id)}
                title={p.title}
                className={`px-1.5 py-0.5 text-[9.5px] font-bold transition ${
                  activePreset === p.id
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:bg-white/15 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onToggleMinimize()}
            className="p-1 rounded glass-subcard hover:border-amber-400/60 text-slate-200 hover:text-amber-200 transition"
            title={windowState.minimized ? 'Mở rộng cửa sổ' : 'Thu gọn thành thanh tiêu đề'}
          >
            {windowState.minimized ? (
              <Maximize2 className="w-3 h-3" />
            ) : (
              <Minus className="w-3 h-3" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onClose()}
            className="p-1 rounded glass-subcard hover:border-rose-400/60 text-slate-200 hover:text-rose-200 transition"
            title="Ẩn cửa sổ (mở lại ở thanh Cửa sổ phía trên)"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Nội dung cửa sổ */}
      {keepMountedWhenMinimized ? (
        <div
          className={
            windowState.minimized
              ? 'h-0 overflow-visible'
              : 'flex-1 min-h-0 flex flex-col overflow-hidden'
          }
        >
          {children}
        </div>
      ) : (
        !windowState.minimized && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {children}
          </div>
        )
      )}

      {/* Tay nắm kéo chỉnh kích thước 4 hướng */}
      {!windowState.minimized && (
        <>
          <div
            onPointerDown={(e) => startWindowResize('right', e)}
            className="absolute top-7 right-0 bottom-3 w-1.5 cursor-ew-resize hover:bg-cyan-400/35 transition-colors z-20"
            title="Kéo để đổi chiều rộng"
          />
          <div
            onPointerDown={(e) => startWindowResize('left', e)}
            className="absolute top-7 left-0 bottom-3 w-1.5 cursor-ew-resize hover:bg-cyan-400/35 transition-colors z-20"
            title="Kéo cạnh trái để đổi chiều rộng"
          />
          <div
            onPointerDown={(e) => startWindowResize('bottom', e)}
            className="absolute left-3 right-3 bottom-0 h-1.5 cursor-ns-resize hover:bg-cyan-400/35 transition-colors z-20"
            title="Kéo để đổi chiều cao"
          />
          <div
            onPointerDown={(e) => startWindowResize('bottom-right', e)}
            className="absolute right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-30 flex items-end justify-end p-0.5 text-cyan-300/70 hover:text-cyan-200"
            title="Kéo góc để tùy chỉnh kích thước tự do"
          >
            <svg viewBox="0 0 10 10" className="w-2.5 h-2.5">
              <path
                d="M2 9 L9 2 M5.5 9 L9 5.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </>
      )}
    </section>
  );
};
