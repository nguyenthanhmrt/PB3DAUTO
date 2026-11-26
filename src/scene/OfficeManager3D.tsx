import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AGENTS_BY_ID } from '../agents/departmentConfig';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AgentRuntimeStatus,
  ManagerRuntimeStatus,
  ManagerSummonRequest,
  UiColorMode,
} from '../types/agent';

interface OfficeManager3DProps {
  agentStatuses: Record<AgentId, AgentRuntimeStatus>;
  managerPosRef: React.MutableRefObject<THREE.Vector3>;
  show3DLabels?: boolean;
  colorMode?: UiColorMode;
  isFocused?: boolean;
  summonTarget?: ManagerSummonRequest | null;
  onFocusManager?: () => void;
  onStatusChange?: (status: ManagerRuntimeStatus) => void;
}

interface RingStop {
  agentId: AgentId;
  pos: [number, number];
  lookAt: [number, number];
  label: string;
}

// 8 điểm hành lang xoay thuận chiều kim đồng hồ quanh Trung Tâm Điều Phối (1→2→3→4→5→6→7→8)
const ATRIUM_RING_STOPS: RingStop[] = [
  {
    agentId: 'IdeaAgent',
    pos: [-4.35, 2.52],
    lookAt: [-7.5, 3.5],
    label: 'Phòng 01 · Ý Tưởng',
  },
  {
    agentId: 'EditorAgent',
    pos: [-4.35, -2.52],
    lookAt: [-7.5, -3.5],
    label: 'Phòng 02 · Biên Tập',
  },
  {
    agentId: 'CoderAgent',
    pos: [-2.2, -3.95],
    lookAt: [-3.2, -7.2],
    label: 'Phòng 03 · Kiến Trúc Lõi',
  },
  {
    agentId: 'UiAgent',
    pos: [2.2, -3.95],
    lookAt: [3.2, -7.2],
    label: 'Phòng 04 · Giao Diện',
  },
  {
    agentId: 'IntegratorAgent',
    pos: [4.35, -2.52],
    lookAt: [7.5, -3.5],
    label: 'Phòng 05 · Hợp Nhất',
  },
  {
    agentId: 'AntigravityAgent',
    pos: [4.35, 2.52],
    lookAt: [7.5, 3.5],
    label: 'Phòng 06 · Antigravity',
  },
  {
    agentId: 'QaAgent',
    pos: [2.2, 3.95],
    lookAt: [2.8, 7.2],
    label: 'Phòng 07 · Kiểm Thử QA',
  },
  {
    agentId: 'GitHubAgent',
    pos: [-2.2, 3.95],
    lookAt: [-2.8, 7.2],
    label: 'Phòng 08 · GitHub',
  },
];

const RING_INDEX_BY_AGENT: Record<AgentId, number> = ATRIUM_RING_STOPS.reduce(
  (acc, item, idx) => {
    acc[item.agentId] = idx;
    return acc;
  },
  {} as Record<AgentId, number>,
);

const SPUR_STOPS = {
  west: {
    mouth: [-4.35, 0] as [number, number],
    entryRingIdx: 0,
    stop: [-8.8, 0] as [number, number],
    lookAt: [-10.8, 0] as [number, number],
    label: 'Quầy Cà Phê & Nước',
    status: 'Nghỉ giải lao · Quầy Cà Phê',
  },
  east: {
    mouth: [4.35, 0] as [number, number],
    entryRingIdx: 4,
    stop: [8.8, 0] as [number, number],
    lookAt: [10.8, 0] as [number, number],
    label: 'Bảng Tiến Độ Sprint',
    status: 'Xem Bảng Tiến Độ Sprint',
  },
};

function createManagerTabletTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([15, 23, 42, 255]), 1, 1);
    fallback.needsUpdate = true;
    return fallback as unknown as THREE.CanvasTexture;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#091529';
    ctx.fillRect(0, 0, 256, 176);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 168);

    ctx.fillStyle = '#F59E0B';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('SUPERVISOR KPI', 18, 30);

    const bars = [
      { y: 50, w: 185, c: '#38BDF8' },
      { y: 78, w: 150, c: '#10B981' },
      { y: 106, w: 205, c: '#A78BFA' },
      { y: 134, w: 165, c: '#FBBF24' },
    ];
    for (const b of bars) {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(18, b.y, 220, 16);
      ctx.fillStyle = b.c;
      ctx.fillRect(18, b.y, b.w, 16);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function normalizeAngleDelta(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function findBusyAgent(
  statuses: Record<AgentId, AgentRuntimeStatus>,
): AgentId | null {
  for (const id of AGENT_PIPELINE_ORDER) {
    const st = statuses[id];
    if (!st) continue;
    if (
      st.state === 'working' ||
      st.state === 'thinking' ||
      st.state === 'handoff' ||
      st.isSpeaking
    ) {
      return id;
    }
  }
  return null;
}

export const OfficeManager3D: React.FC<OfficeManager3DProps> = React.memo(
  ({
    agentStatuses,
    managerPosRef,
    show3DLabels = true,
    colorMode = 'dark',
    isFocused = false,
    summonTarget = null,
    onFocusManager,
    onStatusChange,
  }) => {
    const summonTargetRef = useRef<ManagerSummonRequest | null>(summonTarget);
    summonTargetRef.current = summonTarget;
    const lastSummonNonceRef = useRef<number>(0);
    const isLight = colorMode === 'light';
    const rootRef = useRef<THREE.Group>(null);
    const bodyRef = useRef<THREE.Group>(null);
    const headRef = useRef<THREE.Group>(null);
    const leftLegRef = useRef<THREE.Group>(null);
    const rightLegRef = useRef<THREE.Group>(null);
    const leftArmRef = useRef<THREE.Group>(null);
    const rightArmRef = useRef<THREE.Group>(null);
    const ringRef = useRef<THREE.Mesh>(null);

    const tabletTex = useMemo(() => createManagerTabletTexture(), []);
    useEffect(() => {
      return () => {
        tabletTex.dispose();
      };
    }, [tabletTex]);

    const [displayStatus, setDisplayStatus] = useState<ManagerRuntimeStatus>({
      mode: 'patrolling',
      targetAgentId: 'IdeaAgent',
      locationLabel: 'Phòng 01 · Ý Tưởng',
      statusText: 'Đang đi tuần kiểm tra văn phòng',
      isWalking: false,
    });

    const latestStatusesRef = useRef(agentStatuses);
    latestStatusesRef.current = agentStatuses;
    const onStatusChangeRef = useRef(onStatusChange);
    onStatusChangeRef.current = onStatusChange;

    // Trạng thái nội bộ cho animation & pathfinding (0 Cấp phát bộ nhớ mới trong useFrame)
    const navRef = useRef({
      x: ATRIUM_RING_STOPS[0].pos[0],
      z: ATRIUM_RING_STOPS[0].pos[1],
      yaw: 0,
      ringIdx: 0,
      inSpur: null as 'west' | 'east' | null,
      waypoints: [] as Array<{ x: number; z: number; ringIdx?: number; spur?: 'west' | 'east' | null }>,
      goalKind: 'patrol-agent' as 'monitor' | 'summon' | 'patrol-agent' | 'patrol-spur',
      goalAgentId: 'IdeaAgent' as AgentId | null,
      goalSpur: null as 'west' | 'east' | null,
      goalRingIdx: 0,
      lookAt: ATRIUM_RING_STOPS[0].lookAt,
      pauseRemaining: 2.0,
      patrolTurns: 0,
      walkPhase: 0,
      lastEmittedKey: '',
    });

    useEffect(() => {
      managerPosRef.current.set(navRef.current.x, 0, navRef.current.z);
    }, [managerPosRef]);

    const pushRingPath = (
      fromIdx: number,
      toIdx: number,
      waypoints: Array<{ x: number; z: number; ringIdx?: number; spur?: 'west' | 'east' | null }>,
    ) => {
      const total = ATRIUM_RING_STOPS.length;
      const cwDist = (toIdx - fromIdx + total) % total;
      const step = cwDist <= 4 ? 1 : -1;
      const count = cwDist <= 4 ? cwDist : total - cwDist;
      for (let i = 1; i <= count; i += 1) {
        const idx = (fromIdx + i * step + total) % total;
        const stop = ATRIUM_RING_STOPS[idx];
        waypoints.push({ x: stop.pos[0], z: stop.pos[1], ringIdx: idx, spur: null });
      }
    };

    const emitStatusIfChanged = (next: ManagerRuntimeStatus) => {
      const key = `${next.mode}|${next.targetAgentId}|${next.isWalking}|${next.statusText}`;
      if (navRef.current.lastEmittedKey === key) return;
      navRef.current.lastEmittedKey = key;
      setDisplayStatus(next);
      onStatusChangeRef.current?.(next);
    };

    useFrame(({ clock }, rawDelta) => {
      const delta = Math.min(0.05, rawDelta);
      const t = clock.getElapsedTime();
      const nav = navRef.current;

      // 1. Ưu tiên giám sát Agent đang bận hoặc đi theo lệnh triệu tập
      const busyAgentId = findBusyAgent(latestStatusesRef.current);
      const pendingSummon = summonTargetRef.current;

      if (busyAgentId) {
        if (nav.goalKind !== 'monitor' || nav.goalAgentId !== busyAgentId) {
          const targetIdx = RING_INDEX_BY_AGENT[busyAgentId] ?? 0;
          const targetStop = ATRIUM_RING_STOPS[targetIdx];
          const corridorSide =
            nav.inSpur ?? (nav.x < -4.6 ? 'west' : nav.x > 4.6 ? 'east' : null);
          nav.waypoints = [];
          if (corridorSide) {
            const spurInfo = SPUR_STOPS[corridorSide];
            nav.waypoints.push({
              x: spurInfo.mouth[0],
              z: spurInfo.mouth[1],
              ringIdx: spurInfo.entryRingIdx,
              spur: null,
            });
            pushRingPath(spurInfo.entryRingIdx, targetIdx, nav.waypoints);
          } else {
            if (nav.waypoints.length === 0 && nav.ringIdx !== targetIdx) {
              pushRingPath(nav.ringIdx, targetIdx, nav.waypoints);
            } else if (
              Math.hypot(nav.x - targetStop.pos[0], nav.z - targetStop.pos[1]) > 0.25
            ) {
              nav.waypoints.push({
                x: targetStop.pos[0],
                z: targetStop.pos[1],
                ringIdx: targetIdx,
                spur: null,
              });
            }
          }
          nav.goalKind = 'monitor';
          nav.goalAgentId = busyAgentId;
          nav.goalSpur = null;
          nav.goalRingIdx = targetIdx;
          nav.lookAt = targetStop.lookAt;
          nav.pauseRemaining = 1.5;
        }
      } else if (pendingSummon && pendingSummon.nonce !== lastSummonNonceRef.current) {
        lastSummonNonceRef.current = pendingSummon.nonce;
        const targetIdx = RING_INDEX_BY_AGENT[pendingSummon.agentId] ?? 0;
        const targetStop = ATRIUM_RING_STOPS[targetIdx];
        const corridorSide =
          nav.inSpur ?? (nav.x < -4.6 ? 'west' : nav.x > 4.6 ? 'east' : null);
        nav.waypoints = [];
        if (corridorSide) {
          const spurInfo = SPUR_STOPS[corridorSide];
          nav.waypoints.push({
            x: spurInfo.mouth[0],
            z: spurInfo.mouth[1],
            ringIdx: spurInfo.entryRingIdx,
            spur: null,
          });
          pushRingPath(spurInfo.entryRingIdx, targetIdx, nav.waypoints);
        } else if (nav.ringIdx !== targetIdx) {
          pushRingPath(nav.ringIdx, targetIdx, nav.waypoints);
        } else if (
          Math.hypot(nav.x - targetStop.pos[0], nav.z - targetStop.pos[1]) > 0.25
        ) {
          nav.waypoints.push({
            x: targetStop.pos[0],
            z: targetStop.pos[1],
            ringIdx: targetIdx,
            spur: null,
          });
        }
        nav.goalKind = 'summon';
        nav.goalAgentId = pendingSummon.agentId;
        nav.goalSpur = null;
        nav.goalRingIdx = targetIdx;
        nav.lookAt = targetStop.lookAt;
        nav.pauseRemaining = 7.5;
      } else if (nav.goalKind === 'monitor') {
        // Khi Agent vừa xử lý xong -> tiếp tục đi tuần bình thường
        nav.goalKind = 'patrol-agent';
        nav.pauseRemaining = 1.2;
      }

      // 2. Di chuyển theo hành lang
      let isWalking = false;
      if (nav.waypoints.length > 0) {
        isWalking = true;
        const nextWp = nav.waypoints[0];
        const dx = nextWp.x - nav.x;
        const dz = nextWp.z - nav.z;
        const dist = Math.hypot(dx, dz);
        const isUrgent = nav.goalKind === 'monitor' || nav.goalKind === 'summon';
        const speed = isUrgent ? 2.5 : 1.68;
        const stepDist = speed * delta;

        if (dist <= stepDist || dist < 0.04) {
          nav.x = nextWp.x;
          nav.z = nextWp.z;
          if (nextWp.ringIdx !== undefined) nav.ringIdx = nextWp.ringIdx;
          if (nextWp.spur !== undefined) nav.inSpur = nextWp.spur;
          nav.waypoints.shift();
        } else {
          nav.x += (dx / dist) * stepDist;
          nav.z += (dz / dist) * stepDist;
          const targetYaw = Math.atan2(dx, dz);
          nav.yaw += normalizeAngleDelta(targetYaw, nav.yaw) * Math.min(1, delta * 9);
        }
        nav.walkPhase += delta * (isUrgent ? 9.5 : 6.8);
      } else {
        // Đã tới điểm dừng -> xoay người nhìn vào phòng/quầy cà phê/bảng sprint
        const lx = nav.lookAt[0] - nav.x;
        const lz = nav.lookAt[1] - nav.z;
        if (Math.hypot(lx, lz) > 0.05) {
          const targetYaw = Math.atan2(lx, lz);
          nav.yaw += normalizeAngleDelta(targetYaw, nav.yaw) * Math.min(1, delta * 6.5);
        }
        nav.walkPhase = 0;

        if (nav.goalKind !== 'monitor') {
          nav.pauseRemaining -= delta;
          if (nav.pauseRemaining <= 0) {
            nav.patrolTurns += 1;
            nav.waypoints = [];

            if (nav.inSpur) {
              const currentSpur = SPUR_STOPS[nav.inSpur];
              nav.waypoints.push({
                x: currentSpur.mouth[0],
                z: currentSpur.mouth[1],
                ringIdx: currentSpur.entryRingIdx,
                spur: null,
              });
            }

            if (nav.patrolTurns % 4 === 0) {
              const nextSpurKey = nav.patrolTurns % 8 === 0 ? 'east' : 'west';
              const spur = SPUR_STOPS[nextSpurKey];
              const startIdx = nav.inSpur ? SPUR_STOPS[nav.inSpur].entryRingIdx : nav.ringIdx;
              pushRingPath(startIdx, spur.entryRingIdx, nav.waypoints);
              nav.waypoints.push({ x: spur.mouth[0], z: spur.mouth[1], spur: null });
              nav.waypoints.push({ x: spur.stop[0], z: spur.stop[1], spur: nextSpurKey });
              nav.goalKind = 'patrol-spur';
              nav.goalSpur = nextSpurKey;
              nav.goalAgentId = null;
              nav.lookAt = spur.lookAt;
              nav.pauseRemaining = 3.2;
            } else {
              const startIdx = nav.inSpur ? SPUR_STOPS[nav.inSpur].entryRingIdx : nav.ringIdx;
              const nextIdx = (startIdx + 1) % ATRIUM_RING_STOPS.length;
              const stop = ATRIUM_RING_STOPS[nextIdx];
              pushRingPath(startIdx, nextIdx, nav.waypoints);
              nav.goalKind = 'patrol-agent';
              nav.goalAgentId = stop.agentId;
              nav.goalSpur = null;
              nav.goalRingIdx = nextIdx;
              nav.lookAt = stop.lookAt;
              nav.pauseRemaining = 2.6 + (nextIdx % 3) * 0.45;
            }
          }
        }
      }

      // Cập nhật transform 3D & Camera ref
      managerPosRef.current.set(nav.x, 0, nav.z);
      if (rootRef.current) {
        rootRef.current.position.set(nav.x, 0, nav.z);
        rootRef.current.rotation.y = nav.yaw;
      }

      // Hoạt ảnh bước đi tự nhiên (chân, tay, thân, gật đầu kiểm tra)
      const swing = isWalking ? Math.sin(nav.walkPhase) * 0.56 : 0;
      const bob = isWalking ? Math.abs(Math.sin(nav.walkPhase)) * 0.036 : Math.sin(t * 1.8) * 0.008;

      if (bodyRef.current) {
        bodyRef.current.position.y = bob;
      }
      if (leftLegRef.current) {
        leftLegRef.current.rotation.x += (swing - leftLegRef.current.rotation.x) * Math.min(1, delta * 14);
      }
      if (rightLegRef.current) {
        rightLegRef.current.rotation.x += (-swing - rightLegRef.current.rotation.x) * Math.min(1, delta * 14);
      }
      if (leftArmRef.current) {
        const targetLeftArm = isWalking ? -swing * 0.65 : Math.sin(t * 1.6) * 0.05;
        leftArmRef.current.rotation.x += (targetLeftArm - leftArmRef.current.rotation.x) * Math.min(1, delta * 12);
      }
      if (rightArmRef.current) {
        const tabletPose = isWalking ? -0.62 - swing * 0.14 : -0.92 + Math.sin(t * 2.1) * 0.05;
        rightArmRef.current.rotation.x += (tabletPose - rightArmRef.current.rotation.x) * Math.min(1, delta * 12);
      }
      if (headRef.current) {
        if (!isWalking) {
          headRef.current.rotation.y = Math.sin(t * 1.4) * 0.2;
          headRef.current.rotation.x = Math.sin(t * 2.2) * 0.06;
        } else {
          headRef.current.rotation.y *= 0.9;
          headRef.current.rotation.x *= 0.9;
        }
      }
      if (ringRef.current) {
        ringRef.current.rotation.z = t * 1.2;
      }

      // Cập nhật nhãn trạng thái rời rạc
      if (nav.goalKind === 'monitor' && nav.goalAgentId) {
        const ag = AGENTS_BY_ID[nav.goalAgentId];
        emitStatusIfChanged({
          mode: isWalking ? 'patrolling' : 'monitoring',
          targetAgentId: nav.goalAgentId,
          locationLabel: `Phòng 0${ag.stepNumber} · ${ag.shortName}`,
          statusText: isWalking
            ? `Đang tới giám sát B${ag.stepNumber}. ${ag.nameVi}`
            : `Đang theo dõi B${ag.stepNumber}. ${ag.nameVi}`,
          isWalking,
        });
      } else if (nav.goalKind === 'summon' && nav.goalAgentId) {
        const ag = AGENTS_BY_ID[nav.goalAgentId];
        emitStatusIfChanged({
          mode: isWalking ? 'patrolling' : 'inspecting',
          targetAgentId: nav.goalAgentId,
          locationLabel: `Phòng 0${ag.stepNumber} · ${ag.shortName}`,
          statusText: isWalking
            ? `Được triệu tập tới Phòng 0${ag.stepNumber} · ${ag.nameVi}`
            : `Hỗ trợ trực tiếp Phòng 0${ag.stepNumber} · ${ag.nameVi}`,
          isWalking,
        });
      } else if (nav.goalKind === 'patrol-spur' && nav.goalSpur) {
        const spur = SPUR_STOPS[nav.goalSpur];
        emitStatusIfChanged({
          mode: isWalking ? 'patrolling' : 'break',
          targetAgentId: null,
          locationLabel: spur.label,
          statusText: isWalking ? `Đang đi tới ${spur.label}` : spur.status,
          isWalking,
        });
      } else {
        const stop = ATRIUM_RING_STOPS[nav.goalRingIdx] || ATRIUM_RING_STOPS[0];
        const ag = AGENTS_BY_ID[stop.agentId];
        emitStatusIfChanged({
          mode: isWalking ? 'patrolling' : 'inspecting',
          targetAgentId: stop.agentId,
          locationLabel: stop.label,
          statusText: isWalking
            ? `Đi tuần tới ${stop.label}`
            : `Kiểm tra tiến độ ${ag.stepNumber}. ${ag.nameVi}`,
          isWalking,
        });
      }
    });

    const handleClick = (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onFocusManager?.();
    };

    return (
      <group
        ref={rootRef}
        position={[ATRIUM_RING_STOPS[0].pos[0], 0, ATRIUM_RING_STOPS[0].pos[1]]}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        {/* Vòng định vị vàng dưới chân Quản Lý */}
        <mesh ref={ringRef} position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.38, 0.48, 32]} />
          <meshBasicMaterial
            color={isFocused ? '#FBBF24' : '#F59E0B'}
            transparent
            opacity={isFocused ? 0.95 : 0.65}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Cơ thể nhân vật Quản Lý đang đứng / bước đi */}
        <group ref={bodyRef}>
          {/* Chân trái */}
          <group ref={leftLegRef} position={[-0.11, 0.78, 0]}>
            <mesh position={[0, -0.35, 0]} castShadow>
              <capsuleGeometry args={[0.072, 0.52, 6, 10]} />
              <meshStandardMaterial color="#0F172A" roughness={0.65} />
            </mesh>
            <mesh position={[0, -0.71, 0.05]} castShadow>
              <boxGeometry args={[0.12, 0.08, 0.24]} />
              <meshStandardMaterial color="#020617" roughness={0.5} />
            </mesh>
          </group>

          {/* Chân phải */}
          <group ref={rightLegRef} position={[0.11, 0.78, 0]}>
            <mesh position={[0, -0.35, 0]} castShadow>
              <capsuleGeometry args={[0.072, 0.52, 6, 10]} />
              <meshStandardMaterial color="#0F172A" roughness={0.65} />
            </mesh>
            <mesh position={[0, -0.71, 0.05]} castShadow>
              <boxGeometry args={[0.12, 0.08, 0.24]} />
              <meshStandardMaterial color="#020617" roughness={0.5} />
            </mesh>
          </group>

          {/* Áo vest công sở xanh navy + sơ mi trắng + cà vạt vàng hổ phách */}
          <mesh position={[0, 1.07, 0]} castShadow>
            <capsuleGeometry args={[0.21, 0.36, 8, 16]} />
            <meshStandardMaterial
              color="#172554"
              emissive="#F59E0B"
              emissiveIntensity={0.14}
              metalness={0.25}
              roughness={0.45}
            />
          </mesh>
          {/* Cổ áo sơ mi trắng & cà vạt vàng */}
          <mesh position={[0, 1.15, 0.195]}>
            <boxGeometry args={[0.12, 0.22, 0.03]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.09, 0.215]}>
            <boxGeometry args={[0.045, 0.24, 0.015]} />
            <meshStandardMaterial
              color="#F59E0B"
              emissive="#F59E0B"
              emissiveIntensity={0.45}
            />
          </mesh>
          {/* Thẻ tên Quản lý phát sáng bên ngực trái */}
          <mesh position={[0.11, 1.18, 0.195]}>
            <boxGeometry args={[0.075, 0.045, 0.015]} />
            <meshBasicMaterial color="#FBBF24" />
          </mesh>

          {/* Cổ */}
          <mesh position={[0, 1.36, 0]} castShadow>
            <cylinderGeometry args={[0.072, 0.082, 0.1, 12]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.45} />
          </mesh>

          {/* Đầu & kính Visor Quản Lý */}
          <group ref={headRef} position={[0, 1.54, 0.01]}>
            <mesh castShadow>
              <sphereGeometry args={[0.175, 22, 22]} />
              <meshStandardMaterial color="#F1F5F9" metalness={0.18} roughness={0.32} />
            </mesh>
            <mesh position={[0, 0.015, 0.135]}>
              <boxGeometry args={[0.22, 0.068, 0.06]} />
              <meshStandardMaterial
                color="#0F172A"
                emissive="#F59E0B"
                emissiveIntensity={0.75}
              />
            </mesh>
            {/* Tai nghe điều hành không dây một bên */}
            <mesh position={[0.178, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.045, 0.045, 0.035, 12]} />
              <meshStandardMaterial
                color="#0F172A"
                emissive="#F59E0B"
                emissiveIntensity={0.8}
              />
            </mesh>
          </group>

          {/* Tay trái đánh theo bước chân */}
          <group ref={leftArmRef} position={[-0.25, 1.24, 0]}>
            <mesh position={[0, -0.2, 0.02]} castShadow>
              <capsuleGeometry args={[0.055, 0.34, 6, 10]} />
              <meshStandardMaterial color="#1E3A8A" roughness={0.5} />
            </mesh>
          </group>

          {/* Tay phải cầm máy tính bảng giám sát phòng ban */}
          <group ref={rightArmRef} position={[0.25, 1.24, 0]}>
            <mesh position={[0, -0.18, 0.05]} castShadow>
              <capsuleGeometry args={[0.055, 0.3, 6, 10]} />
              <meshStandardMaterial color="#1E3A8A" roughness={0.5} />
            </mesh>
            <group position={[-0.08, -0.35, 0.14]} rotation={[-0.45, 0, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.26, 0.02, 0.18]} />
                <meshStandardMaterial color="#0F172A" metalness={0.65} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.23, 0.15]} />
                <meshBasicMaterial map={tabletTex} />
              </mesh>
            </group>
          </group>
        </group>

        {/* Bảng tên nổi Quản Lý Dự Án AI */}
        {show3DLabels && (
          <Html
            position={[0, 2.15, 0]}
            center
            distanceFactor={15}
            zIndexRange={[4, 0]}
            style={{ pointerEvents: 'none', userSelect: 'none' }}
          >
            <div className="flex flex-col items-center gap-0.5 whitespace-nowrap">
              <div
                className="px-2.5 py-0.5 rounded-lg backdrop-blur-md text-[11px] font-bold flex items-center gap-1.5 shadow-lg"
                style={{
                  background: isLight
                    ? 'rgba(255, 251, 235, 0.94)'
                    : 'rgba(24, 18, 8, 0.78)',
                  border: '1.5px solid #F59E0B',
                  color: isLight ? '#92400E' : '#FDE68A',
                }}
              >
                <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                <span>Quản Lý Dự Án AI</span>
              </div>
              <div
                className="px-2 py-0.5 rounded backdrop-blur-md text-[9.5px]"
                style={{
                  background: isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(10, 15, 25, 0.68)',
                  border: isLight ? '1px solid rgba(15, 23, 42, 0.18)' : '1px solid rgba(251, 191, 36, 0.35)',
                  color: isLight ? '#334155' : '#E2E8F0',
                }}
              >
                {displayStatus.statusText}
              </div>
            </div>
          </Html>
        )}
      </group>
    );
  },
);

OfficeManager3D.displayName = 'OfficeManager3D';
