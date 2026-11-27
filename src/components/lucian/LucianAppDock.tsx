// Lucian UX/UI Prompt #208 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#208
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  ClipboardList,
  Eye,
  EyeOff,
  History,
  MessageSquarePlus,
  Music,
  Radio,
  RotateCcw,
  Scale,
  Settings,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { departmentStore } from '../../store/departmentStore';
import { HudWindowId, HudWindowState } from '../../types/agent';
import { emitOfficeToast } from '../../utils/officeToastBus';
import { HUD_WINDOW_META, HUD_WINDOW_ORDER } from '../../utils/windowLayout';
import './lucian-208.css';

interface LucianAppDockProps {
  hudWindows: Record<HudWindowId, HudWindowState>;
  runningTaskCount: number;
  waitingGateCount: number;
  pendingCouncilCount?: number;
  openTicketCount?: number;
  activeConsultationCount?: number;
  logCount: number;
  youtubePlaying: boolean;
  youtubeTrackTitle: string;
  activeSkillCount: number;
  taskCount: number;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
}

const WINDOW_GRADIENT: Record<HudWindowId, string> = {
  dispatch: 'linear-gradient(155deg, #22d3ee, #0284c7)',
  taskMonitor: 'linear-gradient(155deg, #38bdf8, #2563eb)',
  inspector: 'linear-gradient(155deg, #fbbf24, #d97706)',
  logs: 'linear-gradient(155deg, #34d399, #059669)',
  youtube: 'linear-gradient(155deg, #fb7185, #e11d48)',
  reviewCouncil: 'linear-gradient(155deg, #f59e0b, #ea580c)',
  afterSales: 'linear-gradient(155deg, #10b981, #0d9488)',
  liveSession: 'linear-gradient(155deg, #22c55e, #06b6d4)',
  consultation: 'linear-gradient(155deg, #38bdf8, #8b5cf6)',
};

const WINDOW_ICONS: Record<HudWindowId, React.ReactNode> = {
  dispatch: <Sparkles />,
  taskMonitor: <Bot />,
  inspector: <ClipboardList />,
  logs: <Terminal />,
  youtube: <Music />,
  reviewCouncil: <Scale />,
  afterSales: <ShieldCheck />,
  liveSession: <Radio />,
  consultation: <MessageSquarePlus />,
};

const BASE_SIZE = 32;
const MAX_SIZE = 50;
const SPREAD = 60;
const GAP = 5;

