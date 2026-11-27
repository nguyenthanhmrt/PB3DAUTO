import React, { useEffect, useMemo, useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BuildingViewMode, UiColorMode } from '../types/agent';
import { createArchitecturalTexturePack } from './architecturalTextures';
import {
  BuildingFloorLevel,
  BuildingFloors3D,
  FloorPresetId,
} from './BuildingFloors3D';

interface ModernBuilding3DProps {
  viewMode: BuildingViewMode;
  visibleMaxFloor?: 1 | 2 | 3 | 4 | 5;
  activeFloorHighlight?: BuildingFloorLevel | null;
  show3DLabels?: boolean;
  colorMode?: UiColorMode;
  onClickFacade?: () => void;
  onSelectFloor?: (preset: FloorPresetId) => void;
}

const EXTERIOR_COLUMNS: [number, number][] = [
  [-12.48, -9.8],
  [-12.48, -3.3],
  [-12.48, 3.3],
  [-12.48, 9.8],
  [12.48, -9.8],
  [12.48, -3.3],
  [12.48, 3.3],
  [12.48, 9.8],
  [-6.2, 10.35],
  [6.2, 10.35],
];

const SIDE_LOUVER_Z = [-8.2, -6.4, -4.6, -1.6, 0, 1.6, 4.6, 6.4, 8.2];

const CAMPUS_TREES: Array<{ pos: [number, number, number]; scale: number }> = [
  { pos: [-16.8, 0, 11.5], scale: 1.15 },
  { pos: [-17.4, 0, 3.2], scale: 1.0 },
  { pos: [-17.2, 0, -5.8], scale: 1.2 },
  { pos: [16.8, 0, 11.5], scale: 1.12 },
  { pos: [17.4, 0, 3.2], scale: 0.98 },
  { pos: [17.2, 0, -5.8], scale: 1.18 },
  { pos: [-11.5, 0, 15.8], scale: 1.05 },
  { pos: [11.5, 0, 15.8], scale: 1.05 },
  { pos: [-11.2, 0, -16.8], scale: 1.25 },
  { pos: [11.2, 0, -16.8], scale: 1.25 },
];

const BOLLARD_LIGHTS: [number, number, number][] = [
  [-3.8, -0.21, 13.5],
  [3.8, -0.21, 13.5],
  [-3.8, -0.21, 16.5],
  [3.8, -0.21, 16.5],
  [-3.8, -0.21, 19.5],
  [3.8, -0.21, 19.5],
];

const LANE_DASH_POSITIONS = [-80, -68, -56, -44, -32, -16, -6, 6, 16, 32, 44, 56, 68, 80];

const CROSSWALK_Z_BARS = [-26.0, -25.0, -24.0, -23.0, -22.0];
const CROSSWALK_X_BARS = [-28.0, -27.0, -26.0, -25.0, -24.0];

const STREET_LAMPS: Array<{ pos: [number, number, number]; rotY: number }> = [
  { pos: [-22.4, -0.24, -14], rotY: -Math.PI / 2 },
  { pos: [-22.4, -0.24, 14], rotY: -Math.PI / 2 },
  { pos: [22.4, -0.24, -14], rotY: Math.PI / 2 },
  { pos: [22.4, -0.24, 14], rotY: Math.PI / 2 },
  { pos: [-14, -0.24, 20.6], rotY: 0 },
  { pos: [14, -0.24, 20.6], rotY: 0 },
  { pos: [-14, -0.24, -20.6], rotY: Math.PI },
  { pos: [14, -0.24, -20.6], rotY: Math.PI },
];

const PARKED_CARS: Array<{
  pos: [number, number, number];
  rotY: number;
  color: string;
}> = [
  { pos: [-9.2, -0.24, 20.8], rotY: Math.PI / 2, color: '#E2E8F0' },
  { pos: [-5.6, -0.24, 20.8], rotY: Math.PI / 2, color: '#1E293B' },
  { pos: [5.6, -0.24, 20.8], rotY: -Math.PI / 2, color: '#0284C7' },
  { pos: [9.2, -0.24, 20.8], rotY: -Math.PI / 2, color: '#475569' },
  { pos: [-24.4, -0.24, -6.5], rotY: 0, color: '#0F172A' },
  { pos: [24.4, -0.24, 7.2], rotY: Math.PI, color: '#CBD5E1' },
];

