// Lucian UX/UI Prompt #021 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#021
import React from 'react';
import { UiColorMode } from '../../types/agent';
import { emitOfficeToast } from '../../utils/officeToastBus';
import './lucian-021.css';

interface LucianSkyThemeSwitchProps {
  colorMode: UiColorMode;
  scale?: number;
  showLabel?: boolean;
  onToggle: () => void;
}

export const LucianSkyThemeSwitch: React.FC<LucianSkyThemeSwitchProps> = ({
  colorMode,
  scale = 0.36,
  showLabel = false,
  onToggle,
}) => {
  const isNight = colorMode === 'dark';

  const handleClick = () => {
    const nextLabel = isNight ? 'Giao diện Sáng (Ban ngày)' : 'Giao diện Tối (ArchViz)';
    onToggle();
    emitOfficeToast({
      kind: 'info',
      title: `Đã chuyển sang ${nextLabel}`,
      subtitle: 'Đồng bộ màu kính HUD & ánh sáng 3D · Lucian #021',
    });
  };

  return (
    <div
      className="u021-host"
      style={{ '--u021-scale': String(scale) } as React.CSSProperties}
    >
      <div className="u021-slot">
        <div className={`ux u021 ${isNight ? 'is-night' : ''}`}>
          <button
            type="button"
            className="u021-sw"
            role="switch"
            aria-checked={isNight}
            aria-label={
              isNight
                ? 'Đang ở chế độ Tối — bấm để chuyển sang chế độ Sáng'
                : 'Đang ở chế độ Sáng — bấm để chuyển sang chế độ Tối'
            }
            title={
              isNight
                ? 'Chuyển sang Giao diện Sáng (Ban ngày)'
                : 'Chuyển sang Giao diện Tối'
            }
            onClick={handleClick}
          >
            <span className="u021-halo" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="u021-stars" aria-hidden="true">
              <i style={{ left: '30px', top: '20px' }} />
              <i style={{ left: '58px', top: '56px', animationDelay: '-0.6s', width: '3px', height: '3px' }} />
              <i style={{ left: '86px', top: '26px', animationDelay: '-1.2s' }} />
              <i style={{ left: '44px', top: '72px', animationDelay: '-1.8s', width: '3px', height: '3px' }} />
              <i style={{ left: '110px', top: '60px', animationDelay: '-0.9s', width: '2px', height: '2px' }} />
              <i style={{ left: '20px', top: '46px', animationDelay: '-1.5s', width: '2px', height: '2px' }} />
            </span>
            <span className="u021-clouds" aria-hidden="true">
              <i />
              <i />
            </span>
            <span className="u021-knob" aria-hidden="true">
              <span className="u021-moon">
                <i />
                <i />
                <i />
              </span>
            </span>
          </button>
        </div>
      </div>
      {showLabel && (
        <span className="text-[11px] font-semibold text-slate-200 select-none">
          {isNight ? 'Tối (Đêm sao)' : 'Sáng (Bầu trời)'}
        </span>
      )}
    </div>
  );
};