export const LucianAppDock: React.FC<LucianAppDockProps> = ({
  hudWindows,
  runningTaskCount,
  waitingGateCount,
  pendingCouncilCount = 0,
  openTicketCount = 0,
  activeConsultationCount = 0,
  logCount,
  youtubePlaying,
  youtubeTrackTitle,
  activeSkillCount,
  taskCount,
  onOpenSettings,
  onOpenHistory,
}) => {
  const dockRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pointerXRef = useRef<number | null>(null);
  const focusIdxRef = useRef<number>(-1);
  const sizesRef = useRef<number[]>([]);
  const rafRef = useRef<number>(0);

  const [hoveredTip, setHoveredTip] = useState<{ label: string; leftPx: number } | null>(
    null,
  );
  const [hoppingId, setHoppingId] = useState<string | null>(null);
  const hopTimerRef = useRef<number>(0);

  const anyWindowVisible = HUD_WINDOW_ORDER.some(
    (winId) => hudWindows[winId]?.visible,
  );

  const items = useMemo(
    () => [
      ...HUD_WINDOW_ORDER.map((id) => {
        const win = hudWindows[id];
        const meta = HUD_WINDOW_META[id];
        const isOpen = win.visible && !win.minimized;
        const isMinimized = win.visible && win.minimized;
        const badgeCount =
          id === 'taskMonitor'
            ? runningTaskCount
            : id === 'inspector'
              ? waitingGateCount
              : id === 'logs'
                ? logCount
                : id === 'reviewCouncil'
                  ? pendingCouncilCount
                  : id === 'afterSales'
                    ? openTicketCount
                    : id === 'consultation'
                      ? activeConsultationCount
                      : 0;

        return {
          key: id,
          kind: 'window' as const,
          label:
            id === 'youtube' && youtubePlaying
              ? `${meta.shortLabel} · ${youtubeTrackTitle}`
              : meta.label,
          gradient: WINDOW_GRADIENT[id],
          icon: WINDOW_ICONS[id],
          isOpen,
          isMinimized,
          badgeCount,
          badgeWarn:
            (id === 'inspector' && waitingGateCount > 0) ||
            (id === 'reviewCouncil' && pendingCouncilCount > 0) ||
            (id === 'afterSales' && openTicketCount > 0),
          onClick: () => departmentStore.toggleHudWindow(id),
        };
      }),
      {
        key: 'skills',
        kind: 'action' as const,
        label: `Cài đặt & ${activeSkillCount} AI Skills`,
        gradient: 'linear-gradient(155deg, #a78bfa, #6d28d9)',
        icon: <Settings />,
        isOpen: false,
        isMinimized: false,
        badgeCount: activeSkillCount,
        badgeWarn: false,
        onClick: onOpenSettings,
      },
      {
        key: 'history',
        kind: 'action' as const,
        label: `Lịch sử (${taskCount})`,
        gradient: 'linear-gradient(155deg, #60a5fa, #4f46e5)',
        icon: <History />,
        isOpen: false,
        isMinimized: false,
        badgeCount: taskCount,
        badgeWarn: false,
        onClick: onOpenHistory,
      },
      {
        key: 'toggleAll',
        kind: 'action' as const,
        label: anyWindowVisible
          ? 'Tắt tất cả cửa sổ nổi (F)'
          : 'Hiện cửa sổ nổi (F)',
        gradient: 'linear-gradient(155deg, #94a3b8, #475569)',
        icon: anyWindowVisible ? <EyeOff /> : <Eye />,
        isOpen: false,
        isMinimized: false,
        badgeCount: 0,
        badgeWarn: false,
        onClick: () => departmentStore.toggleAllFloatingWindows(),
      },
      {
        key: 'resetLayout',
        kind: 'action' as const,
        label: 'Sắp xếp cửa sổ mặc định',
        gradient: 'linear-gradient(155deg, #2dd4bf, #0d9488)',
        icon: <RotateCcw />,
        isOpen: false,
        isMinimized: false,
        badgeCount: 0,
        badgeWarn: false,
        onClick: () => {
          departmentStore.resetHudWindows();
          emitOfficeToast({
            kind: 'ok',
            title: 'Đã sắp xếp lại bố cục cửa sổ',
            subtitle: 'Khôi phục vị trí mặc định · Lucian #208 Dock',
          });
        },
      },
    ],
    [
      hudWindows,
      runningTaskCount,
      waitingGateCount,
      pendingCouncilCount,
      openTicketCount,
      activeConsultationCount,
      logCount,
      youtubePlaying,
      youtubeTrackTitle,
      activeSkillCount,
      taskCount,
      anyWindowVisible,
      onOpenSettings,
      onOpenHistory,
    ],
  );

  useEffect(() => {
    sizesRef.current = items.map(() => BASE_SIZE);
  }, [items.length]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (hopTimerRef.current) window.clearTimeout(hopTimerRef.current);
    };
  }, []);

  const scheduleFrame = () => {
    if (rafRef.current) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const frame = () => {
      rafRef.current = 0;
      const dock = dockRef.current;
      if (!dock) return;

      const mx = pointerXRef.current;
      const fi = focusIdxRef.current;
      let busy = false;
      let bestIdx = -1;
      let bestSize = 0;

      for (let i = 0; i < items.length; i += 1) {
        const el = btnRefs.current[i];
        if (!el) continue;
        const center = (i - (items.length - 1) / 2) * (BASE_SIZE + GAP);
        let target = BASE_SIZE;
        if (mx !== null) {
          const d = (mx - center) / SPREAD;
          target = BASE_SIZE + (MAX_SIZE - BASE_SIZE) * Math.exp(-d * d * 1.55);
        } else if (fi === i) {
          target = MAX_SIZE * 0.85;
        }
        const cur = sizesRef.current[i] ?? BASE_SIZE;
        const next = cur + (target - cur) * (reduced ? 1 : 0.28);
        const settled = Math.abs(target - next) <= 0.15;
        const finalSize = settled ? target : next;
        sizesRef.current[i] = finalSize;
        if (!settled) busy = true;

        el.style.setProperty('--s', `${finalSize.toFixed(2)}px`);
        el.style.setProperty('--lift', `${((finalSize - BASE_SIZE) * 0.28).toFixed(2)}px`);

        if (finalSize > bestSize) {
          bestSize = finalSize;
          bestIdx = i;
        }
      }

      if ((mx !== null || fi >= 0) && bestIdx >= 0 && bestSize > BASE_SIZE + 5) {
        const bestEl = btnRefs.current[bestIdx];
        if (bestEl) {
          const er = bestEl.getBoundingClientRect();
          const dr = dock.getBoundingClientRect();
          setHoveredTip({
            label: items[bestIdx].label,
            leftPx: er.left + er.width / 2 - dr.left,
          });
        }
      } else {
        setHoveredTip(null);
      }

      if (busy) {
        rafRef.current = window.requestAnimationFrame(frame);
      }
    };

    rafRef.current = window.requestAnimationFrame(frame);
  };

  const triggerHop = (key: string) => {
    setHoppingId(null);
    if (hopTimerRef.current) window.clearTimeout(hopTimerRef.current);
    hopTimerRef.current = window.setTimeout(() => {
      setHoppingId(key);
    }, 16);
  };

  return (
    <div className="u208-wrap">
      <div className="ux u208">
        <div
          ref={dockRef}
          className="u208-dk"
          role="toolbar"
          aria-label="Thanh công cụ nổi 3D Office"
          onPointerMove={(e) => {
            if (e.pointerType !== 'mouse') return;
            const rect = e.currentTarget.getBoundingClientRect();
            pointerXRef.current = e.clientX - rect.left - rect.width / 2;
            scheduleFrame();
          }}
          onPointerLeave={() => {
            pointerXRef.current = null;
            scheduleFrame();
          }}
        >
          {items.map((item, idx) => (
            <React.Fragment key={item.key}>
              {idx === HUD_WINDOW_ORDER.length && (
                <span className="u208-sep" aria-hidden="true" />
              )}
              <button
                ref={(el) => {
                  btnRefs.current[idx] = el;
                }}
                type="button"
                aria-label={item.label}
                title={item.label}
                className={`u208-a ${item.isOpen ? 'is-run' : ''} ${
                  item.isMinimized ? 'is-min' : ''
                } ${hoppingId === item.key ? 'is-hop' : ''}`}
                style={{ background: item.gradient }}
                onClick={() => {
                  triggerHop(item.key);
                  item.onClick();
                }}
                onFocus={() => {
                  pointerXRef.current = null;
                  focusIdxRef.current = idx;
                  scheduleFrame();
                }}
                onBlur={() => {
                  focusIdxRef.current = -1;
                  scheduleFrame();
                }}
              >
                {item.icon}
                {item.badgeCount > 0 && (
                  <span
                    className={`u208-badge ${item.badgeWarn ? 'is-warn' : ''}`}
                  >
                    {item.badgeCount > 99 ? '99+' : item.badgeCount}
                  </span>
                )}
              </button>
            </React.Fragment>
          ))}
        </div>

        <div
          className={`u208-tip ${hoveredTip ? 'is-on' : ''}`}
          style={hoveredTip ? { left: `${hoveredTip.leftPx.toFixed(1)}px` } : undefined}
          aria-hidden="true"
        >
          {hoveredTip?.label || ''}
        </div>
      </div>
    </div>
  );
};