const SURROUNDING_TOWERS: Array<{
  pos: [number, number];
  w: number;
  d: number;
  h: number;
  accent: string;
}> = [
  // Phía Bắc (z < -31)
  { pos: [-44, -36], w: 12, d: 10, h: 16, accent: '#38BDF8' },
  { pos: [-16, -38], w: 14, d: 10, h: 19, accent: '#22D3EE' },
  { pos: [16, -37], w: 13, d: 11, h: 15, accent: '#A78BFA' },
  { pos: [44, -38], w: 12, d: 12, h: 21, accent: '#34D399' },
  { pos: [-66, -42], w: 14, d: 14, h: 13, accent: '#38BDF8' },
  { pos: [66, -40], w: 15, d: 12, h: 18, accent: '#06B6D4' },
  // Phía Nam (z > 31)
  { pos: [-44, 37], w: 13, d: 11, h: 14, accent: '#38BDF8' },
  { pos: [-15, 38], w: 11, d: 10, h: 10, accent: '#22D3EE' },
  { pos: [15, 38], w: 12, d: 10, h: 12, accent: '#34D399' },
  { pos: [44, 37], w: 14, d: 11, h: 16, accent: '#A78BFA' },
  { pos: [-66, 42], w: 14, d: 13, h: 18, accent: '#06B6D4' },
  { pos: [66, 42], w: 14, d: 13, h: 14, accent: '#38BDF8' },
  // Phía Tây (x < -33)
  { pos: [-38, -12], w: 10, d: 12, h: 15, accent: '#818CF8' },
  { pos: [-39, 12], w: 11, d: 13, h: 17, accent: '#38BDF8' },
  { pos: [-62, -16], w: 14, d: 14, h: 22, accent: '#22D3EE' },
  { pos: [-62, 16], w: 13, d: 14, h: 12, accent: '#34D399' },
  // Phía Đông (x > 33)
  { pos: [38, -12], w: 11, d: 12, h: 18, accent: '#06B6D4' },
  { pos: [39, 12], w: 10, d: 13, h: 14, accent: '#A78BFA' },
  { pos: [62, -16], w: 14, d: 14, h: 15, accent: '#38BDF8' },
  { pos: [62, 16], w: 14, d: 15, h: 20, accent: '#22D3EE' },
  // Vành đai công nghệ vòng ngoài cho góc nhìn Vệ Tinh
  { pos: [-86, -64], w: 18, d: 16, h: 21, accent: '#38BDF8' },
  { pos: [0, -72], w: 20, d: 14, h: 23, accent: '#22D3EE' },
  { pos: [86, -62], w: 18, d: 16, h: 19, accent: '#A78BFA' },
  { pos: [-84, 66], w: 18, d: 15, h: 16, accent: '#34D399' },
  { pos: [84, 66], w: 17, d: 16, h: 18, accent: '#38BDF8' },
];

function CampusTree({
  pos,
  scale,
  isLight,
}: {
  pos: [number, number, number];
  scale: number;
  isLight: boolean;
}) {
  return (
    <group position={[pos[0], -0.24, pos[2]]} scale={scale}>
      {/* Bồn cây đá Granite có viền kim loại + đèn rọi gốc */}
      <mesh position={[0, 0.13, 0]} receiveShadow castShadow>
        <boxGeometry args={[1.28, 0.26, 1.28]} />
        <meshStandardMaterial
          color={isLight ? '#CBD5E1' : '#1E293B'}
          roughness={0.65}
          metalness={0.18}
        />
      </mesh>
      <mesh position={[0, 0.265, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.02, 1.02]} />
        <meshStandardMaterial color="#3B2A1E" roughness={0.95} />
      </mesh>
      {!isLight && (
        <mesh position={[0, 0.272, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.26, 0.34, 20]} />
          <meshBasicMaterial color="#FDE68A" transparent opacity={0.55} />
        </mesh>
      )}
      {/* Thân cây chính + 2 nhánh rẽ tạo dáng kiến trúc */}
      <mesh position={[0, 0.96, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.22, 1.6, 10]} />
        <meshStandardMaterial color="#5C4033" roughness={0.88} />
      </mesh>
      <mesh position={[0.2, 1.5, 0.08]} rotation={[0, 0, -0.35]} castShadow>
        <cylinderGeometry args={[0.05, 0.08, 0.65, 8]} />
        <meshStandardMaterial color="#5C4033" roughness={0.88} />
      </mesh>
      {/* 4 Tán lá nhiều lớp tự nhiên */}
      <mesh position={[0, 2.22, 0]} castShadow>
        <dodecahedronGeometry args={[0.92, 1]} />
        <meshStandardMaterial
          color={isLight ? '#2E6F40' : '#13402B'}
          roughness={0.78}
        />
      </mesh>
      <mesh position={[0.46, 2.58, 0.22]} castShadow>
        <dodecahedronGeometry args={[0.64, 1]} />
        <meshStandardMaterial
          color={isLight ? '#3D8B4F' : '#185437'}
          roughness={0.76}
        />
      </mesh>
      <mesh position={[-0.38, 2.42, -0.26]} castShadow>
        <dodecahedronGeometry args={[0.58, 1]} />
        <meshStandardMaterial
          color={isLight ? '#57A663' : '#1F6A47'}
          roughness={0.74}
        />
      </mesh>
      <mesh position={[0.04, 2.86, -0.05]} castShadow>
        <dodecahedronGeometry args={[0.48, 1]} />
        <meshStandardMaterial
          color={isLight ? '#65B873' : '#267852'}
          roughness={0.72}
        />
      </mesh>
    </group>
  );
}

