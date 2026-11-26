import React, { useEffect, useMemo, useRef } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AGENTS_LIST } from '../agents/departmentConfig';
import { AgentId, AgentRuntimeStatus, UiColorMode } from '../types/agent';
import { createOfficeFloorTexture } from './architecturalTextures';
import { createMonitorScreenTexture } from './officeTextures';

interface RoomSpec {
  agentId: AgentId;
  roomLabel: string;
  titleVi: string;
  color: string;
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  doorSide: 'east' | 'west' | 'south' | 'north';
  doorCenter: number;
  doorWidth: number;
}

const ROOM_SPECS: RoomSpec[] = [
  {
    agentId: 'IdeaAgent',
    roomLabel: 'PHÒNG 01',
    titleVi: 'Ý Tưởng',
    color: '#00E5FF',
    xMin: -11.4,
    xMax: -5.4,
    zMin: 0.9,
    zMax: 5.9,
    doorSide: 'east',
    doorCenter: 2.52,
    doorWidth: 2.2,
  },
  {
    agentId: 'EditorAgent',
    roomLabel: 'PHÒNG 02',
    titleVi: 'Biên Tập',
    color: '#FFB300',
    xMin: -11.4,
    xMax: -5.4,
    zMin: -5.9,
    zMax: -0.9,
    doorSide: 'east',
    doorCenter: -2.52,
    doorWidth: 2.2,
  },
  {
    agentId: 'CoderAgent',
    roomLabel: 'PHÒNG 03',
    titleVi: 'Kiến Trúc Lõi',
    color: '#2979FF',
    xMin: -5.2,
    xMax: -0.3,
    zMin: -9.6,
    zMax: -4.9,
    doorSide: 'south',
    doorCenter: -2.2,
    doorWidth: 2.2,
  },
  {
    agentId: 'UiAgent',
    roomLabel: 'PHÒNG 04',
    titleVi: 'Giao Diện',
    color: '#E040FB',
    xMin: 0.3,
    xMax: 5.2,
    zMin: -9.6,
    zMax: -4.9,
    doorSide: 'south',
    doorCenter: 2.2,
    doorWidth: 2.2,
  },
  {
    agentId: 'IntegratorAgent',
    roomLabel: 'PHÒNG 05',
    titleVi: 'Hợp Nhất',
    color: '#00E676',
    xMin: 5.4,
    xMax: 11.4,
    zMin: -5.9,
    zMax: -0.9,
    doorSide: 'west',
    doorCenter: -2.52,
    doorWidth: 2.2,
  },
  {
    agentId: 'AntigravityAgent',
    roomLabel: 'PHÒNG 06',
    titleVi: 'Antigravity Auto-Code',
    color: '#A78BFA',
    xMin: 5.4,
    xMax: 11.4,
    zMin: 0.9,
    zMax: 5.9,
    doorSide: 'west',
    doorCenter: 2.52,
    doorWidth: 2.2,
  },
  {
    agentId: 'QaAgent',
    roomLabel: 'PHÒNG 07',
    titleVi: 'Kiểm Thử QA',
    color: '#FF5252',
    xMin: 0.3,
    xMax: 5.2,
    zMin: 4.9,
    zMax: 9.4,
    doorSide: 'north',
    doorCenter: 2.2,
    doorWidth: 2.2,
  },
  {
    agentId: 'GitHubAgent',
    roomLabel: 'PHÒNG 08',
    titleVi: 'Phát Hành GitHub',
    color: '#ECEFF1',
    xMin: -5.2,
    xMax: -0.3,
    zMin: 4.9,
    zMax: 9.4,
    doorSide: 'north',
    doorCenter: -2.2,
    doorWidth: 2.2,
  },
];

const WALL_HEIGHT = 2.45;
const LOW_SOUTH_HEIGHT = 0.72;
const WALL_THICKNESS = 0.08;

