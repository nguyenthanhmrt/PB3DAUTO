import React from 'react';
import { Moon, Palette, RotateCcw, SlidersHorizontal, Sparkles, Sun, X } from 'lucide-react';
import { UI_ACCENT_THEMES, UI_STYLE_PRESETS } from '../agents/departmentConfig';
import { departmentStore } from '../store/departmentStore';
import { UiAccentTheme, UiCustomizationConfig } from '../types/agent';

interface UiCustomizerPopoverProps {
  open: boolean;
  ui: UiCustomizationConfig;
  onClose: () => void;
}

const THEME_ORDER: UiAccentTheme[] = ['cyan', 'emerald', 'violet', 'amber', 'frost'];

export const UiCustomizerPopover: React.FC<UiCustomizerPopoverProps> = ({
  open,
  ui,
  onClose,
}) => {
  if (!open) return null;

  const opacityPct = Math.round(ui.glassOpacity * 100);

  return (
    <div
      className="pointer-events-auto ui-themed-surface fixed top-16 right-3 z-40 w-[335px] max-w-[92vw] max-h-[calc(100vh-84px)] overflow-y-auto tactical-scroll tactical-glass-modal rounded-2xl p-4 space-y-3.5 text-xs"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Tiêu đề */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-cyan-300" />
          <div>
            <h3 className="text-xs font-bold text-slate-100">
              Tùy Chỉnh Giao Diện Trong Suốt
            </h3>
            <p className="text-[10px] text-slate-400">
              Thay đổi trực tiếp theo thời gian thực
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg glass-subcard text-slate-400 hover:text-slate-100 transition"
          title="Đóng bảng tùy chỉnh"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Chế độ Sáng / Tối */}
      <div className="p-1.5 rounded-xl glass-subcard grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => departmentStore.updateUiConfig({ colorMode: 'dark' })}
          className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
            ui.colorMode === 'dark'
              ? 'bg-cyan-400 text-slate-950 shadow'
              : 'text-slate-300 hover:bg-white/10'
          }`}
        >
          <Moon className="w-3.5 h-3.5" />
          <span>Giao diện Tối</span>
        </button>
        <button
          type="button"
          onClick={() => departmentStore.updateUiConfig({ colorMode: 'light' })}
          className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
            ui.colorMode === 'light'
              ? 'bg-cyan-400 text-slate-950 shadow'
              : 'text-slate-300 hover:bg-white/10'
          }`}
        >
          <Sun className="w-3.5 h-3.5" />
          <span>Giao diện Sáng</span>
        </button>
      </div>

      {/* 4 Preset nhanh */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
          <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
          <span>Mẫu giao diện nhanh</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {UI_STYLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => departmentStore.updateUiConfig(preset.patch)}
              className="p-2 rounded-lg glass-subcard hover:border-cyan-400/50 text-left transition"
            >
              <div className="text-[11px] font-semibold text-slate-100">
                {preset.label}
              </div>
              <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                {preset.description}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Thanh trượt Độ mờ nền & Độ mờ kính */}
      <div className="p-2.5 rounded-xl glass-subcard space-y-2.5">
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-medium text-slate-200">
              Độ mờ nền (Trong suốt)
            </span>
            <span className="font-mono text-[11px] font-bold text-cyan-300">
              {opacityPct}%
            </span>
          </div>
          <input
            type="range"
            min="8"
            max="85"
            step="1"
            value={opacityPct}
            onChange={(e) =>
              departmentStore.updateUiConfig({
                glassOpacity: Number(e.target.value) / 100,
              })
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-medium text-slate-200">
              Độ mờ kính (Blur)
            </span>
            <span className="font-mono text-[11px] font-bold text-cyan-300">
              {ui.glassBlur}px
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="24"
            step="1"
            value={ui.glassBlur}
            onChange={(e) =>
              departmentStore.updateUiConfig({
                glassBlur: Number(e.target.value),
              })
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>
      </div>

      {/* Bảng màu viền & tông kính */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
          <Palette className="w-3.5 h-3.5 text-cyan-300" />
          <span>Tông màu kính &amp; viền</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {THEME_ORDER.map((themeId) => {
            const meta = UI_ACCENT_THEMES[themeId];
            const isSelected = ui.accentTheme === themeId;
            return (
              <button
                key={themeId}
                type="button"
                onClick={() => departmentStore.updateUiConfig({ accentTheme: themeId })}
                className={`py-1.5 px-1 rounded-lg border flex flex-col items-center gap-1 transition ${
                  isSelected
                    ? 'border-white/70 bg-white/15 text-white'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/30'
                }`}
                title={meta.label}
              >
                <span
                  className="w-4 h-4 rounded-full border border-white/40"
                  style={{ backgroundColor: meta.swatch }}
                />
                <span className="text-[9px] truncate max-w-full">
                  {meta.label.split(' ').slice(-1)[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bật/Tắt từng vùng hiển thị */}
      <div className="p-2.5 rounded-xl glass-subcard space-y-2">
        <div className="text-[11px] font-semibold text-slate-300">
          Thành phần hiển thị
        </div>
        {(
          [
            { key: 'showLeftPanel', label: 'Cột Trái (Giao tác vụ)' },
            { key: 'showRightPanel', label: 'Cột Phải (Báo cáo & Nhật ký)' },
            { key: 'showCameraBar', label: 'Thanh Góc Nhìn 3D' },
            { key: 'showWorkflowBar', label: 'Thanh Luồng Công Việc 8 Bước' },
            { key: 'autoFollowWorkflow', label: 'Camera tự động theo luồng' },
            { key: 'show3DLabels', label: 'Nhãn 3D trên Phòng & Agent' },
            { key: 'compactMode', label: 'Chế độ Gọn Nhẹ (Compact)' },
          ] as const
        ).map((item) => (
          <label
            key={item.key}
            className="flex items-center justify-between gap-2 cursor-pointer text-[11px] text-slate-200 hover:text-white"
          >
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={ui[item.key]}
              onChange={(e) =>
                departmentStore.updateUiConfig({
                  [item.key]: e.target.checked,
                })
              }
              className="rounded border-slate-500 bg-transparent text-cyan-400 cursor-pointer"
            />
          </label>
        ))}
      </div>

      {/* Kích thước 2 cột bên */}
      <div className="p-2.5 rounded-xl glass-subcard space-y-2">
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-slate-300">Rộng cột trái</span>
            <span className="font-mono text-[10px] text-cyan-300">
              {ui.leftPanelWidth}px
            </span>
          </div>
          <input
            type="range"
            min="260"
            max="400"
            step="5"
            value={ui.leftPanelWidth}
            onChange={(e) =>
              departmentStore.updateUiConfig({
                leftPanelWidth: Number(e.target.value),
              })
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-slate-300">Rộng cột phải</span>
            <span className="font-mono text-[10px] text-cyan-300">
              {ui.rightPanelWidth}px
            </span>
          </div>
          <input
            type="range"
            min="280"
            max="460"
            step="5"
            value={ui.rightPanelWidth}
            onChange={(e) =>
              departmentStore.updateUiConfig({
                rightPanelWidth: Number(e.target.value),
              })
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>
      </div>

      {/* Khôi phục mặc định */}
      <button
        type="button"
        onClick={() => departmentStore.resetUiConfig()}
        className="w-full py-1.5 rounded-lg glass-subcard hover:border-amber-400/50 text-slate-200 hover:text-amber-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Khôi phục mặc định</span>
      </button>
    </div>
  );
};
