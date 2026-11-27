// Lucian UX/UI Prompt #459 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#459
import React, { useEffect, useRef, useState } from 'react';
import { GripVertical, X } from 'lucide-react';
import {
  CameraPresetId,
  DepartmentProviderConfig,
  ManagerRuntimeStatus,
  NowSpeakingState,
  PipelineTask,
} from '../../types/agent';
import {
  clampDragDelta,
  loadOverlayOffset,
  OVERLAY_POS_ISLAND,
  OVERLAY_RESET_EVENT,
  OverlayOffset,
  saveOverlayOffset,
} from '../../utils/overlayPosition';
import { computeTaskProgressMetrics } from '../../utils/taskProgressMetrics';
import './lucian-459.css';

type IslandMode = 'pipeline' | 'voice' | 'skills';
const MODES: IslandMode[] = ['pipeline', 'voice', 'skills'];

interface LucianDynamicIslandProps {
  selectedTask: PipelineTask | null;
  config: DepartmentProviderConfig;
  nowMs: number;
  nowSpeaking: NowSpeakingState;
  youtubePlaying: boolean;
  youtubeTrackTitle: string;
  managerStatus: ManagerRuntimeStatus;
  activeSkillCount: number;
  runningCount: number;
  queuedCount: number;
  isSatelliteDiving?: boolean;
  cameraPreset?: CameraPresetId;
  onTriggerSatelliteDive?: () => void;
  onInspectTask: () => void;
  onFocusHub: () => void;
  onFocusManager: () => void;
  onToggleMute: () => void;
  onStopVoice: () => void;
  onOpenSkillsSettings: () => void;
  onClose?: () => void;
}