function PottedPlant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.14, 0.4, 14]} />
        <meshStandardMaterial color="#334155" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.56, 0]} castShadow>
        <dodecahedronGeometry args={[0.25, 0]} />
        <meshStandardMaterial color="#10B981" roughness={0.75} />
      </mesh>
      <mesh position={[0.1, 0.72, 0.06]} castShadow>
        <dodecahedronGeometry args={[0.16, 0]} />
        <meshStandardMaterial color="#34D399" roughness={0.7} />
      </mesh>
    </group>
  );
}

function GlassWallSegment({
  x1,
  z1,
  x2,
  z2,
  height = WALL_HEIGHT,
  accentColor,
  colorMode,
}: {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height?: number;
  accentColor: string;
  colorMode: UiColorMode;
}) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.08) return null;
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;
  const rotY = Math.atan2(dx, dz);
  const isLight = colorMode === 'light';

  return (
    <group position={[cx, 0, cz]} rotation={[0, rotY, 0]}>
      {/* Chân tường nhôm */}
      <mesh position={[0, 0.14, 0]} receiveShadow castShadow>
        <boxGeometry args={[WALL_THICKNESS, 0.28, len]} />
        <meshStandardMaterial
          color={isLight ? '#94A3B8' : '#1E293B'}
          metalness={isLight ? 0.35 : 0.6}
          roughness={0.35}
        />
      </mesh>
      {/* Tấm kính mờ trong suốt phản chiếu IBL */}
      <mesh position={[0, height / 2 + 0.1, 0]}>
        <boxGeometry args={[0.04, height - 0.28, len]} />
        <meshPhysicalMaterial
          color={isLight ? '#38BDF8' : '#93C5FD'}
          transparent
          opacity={isLight ? 0.18 : 0.2}
          roughness={0.08}
          metalness={0.18}
          clearcoat={0.85}
          clearcoatRoughness={0.08}
          envMapIntensity={1.45}
        />
      </mesh>
      {/* Khung đỉnh + dải LED mảnh */}
      <mesh position={[0, height, 0]}>
        <boxGeometry args={[WALL_THICKNESS + 0.02, 0.06, len]} />
        <meshStandardMaterial
          color={isLight ? '#64748B' : '#334155'}
          metalness={0.6}
          roughness={0.3}
        />
      </mesh>
      <mesh position={[0, height - 0.04, 0]}>
        <boxGeometry args={[WALL_THICKNESS + 0.03, 0.02, len]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.65} />
      </mesh>
    </group>
  );
}

