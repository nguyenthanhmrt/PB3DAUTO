import React from 'react';
import {
  GitBranch,
  LayoutGrid,
  Moon,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { LucianSkyThemeSwitch } from './lucian/LucianSkyThemeSwitch';
import { UI_ACCENT_THEMES, UI_STYLE_PRESETS } from '../agents/departmentConfig';
import { departmentStore } from '../store/departmentStore';
import {
  HudWindowId,
  HudWindowState,
  UiAccentTheme,
  UiCustomizationConfig,
} from '../types/agent';
import { HUD_WINDOW_META, HUD_WINDOW_ORDER } from '../utils/windowLayout';
import { resetAllOverlayOffsets } from '../utils/overlayPosition';

interface UiCustomizerPopoverProps {
  open: boolean;
  ui: UiCustomizationConfig;
  hudWindows: Record<HudWindowId, HudWindowState>;
  onClose: () => void;
}

const THEME_ORDER: UiAccentTheme[] = ['cyan', 'emerald', 'violet', 'amber', 'frost'];

export const UiCustomizerPopover: React.FC<UiCustomizerPopoverProps> = ({
  open,
  ui,
  hudWindows,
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
              Cài Đặt View &amp; Giao Diện 3D
            </h3>
            <p className="text-[10px] text-slate-400">
              Đóng/mở sơ đồ 9 bước, cửa sổ nổi &amp; hiển thị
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

      {/* Chế độ Sáng / Tối (Lucian #021 Sky Switch + Quick Toggle) */}
      <div className="p-2 rounded-xl glass-subcard space-y-2">
        <div className="flex items-center justify-between gap-2">
          <LucianSkyThemeSwitch
            colorMode={ui.colorMode}
            scale={0.46}
            showLabel={true}
            onToggle={() => departmentStore.toggleColorMode()}
          />
          <span className="text-[10px] font-mono text-cyan-300">Lucian #021</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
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

      {/* Bật/Tắt từng cửa sổ làm việc */}
      <div className="p-2.5 rounded-xl glass-subcard space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
            <LayoutGrid className="w-3.5 h-3.5 text-cyan-300" />
            <span>Ẩn / Hiện các cửa sổ nổi</span>
          </div>
          <button
            type="button"
            onClick={() => departmentStore.resetHudWindows()}
            className="text-[10px] font-semibold text-cyan-300 hover:underline"
          >
            Sắp xếp lại
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5 pb-1">
          <button
            type="button"
            onClick={() => departmentStore.hideAllHudWindows()}
            className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/45 text-rose-100 text-[10px] font-semibold transition"
          >
            Tắt hết cửa sổ nổi
          </button>
          <button
            type="button"
            onClick={() => departmentStore.showAllHudWindows('restore')}
            className="px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/45 text-cyan-100 text-[10px] font-semibold transition"
          >
            Mở lại cửa sổ nổi
          </button>
        </div>
        {HUD_WINDOW_ORDER.map((winId) => {
          const meta = HUD_WINDOW_META[winId];
          const win = hudWindows[winId];
          return (
            <label
              key={winId}
              className="flex items-center justify-between gap-2 cursor-pointer text-[11px] text-slate-200 hover:text-white"
            >
              <span>{meta.label}</span>
              <input
                type="checkbox"
                checked={win.visible}
                onChange={(e) => {
                  if (e.target.checked) {
                    departmentStore.openHudWindow(winId);
                  } else {
                    departmentStore.closeHudWindow(winId);
                  }
                }}
                className="rounded border-slate-500 bg-transparent text-cyan-400 cursor-pointer"
              />
            </label>
          );
        })}
      </div>

      {/* Tùy biến đóng/mở Sơ Đồ 9 Bước trên Cài đặt View */}
      <div className="p-2.5 rounded-xl glass-subcard border border-cyan-400/25 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200">
            <GitBranch className="w-3.5 h-3.5 text-cyan-300" />
            <span>Sơ Đồ 9 Bước (Workflow View)</span>
          </div>
          <span
            className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
              ui.showWorkflowBar
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
            }`}
          >
            {ui.showWorkflowBar ? 'Đang mở' : 'Đã đóng'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => departmentStore.updateUiConfig({ showWorkflowBar: true })}
            className={`py-1 px-2 rounded-lg text-[10.5px] font-bold border transition ${
              ui.showWorkflowBar
                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                : 'bg-black/20 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            Mở Sơ Đồ 9 Bước
          </button>
          <button
            type="button"
            onClick={() => departmentStore.updateUiConfig({ showWorkflowBar: false })}
            className={`py-1 px-2 rounded-lg text-[10.5px] font-bold border transition ${
              !ui.showWorkflowBar
                ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                : 'bg-black/20 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            Đóng Sơ Đồ
          </button>
        </div>

        {ui.showWorkflowBar && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                departmentStore.updateUiConfig({ workflowBarCollapsed: false })
              }
              className={`py-1 px-2 rounded-lg text-[10px] font-semibold border transition ${
                !ui.workflowBarCollapsed
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                  : 'bg-black/20 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              Mở rộng đầy đủ
            </button>
            <button
              type="button"
              onClick={() =>
                departmentStore.updateUiConfig({ workflowBarCollapsed: true })
              }
              className={`py-1 px-2 rounded-lg text-[10px] font-semibold border transition ${
                ui.workflowBarCollapsed
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                  : 'bg-black/20 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              Thu gọn 1 dòng
            </button>
          </div>
        )}

        {(
          [
            { key: 'showWorkflowDiagram', label: 'Hiện dải 9 nút liên kết mũi tên' },
            { key: 'showWorkflowSimControls', label: 'Hiện thanh Mô Phỏng & Tốc độ' },
            { key: 'show3DWorkflowNetwork', label: 'Hiện đường nối 9 bước trong 3D' },
            { key: 'autoFollowWorkflow', label: 'Camera tự động theo luồng 9 bước' },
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

      {/* Bật/Tắt từng vùng hiển thị */}
      <div className="p-2.5 rounded-xl glass-subcard space-y-2">
        <div className="text-[11px] font-semibold text-slate-300">
          Thành phần HUD &amp; Camera 3D
        </div>
        {(
          [
            { key: 'showCameraBar', label: 'Thanh Góc Nhìn 3D' },
            { key: 'showNotifications', label: 'Cổng Thông Báo Nổi (Toast)' },
            { key: 'showDynamicIsland', label: 'Thanh Thông Báo Trạng Thái' },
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
        <button
          type="button"
          onClick={() => {
            resetAllOverlayOffsets();
            departmentStore.updateUiConfig({
              showNotifications: true,
              showDynamicIsland: true,
            });
          }}
          className="w-full mt-1 py-1 px-2 rounded-lg glass-pill hover:border-cyan-400/60 text-[10px] font-semibold text-cyan-200 transition"
        >
          Đặt lại vị trí &amp; Mở lại Cổng Thông Báo
        </button>
      </div>

      {/* Kích thước 2 cửa sổ chính */}
      <div className="p-2.5 rounded-xl glass-subcard space-y-2">
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-slate-300">Rộng cửa sổ Điều Phối</span>
            <span className="font-mono text-[10px] text-cyan-300">
              {hudWindows.dispatch.width}px
            </span>
          </div>
          <input
            type="range"
            min="260"
            max="460"
            step="5"
            value={hudWindows.dispatch.width}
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
            <span className="text-[11px] text-slate-300">Rộng cửa sổ Báo Cáo</span>
            <span className="font-mono text-[10px] text-cyan-300">
              {hudWindows.inspector.width}px
            </span>
          </div>
          <input
            type="range"
            min="290"
            max="540"
            step="5"
            value={hudWindows.inspector.width}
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
