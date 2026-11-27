import React from 'react';
import {
  Bot,
  ClipboardList,
  Eye,
  EyeOff,
  LayoutGrid,
  MessageSquarePlus,
  Music,
  Radio,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { departmentStore } from '../store/departmentStore';
import { HudWindowId, HudWindowState } from '../types/agent';
import { HUD_WINDOW_META, HUD_WINDOW_ORDER } from '../utils/windowLayout';

interface WindowDockBarProps {
  hudWindows: Record<HudWindowId, HudWindowState>;
  runningTaskCount: number;
  waitingGateCount: number;
  logCount: number;
  youtubePlaying: boolean;
  youtubeTrackTitle: string;
}

const WINDOW_ICONS: Record<HudWindowId, React.ReactNode> = {
  dispatch: <Sparkles className="w-3 h-3 text-cyan-300 shrink-0" />,
  taskMonitor: <Bot className="w-3 h-3 text-sky-300 shrink-0" />,
  inspector: <ClipboardList className="w-3 h-3 text-amber-300 shrink-0" />,
  logs: <Terminal className="w-3 h-3 text-emerald-300 shrink-0" />,
  youtube: <Music className="w-3 h-3 text-rose-300 shrink-0" />,
  reviewCouncil: <Scale className="w-3 h-3 text-orange-300 shrink-0" />,
  afterSales: <ShieldCheck className="w-3 h-3 text-teal-300 shrink-0" />,
  liveSession: <Radio className="w-3 h-3 text-emerald-300 shrink-0" />,
  consultation: <MessageSquarePlus className="w-3 h-3 text-sky-300 shrink-0" />,
};

export const WindowDockBar: React.FC<WindowDockBarProps> = ({
  hudWindows,
  runningTaskCount,
  waitingGateCount,
  logCount,
  youtubePlaying,
  youtubeTrackTitle,
}) => {
  return (
    <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-1.5">
      <div className="flex items-center gap-1 overflow-x-auto tactical-scroll pb-0.5">
        <div className="tactical-glass rounded-lg px-2 py-1 flex items-center gap-1.5 shrink-0 text-[11px] text-slate-300">
          <LayoutGrid className="w-3.5 h-3.5 text-cyan-300" />
          <span className="hidden sm:inline">Cửa sổ:</span>
        </div>

        {HUD_WINDOW_ORDER.map((id) => {
          const win = hudWindows[id];
          const meta = HUD_WINDOW_META[id];
          const isOpen = win.visible && !win.minimized;
          const isMinimized = win.visible && win.minimized;

          return (
            <button
              key={id}
              type="button"
              onClick={() => departmentStore.toggleHudWindow(id)}
              title={
                id === 'youtube' && youtubePlaying
                  ? `${meta.label} — Đang phát: ${youtubeTrackTitle}`
                  : isMinimized
                    ? `${meta.label} (đang thu gọn — bấm để mở rộng)`
                    : isOpen
                      ? `${meta.label} (đang hiện — bấm để ẩn)`
                      : `${meta.label} (đang ẩn — bấm để mở)`
              }
              className={`px-2 py-1 rounded-lg text-[11px] font-medium border shrink-0 flex items-center gap-1.5 transition ${
                isOpen
                  ? 'bg-cyan-500/20 backdrop-blur-md border-cyan-400/65 text-cyan-100 shadow-sm shadow-cyan-500/15'
                  : isMinimized
                    ? 'bg-amber-500/15 backdrop-blur-md border-amber-400/55 border-dashed text-amber-100'
                    : 'glass-pill text-slate-300 opacity-75 hover:opacity-100 hover:border-white/40'
              }`}
            >
              {WINDOW_ICONS[id]}
              <span>{meta.shortLabel}</span>

              {id === 'taskMonitor' && runningTaskCount > 0 && (
                <span className="px-1.5 py-0 rounded-full bg-sky-400 text-slate-950 text-[9.5px] font-bold">
                  {runningTaskCount}
                </span>
              )}
              {id === 'inspector' && waitingGateCount > 0 && (
                <span className="px-1.5 py-0 rounded-full bg-amber-400 text-slate-950 text-[9.5px] font-bold animate-pulse">
                  {waitingGateCount}
                </span>
              )}
              {id === 'logs' && logCount > 0 && (
                <span className="px-1 rounded bg-white/15 text-slate-100 text-[9px] font-mono">
                  {logCount}
                </span>
              )}
              {id === 'youtube' && youtubePlaying && (
                <span className="flex items-end gap-0.5 h-2.5 shrink-0">
                  <span className="w-0.5 h-2.5 bg-rose-400 rounded-full voice-bar-1" />
                  <span className="w-0.5 h-2 bg-cyan-300 rounded-full voice-bar-2" />
                  <span className="w-0.5 h-2.5 bg-rose-300 rounded-full voice-bar-3" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => departmentStore.showAllHudWindows()}
          className="px-2 py-1 rounded-lg glass-pill hover:border-cyan-400/60 text-[10.5px] font-medium text-slate-200 flex items-center gap-1 transition"
          title="Hiện tất cả cửa sổ làm việc"
        >
          <Eye className="w-3 h-3 text-cyan-300" />
          <span className="hidden md:inline">Hiện hết</span>
        </button>
        <button
          type="button"
          onClick={() => departmentStore.hideAllHudWindows()}
          className="px-2 py-1 rounded-lg glass-pill hover:border-amber-400/60 text-[10.5px] font-medium text-slate-200 flex items-center gap-1 transition"
          title="Ẩn tất cả cửa sổ để ngắm toàn cảnh tòa nhà 3D"
        >
          <EyeOff className="w-3 h-3 text-amber-300" />
          <span className="hidden md:inline">Ẩn hết</span>
        </button>
        <button
          type="button"
          onClick={() => departmentStore.resetHudWindows()}
          className="px-2 py-1 rounded-lg glass-pill hover:border-emerald-400/60 text-[10.5px] font-medium text-slate-200 flex items-center gap-1 transition"
          title="Đưa tất cả cửa sổ về vị trí & kích thước mặc định"
        >
          <RotateCcw className="w-3 h-3 text-emerald-300" />
          <span className="hidden lg:inline">Sắp xếp mặc định</span>
        </button>
      </div>
    </div>
  );
};