function ArchitecturalCar({
  pos,
  rotY,
  color,
}: {
  pos: [number, number, number];
  rotY: number;
  color: string;
}) {
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      {/* Thân xe Fastback EV sơn kim loại clearcoat */}
      <mesh position={[0, 0.26, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.16, 0.32, 2.6]} />
        <meshPhysicalMaterial
          color={color}
          metalness={0.78}
          roughness={0.16}
          clearcoat={1}
          clearcoatRoughness={0.06}
          envMapIntensity={1.9}
        />
      </mesh>
      {/* Khoang kính toàn cảnh tối màu */}
      <mesh position={[0, 0.51, -0.12]} castShadow>
        <boxGeometry args={[0.96, 0.25, 1.44]} />
        <meshPhysicalMaterial
          color="#0B1322"
          metalness={0.35}
          roughness={0.06}
          clearcoat={1}
          envMapIntensity={2.1}
        />
      </mesh>
      {/* Dải đèn LED DRL toàn chiều ngang trước & đèn hậu hậu kéo dài */}
      <mesh position={[0, 0.3, 1.31]}>
        <boxGeometry args={[1.04, 0.045, 0.025]} />
        <meshBasicMaterial color="#E0F2FE" />
      </mesh>
      <mesh position={[0, 0.3, -1.31]}>
        <boxGeometry args={[1.06, 0.045, 0.025]} />
        <meshBasicMaterial color="#EF4444" />
      </mesh>
      {/* 4 Bánh xe mâm hợp kim */}
      {[
        [-0.57, 0.14, 0.8],
        [0.57, 0.14, 0.8],
        [-0.57, 0.14, -0.8],
        [0.57, 0.14, -0.8],
      ].map(([wx, wy, wz], idx) => (
        <group key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.14, 0.14, 0.11, 14]} />
            <meshStandardMaterial color="#0F172A" roughness={0.75} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.085, 0.085, 0.115, 12]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.88} roughness={0.2} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function FountainWaterJets({ accentGlow }: { accentGlow: string }) {
  const jetsRef = useRef<THREE.Group>(null);
  const rippleRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (jetsRef.current) {
      jetsRef.current.children.forEach((child, idx) => {
        const pulse = 0.78 + Math.sin(t * 3.4 + idx * 1.1) * 0.22;
        child.scale.y = pulse;
        child.position.y = 0.08 + 0.42 * pulse;
      });
    }
    if (rippleRef.current) {
      const s = 0.75 + ((t * 0.55) % 1) * 0.85;
      rippleRef.current.scale.set(s, s, 1);
      const mat = rippleRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.45 * (1 - ((t * 0.55) % 1)));
    }
  });

  return (
    <group position={[0, 0.05, 0]}>
      <group ref={jetsRef}>
        {[-1.15, 0, 1.15].map((jx, idx) => (
          <mesh key={idx} position={[jx, 0.45, 0]}>
            <cylinderGeometry args={[0.04, 0.09, 0.82, 10]} />
            <meshPhysicalMaterial
              color="#E0F2FE"
              transparent
              opacity={0.72}
              roughness={0.08}
              clearcoat={1}
            />
          </mesh>
        ))}
      </group>
      <mesh ref={rippleRef} position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.52, 24]} />
        <meshBasicMaterial color={accentGlow} transparent opacity={0.35} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function AnimatedCampusLife({ accentGlow }: { accentGlow: string }) {
  const car1Ref = useRef<THREE.Group>(null);
  const car2Ref = useRef<THREE.Group>(null);
  const drone1Ref = useRef<THREE.Group>(null);
  const drone2Ref = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (car1Ref.current) {
      const loopX = ((t * 5.2) % 130) - 65;
      car1Ref.current.position.set(loopX, -0.24, 24.7);
      car1Ref.current.rotation.y = Math.PI / 2;
    }
    if (car2Ref.current) {
      const loopZ = -(((t * 4.6 + 40) % 120) - 60);
      car2Ref.current.position.set(27.2, -0.24, loopZ);
      car2Ref.current.rotation.y = Math.PI;
    }
    if (drone1Ref.current) {
      const a1 = t * 0.48;
      drone1Ref.current.position.set(
        Math.cos(a1) * 12.2,
        19.4 + Math.sin(t * 1.9) * 0.38,
        Math.sin(a1) * 9.5,
      );
      drone1Ref.current.rotation.y = -a1;
    }
    if (drone2Ref.current) {
      const a2 = t * 0.35 + Math.PI;
      drone2Ref.current.position.set(Math.cos(a2) * 14.8, 7.4 + Math.cos(t * 1.6) * 0.28, Math.sin(a2) * 12.8);
      drone2Ref.current.rotation.y = -a2;
    }
  });

  const renderDrone = (ref: React.RefObject<THREE.Group>) => (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.42, 0.1, 0.42]} />
        <meshStandardMaterial color="#0F172A" metalness={0.75} roughness={0.25} />
      </mesh>
      <mesh position={[0, -0.07, 0]}>
        <sphereGeometry args={[0.07, 10, 10]} />
        <meshBasicMaterial color={accentGlow} />
      </mesh>
      {[
        [-0.28, 0.04, -0.28],
        [0.28, 0.04, -0.28],
        [-0.28, 0.04, 0.28],
        [0.28, 0.04, 0.28],
      ].map(([rx, ry, rz], idx) => (
        <mesh key={idx} position={[rx, ry, rz]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.09, 0.13, 14]} />
          <meshBasicMaterial color={accentGlow} transparent opacity={0.75} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );

  return (
    <group>
      <group ref={car1Ref}>
        <ArchitecturalCar pos={[0, 0, 0]} rotY={0} color="#F8FAFC" />
      </group>
      <group ref={car2Ref}>
        <ArchitecturalCar pos={[0, 0, 0]} rotY={0} color="#0284C7" />
      </group>
      {renderDrone(drone1Ref)}
      {renderDrone(drone2Ref)}
    </group>
  );
}