function RoomWallFurniture({ room }: { room: RoomSpec }) {
  const screenTex = useMemo(
    () => createMonitorScreenTexture(room.agentId, room.color),
    [room.agentId, room.color],
  );

  useEffect(() => {
    return () => {
      screenTex.dispose();
    };
  }, [screenTex]);

  const cx = (room.xMin + room.xMax) / 2;
  const cz = (room.zMin + room.zMax) / 2;

  switch (room.agentId) {
    case 'IdeaAgent':
      return (
        <group>
          {/* Bảng kính ý tưởng trên tường Tây */}
          <mesh position={[room.xMin + 0.14, 1.4, cz]} rotation={[0, Math.PI / 2, 0]}>
            <boxGeometry args={[2.2, 1.15, 0.05]} />
            <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[room.xMin + 0.18, 1.4, cz]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[2.05, 1.02]} />
            <meshBasicMaterial map={screenTex} />
          </mesh>
          <PottedPlant position={[room.xMin + 0.45, 0, room.zMax - 0.5]} />
        </group>
      );

    case 'EditorAgent':
      return (
        <group>
          {/* Tủ hồ sơ & màn hình đặc tả SRS trên tường Tây */}
          <mesh position={[room.xMin + 0.34, 0.72, cz - 1.1]} castShadow>
            <boxGeometry args={[0.5, 1.44, 1.3]} />
            <meshStandardMaterial color="#1F2937" metalness={0.4} roughness={0.5} />
          </mesh>
          <mesh position={[room.xMin + 0.16, 1.42, cz + 0.65]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[1.65, 0.85]} />
            <meshBasicMaterial map={screenTex} />
          </mesh>
          <PottedPlant position={[room.xMin + 0.45, 0, room.zMin + 0.5]} />
        </group>
      );

    case 'CoderAgent':
      return (
        <group>
          {/* 2 Tủ rack server phát sáng sát tường Bắc */}
          {[-4.45, -1.2].map((rx) => (
            <group key={rx} position={[rx, 0, room.zMin + 0.4]}>
              <mesh position={[0, 1.05, 0]} castShadow>
                <boxGeometry args={[0.62, 2.1, 0.56]} />
                <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.25} />
              </mesh>
              {[0.55, 0.9, 1.25, 1.6].map((ly) => (
                <mesh key={ly} position={[0, ly, 0.29]}>
                  <boxGeometry args={[0.42, 0.05, 0.02]} />
                  <meshBasicMaterial color={room.color} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      );

    case 'UiAgent':
      return (
        <group>
          {/* Bảng màn hình UI lớn treo tường Bắc */}
          <mesh position={[cx, 1.48, room.zMin + 0.14]}>
            <boxGeometry args={[2.3, 1.2, 0.06]} />
            <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[cx, 1.48, room.zMin + 0.18]}>
            <planeGeometry args={[2.16, 1.08]} />
            <meshBasicMaterial map={screenTex} />
          </mesh>
          <PottedPlant position={[room.xMax - 0.5, 0, room.zMin + 0.5]} />
        </group>
      );

    case 'IntegratorAgent':
      return (
        <group>
          {/* Bảng sơ đồ hợp nhất trên tường Đông */}
          <mesh position={[room.xMax - 0.16, 1.42, cz]} rotation={[0, -Math.PI / 2, 0]}>
            <boxGeometry args={[2.1, 1.1, 0.05]} />
            <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[room.xMax - 0.2, 1.42, cz]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[1.96, 0.98]} />
            <meshBasicMaterial map={screenTex} />
          </mesh>
          <PottedPlant position={[room.xMax - 0.45, 0, room.zMax - 0.5]} />
        </group>
      );

    case 'QaAgent':
      return (
        <group>
          {/* Màn hình QA Dashboard trên tường Đông */}
          <mesh position={[room.xMax - 0.16, 1.42, cz]} rotation={[0, -Math.PI / 2, 0]}>
            <boxGeometry args={[2.1, 1.1, 0.05]} />
            <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[room.xMax - 0.2, 1.42, cz]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[1.96, 0.98]} />
            <meshBasicMaterial map={screenTex} />
          </mesh>
          <PottedPlant position={[room.xMax - 0.45, 0, room.zMin + 0.5]} />
        </group>
      );

    case 'AntigravityAgent':
      return (
        <group>
          {/* Bảng trạng thái Antigravity Auto-Code gắn tường Đông phòng */}
          <mesh position={[room.xMax - 0.16, 1.32, cz]} rotation={[0, -Math.PI / 2, 0]}>
            <boxGeometry args={[1.85, 0.96, 0.05]} />
            <meshStandardMaterial color="#1E1B4B" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[room.xMax - 0.2, 1.32, cz]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[1.72, 0.84]} />
            <meshBasicMaterial map={screenTex} />
          </mesh>
          <PottedPlant position={[room.xMax - 0.5, 0, room.zMax - 0.45]} />
        </group>
      );

    case 'GitHubAgent':
      return (
        <group>
          {/* Cây xanh góc phòng kính hướng Tây Nam */}
          <PottedPlant position={[room.xMin + 0.5, 0, room.zMax - 0.45]} />
        </group>
      );
  }
}

