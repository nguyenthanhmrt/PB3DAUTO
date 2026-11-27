import { Component, ErrorInfo, ReactNode, useEffect, useState } from 'react';
import { UI_ACCENT_THEMES } from './agents/departmentConfig';
import { DepartmentHUD } from './components/DepartmentHUD';
import { ProviderSettingsModal } from './components/ProviderSettingsModal';
import { SessionHistoryDrawer } from './components/SessionHistoryDrawer';
import { OfficeScene } from './scene/OfficeScene';
import { departmentStore, useDepartmentStore } from './store/departmentStore';
import { AGENT_PIPELINE_ORDER, ManagerRuntimeStatus } from './types/agent';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class SceneErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[3D Scene Error]', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#070B12] text-slate-300 p-6">
          <div className="max-w-md text-center space-y-2 tactical-glass p-6 rounded-2xl border border-amber-500/40">
            <h2 className="text-sm font-bold text-amber-300">
              Không gian WebGL 3D tạm thời không khả dụng
            </h2>
            <p className="text-xs text-slate-400">
              Hệ thống điều phối 9 AI Agents, giọng nói CIT Voice và xuất báo cáo vẫn hoạt động bình thường trên HUD.
            </p>
            <p className="text-[11px] font-mono text-rose-300">
              {this.state.errorMessage}
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const state = useDepartmentStore();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [isSatelliteDiving, setIsSatelliteDiving] = useState(false);
  const [managerStatus, setManagerStatus] = useState<ManagerRuntimeStatus>({
    mode: 'patrolling',
    targetAgentId: 'IdeaAgent',
    locationLabel: 'Phòng 01 · Ý Tưởng',
    statusText: 'Đang đi tuần kiểm tra văn phòng',
    isWalking: false,
  });

  const activeSession =
    state.sessions.find((s) => s.id === state.activeSessionId) || state.sessions[0];

  const activeTaskCount = activeSession.tasks.filter(
    (t) => t.status === 'running',
  ).length;
  const queuedTaskCount = activeSession.tasks.filter(
    (t) => t.status === 'queued',
  ).length;

  const selectedTask =
    (state.selectedTaskId &&
      activeSession.tasks.find((t) => t.id === state.selectedTaskId)) ||
    activeSession.tasks[0] ||
    null;

  useEffect(() => {
    departmentStore.mount();
    void departmentStore.refreshBridgeHealth();
    void departmentStore.refreshAgyQuota(false);
    void departmentStore.refreshTestEnvironment();
    void departmentStore.refreshCompanySkills();
    return () => {
      departmentStore.dispose();
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      departmentStore.clampHudWindowsToViewport(
        window.innerWidth,
        window.innerHeight,
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const ui = state.config.ui;
    const isLight = ui.colorMode === 'light';
    const theme = UI_ACCENT_THEMES[ui.accentTheme] || UI_ACCENT_THEMES.cyan;
    const rootEl = document.documentElement;
    const rootStyle = rootEl.style;

    rootEl.dataset.theme = ui.colorMode;
    rootEl.classList.toggle('dark', !isLight);

    const clampedOpacity = Math.min(0.85, Math.max(0.08, ui.glassOpacity));
    const cardAlpha = Math.max(0.06, clampedOpacity - 0.08);
    rootStyle.setProperty('--hud-bg-alpha', clampedOpacity.toFixed(2));
    rootStyle.setProperty('--hud-card-alpha', cardAlpha.toFixed(2));
    rootStyle.setProperty('--hud-blur', `${Math.min(24, Math.max(0, ui.glassBlur))}px`);
    rootStyle.setProperty('--hud-border-rgb', isLight ? theme.lightBorderRgb : theme.borderRgb);
    rootStyle.setProperty('--hud-tint-rgb', isLight ? theme.lightTintRgb : theme.tintRgb);
    rootStyle.setProperty('--hud-accent-hex', theme.swatch);
    rootStyle.setProperty('--ux-accent', theme.swatch);
  }, [state.config.ui]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setSettingsOpen(false);
        setHistoryOpen(false);
        departmentStore.closeDepartmentRoomCard();
        return;
      }

      if (isTyping || settingsOpen || historyOpen) return;

      if (e.key === '0') {
        departmentStore.setCameraPreset('overview');
      } else if (e.key === 't' || e.key === 'T') {
        departmentStore.setCameraPreset('topdown');
      } else if (e.key === 'v' || e.key === 'V') {
        departmentStore.triggerSatelliteZoomDive();
      } else if (e.key === 'b' || e.key === 'B') {
        departmentStore.toggleBuildingViewMode();
      } else if (e.key === 'f' || e.key === 'F') {
        departmentStore.toggleAllFloatingWindows();
      } else if (e.key === 'i' || e.key === 'I') {
        departmentStore.resetCameraToIsometric();
      } else if (e.key === 'h' || e.key === 'H') {
        departmentStore.setCameraPreset('hub');
      } else if (e.key === 'm' || e.key === 'M') {
        departmentStore.setCameraPreset('manager');
      } else if (e.key >= '1' && e.key <= '9') {
        const idx = Number.parseInt(e.key, 10) - 1;
        const agentId = AGENT_PIPELINE_ORDER[idx];
        if (agentId) {
          departmentStore.setCameraPreset(agentId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, historyOpen]);

  const activeTheme =
    UI_ACCENT_THEMES[state.config.ui.accentTheme] || UI_ACCENT_THEMES.cyan;
  const activeSkillCount = state.config.skills.enabled
    ? state.companySkills.filter(
        (s) => !state.config.skills.disabledSkillIds.includes(s.id),
      ).length
    : 0;

  return (
    <main
      className={`relative w-screen h-screen overflow-hidden ${
        state.config.ui.colorMode === 'light' ? 'bg-[#E6EEF8]' : 'bg-[#070B12]'
      }`}
    >
      <SceneErrorBoundary>
        <OfficeScene
          agentStatuses={state.agentStatuses}
          handoffPackets={state.handoffPackets}
          selectedAgentId={state.selectedAgentId}
          hoveredAgentId={state.hoveredAgentId}
          selectedTask={selectedTask}
          cameraPreset={state.cameraPreset}
          cameraTriggerNonce={state.cameraTriggerNonce}
          activeTaskCount={activeTaskCount}
          queuedTaskCount={queuedTaskCount}
          activeSkillCount={activeSkillCount}
          accentColor={activeTheme.swatch}
          show3DLabels={state.config.ui.show3DLabels}
          show3DWorkflowNetwork={state.config.ui.show3DWorkflowNetwork}
          colorMode={state.config.ui.colorMode}
          buildingViewMode={state.config.ui.buildingViewMode}
          roomLights={state.roomLights}
          managerSummon={state.managerSummon}
          managerTargetAgentId={managerStatus.targetAgentId}
          satelliteDiveNonce={state.satelliteDiveNonce}
          onSelectAgent={(id) => departmentStore.selectAgent(id)}
          onClickRoom={(id) => departmentStore.openDepartmentRoom(id)}
          onFocusAgent={(id) => departmentStore.setCameraPreset(id)}
          onSelectCameraPreset={(preset) => departmentStore.setCameraPreset(preset)}
          onFocusHub={() => departmentStore.setCameraPreset('hub')}
          onFocusManager={() => departmentStore.setCameraPreset('manager')}
          onToggleBuildingView={() => departmentStore.toggleBuildingViewMode()}
          onDiveBuildingMode={(mode) => departmentStore.setBuildingViewModeSilent(mode)}
          onDiveActiveChange={setIsSatelliteDiving}
          onManagerStatusChange={setManagerStatus}
          onHoverAgent={(id) => departmentStore.hoverAgent(id)}
        />
      </SceneErrorBoundary>

      <DepartmentHUD
        config={state.config}
        activeSession={activeSession}
        agentStatuses={state.agentStatuses}
        managerStatus={managerStatus}
        handoffPackets={state.handoffPackets}
        visualSim={state.visualSim}
        hudWindows={state.hudWindows}
        reviewCouncils={state.reviewCouncils}
        afterSales={state.afterSales}
        consultations={state.consultations}
        liveSession={state.liveSession}
        selectedAgentId={state.selectedAgentId}
        activeRoomCardAgentId={state.activeRoomCardAgentId}
        roomLights={state.roomLights}
        isSatelliteDiving={isSatelliteDiving}
        selectedTaskId={state.selectedTaskId}
        cameraPreset={state.cameraPreset}
        nowSpeaking={state.nowSpeaking}
        bridgeHealth={state.bridgeHealth}
        agyQuota={state.agyQuota}
        testEnv={state.testEnv}
        companySkills={state.companySkills}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
      />

      <ProviderSettingsModal
        open={settingsOpen}
        config={state.config}
        bridgeHealth={state.bridgeHealth}
        agyQuota={state.agyQuota}
        testEnv={state.testEnv}
        availableVoices={state.availableVoices}
        companySkills={state.companySkills}
        onClose={() => setSettingsOpen(false)}
      />

      <SessionHistoryDrawer
        open={historyOpen}
        sessions={state.sessions}
        activeSessionId={state.activeSessionId}
        config={state.config}
        onClose={() => setHistoryOpen(false)}
      />
    </main>
  );
}

export default App;