export const ModernBuilding3D: React.FC<ModernBuilding3DProps> = React.memo(
  ({
    viewMode,
    visibleMaxFloor,
    activeFloorHighlight = null,
    show3DLabels = true,
    colorMode = 'dark',
    onClickFacade,
    onSelectFloor,
  }) => {
    const isLight = colorMode === 'light';
    const isBuildingMode = viewMode === 'building';
    const resolvedMaxFloor: 1 | 2 | 3 | 4 | 5 =
      visibleMaxFloor ?? (isBuildingMode ? 5 : 1);

    const texPack = useMemo(
      () => createArchitecturalTexturePack(isLight),
      [isLight],
    );

    useEffect(() => {
      return () => {
        texPack.dispose();
      };
    }, [texPack]);

    useEffect(() => {
      return () => {
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'auto';
        }
      };
    }, []);

    useFrame(({ clock }) => {
      const t = clock.getElapsedTime();
      // Mặt nước gợn sóng nhẹ liên tục
      texPack.waterBump.offset.x = (t * 0.03) % 1;
      texPack.waterBump.offset.y = (t * 0.018) % 1;
    });

    const steelColor = isLight ? '#CBD5E1' : '#1E293B';
    const brushedSteel = isLight ? '#E2E8F0' : '#475569';
    const darkMetalColor = isLight ? '#64748B' : '#0F172A';
    const accentGlow = isLight ? '#0284C7' : '#22D3EE';
    const cityEmissiveStrength = isLight ? 0.18 : 0.85;

    return (
      <group>
        {/* 1. KHUÔN VIÊN CẢNH QUAN, ĐẠI LỘ & KHU ĐÔ THỊ CÔNG NGHỆ QUANH TÒA NHÀ */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.28, 0]}
          receiveShadow
        >
          <planeGeometry args={[280, 280]} />
          <meshStandardMaterial
            map={texPack.lawnMap}
            roughness={0.94}
            metalness={0}
          />
        </mesh>

        {/* Mạng lưới đại lộ nhựa đường & vạch qua đường tại 4 ngã tư */}
        {[-24, 24].map((rz) => (
          <group key={`ew-${rz}`}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.255, rz]} receiveShadow>
              <planeGeometry args={[196, 6.0]} />
              <meshStandardMaterial
                map={texPack.asphaltMap}
                bumpMap={texPack.asphaltBump}
                bumpScale={0.04}
                roughness={0.82}
                metalness={0.05}
              />
            </mesh>
            {LANE_DASH_POSITIONS.map((dx) => (
              <mesh key={`ewd-${rz}-${dx}`} rotation={[-Math.PI / 2, 0, 0]} position={[dx, -0.248, rz]}>
                <planeGeometry args={[3.4, 0.2]} />
                <meshBasicMaterial color={isLight ? '#F8FAFC' : '#E2E8F0'} transparent opacity={0.58} />
              </mesh>
            ))}
          </group>
        ))}
        {[-26, 26].map((rx) => (
          <group key={`ns-${rx}`}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[rx, -0.252, 0]} receiveShadow>
              <planeGeometry args={[6.0, 196]} />
              <meshStandardMaterial
                map={texPack.asphaltMap}
                bumpMap={texPack.asphaltBump}
                bumpScale={0.04}
                roughness={0.82}
                metalness={0.05}
              />
            </mesh>
            {LANE_DASH_POSITIONS.map((dz) => (
              <mesh key={`nsd-${rx}-${dz}`} rotation={[-Math.PI / 2, 0, 0]} position={[rx, -0.245, dz]}>
                <planeGeometry args={[0.2, 3.4]} />
                <meshBasicMaterial color={isLight ? '#F8FAFC' : '#E2E8F0'} transparent opacity={0.58} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Vạch người đi bộ qua đường tại 4 ngã tư */}
        {[
          [-26, -24],
          [26, -24],
          [-26, 24],
          [26, 24],
        ].map(([ix, iz], iIdx) => (
          <group key={`cw-${iIdx}`}>
            {CROSSWALK_Z_BARS.map((dz, bi) => (
              <mesh
                key={`cwx-${bi}`}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[ix + (ix < 0 ? 4.2 : -4.2), -0.242, iz + (dz + 24)]}
              >
                <planeGeometry args={[2.2, 0.45]} />
                <meshBasicMaterial color="#F8FAFC" transparent opacity={0.62} />
              </mesh>
            ))}
            {CROSSWALK_X_BARS.map((dx, bi) => (
              <mesh
                key={`cwz-${bi}`}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[ix + (dx + 26), -0.242, iz + (iz < 0 ? 4.2 : -4.2)]}
              >
                <planeGeometry args={[0.45, 2.2]} />
                <meshBasicMaterial color="#F8FAFC" transparent opacity={0.62} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Cột đèn đường kiến trúc dọc theo các trục đại lộ */}
        {STREET_LAMPS.map((lamp, idx) => (
          <group key={`sl-${idx}`} position={lamp.pos} rotation={[0, lamp.rotY, 0]}>
            <mesh position={[0, 2.4, 0]} castShadow>
              <cylinderGeometry args={[0.06, 0.09, 4.8, 8]} />
              <meshStandardMaterial color={darkMetalColor} metalness={0.75} roughness={0.3} />
            </mesh>
            <mesh position={[0, 4.78, 0.65]}>
              <boxGeometry args={[0.1, 0.08, 1.35]} />
              <meshStandardMaterial color={darkMetalColor} metalness={0.75} />
            </mesh>
            <mesh position={[0, 4.73, 1.1]}>
              <boxGeometry args={[0.18, 0.04, 0.42]} />
              <meshBasicMaterial color="#FEF08A" />
            </mesh>
          </group>
        ))}

        {/* Vòng định vị vệ tinh đồng tâm quanh Trụ Sở Chính */}
        {[
          { r: 21, op: 0.14 },
          { r: 33, op: 0.1 },
          { r: 46, op: 0.07 },
        ].map((ring) => (
          <mesh key={ring.r} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.241, 0]}>
            <ringGeometry args={[ring.r - 0.12, ring.r + 0.12, 72]} />
            <meshBasicMaterial
              color={accentGlow}
              transparent
              opacity={ring.op}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}

        {/* Các tòa nhà kính khu công nghệ lân cận với map PBR mặt dựng thật */}
        {SURROUNDING_TOWERS.map((tw, idx) => (
          <group key={`cty-${idx}`} position={[tw.pos[0], 0, tw.pos[1]]}>
            <mesh position={[0, tw.h / 2 - 0.28, 0]} receiveShadow castShadow>
              <boxGeometry args={[tw.w, tw.h, tw.d]} />
              <meshStandardMaterial
                map={texPack.facadeMap}
                roughnessMap={texPack.facadeRoughness}
                emissiveMap={texPack.facadeEmissive}
                emissive="#FFFFFF"
                emissiveIntensity={cityEmissiveStrength}
                metalness={0.28}
                roughness={0.16}
                envMapIntensity={1.6}
              />
            </mesh>
            <mesh position={[0, tw.h - 0.34, 0]}>
              <boxGeometry args={[tw.w + 0.14, 0.16, tw.d + 0.14]} />
              <meshStandardMaterial color={steelColor} metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh position={[0, tw.h - 0.24, 0]}>
              <boxGeometry args={[tw.w + 0.16, 0.05, tw.d + 0.16]} />
              <meshBasicMaterial
                color={tw.accent}
                transparent
                opacity={isLight ? 0.35 : 0.6}
              />
            </mesh>
            {/* Tháp cao >= 17m có tầng giật cấp penthouse + thiết bị HVAC + đèn hàng không */}
            {tw.h >= 17 && (
              <group position={[0, tw.h - 0.28, 0]}>
                <mesh position={[0, 1.1, 0]} castShadow>
                  <boxGeometry args={[tw.w * 0.58, 2.2, tw.d * 0.58]} />
                  <meshStandardMaterial
                    map={texPack.facadeMap}
                    roughnessMap={texPack.facadeRoughness}
                    emissiveMap={texPack.facadeEmissive}
                    emissive="#FFFFFF"
                    emissiveIntensity={cityEmissiveStrength * 0.85}
                    metalness={0.3}
                    roughness={0.18}
                    envMapIntensity={1.5}
                  />
                </mesh>
                <mesh position={[-tw.w * 0.14, 2.45, 0]}>
                  <boxGeometry args={[1.4, 0.5, 1.1]} />
                  <meshStandardMaterial color={darkMetalColor} roughness={0.5} />
                </mesh>
                <mesh position={[tw.w * 0.2, 2.9, 0]}>
                  <cylinderGeometry args={[0.04, 0.07, 1.4, 8]} />
                  <meshStandardMaterial color={brushedSteel} metalness={0.85} />
                </mesh>
                <mesh position={[tw.w * 0.2, 3.65, 0]}>
                  <sphereGeometry args={[0.14, 10, 10]} />
                  <meshBasicMaterial color="#EF4444" />
                </mesh>
              </group>
            )}
          </group>
        ))}

        {/* Sân lát đá Granite quanh khối đế */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.23, 0.5]}
          receiveShadow
        >
          <planeGeometry args={[32.5, 29.5]} />
          <meshStandardMaterial
            map={texPack.plazaMap}
            bumpMap={texPack.plazaBump}
            bumpScale={0.035}
            roughness={isLight ? 0.62 : 0.42}
            metalness={0.08}
            envMapIntensity={0.85}
          />
        </mesh>

        {/* Lối đi đá chính hướng Nam */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.215, 17.8]}
          receiveShadow
        >
          <planeGeometry args={[6.6, 13.5]} />
          <meshStandardMaterial
            map={texPack.plazaMap}
            bumpMap={texPack.plazaBump}
            bumpScale={0.03}
            roughness={isLight ? 0.58 : 0.38}
            metalness={0.1}
          />
        </mesh>

        {/* 2 Hồ cảnh quan nước gợn sóng phản chiếu + đài phun nước kiến trúc trước sảnh */}
        {[-7.4, 7.4].map((px) => (
          <group key={px} position={[px, -0.2, 13.8]}>
            <mesh receiveShadow>
              <boxGeometry args={[5.75, 0.14, 3.35]} />
              <meshStandardMaterial
                map={texPack.concreteMap}
                bumpMap={texPack.concreteBump}
                bumpScale={0.02}
                roughness={0.48}
                metalness={0.14}
              />
            </mesh>
            {/* Đèn LED dưới nước chạy quanh lòng hồ */}
            <mesh position={[0, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[1.38, 1.46, 32]} />
              <meshBasicMaterial color={accentGlow} transparent opacity={0.48} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, 0.072, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[5.15, 2.75]} />
              <meshPhysicalMaterial
                color={isLight ? '#0EA5E9' : '#0369A1'}
                bumpMap={texPack.waterBump}
                bumpScale={0.065}
                transparent
                opacity={0.78}
                roughness={0.04}
                metalness={0.38}
                clearcoat={1}
                clearcoatRoughness={0.04}
                envMapIntensity={2.1}
              />
            </mesh>
            <FountainWaterJets accentGlow={accentGlow} />
          </group>
        ))}

        {/* Cột đèn lối đi & hàng rào cây xanh cắt tỉa dọc quảng trường Nam */}
        {BOLLARD_LIGHTS.map(([bx, by, bz], idx) => (
          <group key={idx} position={[bx, by, bz]}>
            <mesh position={[0, 0.38, 0]} castShadow>
              <cylinderGeometry args={[0.07, 0.09, 0.76, 10]} />
              <meshStandardMaterial color={brushedSteel} metalness={0.8} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0.78, 0]}>
              <cylinderGeometry args={[0.08, 0.08, 0.12, 10]} />
              <meshBasicMaterial color={isLight ? accentGlow : '#FDE68A'} />
            </mesh>
          </group>
        ))}
        {[-4.35, 4.35].map((hx) => (
          <mesh key={`hedge-${hx}`} position={[hx, -0.04, 16.8]} castShadow receiveShadow>
            <boxGeometry args={[0.52, 0.36, 7.6]} />
            <meshStandardMaterial color={isLight ? '#2E6F40' : '#14422C'} roughness={0.85} />
          </mesh>
        ))}

        {/* 6 Xe điện sang trọng đậu tại làn đón khách & đại lộ */}
        {PARKED_CARS.map((car, idx) => (
          <ArchitecturalCar
            key={`car-${idx}`}
            pos={car.pos}
            rotY={car.rotY}
            color={car.color}
          />
        ))}

        {/* Xe tự hành tuần tra đại lộ & Drone tuần tra khuôn viên */}
        <AnimatedCampusLife accentGlow={accentGlow} />

        {/* Cây xanh đa tầng khuôn viên */}
        {CAMPUS_TREES.map((tree, idx) => (
          <CampusTree
            key={idx}
            pos={tree.pos}
            scale={tree.scale}
            isLight={isLight}
          />
        ))}

        {/* 2. BỆ ĐẾ BÊ TÔNG KIẾN TRÚC & BẬC THANG SẢNH CHÍNH */}
        <mesh position={[0, -0.13, 0]} receiveShadow castShadow>
          <boxGeometry args={[26.2, 0.24, 22.0]} />
          <meshStandardMaterial
            map={texPack.concreteMap}
            bumpMap={texPack.concreteBump}
            bumpScale={0.025}
            metalness={0.14}
            roughness={0.5}
          />
        </mesh>

        {/* Dải LED viền quanh bệ ngoài */}
        {[
          { pos: [-13.12, 0.0, 0] as [number, number, number], args: [0.05, 0.05, 22.08] as [number, number, number] },
          { pos: [13.12, 0.0, 0] as [number, number, number], args: [0.05, 0.05, 22.08] as [number, number, number] },
          { pos: [0, 0.0, -11.02] as [number, number, number], args: [26.28, 0.05, 0.05] as [number, number, number] },
          { pos: [0, 0.0, 11.02] as [number, number, number], args: [26.28, 0.05, 0.05] as [number, number, number] },
        ].map((bar, idx) => (
          <mesh key={idx} position={bar.pos}>
            <boxGeometry args={bar.args} />
            <meshBasicMaterial color={accentGlow} transparent opacity={0.72} />
          </mesh>
        ))}

        {/* Bậc tam cấp sảnh đón phát sáng cạnh & Tay vịn thép không gỉ */}
        <mesh position={[0, -0.05, 11.35]} receiveShadow>
          <boxGeometry args={[7.8, 0.1, 0.95]} />
          <meshStandardMaterial
            map={texPack.concreteMap}
            bumpMap={texPack.concreteBump}
            bumpScale={0.02}
            roughness={0.44}
          />
        </mesh>
        <mesh position={[0, -0.01, 11.82]}>
          <boxGeometry args={[7.8, 0.02, 0.03]} />
          <meshBasicMaterial color="#FDE68A" transparent opacity={0.68} />
        </mesh>
        <mesh position={[0, -0.14, 12.1]} receiveShadow>
          <boxGeometry args={[8.6, 0.1, 0.95]} />
          <meshStandardMaterial
            map={texPack.concreteMap}
            bumpMap={texPack.concreteBump}
            bumpScale={0.02}
            roughness={0.48}
          />
        </mesh>
        <mesh position={[0, -0.1, 12.57]}>
          <boxGeometry args={[8.6, 0.02, 0.03]} />
          <meshBasicMaterial color="#FDE68A" transparent opacity={0.58} />
        </mesh>
        {[-3.65, 3.65].map((hx) => (
          <group key={`hr-${hx}`} position={[hx, 0, 11.7]}>
            <mesh position={[0, 0.35, -0.5]} castShadow>
              <cylinderGeometry args={[0.025, 0.025, 0.72, 8]} />
              <meshStandardMaterial color={brushedSteel} metalness={0.9} roughness={0.16} />
            </mesh>
            <mesh position={[0, 0.22, 0.5]} castShadow>
              <cylinderGeometry args={[0.025, 0.025, 0.72, 8]} />
              <meshStandardMaterial color={brushedSteel} metalness={0.9} roughness={0.16} />
            </mesh>
            <mesh position={[0, 0.65, 0]} rotation={[0.25, 0, 0]}>
              <cylinderGeometry args={[0.028, 0.028, 1.45, 8]} />
              <meshStandardMaterial color={brushedSteel} metalness={0.9} roughness={0.16} />
            </mesh>
          </group>
        ))}

        {/* Cổng sảnh điêu khắc & Mái cánh chim V-column nhô ra phía Nam */}
        <group position={[0, 0, 11.45]}>
          {/* Hai hệ cột chữ V hợp kim titan chống mái sảnh */}
          {[-3.45, 3.45].map((vx) => (
            <group key={`vcol-${vx}`} position={[vx, 0, -0.45]}>
              <mesh position={[0, 1.62, -0.22]} rotation={[-0.14, 0, 0]} castShadow>
                <boxGeometry args={[0.24, 3.32, 0.26]} />
                <meshStandardMaterial color={brushedSteel} metalness={0.86} roughness={0.18} envMapIntensity={1.7} />
              </mesh>
              <mesh position={[0, 1.62, 0.38]} rotation={[0.2, 0, 0]} castShadow>
                <boxGeometry args={[0.2, 3.36, 0.22]} />
                <meshStandardMaterial color={brushedSteel} metalness={0.86} roughness={0.18} envMapIntensity={1.7} />
              </mesh>
            </group>
          ))}
          {/* Mái sảnh đôi vát cạnh khí động học */}
          <mesh position={[0, 3.24, 0.42]} castShadow>
            <boxGeometry args={[9.2, 0.14, 3.05]} />
            <meshStandardMaterial
              color={darkMetalColor}
              metalness={0.82}
              roughness={0.2}
              envMapIntensity={1.65}
            />
          </mesh>
          <mesh position={[0, 3.34, 0.35]} castShadow>
            <boxGeometry args={[7.4, 0.1, 2.3]} />
            <meshPhysicalMaterial
              color={isLight ? '#E0F2FE' : '#1E293B'}
              metalness={0.5}
              roughness={0.16}
              clearcoat={0.8}
            />
          </mesh>
          <mesh position={[0, 3.24, 1.96]}>
            <boxGeometry args={[9.22, 0.055, 0.04]} />
            <meshBasicMaterial color={accentGlow} />
          </mesh>
          {/* Đèn trần downlight sảnh màu ấm */}
          {[-2.8, -1.0, 1.0, 2.8].map((dlx) => (
            <mesh key={dlx} position={[dlx, 3.16, 0.42]}>
              <cylinderGeometry args={[0.22, 0.22, 0.03, 14]} />
              <meshBasicMaterial color="#FEF3C7" />
            </mesh>
          ))}

          {show3DLabels && (
            <Html
              position={[0, 3.72, 1.85]}
              center
              distanceFactor={20}
              zIndexRange={[5, 0]}
              style={{ pointerEvents: 'auto', userSelect: 'none' }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClickFacade?.();
                }}
                title={
                  isBuildingMode
                    ? 'Click để mở mái xem mặt bằng Tầng 1 · 9 phòng AI'
                    : 'Click để đóng vỏ kính xem toàn tòa nhà 4 tầng'
                }
                className="px-3.5 py-1 rounded-xl text-[11px] font-bold tracking-wider uppercase whitespace-nowrap shadow-xl backdrop-blur-md transition cursor-pointer hover:scale-105"
                style={{
                  background: isLight
                    ? 'rgba(255, 255, 255, 0.92)'
                    : 'rgba(8, 17, 32, 0.82)',
                  border: `1px solid ${accentGlow}`,
                  color: isLight ? '#0369A1' : '#67E8F9',
                }}
              >
                PB3D AI HQ · TRỤ SỞ 4 TẦNG
              </button>
            </Html>
          )}
        </group>

        {/* 3. KHUNG THÉP ANODIZED & LAM CHẮN NẮNG KIẾN TRÚC BÊN NGOÀI */}
        {EXTERIOR_COLUMNS.map(([cx, cz], idx) => (
          <mesh key={idx} position={[cx, 1.92, cz]} castShadow>
            <boxGeometry args={[0.28, 3.84, 0.28]} />
            <meshStandardMaterial
              color={brushedSteel}
              metalness={0.84}
              roughness={0.2}
              envMapIntensity={1.65}
            />
          </mesh>
        ))}

        {SIDE_LOUVER_Z.map((lz) => (
          <React.Fragment key={lz}>
            <mesh position={[-12.36, 1.9, lz]} rotation={[0, 0.35, 0]} castShadow>
              <boxGeometry args={[0.08, 3.7, 0.28]} />
              <meshStandardMaterial
                color={brushedSteel}
                metalness={0.78}
                roughness={0.22}
                envMapIntensity={1.5}
              />
            </mesh>
            <mesh position={[12.36, 1.9, lz]} rotation={[0, -0.35, 0]} castShadow>
              <boxGeometry args={[0.08, 3.7, 0.28]} />
              <meshStandardMaterial
                color={brushedSteel}
                metalness={0.78}
                roughness={0.22}
                envMapIntensity={1.5}
              />
            </mesh>
          </React.Fragment>
        ))}

        {/* Khung dầm viền mái tầng trệt (y = 3.88) */}
        {[
          { pos: [-12.48, 3.88, 0] as [number, number, number], args: [0.32, 0.22, 21.0] as [number, number, number] },
          { pos: [12.48, 3.88, 0] as [number, number, number], args: [0.32, 0.22, 21.0] as [number, number, number] },
          { pos: [0, 3.88, -10.35] as [number, number, number], args: [25.28, 0.22, 0.32] as [number, number, number] },
          { pos: [0, 3.88, 10.35] as [number, number, number], args: [25.28, 0.22, 0.32] as [number, number, number] },
        ].map((beam, idx) => (
          <mesh key={idx} position={beam.pos} castShadow>
            <boxGeometry args={beam.args} />
            <meshStandardMaterial
              color={darkMetalColor}
              metalness={0.82}
              roughness={0.2}
              envMapIntensity={1.55}
            />
          </mesh>
        ))}

        {/* 4. HỆ THỐNG KIẾN TRÚC 4 TẦNG CHUYÊN BIỆT (ANDROID · WINDOWS · WEBSITE · XUẤT BẢN) */}
        <BuildingFloors3D
          visibleMaxFloor={resolvedMaxFloor}
          activeFloorHighlight={activeFloorHighlight}
          show3DLabels={show3DLabels}
          colorMode={colorMode}
          texPack={texPack}
          onSelectFloor={onSelectFloor}
          onClickRoof={onClickFacade}
        />
      </group>
    );
  },
);

ModernBuilding3D.displayName = 'ModernBuilding3D';
