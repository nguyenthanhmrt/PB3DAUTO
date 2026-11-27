// Lucian UX/UI Prompt #010 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#010
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { emitOfficeToast } from '../../utils/officeToastBus';
import './lucian-010.css';

export type DispatchActionMode = 'dispatch' | 'batch' | 'sim';

interface DispatchOption {
  id: DispatchActionMode;
  label: string;
  desc: string;
  busy: string;
  done: string;
  gradient: string;
}

const DISPATCH_OPTIONS: DispatchOption[] = [
  {
    id: 'dispatch',
    label: 'Giao Nhiệm Vụ 9 Bước',
    desc: 'Chạy qua 9 AI Agents & 51 Skills công ty',
    busy: 'Đang nạp tác vụ...',
    done: 'Đã vào hàng đợi',
    gradient: 'linear-gradient(140deg, #06b6d4, #3b82f6)',
  },
  {
    id: 'batch',
    label: 'Chạy 3 Tác Vụ Song Song',
    desc: 'Thử tải đa luồng & kiểm tra bàn giao 3D',
    busy: 'Đang nạp 3 luồng...',
    done: 'Đã mở 3 luồng',
    gradient: 'linear-gradient(140deg, #f59e0b, #f97316)',
  },
  {
    id: 'sim',
    label: 'Mô Phỏng Luồng 3D',
    desc: 'Diễn hoạt nhanh hành trình Quản Lý & 9 phòng',
    busy: 'Đang kích hoạt 3D...',
    done: 'Đang mô phỏng 3D',
    gradient: 'linear-gradient(140deg, #10b981, #0ea5e9)',
  },
];

interface LucianSplitDispatchButtonProps {
  onDispatchSingle: () => void;
  onDispatchBatch: () => void;
  onTriggerSim: () => void;
}

export const LucianSplitDispatchButton: React.FC<LucianSplitDispatchButtonProps> = ({
  onDispatchSingle,
  onDispatchBatch,
  onTriggerSim,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const timersRef = useRef<number[]>([]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<DispatchActionMode>('dispatch');
  const [runState, setRunState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [liveText, setLiveText] = useState('');

  const selectedOption =
    DISPATCH_OPTIONS.find((o) => o.id === selectedId) || DISPATCH_OPTIONS[0];

  const displayLabel =
    runState === 'busy'
      ? selectedOption.busy
      : runState === 'done'
        ? selectedOption.done
        : selectedOption.label;

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        caretRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const handleOpenToggle = () => {
    const next = !menuOpen;
    setMenuOpen(next);
    if (next) {
      const idx = DISPATCH_OPTIONS.findIndex((o) => o.id === selectedId);
      const t = window.setTimeout(() => {
        optionRefs.current[Math.max(0, idx)]?.focus({ preventScroll: true });
      }, 30);
      timersRef.current.push(t);
    }
  };

  const handleOptionKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const dir = e.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = (idx + dir + DISPATCH_OPTIONS.length) % DISPATCH_OPTIONS.length;
      optionRefs.current[nextIdx]?.focus();
    }
  };

  const executeSelected = () => {
    if (runState !== 'idle') return;
    setMenuOpen(false);

    if (selectedId === 'dispatch') {
      onDispatchSingle();
      emitOfficeToast({
        kind: 'ok',
        title: 'Đã giao nhiệm vụ vào dây chuyền 9 bước',
        subtitle: 'Tự động ghép các skill phù hợp cho từng phòng',
      });
    } else if (selectedId === 'batch') {
      onDispatchBatch();
      emitOfficeToast({
        kind: 'info',
        title: 'Đã nạp 3 tác vụ song song',
        subtitle: '9 phòng đang phân luồng xử lý',
      });
    } else {
      onTriggerSim();
      emitOfficeToast({
        kind: 'info',
        title: 'Đang chạy mô phỏng luồng 3D',
        subtitle: 'Quan sát bàn giao gói tin giữa 9 phòng',
      });
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setRunState('busy');
    setLiveText(selectedOption.busy);

    const t1 = window.setTimeout(() => {
      setRunState('done');
      setLiveText(selectedOption.done);
    }, reduced ? 100 : 1250);

    const t2 = window.setTimeout(() => {
      setRunState('idle');
      setLiveText('');
    }, reduced ? 500 : 2500);

    timersRef.current.push(t1, t2);
  };

  return (
    <div
      ref={rootRef}
      className="ux u010"
      data-state={runState}
      data-open={menuOpen ? '1' : '0'}
    >
      <div className="u010-grp">
        <button
          type="button"
          className="u010-main"
          onClick={executeSelected}
        >
          <span className="u010-ic" aria-hidden="true">
            <svg className="u010-go" viewBox="0 0 24 24">
              <path d="M12 15l-3-3c1.5-4.5 4.5-7.5 10-8-.5 5.5-3.5 8.5-8 10zM9 12H5l2.5-3.5H11M12 15v4l3.5-2.5V13M6.5 17.5l-2 2" />
            </svg>
            <svg className="u010-spin" viewBox="0 0 24 24">
              <path d="M12 4a8 8 0 1 0 8 8" />
            </svg>
            <svg className="u010-ok" viewBox="0 0 24 24">
              <path d="M5.5 12.5l4.2 4.2L18.5 8" />
            </svg>
          </span>
          <span className="u010-labs">
            <span>{displayLabel}</span>
          </span>
          <span className="u010-bar" aria-hidden="true" />
        </button>

        <span className="u010-div" aria-hidden="true" />

        <button
          ref={caretRef}
          type="button"
          className="u010-caret"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label="Chọn chế độ giao nhiệm vụ"
          onClick={handleOpenToggle}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6.5 14.5l5.5-5.5 5.5 5.5" />
          </svg>
        </button>
      </div>

      <ul className="u010-menu" role="menu" aria-label="Tùy chọn giao nhiệm vụ">
        {DISPATCH_OPTIONS.map((opt, idx) => (
          <li key={opt.id} role="none">
            <button
              ref={(el) => {
                optionRefs.current[idx] = el;
              }}
              type="button"
              className="u010-opt"
              role="menuitemradio"
              aria-checked={selectedId === opt.id}
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setSelectedId(opt.id);
                setMenuOpen(false);
                caretRef.current?.focus({ preventScroll: true });
              }}
              onKeyDown={(e) => handleOptionKeyDown(idx, e)}
            >
              <span
                className="u010-oi"
                style={{ background: opt.gradient }}
                aria-hidden="true"
              >
                {opt.id === 'dispatch' ? (
                  <svg viewBox="0 0 24 24">
                    <path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" />
                  </svg>
                ) : opt.id === 'batch' ? (
                  <svg viewBox="0 0 24 24">
                    <rect x="4" y="4" width="7" height="7" rx="1.5" />
                    <rect x="13" y="4" width="7" height="7" rx="1.5" />
                    <rect x="4" y="13" width="16" height="7" rx="1.5" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24">
                    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </span>
              <span>
                <b>{opt.label}</b>
                <small>{opt.desc}</small>
              </span>
              <span className="u010-chk" aria-hidden="true">
                <svg viewBox="0 0 12 12">
                  <path d="M2.5 6.2l2.2 2.2L9.5 3.6" />
                </svg>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <span className="u010-live" aria-live="polite">
        {liveText}
      </span>
    </div>
  );
};