export const LucianDynamicIsland: React.FC<LucianDynamicIslandProps> = ({
  selectedTask,
  config,
  nowMs,
  nowSpeaking,
  youtubePlaying,
  youtubeTrackTitle,
  managerStatus,
  activeSkillCount,
  runningCount,
  queuedCount,
  isSatelliteDiving = false,
  cameraPreset = 'topdown',
  onTriggerSatelliteDive,
  onInspectTask,
  onFocusHub,
  onFocusManager,
  onToggleMute,
  onStopVoice,
  onOpenSkillsSettings,
  onClose,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const islRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; dx: number } | null>(null);
  const moveDragRef = useRef<{
    startX: number;
    startY: number;
    origOffset: OverlayOffset;
    rect: { left: number; top: number; width: number; height: number };
  } | null>(null);
  const swipedRef = useRef(false);
  const swipeTimerRef = useRef<number>(0);

  const [modeIdx, setModeIdx] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [dragTranslateX, setDragTranslateX] = useState(0);
  const [isPressed, setIsPressed] = useState(false);
  const [portalOffset, setPortalOffset] = useState<OverlayOffset>(() =>
    loadOverlayOffset(OVERLAY_POS_ISLAND),
  );
  const portalOffsetRef = useRef(portalOffset);
  portalOffsetRef.current = portalOffset;

  useEffect(() => {
    const onReset = () => setPortalOffset({ dx: 0, dy: 0 });
    window.addEventListener(OVERLAY_RESET_EVENT, onReset);
    return () => window.removeEventListener(OVERLAY_RESET_EVENT, onReset);
  }, []);

  // Tự động nhảy qua tab Voice nếu Agent đang nói
  useEffect(() => {
    if (nowSpeaking.isSpeaking) {
      setModeIdx(1);
    }
  }, [nowSpeaking.isSpeaking]);

  useEffect(() => {
    return () => {
      if (swipeTimerRef.current) window.clearTimeout(swipeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExpanded(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  const metrics = selectedTask
    ? computeTaskProgressMetrics(selectedTask, config, nowMs)
    : null;
  const pct = metrics ? Math.round(metrics.progressPct) : 0;
  const ringOffset = (56.55 * (1 - pct / 100)).toFixed(2);

  const currentMode = MODES[modeIdx];
  const isAudioActive = nowSpeaking.isSpeaking || youtubePlaying;

  const stepMode = (dir: number) => {
    setModeIdx((i) => (i + dir + MODES.length) % MODES.length);
  };

  return (
    <div
      ref={rootRef}
      className="ux u459 pointer-events-auto"
      style={{
        transform: `translate3d(${portalOffset.dx}px, ${portalOffset.dy}px, 0)`,
      }}
    >
      <div
        className={`u459-at ${dragTranslateX !== 0 ? 'is-drag' : ''}`}
        style={
          dragTranslateX !== 0
            ? { transform: `translateX(${dragTranslateX.toFixed(1)}px)` }
            : undefined
        }
      >
        <div
          ref={islRef}
          className={`u459-i ${expanded ? 'is-open' : ''} ${
            isPressed ? 'is-press' : ''
          } ${!isAudioActive ? 'is-paused' : ''}`}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('.u459-action')) return;
            if (swipedRef.current) {
              swipedRef.current = false;
              return;
            }
            setExpanded((v) => !v);
          }}
          onPointerDown={(e) => {
            if (e.button !== 0 || (e.target as HTMLElement).closest('.u459-action')) {
              return;
            }
            dragRef.current = { startX: e.clientX, dx: 0 };
            setIsPressed(true);
          }}
          onPointerMove={(e) => {
            const st = dragRef.current;
            if (!st) return;
            st.dx = e.clientX - st.startX;
            const r = Math.sign(st.dx) * Math.min(44, Math.abs(st.dx) * 0.4);
            setDragTranslateX(r);
            if (Math.abs(st.dx) > 8) {
              setIsPressed(false);
            }
          }}
          onPointerUp={() => {
            const st = dragRef.current;
            if (!st) return;
            dragRef.current = null;
            setIsPressed(false);
            setDragTranslateX(0);
            if (Math.abs(st.dx) > 34) {
              swipedRef.current = true;
              swipeTimerRef.current = window.setTimeout(() => {
                swipedRef.current = false;
              }, 0);
              stepMode(st.dx < 0 ? 1 : -1);
            }
          }}
          onPointerCancel={() => {
            dragRef.current = null;
            setIsPressed(false);
            setDragTranslateX(0);
          }}
        >
          <button
            type="button"
            className="u459-tap"
            aria-expanded={expanded}
            aria-label="Dynamic Island điều phối phòng 3D — nhấn để mở rộng hoặc dùng mũi tên trái/phải"
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                stepMode(e.key === 'ArrowRight' ? 1 : -1);
              } else if (e.key === 'Escape' && expanded) {
                e.preventDefault();
                setExpanded(false);
              }
            }}
          />

          {/* 1A. Pipeline Compact */}
          <div className={`u459-v u459-cp ${!expanded && currentMode === 'pipeline' ? 'is-on' : ''}`}>
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                className="u459-action p-0.5 rounded text-slate-400 hover:text-cyan-300 cursor-grab active:cursor-grabbing shrink-0"
                title="Kéo để di chuyển thanh thông báo (Nhấp đúp đặt lại)"
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setPortalOffset({ dx: 0, dy: 0 });
                  saveOverlayOffset(OVERLAY_POS_ISLAND, { dx: 0, dy: 0 });
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.button !== 0 || !rootRef.current) return;
                  const r = rootRef.current.getBoundingClientRect();
                  moveDragRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    origOffset: portalOffsetRef.current,
                    rect: { left: r.left, top: r.top, width: r.width, height: r.height },
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const st = moveDragRef.current;
                  if (!st) return;
                  e.stopPropagation();
                  const clamped = clampDragDelta(
                    st.origOffset.dx + (e.clientX - st.startX),
                    st.origOffset.dy + (e.clientY - st.startY),
                    st.rect,
                    st.origOffset,
                    window.innerWidth,
                    window.innerHeight,
                  );
                  setPortalOffset(clamped);
                }}
                onPointerUp={(e) => {
                  if (!moveDragRef.current) return;
                  e.stopPropagation();
                  moveDragRef.current = null;
                  saveOverlayOffset(OVERLAY_POS_ISLAND, portalOffsetRef.current);
                }}
                onPointerCancel={() => {
                  moveDragRef.current = null;
                }}
              >
                <GripVertical className="w-3 h-3" />
              </button>
              <svg className="u459-ring" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <circle
                  className="fg"
                  cx="12"
                  cy="12"
                  r="9"
                  style={{ strokeDashoffset: ringOffset }}
                />
              </svg>
              <span className="text-[11px] font-bold text-slate-100 truncate">
                {isSatelliteDiving
                  ? 'Đang zoom từ vệ tinh xuống...'
                  : cameraPreset === 'satellite'
                    ? 'Vệ Tinh · Đô Thị AI Tech'
                    : selectedTask
                      ? selectedTask.title
                      : 'Phòng 3D Sẵn sàng'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {cameraPreset === 'satellite' && !isSatelliteDiving && onTriggerSatelliteDive ? (
                <button
                  type="button"
                  className="u459-action px-2 py-0.5 rounded-full bg-cyan-400 text-slate-950 font-bold text-[9.5px]"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTriggerSatelliteDive();
                  }}
                >
                  Hạ cánh
                </button>
              ) : (
                <span className="text-[11px] font-mono font-bold text-cyan-300">
                  {selectedTask ? `${pct}%` : `${runningCount}/${queuedCount}`}
                </span>
              )}
              <span className="u459-dot" aria-hidden="true">
                {MODES.map((m, idx) => (
                  <button
                    key={m}
                    type="button"
                    tabIndex={-1}
                    className={`u459-action ${idx === modeIdx ? 'is-cur' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setModeIdx(idx);
                    }}
                  />
                ))}
              </span>
              {onClose && (
                <button
                  type="button"
                  className="u459-action p-0.5 rounded-full hover:bg-rose-500/30 text-slate-400 hover:text-white transition"
                  title="Đóng thanh thông báo trạng thái"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                  }}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* 1B. Pipeline Expanded */}
          <div className={`u459-v u459-xp ${expanded && currentMode === 'pipeline' ? 'is-on' : ''}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <svg className="u459-ring" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <circle
                  className="fg"
                  cx="12"
                  cy="12"
                  r="9"
                  style={{ strokeDashoffset: ringOffset }}
                />
              </svg>
              <div className="min-w-0">
                <div className="text-[12px] font-bold text-white truncate">
                  {selectedTask ? selectedTask.title : '9 AI Agents · Sẵn sàng'}
                </div>
                <div className="text-[10.5px] text-slate-300 truncate">
                  {metrics
                    ? `B${Math.min(metrics.totalSteps, metrics.completedSteps + 1)}/${metrics.totalSteps} · ${metrics.stageLabel} (${pct}%)`
                    : `Đang chạy: ${runningCount} · Hàng đợi: ${queuedCount}`}
                </div>
              </div>
            </div>
            <div className="u459-bs">
              <button
                type="button"
                className="u459-action u459-cb is-cyn"
                onClick={onInspectTask}
              >
                Chi tiết
              </button>
              <button
                type="button"
                className="u459-action u459-cb is-gry"
                onClick={onFocusHub}
              >
                Trung Tâm
              </button>
            </div>
          </div>

          {/* 2A. Voice / Music Compact */}
          <div className={`u459-v u459-cp ${!expanded && currentMode === 'voice' ? 'is-on' : ''}`}>
            <div className="flex items-center gap-2 min-w-0">
              <span className="u459-art" aria-hidden="true" />
              <span className="text-[11px] font-semibold text-slate-100 truncate">
                {nowSpeaking.isSpeaking
                  ? nowSpeaking.agentNameVi
                  : youtubePlaying
                    ? youtubeTrackTitle
                    : config.voice.muted
                      ? 'Âm thanh đang tắt'
                      : 'CIT Voice Standby'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="u459-eq" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
            </div>
          </div>

          {/* 2B. Voice / Music Expanded */}
          <div className={`u459-v u459-xp ${expanded && currentMode === 'voice' ? 'is-on' : ''}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="u459-art is-lg" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[12px] font-bold text-white truncate">
                  {nowSpeaking.isSpeaking
                    ? `${nowSpeaking.agentNameVi} (${nowSpeaking.chunkIndex}/${nowSpeaking.totalChunks})`
                    : youtubePlaying
                      ? youtubeTrackTitle
                      : 'CIT Voice & Nhạc Nền'}
                </div>
                <div className="text-[10.5px] text-slate-300 truncate">
                  {nowSpeaking.isSpeaking
                    ? nowSpeaking.currentChunkText
                    : config.voice.muted
                      ? 'Đang tắt tiếng hệ thống'
                      : 'Sẵn sàng báo cáo giọng nói'}
                </div>
              </div>
            </div>
            <div className="u459-bs">
              {nowSpeaking.isSpeaking && (
                <button
                  type="button"
                  className="u459-action u459-cb is-org"
                  onClick={onStopVoice}
                >
                  Dừng đọc
                </button>
              )}
              <button
                type="button"
                className="u459-action u459-cb is-gry"
                onClick={onToggleMute}
              >
                {config.voice.muted ? 'Bật tiếng' : 'Tắt tiếng'}
              </button>
            </div>
          </div>

          {/* 3A. Skills & Manager Compact */}
          <div className={`u459-v u459-cp ${!expanded && currentMode === 'skills' ? 'is-on' : ''}`}>
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="text-[11px] font-bold text-slate-100 truncate">
                {activeSkillCount} AI Skills · {managerStatus.locationLabel}
              </span>
            </div>
            <span className="text-[10.5px] font-semibold text-emerald-300 shrink-0">
              9 Phòng
            </span>
          </div>

          {/* 3B. Skills & Manager Expanded */}
          <div className={`u459-v u459-xp ${expanded && currentMode === 'skills' ? 'is-on' : ''}`}>
            <div className="min-w-0">
              <div className="text-[12px] font-bold text-white truncate">
                Quản Lý · {managerStatus.statusText}
              </div>
              <div className="text-[10.5px] text-emerald-300 truncate">
                {activeSkillCount} kỹ năng chuyên môn đang kích hoạt cho 9 phòng
              </div>
            </div>
            <div className="u459-bs">
              <button
                type="button"
                className="u459-action u459-cb is-grn"
                onClick={onOpenSkillsSettings}
              >
                Skills
              </button>
              <button
                type="button"
                className="u459-action u459-cb is-gry"
                onClick={onFocusManager}
              >
                Theo Quản Lý
              </button>
            </div>
          </div>
        </div>
      </div>

      <p className="u459-live" role="status">
        {currentMode} {expanded ? 'đã mở rộng' : 'thu gọn'}
      </p>
    </div>
  );
};
