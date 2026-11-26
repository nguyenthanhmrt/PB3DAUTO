import React, { ComponentRef, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  Environment,
  Html,
  Lightformer,
  OrbitControls,
  Sky,
  Stars,
} from '@react-three/drei';
import * as THREE from 'three';
import { AGENTS_LIST, CAMERA_PRESETS } from '../agents/departmentConfig';
import {
  AgentId,
  AgentRuntimeStatus,
  BuildingViewMode,
  CameraPresetId,
  HandoffPacket,
  ManagerRuntimeStatus,
  ManagerSummonRequest,
  PipelineTask,
  UiColorMode,
} from '../types/agent';
import { createDuskSkyTexture } from './architecturalTextures';
import { AgentStation3D } from './AgentStation3D';
import { ModernBuilding3D } from './ModernBuilding3D';
import { OfficeFurniture3D } from './OfficeFurniture3D';
import { OfficeManager3D } from './OfficeManager3D';
import { OfficeRooms3D } from './OfficeRooms3D';
import { WorkflowNetwork3D } from './WorkflowNetwork3D';

interface OfficeSceneProps {
  agentStatuses: Record<AgentId, AgentRuntimeStatus>;
  handoffPackets: HandoffPacket[];
  selectedAgentId: AgentId | null;
  hoveredAgentId: AgentId | null;
  selectedTask: PipelineTask | null;
  cameraPreset: CameraPresetId;
  cameraTriggerNonce: number;
  activeTaskCount: number;
  queuedTaskCount: number;
  show3DLabels?: boolean;
  colorMode?: UiColorMode;
  buildingViewMode?: BuildingViewMode;
  roomLights?: Record<AgentId, boolean>;
  managerSummon?: ManagerSummonRequest | null;
  managerTargetAgentId?: AgentId | null;
  satelliteDiveNonce?: number;
  onSelectAgent: (id: AgentId) => void;
  onClickRoom?: (id: AgentId) => void;
  onFocusAgent?: (id: AgentId) => void;
  onFocusHub?: () => void;
  onFocusManager?: () => void;
  onToggleBuildingView?: () => void;
  onDiveBuildingMode?: (mode: BuildingViewMode) => void;
  onDiveActiveChange?: (active: boolean) => void;
  onManagerStatusChange?: (status: ManagerRuntimeStatus) => void;
  onHoverAgent: (id: AgentId | null) => void;
}