function SlidingGlassDoor({
  position,
  rotationY,
  doorWidth,
  isOpen,
  accentColor,
}: {
  position: [number, number, number];
  rotationY: number;
  doorWidth: number;
  isOpen: boolean;
  accentColor: string;
}) {
  const leftLeafRef = useRef<THREE.Group>(null);
  const rightLeafRef = useRef<THREE.Group>(null);
  const openProgressRef = useRef(isOpen ? 1 : 0);
  const leafWidth = doorWidth / 2 - 0.03;
  const closedOffset = leafWidth / 2 + 0.015;
  const slideDist = leafWidth * 0.92;
  const doorHeight = WALL_HEIGHT - 0.08;

  useFrame((_state, rawDelta) => {
    const delta = Math.min(0.05, rawDelta);
    const target = isOpen ? 1 : 0;
    const cur = openProgressRef.current;
    const next = cur + (target - cur) * Math.min(1, delta * 7.5);
    openProgressRef.current = Math.abs(target - next) < 0.005 ? target : next;

    const shift = openProgressRef.current * slideDist;
    if (leftLeafRef.current) {
      leftLeafRef.current.position.x = -(closedOffset + shift);
    }
    if (rightLeafRef.current) {
      rightLeafRef.current.position.x = closedOffset + shift;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Thanh ray trượt phía trên cửa */}
      <mesh position={[0, doorHeight + 0.02, 0]}>
        <boxGeometry args={[doorWidth + 0.16, 0.05, 0.08]} />
        <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.25} />
      </mesh>
      <group ref={leftLeafRef} position={[-closedOffset, doorHeight / 2, 0]}>
        <mesh>
          <boxGeometry args={[leafWidth, doorHeight - 0.04, 0.025]} />
          <meshPhysicalMaterial
            color={accentColor}
            transparent
            opacity={0.24}
            roughness={0.08}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[leafWidth / 2 - 0.07, 0, 0]}>
          <boxGeometry args={[0.025, 0.55, 0.045]} />
          <meshBasicMaterial color={accentColor} />
        </mesh>
      </group>
      <group ref={rightLeafRef} position={[closedOffset, doorHeight / 2, 0]}>
        <mesh>
          <boxGeometry args={[leafWidth, doorHeight - 0.04, 0.025]} />
          <meshPhysicalMaterial
            color={accentColor}
            transparent
            opacity={0.24}
            roughness={0.08}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[-leafWidth / 2 + 0.07, 0, 0]}>
          <boxGeometry args={[0.025, 0.55, 0.045]} />
          <meshBasicMaterial color={accentColor} />
        </mesh>
      </group>
    </group>
  );
}

