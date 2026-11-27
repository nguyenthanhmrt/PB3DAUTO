import React, { ComponentRef, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Html,
  Lightformer,
  OrbitControls,
  Sky,
  Sparkles,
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
import {
  BuildingFloorLevel,
  FloorPresetId,
} from './BuildingFloors3D';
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
  activeSkillCount?: number;
  accentColor?: string;
  show3DLabels?: boolean;
  show3DWorkflowNetwork?: boolean;
  colorMode?: UiColorMode;
  buildingViewMode?: BuildingViewMode;
  roomLights?: Record<AgentId, boolean>;
  managerSummon?: ManagerSummonRequest | null;
  managerTargetAgentId?: AgentId | null;
  satelliteDiveNonce?: number;
  onSelectAgent: (id: AgentId) => void;
  onClickRoom?: (id: AgentId) => void;
  onFocusAgent?: (id: AgentId) => void;
  onSelectCameraPreset?: (id: CameraPresetId) => void;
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
  activeSkillCount = 51,
  beamHeight = 4.7,
  accentColor = '#00E5FF',
  show3DLabels = true,
  colorMode = 'dark',
  onClickHub,
}: {
  activeTaskCount: number;
  queuedTaskCount: number;
  activeSkillCount?: number;
  beamHeight?: number;
  accentColor?: string;
  show3DLabels?: boolean;
  colorMode?: UiColorMode;
  onClickHub?: () => void;
}) {
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const ring3Ref = useRef<THREE.Mesh>(null);
  const outerShellRef = useRef<THREE.Mesh>(null);
  const orbitNodesRef = useRef<THREE.Group>(null);
  const crystalRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const speedBoost = activeTaskCount > 0 ? 1.85 : 0.75;
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z = t * 0.55 * speedBoost;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x = Math.PI / 2 + Math.sin(t * 0.7) * 0.3;
      ring2Ref.current.rotation.z = -t * 0.78 * speedBoost;
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.y = t * 0.95 * speedBoost;
      ring3Ref.current.rotation.x = Math.cos(t * 0.6) * 0.38;
    }
    if (orbitNodesRef.current) {
      orbitNodesRef.current.rotation.y = -t * 1.15 * speedBoost;
      orbitNodesRef.current.position.y = 2.25 + Math.sin(t * 1.8) * 0.1;
    }
    if (outerShellRef.current) {
      outerShellRef.current.rotation.y = -t * 0.45;
      outerShellRef.current.position.y = 2.25 + Math.sin(t * 2.1) * 0.14;
    }
    if (crystalRef.current) {
      crystalRef.current.rotation.y = t * 0.95;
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
      {/* Bệ trung tâm 3 tầng đá cẩm thạch & vành titan phản chiếu */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <cylinderGeometry args={[2.36, 2.44, 0.12, 48]} />
        <meshStandardMaterial
          color={isLight ? '#F1F5F9' : '#0B1322'}
          metalness={isLight ? 0.22 : 0.62}
          roughness={isLight ? 0.45 : 0.32}
        />
      </mesh>
      <mesh position={[0, 0.17, 0]} receiveShadow>
        <cylinderGeometry args={[2.04, 2.26, 0.22, 48]} />
        <meshPhysicalMaterial
          color={isLight ? '#E2E8F0' : '#162235'}
          metalness={isLight ? 0.28 : 0.68}
          roughness={isLight ? 0.35 : 0.24}
          clearcoat={0.65}
          clearcoatRoughness={0.14}
        />
      </mesh>
      <mesh position={[0, 0.3, 0]} receiveShadow>
        <cylinderGeometry args={[1.45, 1.68, 0.1, 48]} />
        <meshStandardMaterial
          color={isLight ? '#CBD5E1' : '#1E293B'}
          metalness={0.75}
          roughness={0.22}
        />
      </mesh>
      <mesh position={[0, 0.285, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.78, 2.06, 48]} />
        <meshBasicMaterial
          color={accentColor}
          transparent
          opacity={0.78}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0.126, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.24, 2.36, 48]} />
        <meshBasicMaterial
          color={accentColor}
          transparent
          opacity={isLight ? 0.48 : 0.58}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Trụ ánh sáng lượng tử & hạt năng lượng lơ lửng xuyên thông giếng trời */}
      <mesh position={[0, 0.28 + beamHeight / 2, 0]}>
        <cylinderGeometry args={[0.42, 0.92, beamHeight, 24, 1, true]} />
        <meshBasicMaterial
          color={accentColor}
          transparent
          opacity={activeTaskCount > 0 ? 0.16 : 0.08}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <Sparkles
        count={activeTaskCount > 0 ? 28 : 16}
        scale={[1.8, 3.2, 1.8]}
        position={[0, 2.05, 0]}
        size={activeTaskCount > 0 ? 2.4 : 1.7}
        speed={activeTaskCount > 0 ? 0.65 : 0.3}
        color={accentColor}
      />

      {/* 3 Vòng Gyroscope titan + năng lượng đồng tâm */}
      <mesh ref={ring1Ref} position={[0, 0.39, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.52, 0.036, 12, 64]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.86} />
      </mesh>
      <mesh ref={ring2Ref} position={[0, 1.48, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.18, 0.026, 10, 48]} />
        <meshBasicMaterial color="#00C853" transparent opacity={0.76} />
      </mesh>
      <mesh ref={ring3Ref} position={[0, 2.25, 0]}>
        <torusGeometry args={[0.88, 0.022, 10, 48]} />
        <meshBasicMaterial color="#C026D3" transparent opacity={0.76} />
      </mesh>

      {/* 3 Vệ tinh nút dữ liệu quay quanh lõi */}
      <group ref={orbitNodesRef} position={[0, 2.25, 0]}>
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, idx) => (
          <mesh
            key={idx}
            position={[Math.cos(ang) * 0.96, 0, Math.sin(ang) * 0.96]}
          >
            <sphereGeometry args={[0.065, 12, 12]} />
            <meshBasicMaterial color={idx === 1 ? '#34D399' : idx === 2 ? '#F472B6' : accentColor} />
          </mesh>
        ))}
      </group>

      {/* Lõi tinh thể kép (Plasma bên trong + Vỏ kính geodesic bên ngoài) */}
      <mesh ref={crystalRef} position={[0, 2.25, 0]}>
        <icosahedronGeometry args={[0.3, 0]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={activeTaskCount > 0 ? 1.45 : 0.78}
          metalness={0.35}
          roughness={0.18}
        />
      </mesh>
      <mesh ref={outerShellRef} position={[0, 2.25, 0]}>
        <octahedronGeometry args={[0.48, 0]} />
        <meshPhysicalMaterial
          color={accentColor}
          transparent
          opacity={0.34}
          roughness={0.05}
          metalness={0.2}
          clearcoat={1}
          envMapIntensity={2.0}
          wireframe={false}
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
                : `1px solid ${accentColor}77`,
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
              <span style={{ opacity: 0.5 }}>|</span>
              <span
                className="font-semibold"
                style={{ color: isLight ? '#6D28D9' : '#C4B5FD' }}
              >
                {activeSkillCount} Skills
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
      hoverPos: new THREE.Vector3(24, 38, 32),
      hoverTarget: new THREE.Vector3(0, 7.2, 0),
      landPos: new THREE.Vector3(27.5, 21.5, 34.0),
      landTarget: new THREE.Vector3(0, 7.8, 0),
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
          onDiveBuildingModeRef.current?.('building');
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
  activeSkillCount = 51,
  accentColor = '#00E5FF',
  show3DLabels = true,
  show3DWorkflowNetwork = true,
  colorMode = 'dark',
  buildingViewMode = 'cutaway',
  roomLights,
  managerSummon = null,
  managerTargetAgentId = null,
  satelliteDiveNonce = 0,
  onSelectAgent,
  onClickRoom,
  onFocusAgent,
  onSelectCameraPreset,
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
  const managerPosRef = useRef<THREE.Vector3>(new THREE.Vector3(-5.0, 0, 2.8));

  const visibleMaxFloor: 1 | 2 | 3 | 4 | 5 =
    buildingViewMode === 'cutaway' || cameraPreset === 'floor1'
      ? 1
      : cameraPreset === 'floor2'
        ? 2
        : cameraPreset === 'floor3'
          ? 3
          : cameraPreset === 'floor4'
            ? 4
            : 5;

  const isPublishBusy =
    ['thinking', 'working', 'handoff'].includes(agentStatuses?.ReviewAgent?.state) ||
    ['thinking', 'working', 'handoff'].includes(agentStatuses?.GitHubAgent?.state);

  const activeFloorHighlight: BuildingFloorLevel | null = isPublishBusy
    ? 4
    : selectedTask?.targetPlatform === 'android'
      ? 1
      : selectedTask?.targetPlatform === 'windows'
        ? 2
        : selectedTask?.targetPlatform === 'web'
          ? 3
          : null;

  const coreBeamHeight = visibleMaxFloor >= 4 ? 15.8 : visibleMaxFloor * 3.9;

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
          turbidity={3.8}
          rayleigh={1.25}
          mieCoefficient={0.0045}
          mieDirectionalG={0.82}
        />
      ) : (
        <>
          <TwilightSkyDome />
          <Stars
            radius={160}
            depth={50}
            count={950}
            factor={2.2}
            saturation={0.25}
            fade
            speed={0.14}
          />
          <Sparkles
            count={36}
            scale={[34, 18, 30]}
            position={[0, 10, -4]}
            size={2.1}
            speed={0.22}
            opacity={0.45}
            color="#BAE6FD"
          />
        </>
      )}

      {/* Bóng tiếp xúc sàn kiến trúc giúp nội thất & khối đế bám đất sắc nét */}
      <ContactShadows
        position={[0, 0.006, 0]}
        opacity={isLight ? 0.36 : 0.52}
        scale={34}
        blur={1.9}
        far={6}
        resolution={512}
        frames={1}
      />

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
        visibleMaxFloor={visibleMaxFloor}
        activeFloorHighlight={activeFloorHighlight}
        show3DLabels={show3DLabels}
        colorMode={colorMode}
        onClickFacade={onToggleBuildingView}
        onSelectFloor={(floorPreset: FloorPresetId) =>
          onSelectCameraPreset?.(floorPreset)
        }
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
        activeSkillCount={activeSkillCount}
        beamHeight={coreBeamHeight}
        accentColor={accentColor}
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

      {show3DWorkflowNetwork && (
        <WorkflowNetwork3D
          agentStatuses={agentStatuses}
          handoffPackets={handoffPackets}
          selectedTask={selectedTask}
          show3DLabels={show3DLabels}
          colorMode={colorMode}
        />
      )}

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