function CentralCommandCore({
  activeTaskCount,
  queuedTaskCount,
  show3DLabels = true,
  colorMode = 'dark',
  onClickHub,
}: {
  activeTaskCount: number;
  queuedTaskCount: number;
  show3DLabels?: boolean;
  colorMode?: UiColorMode;
  onClickHub?: () => void;
}) {
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const ring3Ref = useRef<THREE.Mesh>(null);
  const crystalRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const speedBoost = activeTaskCount > 0 ? 1.8 : 0.7;
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z = t * 0.55 * speedBoost;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x = Math.PI / 2 + Math.sin(t * 0.7) * 0.28;
      ring2Ref.current.rotation.z = -t * 0.75 * speedBoost;
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.y = t * 0.9 * speedBoost;
      ring3Ref.current.rotation.x = Math.cos(t * 0.6) * 0.35;
    }
    if (crystalRef.current) {
      crystalRef.current.rotation.y = t * 0.8;
      crystalRef.current.position.y = 2.25 + Math.sin(t * 2.1) * 0.14;
    }
  });

  const isLight = colorMode === 'light';

  return (
    <group
      position={[0, 0, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClickHub?.();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Bệ trung tâm */}
      <mesh position={[0, 0.12, 0]} receiveShadow>
        <cylinderGeometry args={[2.1, 2.35, 0.24, 48]} />
        <meshStandardMaterial
          color={isLight ? '#E2E8F0' : '#162235'}
          metalness={isLight ? 0.25 : 0.65}
          roughness={isLight ? 0.45 : 0.3}
        />
      </mesh>
      <mesh position={[0, 0.25, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.88, 2.1, 48]} />
        <meshBasicMaterial
          color={isLight ? '#0284C7' : '#00E5FF'}
          transparent
          opacity={0.65}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Trụ ánh sáng dọc */}
      <mesh position={[0, 2.5, 0]}>
        <cylinderGeometry args={[0.35, 0.8, 4.7, 24, 1, true]} />
        <meshBasicMaterial
          color={isLight ? '#0EA5E9' : '#00E5FF'}
          transparent
          opacity={activeTaskCount > 0 ? 0.16 : 0.08}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* 3 Vòng dữ liệu đồng tâm */}
      <mesh ref={ring1Ref} position={[0, 0.34, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.5, 0.035, 12, 64]} />
        <meshBasicMaterial color={isLight ? '#0284C7' : '#38BDF8'} transparent opacity={0.8} />
      </mesh>
      <mesh ref={ring2Ref} position={[0, 1.45, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.15, 0.025, 10, 48]} />
        <meshBasicMaterial color="#00C853" transparent opacity={0.72} />
      </mesh>
      <mesh ref={ring3Ref} position={[0, 2.25, 0]}>
        <torusGeometry args={[0.85, 0.02, 10, 48]} />
        <meshBasicMaterial color="#C026D3" transparent opacity={0.72} />
      </mesh>

      {/* Lõi tinh thể trung tâm */}
      <mesh ref={crystalRef} position={[0, 2.25, 0]}>
        <octahedronGeometry args={[0.4, 0]} />
        <meshStandardMaterial
          color="#22D3EE"
          emissive="#00B8D4"
          emissiveIntensity={activeTaskCount > 0 ? 1.1 : 0.55}
          metalness={0.35}
          roughness={0.2}
        />
      </mesh>

      {/* Nhãn Trung Tâm Điều Phối Dữ Liệu */}
      {show3DLabels && (
        <Html
          position={[0, 3.6, 0]}
          center
          distanceFactor={16}
          zIndexRange={[4, 0]}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          <div
            className="px-3 py-1.5 rounded-xl text-center shadow-2xl whitespace-nowrap backdrop-blur-md"
            style={{
              background: isLight
                ? 'rgba(255, 255, 255, 0.88)'
                : 'rgba(8, 15, 28, 0.65)',
              border: isLight
                ? '1px solid rgba(14, 116, 144, 0.4)'
                : '1px solid rgba(34, 211, 238, 0.45)',
            }}
          >
            <div
              className="text-[11px] font-bold tracking-wide uppercase"
              style={{ color: isLight ? '#0369A1' : '#67E8F9' }}
            >
              Trung Tâm Điều Phối Dữ Liệu
            </div>
            <div
              className="text-[10px] mt-0.5 flex items-center justify-center gap-2"
              style={{ color: isLight ? '#334155' : '#CBD5E1' }}
            >
              <span
                className="font-semibold"
                style={{ color: isLight ? '#047857' : '#34D399' }}
              >
                Đang chạy: {activeTaskCount}
              </span>
              <span style={{ opacity: 0.5 }}>|</span>
              <span
                className="font-semibold"
                style={{ color: isLight ? '#B45309' : '#FCD34D' }}
              >
                Hàng đợi: {queuedTaskCount}
              </span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

function CameraController({
  presetId,
  triggerNonce,
  satelliteDiveNonce,
  managerPosRef,
  onDiveBuildingMode,
  onDiveActiveChange,
}: {
  presetId: CameraPresetId;
  triggerNonce: number;
  satelliteDiveNonce: number;
  managerPosRef: React.MutableRefObject<THREE.Vector3>;
  onDiveBuildingMode?: (mode: BuildingViewMode) => void;
  onDiveActiveChange?: (active: boolean) => void;
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const { camera } = useThree();
  const desiredPos = useMemo(() => new THREE.Vector3(0, 31, 13.5), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(0, 0.2, -0.6), []);
  const isTransitioning = useRef(false);
  const followManager = useRef(false);

  const onDiveBuildingModeRef = useRef(onDiveBuildingMode);
  onDiveBuildingModeRef.current = onDiveBuildingMode;
  const onDiveActiveChangeRef = useRef(onDiveActiveChange);
  onDiveActiveChangeRef.current = onDiveActiveChange;

  const diveStateRef = useRef({ active: false, elapsed: 0, revealed: false });
  const lastDiveNonceRef = useRef(0);
  const lastTriggerNonceRef = useRef(triggerNonce);
  const lastPresetRef = useRef(presetId);

  const divePoints = useMemo(
    () => ({
      satPos: new THREE.Vector3(6, 96, 26),
      satTarget: new THREE.Vector3(0, 0, -1),
      hoverPos: new THREE.Vector3(16, 36, 24),
      hoverTarget: new THREE.Vector3(0, 2.2, -1),
      landPos: new THREE.Vector3(0, 31, 13.5),
      landTarget: new THREE.Vector3(0, 0.2, -0.6),
      scratchPos: new THREE.Vector3(),
      scratchTarget: new THREE.Vector3(),
    }),
    [],
  );

  // Kích hoạt hiệu ứng Zoom Vệ Tinh -> Toàn Cảnh Tòa Nhà
  useEffect(() => {
    if (!satelliteDiveNonce || satelliteDiveNonce === lastDiveNonceRef.current) {
      return;
    }
    lastDiveNonceRef.current = satelliteDiveNonce;
    followManager.current = false;
    isTransitioning.current = false;

    camera.position.copy(divePoints.satPos);
    if (controlsRef.current) {
      controlsRef.current.target.copy(divePoints.satTarget);
      controlsRef.current.update();
    }
    diveStateRef.current = { active: true, elapsed: 0, revealed: false };
    onDiveBuildingModeRef.current?.('building');
    onDiveActiveChangeRef.current?.(true);
  }, [satelliteDiveNonce, camera, divePoints]);

  // Chuyển preset góc nhìn khi người dùng chọn (hủy zoom vệ tinh nếu đang chạy)
  useEffect(() => {
    const triggerChanged = triggerNonce !== lastTriggerNonceRef.current;
    const presetChanged = presetId !== lastPresetRef.current;
    lastTriggerNonceRef.current = triggerNonce;
    lastPresetRef.current = presetId;

    if (!triggerChanged && !presetChanged) {
      return;
    }

    if (diveStateRef.current.active) {
      diveStateRef.current.active = false;
      onDiveActiveChangeRef.current?.(false);
    }

    if (presetId === 'manager') {
      followManager.current = true;
      isTransitioning.current = false;
      return;
    }
    followManager.current = false;
    const found =
      CAMERA_PRESETS.find((p) => p.id === presetId) || CAMERA_PRESETS[0];
    desiredPos.set(found.position[0], found.position[1], found.position[2]);
    desiredTarget.set(found.target[0], found.target[1], found.target[2]);
    isTransitioning.current = true;
  }, [presetId, triggerNonce, desiredPos, desiredTarget]);

  useFrame((_state, rawDelta) => {
    if (!controlsRef.current) return;
    const delta = Math.min(0.05, rawDelta);

    // 1. Pha hạ độ cao từ vệ tinh
    if (diveStateRef.current.active) {
      diveStateRef.current.elapsed += delta;
      const t = diveStateRef.current.elapsed;

      if (t < 1.85) {
        const u = t / 1.85;
        const ease =
          u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        divePoints.scratchPos.lerpVectors(
          divePoints.satPos,
          divePoints.hoverPos,
          ease,
        );
        divePoints.scratchPos.x += Math.sin(u * Math.PI) * 3.5;
        divePoints.scratchTarget.lerpVectors(
          divePoints.satTarget,
          divePoints.hoverTarget,
          ease,
        );
      } else {
        if (!diveStateRef.current.revealed) {
          diveStateRef.current.revealed = true;
          onDiveBuildingModeRef.current?.('cutaway');
        }
        const u = Math.min(1, (t - 1.85) / 1.6);
        const ease = 1 - Math.pow(1 - u, 3);
        divePoints.scratchPos.lerpVectors(
          divePoints.hoverPos,
          divePoints.landPos,
          ease,
        );
        divePoints.scratchTarget.lerpVectors(
          divePoints.hoverTarget,
          divePoints.landTarget,
          ease,
        );

        if (u >= 1) {
          camera.position.copy(divePoints.landPos);
          controlsRef.current.target.copy(divePoints.landTarget);
          controlsRef.current.update();
          diveStateRef.current.active = false;
          onDiveActiveChangeRef.current?.(false);
          return;
        }
      }

      camera.position.copy(divePoints.scratchPos);
      controlsRef.current.target.copy(divePoints.scratchTarget);
      controlsRef.current.update();
      return;
    }

    if (followManager.current) {
      const mp = managerPosRef.current;
      desiredPos.set(mp.x + 3.4, 3.8, mp.z + 4.4);
      desiredTarget.set(mp.x, 1.25, mp.z);
      const alpha = 1 - Math.exp(-delta * 4.5);
      camera.position.lerp(desiredPos, alpha);
      controlsRef.current.target.lerp(desiredTarget, alpha);
      controlsRef.current.update();
      return;
    }

    if (!isTransitioning.current) return;

    const alpha = 1 - Math.exp(-delta * 5.2);
    camera.position.lerp(desiredPos, alpha);
    controlsRef.current.target.lerp(desiredTarget, alpha);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(desiredPos) < 0.05 &&
      controlsRef.current.target.distanceTo(desiredTarget) < 0.05
    ) {
      camera.position.copy(desiredPos);
      controlsRef.current.target.copy(desiredTarget);
      controlsRef.current.update();
      isTransitioning.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={3.0}
      maxDistance={135}
      maxPolarAngle={Math.PI / 2 - 0.04}
      onStart={() => {
        isTransitioning.current = false;
        followManager.current = false;
        if (diveStateRef.current.active) {
          diveStateRef.current.active = false;
          onDiveActiveChangeRef.current?.(false);
        }
      }}
    />
  );
}

function ToneMappingSync({ exposure }: { exposure: number }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = exposure;
  }, [gl, exposure]);
  return null;
}

function TwilightSkyDome() {
  const skyTex = useMemo(() => createDuskSkyTexture(), []);
  useEffect(() => {
    return () => {
      skyTex.dispose();
    };
  }, [skyTex]);

  return (
    <mesh>
      <sphereGeometry args={[280, 32, 20]} />
      <meshBasicMaterial
        map={skyTex}
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  );
}

export const OfficeScene: React.FC<OfficeSceneProps> = ({
  agentStatuses,
  handoffPackets,
  selectedAgentId,
  hoveredAgentId,
  selectedTask,
  cameraPreset,
  cameraTriggerNonce,
  activeTaskCount,
  queuedTaskCount,
  show3DLabels = true,
  colorMode = 'dark',
  buildingViewMode = 'cutaway',
  roomLights,
  managerSummon = null,
  managerTargetAgentId = null,
  satelliteDiveNonce = 0,
  onSelectAgent,
  onClickRoom,
  onFocusAgent,
  onFocusHub,
  onFocusManager,
  onToggleBuildingView,
  onDiveBuildingMode,
  onDiveActiveChange,
  onManagerStatusChange,
  onHoverAgent,
}) => {
  const isLight = colorMode === 'light';
  const bgHex = isLight ? '#DDEAF6' : '#060D1A';
  const managerPosRef = useRef<THREE.Vector3>(new THREE.Vector3(-4.35, 0, 2.52));

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: isLight ? 1.08 : 1.02,
      }}
      camera={{ position: [6, 96, 26], fov: 44, near: 0.2, far: 420 }}
      className="w-full h-full"
      style={{ backgroundColor: bgHex }}
    >
      <color attach="background" args={[bgHex]} />
      <fog attach="fog" args={[bgHex, 140, 310]} />
      <ToneMappingSync exposure={isLight ? 1.08 : 1.02} />

      {/* Bầu trời vật lý ban ngày / Hoàng hôn xanh kiến trúc + Sao đêm */}
      {isLight ? (
        <Sky
          distance={450000}
          sunPosition={[62, 34, 42]}
          turbidity={4.2}
          rayleigh={1.35}
          mieCoefficient={0.0045}
          mieDirectionalG={0.82}
        />
      ) : (
        <>
          <TwilightSkyDome />
          <Stars
            radius={160}
            depth={50}
            count={800}
            factor={2.0}
            saturation={0.2}
            fade
            speed={0.15}
          />
        </>
      )}

      {/* Phản xạ IBL HDR ngoại tuyến giúp kính & kim loại phản chiếu bầu trời thật */}
      <Environment key={colorMode} resolution={256} frames={1}>
        <Lightformer
          form="ring"
          intensity={isLight ? 1.85 : 0.78}
          color={isLight ? '#FFFBEB' : '#93C5FD'}
          scale={[40, 40, 1]}
          position={[0, 32, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="circle"
          intensity={isLight ? 4.2 : 2.6}
          color={isLight ? '#FFF5D6' : '#FCD34D'}
          scale={[18, 18, 1]}
          position={[38, 28, 32]}
        />
        <Lightformer
          form="rect"
          intensity={isLight ? 2.2 : 1.35}
          color={isLight ? '#E0F2FE' : '#38BDF8'}
          scale={[55, 16, 1]}
          position={[-42, 16, -24]}
          rotation={[0, Math.PI / 3, 0]}
        />
        <Lightformer
          form="rect"
          intensity={isLight ? 1.6 : 0.95}
          color={isLight ? '#F0F9FF' : '#818CF8'}
          scale={[55, 14, 1]}
          position={[42, 14, -26]}
          rotation={[0, -Math.PI / 3, 0]}
        />
        <Lightformer
          form="rect"
          intensity={isLight ? 0.95 : 0.4}
          color={isLight ? '#CBD5E1' : '#0F172A'}
          scale={[70, 70, 1]}
          position={[0, -8, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>

      {/* Chiếu sáng kiến trúc ArchViz: Mặt trời/Hoàng hôn + Khí quyển + Đèn sảnh ấm */}
      <ambientLight intensity={isLight ? 0.48 : 0.34} />
      <hemisphereLight
        args={[
          isLight ? '#E0F2FE' : '#60A5FA',
          isLight ? '#CBD5E1' : '#0F172A',
          isLight ? 0.95 : 0.68,
        ]}
      />
      <directionalLight
        position={[34, 42, 26]}
        intensity={isLight ? 2.35 : 1.25}
        color={isLight ? '#FFF6E8' : '#FFDDB3'}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.00035}
        shadow-normalBias={0.035}
        shadow-camera-near={4}
        shadow-camera-far={130}
        shadow-camera-left={-48}
        shadow-camera-right={48}
        shadow-camera-top={48}
        shadow-camera-bottom={-48}
      />
      <directionalLight
        position={[-24, 18, -22]}
        intensity={isLight ? 0.65 : 0.55}
        color={isLight ? '#BAE6FD' : '#60A5FA'}
      />
      <pointLight
        position={[0, 4.5, 0]}
        intensity={isLight ? 0.9 : 1.85}
        distance={22}
        color="#22D3EE"
      />
      <pointLight
        position={[0, 2.8, 11.4]}
        intensity={isLight ? 0.9 : 2.2}
        distance={16}
        color="#FDE68A"
      />

      <ModernBuilding3D
        viewMode={buildingViewMode}
        show3DLabels={show3DLabels}
        colorMode={colorMode}
        onClickFacade={onToggleBuildingView}
      />
      <OfficeRooms3D
        show3DLabels={show3DLabels}
        colorMode={colorMode}
        selectedAgentId={selectedAgentId}
        hoveredAgentId={hoveredAgentId}
        agentStatuses={agentStatuses}
        roomLights={roomLights}
        managerTargetAgentId={managerTargetAgentId}
        onClickRoom={onClickRoom || onSelectAgent}
        onHoverRoom={onHoverAgent}
      />
      <OfficeFurniture3D show3DLabels={show3DLabels} colorMode={colorMode} />
      <CentralCommandCore
        activeTaskCount={activeTaskCount}
        queuedTaskCount={queuedTaskCount}
        show3DLabels={show3DLabels}
        colorMode={colorMode}
        onClickHub={onFocusHub}
      />

      {AGENTS_LIST.map((agent) => (
        <AgentStation3D
          key={agent.id}
          config={agent}
          status={agentStatuses[agent.id]}
          isSelected={selectedAgentId === agent.id}
          isHovered={hoveredAgentId === agent.id}
          show3DLabels={show3DLabels}
          colorMode={colorMode}
          onSelect={onClickRoom || onSelectAgent}
          onFocusAgent={onFocusAgent}
          onHover={onHoverAgent}
        />
      ))}

      <OfficeManager3D
        agentStatuses={agentStatuses}
        managerPosRef={managerPosRef}
        show3DLabels={show3DLabels}
        colorMode={colorMode}
        isFocused={cameraPreset === 'manager'}
        summonTarget={managerSummon}
        onFocusManager={onFocusManager}
        onStatusChange={onManagerStatusChange}
      />

      <WorkflowNetwork3D
        agentStatuses={agentStatuses}
        handoffPackets={handoffPackets}
        selectedTask={selectedTask}
        show3DLabels={show3DLabels}
        colorMode={colorMode}
      />

      <CameraController
        presetId={cameraPreset}
        triggerNonce={cameraTriggerNonce}
        satelliteDiveNonce={satelliteDiveNonce}
        managerPosRef={managerPosRef}
        onDiveBuildingMode={onDiveBuildingMode}
        onDiveActiveChange={onDiveActiveChange}
      />
    </Canvas>
  );
};