function SingleGlassRoom({
  room,
  showLabels,
  colorMode,
  isSelected,
  isHovered,
  isAgentBusy,
  isManagerAtDoor,
  lightOn,
  onClickRoom,
  onHoverRoom,
}: {
  room: RoomSpec;
  showLabels: boolean;
  colorMode: UiColorMode;
  isSelected: boolean;
  isHovered: boolean;
  isAgentBusy: boolean;
  isManagerAtDoor: boolean;
  lightOn: boolean;
  onClickRoom?: (id: AgentId) => void;
  onHoverRoom?: (id: AgentId | null) => void;
}) {
  const width = room.xMax - room.xMin;
  const depth = room.zMax - room.zMin;
  const cx = (room.xMin + room.xMax) / 2;
  const cz = (room.zMin + room.zMax) / 2;
  const halfDoor = room.doorWidth / 2;

  const isSouthLow =
    room.agentId === 'GitHubAgent' || room.agentId === 'QaAgent';
  const isLight = colorMode === 'light';
  const isHighlighted = isSelected || isHovered;
  const doorIsOpen = isSelected || isHovered || isAgentBusy || isManagerAtDoor;

  // Cửa ra vào: chia cạnh có cửa thành 2 đoạn hai bên khoảng trống cửa
  const renderWallWithDoor = (
    axis: 'x' | 'z',
    fixedCoord: number,
    minCoord: number,
    maxCoord: number,
    height = WALL_HEIGHT,
  ) => {
    const d1 = Math.max(minCoord, room.doorCenter - halfDoor);
    const d2 = Math.min(maxCoord, room.doorCenter + halfDoor);

    if (axis === 'x') {
      return (
        <>
          <GlassWallSegment
            x1={fixedCoord}
            z1={minCoord}
            x2={fixedCoord}
            z2={d1}
            height={height}
            accentColor={room.color}
            colorMode={colorMode}
          />
          <GlassWallSegment
            x1={fixedCoord}
            z1={d2}
            x2={fixedCoord}
            z2={maxCoord}
            height={height}
            accentColor={room.color}
            colorMode={colorMode}
          />
        </>
      );
    }
    return (
      <>
        <GlassWallSegment
          x1={minCoord}
          z1={fixedCoord}
          x2={d1}
          z2={fixedCoord}
          height={height}
          accentColor={room.color}
          colorMode={colorMode}
        />
        <GlassWallSegment
          x1={d2}
          z1={fixedCoord}
          x2={maxCoord}
          z2={fixedCoord}
          height={height}
          accentColor={room.color}
          colorMode={colorMode}
        />
      </>
    );
  };

  // Tọa độ bảng tên & cửa trượt phòng
  const doorSignPos: [number, number, number] =
    room.doorSide === 'east'
      ? [room.xMax, WALL_HEIGHT + 0.16, room.doorCenter]
      : room.doorSide === 'west'
        ? [room.xMin, WALL_HEIGHT + 0.16, room.doorCenter]
        : room.doorSide === 'south'
          ? [room.doorCenter, WALL_HEIGHT + 0.16, room.zMax]
          : [room.doorCenter, WALL_HEIGHT + 0.16, room.zMin];

  const doorPos: [number, number, number] =
    room.doorSide === 'east'
      ? [room.xMax, 0, room.doorCenter]
      : room.doorSide === 'west'
        ? [room.xMin, 0, room.doorCenter]
        : room.doorSide === 'south'
          ? [room.doorCenter, 0, room.zMax]
          : [room.doorCenter, 0, room.zMin];

  const doorRotY =
    room.doorSide === 'east' || room.doorSide === 'west' ? Math.PI / 2 : 0;

  const handleRoomClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onClickRoom?.(room.agentId);
  };

  const handleRoomOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
    onHoverRoom?.(room.agentId);
  };

  const handleRoomOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'auto';
    onHoverRoom?.(null);
  };

  const floorHighlightBorderOpacity = isSelected ? 0.85 : isHovered ? 0.55 : 0.12;

  return (
    <group>
      {/* Sàn thảm & vùng click tương tác của từng phòng */}
      <mesh
        position={[cx, 0.018, cz]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onClick={handleRoomClick}
        onPointerOver={handleRoomOver}
        onPointerOut={handleRoomOut}
      >
        <planeGeometry args={[width - 0.12, depth - 0.12]} />
        <meshStandardMaterial
          color={
            !lightOn
              ? isLight
                ? '#B6C3D4'
                : '#0E1522'
              : isHighlighted
                ? isLight
                  ? '#E0F2FE'
                  : '#1F314A'
                : isLight
                  ? '#CFDCEB'
                  : '#182334'
          }
          metalness={isLight ? 0.1 : 0.25}
          roughness={0.76}
        />
      </mesh>

      {/* Viền phát sáng nền & khung chọn phòng */}
      <mesh position={[cx, 0.022, cz]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[Math.min(width, depth) * 0.36, Math.min(width, depth) * 0.39, 32]} />
        <meshBasicMaterial
          color={room.color}
          transparent
          opacity={isHighlighted ? 0.45 : lightOn ? 0.22 : 0.08}
          side={THREE.DoubleSide}
        />
      </mesh>
      {[
        { pos: [cx, 0.024, room.zMin + 0.14] as [number, number, number], args: [width - 0.28, 0.02, 0.06] as [number, number, number] },
        { pos: [cx, 0.024, room.zMax - 0.14] as [number, number, number], args: [width - 0.28, 0.02, 0.06] as [number, number, number] },
        { pos: [room.xMin + 0.14, 0.024, cz] as [number, number, number], args: [0.06, 0.02, depth - 0.28] as [number, number, number] },
        { pos: [room.xMax - 0.14, 0.024, cz] as [number, number, number], args: [0.06, 0.02, depth - 0.28] as [number, number, number] },
      ].map((strip, idx) => (
        <mesh key={idx} position={strip.pos}>
          <boxGeometry args={strip.args} />
          <meshBasicMaterial
            color={room.color}
            transparent
            opacity={floorHighlightBorderOpacity}
          />
        </mesh>
      ))}

      {/* Đèn chiếu sáng nội thất giới hạn chỉ bật PointLight ở phòng đang chọn/hover để giữ FPS cao */}
      {isHighlighted && (
        <pointLight
          position={[cx, 2.25, cz]}
          intensity={lightOn ? 1.5 : 0.2}
          distance={7.5}
          color={room.color}
        />
      )}

      {/* Tường Bắc */}
      {room.doorSide === 'north' ? (
        renderWallWithDoor('z', room.zMin, room.xMin, room.xMax)
      ) : (
        <GlassWallSegment
          x1={room.xMin}
          z1={room.zMin}
          x2={room.xMax}
          z2={room.zMin}
          accentColor={room.color}
          colorMode={colorMode}
        />
      )}

      {/* Tường Nam (thấp ở Phòng 07/08 để camera tổng quan nhìn rõ bên trong) */}
      {room.doorSide === 'south' ? (
        renderWallWithDoor('z', room.zMax, room.xMin, room.xMax)
      ) : (
        <GlassWallSegment
          x1={room.xMin}
          z1={room.zMax}
          x2={room.xMax}
          z2={room.zMax}
          height={isSouthLow ? LOW_SOUTH_HEIGHT : WALL_HEIGHT}
          accentColor={room.color}
          colorMode={colorMode}
        />
      )}

      {/* Tường Tây */}
      {room.doorSide === 'west' ? (
        renderWallWithDoor('x', room.xMin, room.zMin, room.zMax)
      ) : (
        <GlassWallSegment
          x1={room.xMin}
          z1={room.zMin}
          x2={room.xMin}
          z2={room.zMax}
          accentColor={room.color}
          colorMode={colorMode}
        />
      )}

      {/* Tường Đông */}
      {room.doorSide === 'east' ? (
        renderWallWithDoor('x', room.xMax, room.zMin, room.zMax)
      ) : (
        <GlassWallSegment
          x1={room.xMax}
          z1={room.zMin}
          x2={room.xMax}
          z2={room.zMax}
          accentColor={room.color}
          colorMode={colorMode}
        />
      )}

      {/* Cửa kính trượt tự động tại lối vào phòng */}
      <SlidingGlassDoor
        position={doorPos}
        rotationY={doorRotY}
        doorWidth={room.doorWidth}
        isOpen={doorIsOpen}
        accentColor={room.color}
      />

      {/* Thanh đèn trần lơ lửng chiếu sáng phòng (tắt/bật tương tác được) */}
      <mesh position={[cx, WALL_HEIGHT + 0.12, cz]}>
        <boxGeometry args={[width * 0.45, 0.04, 0.22]} />
        <meshBasicMaterial
          color={lightOn ? room.color : '#334155'}
          transparent
          opacity={lightOn ? (isHighlighted ? 0.96 : 0.72) : 0.22}
        />
      </mesh>

      {/* Nội thất & bảng màn hình tường trong phòng */}
      <RoomWallFurniture room={room} />

      {/* Biển hiệu cửa phòng tương tác trực tiếp */}
      {showLabels && (
        <Html
          position={doorSignPos}
          center
          distanceFactor={18}
          zIndexRange={[4, 0]}
          style={{ pointerEvents: 'auto', userSelect: 'none' }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClickRoom?.(room.agentId);
            }}
            onMouseEnter={() => onHoverRoom?.(room.agentId)}
            onMouseLeave={() => onHoverRoom?.(null)}
            title={`Click để tương tác ${room.roomLabel} · ${room.titleVi}`}
            className={`px-2 py-0.5 rounded backdrop-blur-md text-[10px] font-bold tracking-wider uppercase whitespace-nowrap shadow-md transition cursor-pointer flex items-center gap-1.5 ${
              isHighlighted ? 'scale-105' : 'hover:scale-105'
            }`}
            style={{
              background: isSelected
                ? isLight
                  ? 'rgba(224, 242, 254, 0.96)'
                  : 'rgba(14, 116, 144, 0.55)'
                : isLight
                  ? 'rgba(255, 255, 255, 0.9)'
                  : 'rgba(10, 18, 32, 0.72)',
              border: `1px solid ${isSelected ? room.color : `${room.color}99`}`,
              color: isLight
                ? room.agentId === 'GitHubAgent'
                  ? '#1E293B'
                  : '#0F172A'
                : room.color,
            }}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isAgentBusy ? 'animate-ping' : ''
              }`}
              style={{
                backgroundColor: isAgentBusy
                  ? '#38BDF8'
                  : lightOn
                    ? '#10B981'
                    : '#64748B',
              }}
            />
            <span>
              {room.roomLabel} · {room.titleVi}
            </span>
          </button>
        </Html>
      )}
    </group>
  );
}

export const OfficeRooms3D: React.FC<{
  show3DLabels?: boolean;
  colorMode?: UiColorMode;
  selectedAgentId?: AgentId | null;
  hoveredAgentId?: AgentId | null;
  agentStatuses?: Record<AgentId, AgentRuntimeStatus>;
  roomLights?: Record<AgentId, boolean>;
  managerTargetAgentId?: AgentId | null;
  onClickRoom?: (id: AgentId) => void;
  onHoverRoom?: (id: AgentId | null) => void;
}> = ({
  show3DLabels = true,
  colorMode = 'dark',
  selectedAgentId = null,
  hoveredAgentId = null,
  agentStatuses,
  roomLights,
  managerTargetAgentId = null,
  onClickRoom,
  onHoverRoom,
}) => {
  const isLight = colorMode === 'light';
  const officeFloorTex = useMemo(
    () => createOfficeFloorTexture(isLight),
    [isLight],
  );

  useEffect(() => {
    return () => {
      officeFloorTex.dispose();
    };
  }, [officeFloorTex]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, []);
  const conduitGeometries = useMemo(() => {
    return AGENTS_LIST.map((agent) => {
      const start = new THREE.Vector3(agent.position[0], 0.035, agent.position[2]);
      const mid = new THREE.Vector3(
        agent.position[0] * 0.45,
        0.035,
        agent.position[2] * 0.45,
      );
      const end = new THREE.Vector3(0, 0.035, 0);
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      return {
        id: agent.id,
        color: agent.color,
        geometry: new THREE.TubeGeometry(curve, 20, 0.035, 8, false),
      };
    });
  }, []);

  useEffect(() => {
    return () => {
      for (const item of conduitGeometries) {
        item.geometry.dispose();
      }
    };
  }, [conduitGeometries]);

  return (
    <group>
      {/* Sàn văn phòng kiến trúc 24m x 20m chất liệu Terrazzo */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[24, 20]} />
        <meshStandardMaterial
          map={officeFloorTex}
          metalness={isLight ? 0.12 : 0.18}
          roughness={0.42}
          envMapIntensity={0.85}
        />
      </mesh>

      {/* Lưới ô gạch sàn */}
      <gridHelper
        args={[24, 24, isLight ? '#94A3B8' : '#243247', isLight ? '#CBD5E1' : '#192334']}
        position={[0, 0.01, 0]}
      />

      {/* Tường hậu Bắc (z = -10) kèm biển tên Phòng Kỹ Thuật Phần Mềm */}
      <mesh position={[0, 1.7, -10]} receiveShadow>
        <boxGeometry args={[24.16, 3.4, 0.16]} />
        <meshStandardMaterial
          color={isLight ? '#F1F5F9' : '#162032'}
          metalness={isLight ? 0.15 : 0.45}
          roughness={0.5}
        />
      </mesh>
      <mesh position={[0, 3.42, -10]}>
        <boxGeometry args={[24.2, 0.08, 0.2]} />
        <meshBasicMaterial color={isLight ? '#0284C7' : '#00E5FF'} transparent opacity={0.75} />
      </mesh>
      {show3DLabels && (
        <Html
          position={[0, 3.15, -9.85]}
          center
          distanceFactor={20}
          zIndexRange={[4, 0]}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          <div
            className="px-4 py-1 rounded-lg backdrop-blur-md text-xs font-bold tracking-widest uppercase whitespace-nowrap shadow-xl"
            style={{
              background: isLight
                ? 'rgba(255, 255, 255, 0.88)'
                : 'rgba(10, 18, 32, 0.65)',
              border: isLight
                ? '1px solid rgba(14, 116, 144, 0.45)'
                : '1px solid rgba(34, 211, 238, 0.5)',
              color: isLight ? '#0369A1' : '#A5F3FC',
            }}
          >
            PHÒNG KỸ THUẬT PHẦN MỀM AI 3D · 8 PHÒNG CHUYÊN TRÁCH
          </div>
        </Html>
      )}

      {/* Tường bên Tây & Đông có ô cửa kính sáng */}
      <mesh position={[-12, 1.3, 0]} receiveShadow>
        <boxGeometry args={[0.14, 2.6, 20]} />
        <meshStandardMaterial
          color={isLight ? '#F1F5F9' : '#162032'}
          metalness={isLight ? 0.15 : 0.45}
          roughness={0.5}
        />
      </mesh>
      <mesh position={[12, 1.3, 0]} receiveShadow>
        <boxGeometry args={[0.14, 2.6, 20]} />
        <meshStandardMaterial
          color={isLight ? '#F1F5F9' : '#162032'}
          metalness={isLight ? 0.15 : 0.45}
          roughness={0.5}
        />
      </mesh>
      {[-6, 0, 6].map((zPos) => (
        <React.Fragment key={zPos}>
          <mesh position={[-11.9, 1.45, zPos]}>
            <boxGeometry args={[0.04, 1.3, 3.6]} />
            <meshBasicMaterial color="#38BDF8" transparent opacity={0.25} />
          </mesh>
          <mesh position={[11.9, 1.45, zPos]}>
            <boxGeometry args={[0.04, 1.3, 3.6]} />
            <meshBasicMaterial color="#34D399" transparent opacity={0.25} />
          </mesh>
        </React.Fragment>
      ))}

      {/* Lan can kính thấp phía Nam (z = 10) để không che khuất góc nhìn */}
      <mesh position={[0, 0.34, 10]}>
        <boxGeometry args={[24.16, 0.68, 0.08]} />
        <meshPhysicalMaterial
          color="#38BDF8"
          transparent
          opacity={0.2}
          roughness={0.1}
        />
      </mesh>
      <mesh position={[0, 0.7, 10]}>
        <boxGeometry args={[24.16, 0.05, 0.1]} />
        <meshBasicMaterial color={isLight ? '#0284C7' : '#00E5FF'} transparent opacity={0.55} />
      </mesh>

      {/* 4 Cột kết cấu góc phòng */}
      {[
        [-11.9, -9.9],
        [11.9, -9.9],
        [-11.9, 9.9],
        [11.9, 9.9],
      ].map(([px, pz]) => (
        <mesh key={`${px}:${pz}`} position={[px, 1.7, pz]} castShadow>
          <boxGeometry args={[0.32, 3.4, 0.32]} />
          <meshStandardMaterial
            color={isLight ? '#CBD5E1' : '#243247'}
            metalness={isLight ? 0.25 : 0.65}
            roughness={0.3}
          />
        </mesh>
      ))}

      {/* 8 Phòng làm việc vách kính tương tác */}
      {ROOM_SPECS.map((room) => {
        const st = agentStatuses?.[room.agentId]?.state;
        const isBusy = st === 'thinking' || st === 'working' || st === 'handoff';
        return (
          <SingleGlassRoom
            key={room.agentId}
            room={room}
            showLabels={show3DLabels}
            colorMode={colorMode}
            isSelected={selectedAgentId === room.agentId}
            isHovered={hoveredAgentId === room.agentId}
            isAgentBusy={isBusy}
            isManagerAtDoor={managerTargetAgentId === room.agentId}
            lightOn={roomLights ? roomLights[room.agentId] !== false : true}
            onClickRoom={onClickRoom}
            onHoverRoom={onHoverRoom}
          />
        );
      })}

      {/* Đường dẫn dữ liệu trên sàn nối từ từng phòng về Trung Tâm */}
      {conduitGeometries.map((item) => (
        <mesh key={item.id} geometry={item.geometry}>
          <meshBasicMaterial color={item.color} transparent opacity={0.38} />
        </mesh>
      ))}
    </group>
  );
};
