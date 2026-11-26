import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BuildingViewMode, UiColorMode } from '../types/agent';
import { createArchitecturalTexturePack } from './architecturalTextures';

interface ModernBuilding3DProps {
  viewMode: BuildingViewMode;
  show3DLabels?: boolean;
  colorMode?: UiColorMode;
  onClickFacade?: () => void;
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
      {/* Bồn cây đá kiến trúc */}
      <mesh position={[0, 0.12, 0]} receiveShadow castShadow>
        <boxGeometry args={[1.15, 0.24, 1.15]} />
        <meshStandardMaterial
          color={isLight ? '#CBD5E1' : '#1E293B'}
          roughness={0.75}
        />
      </mesh>
      <mesh position={[0, 0.245, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.92, 0.92]} />
        <meshStandardMaterial color="#3B2A1E" roughness={0.95} />
      </mesh>
      {/* Thân cây gỗ tự nhiên */}
      <mesh position={[0, 0.92, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.2, 1.55, 8]} />
        <meshStandardMaterial color="#594230" roughness={0.9} />
      </mesh>
      {/* 3 Tán lá nhiều lớp tự nhiên */}
      <mesh position={[0, 2.15, 0]} castShadow>
        <dodecahedronGeometry args={[0.88, 1]} />
        <meshStandardMaterial
          color={isLight ? '#2E6F40' : '#133C29'}
          roughness={0.82}
        />
      </mesh>
      <mesh position={[0.42, 2.52, 0.2]} castShadow>
        <dodecahedronGeometry args={[0.62, 1]} />
        <meshStandardMaterial
          color={isLight ? '#3D8B4F' : '#184D33'}
          roughness={0.8}
        />
      </mesh>
      <mesh position={[-0.36, 2.38, -0.24]} castShadow>
        <dodecahedronGeometry args={[0.56, 1]} />
        <meshStandardMaterial
          color={isLight ? '#57A663' : '#1F6041'}
          roughness={0.78}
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
      {/* Thân xe sơn kim loại phủ bóng clearcoat */}
      <mesh position={[0, 0.26, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.34, 2.55]} />
        <meshPhysicalMaterial
          color={color}
          metalness={0.75}
          roughness={0.18}
          clearcoat={1}
          clearcoatRoughness={0.08}
          envMapIntensity={1.8}
        />
      </mesh>
      {/* Khoang kính tối màu */}
      <mesh position={[0, 0.52, -0.1]} castShadow>
        <boxGeometry args={[0.96, 0.26, 1.38]} />
        <meshPhysicalMaterial
          color="#0F172A"
          metalness={0.35}
          roughness={0.08}
          clearcoat={1}
          envMapIntensity={2.0}
        />
      </mesh>
      {/* Đèn pha & Đèn hậu */}
      <mesh position={[-0.38, 0.28, 1.28]}>
        <boxGeometry args={[0.22, 0.07, 0.03]} />
        <meshBasicMaterial color="#FEF3C7" />
      </mesh>
      <mesh position={[0.38, 0.28, 1.28]}>
        <boxGeometry args={[0.22, 0.07, 0.03]} />
        <meshBasicMaterial color="#FEF3C7" />
      </mesh>
      <mesh position={[-0.38, 0.28, -1.28]}>
        <boxGeometry args={[0.24, 0.06, 0.03]} />
        <meshBasicMaterial color="#EF4444" />
      </mesh>
      <mesh position={[0.38, 0.28, -1.28]}>
        <boxGeometry args={[0.24, 0.06, 0.03]} />
        <meshBasicMaterial color="#EF4444" />
      </mesh>
      {/* 4 Bánh xe */}
      {[
        [-0.56, 0.14, 0.78],
        [0.56, 0.14, 0.78],
        [-0.56, 0.14, -0.78],
        [0.56, 0.14, -0.78],
      ].map(([wx, wy, wz], idx) => (
        <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.1, 12]} />
          <meshStandardMaterial color="#0F172A" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

export const ModernBuilding3D: React.FC<ModernBuilding3DProps> = React.memo(
  ({ viewMode, show3DLabels = true, colorMode = 'dark', onClickFacade }) => {
    const isLight = colorMode === 'light';
    const isBuildingMode = viewMode === 'building';

    const texPack = useMemo(
      () => createArchitecturalTexturePack(isLight),
      [isLight],
    );

    useEffect(() => {
      return () => {
        texPack.dispose();
      };
    }, [texPack]);

    const roofShellRef = useRef<THREE.Group>(null);
    const roofGlassMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
    const frontLeftMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
    const frontRightMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
    const elevatorCarRef = useRef<THREE.Group>(null);
    const openAlphaRef = useRef(isBuildingMode ? 0 : 1);
    const [hoveredFacade, setHoveredFacade] = useState(false);

    useEffect(() => {
      return () => {
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'auto';
        }
      };
    }, []);

    useFrame(({ clock }, rawDelta) => {
      const delta = Math.min(0.05, rawDelta);
      const t = clock.getElapsedTime();

      // Mặt nước gợn sóng nhẹ liên tục
      texPack.waterBump.offset.x = (t * 0.03) % 1;
      texPack.waterBump.offset.y = (t * 0.018) % 1;

      // Thang máy lồng kính di chuyển lên xuống ở khối tháp phía Bắc
      if (elevatorCarRef.current) {
        elevatorCarRef.current.position.y = 4.9 + Math.sin(t * 0.55) * 3.5;
      }

      // Chuyển động nâng & làm mờ mái kính khi chuyển Building <-> Cutaway
      const target = isBuildingMode ? 0 : 1;
      const alpha = openAlphaRef.current;
      const next = alpha + (target - alpha) * Math.min(1, delta * 5.5);
      openAlphaRef.current = Math.abs(target - next) < 0.004 ? target : next;

      if (roofShellRef.current) {
        roofShellRef.current.position.y = openAlphaRef.current * 4.6;
        roofShellRef.current.visible = openAlphaRef.current < 0.96;
      }

      const opacityScale = Math.max(0, 1 - openAlphaRef.current);
      if (roofGlassMatRef.current) {
        roofGlassMatRef.current.opacity =
          (hoveredFacade ? 0.42 : 0.28) * opacityScale;
      }
      const curtainOp = (hoveredFacade ? 0.34 : 0.22) * opacityScale;
      if (frontLeftMatRef.current) {
        frontLeftMatRef.current.opacity = curtainOp;
      }
      if (frontRightMatRef.current) {
        frontRightMatRef.current.opacity = curtainOp;
      }
    });

    const steelColor = isLight ? '#CBD5E1' : '#1E293B';
    const brushedSteel = isLight ? '#E2E8F0' : '#475569';
    const darkMetalColor = isLight ? '#64748B' : '#0F172A';
    const accentGlow = isLight ? '#0284C7' : '#22D3EE';
    const facadeEmissiveStrength = isLight ? 0.22 : 1.05;
    const cityEmissiveStrength = isLight ? 0.18 : 0.85;

    const handleFacadeClick = (e: ThreeEvent<MouseEvent>) => {
      if (!isBuildingMode) return;
      e.stopPropagation();
      onClickFacade?.();
    };

    const handleFacadeOver = (e: ThreeEvent<PointerEvent>) => {
      if (!isBuildingMode) return;
      e.stopPropagation();
      setHoveredFacade(true);
      document.body.style.cursor = 'pointer';
    };

    const handleFacadeOut = (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setHoveredFacade(false);
      document.body.style.cursor = 'auto';
    };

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

        {/* 2 Hồ cảnh quan nước gợn sóng phản chiếu trước sảnh chính */}
        {[-7.4, 7.4].map((px) => (
          <group key={px} position={[px, -0.2, 13.8]}>
            <mesh receiveShadow>
              <boxGeometry args={[5.6, 0.12, 3.2]} />
              <meshStandardMaterial
                map={texPack.concreteMap}
                bumpMap={texPack.concreteBump}
                bumpScale={0.02}
                roughness={0.55}
              />
            </mesh>
            <mesh position={[0, 0.068, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[5.0, 2.6]} />
              <meshPhysicalMaterial
                color={isLight ? '#0EA5E9' : '#0369A1'}
                bumpMap={texPack.waterBump}
                bumpScale={0.06}
                transparent
                opacity={0.78}
                roughness={0.05}
                metalness={0.35}
                clearcoat={1}
                clearcoatRoughness={0.05}
                envMapIntensity={2.0}
              />
            </mesh>
          </group>
        ))}

        {/* Cột đèn lối đi */}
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

        {/* 6 Xe điện sang trọng đậu tại làn đón khách & đại lộ */}
        {PARKED_CARS.map((car, idx) => (
          <ArchitecturalCar
            key={`car-${idx}`}
            pos={car.pos}
            rotY={car.rotY}
            color={car.color}
          />
        ))}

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
            metalness={0.12}
            roughness={0.55}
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
            <meshBasicMaterial color={accentGlow} transparent opacity={0.62} />
          </mesh>
        ))}

        {/* Bậc tam cấp sảnh đón & Tay vịn thép không gỉ */}
        <mesh position={[0, -0.05, 11.35]} receiveShadow>
          <boxGeometry args={[7.4, 0.1, 0.95]} />
          <meshStandardMaterial
            map={texPack.concreteMap}
            bumpMap={texPack.concreteBump}
            bumpScale={0.02}
            roughness={0.48}
          />
        </mesh>
        <mesh position={[0, -0.14, 12.1]} receiveShadow>
          <boxGeometry args={[8.2, 0.1, 0.95]} />
          <meshStandardMaterial
            map={texPack.concreteMap}
            bumpMap={texPack.concreteBump}
            bumpScale={0.02}
            roughness={0.52}
          />
        </mesh>
        {[-3.45, 3.45].map((hx) => (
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

        {/* Cổng sảnh & Mái sảnh kính nhô ra phía Nam */}
        <group position={[0, 0, 11.45]}>
          <mesh position={[-3.35, 1.65, -0.45]} castShadow>
            <boxGeometry args={[0.26, 3.3, 0.36]} />
            <meshStandardMaterial
              color={brushedSteel}
              metalness={0.82}
              roughness={0.2}
              envMapIntensity={1.6}
            />
          </mesh>
          <mesh position={[3.35, 1.65, -0.45]} castShadow>
            <boxGeometry args={[0.26, 3.3, 0.36]} />
            <meshStandardMaterial
              color={brushedSteel}
              metalness={0.82}
              roughness={0.2}
              envMapIntensity={1.6}
            />
          </mesh>
          {/* Mái sảnh */}
          <mesh position={[0, 3.22, 0.35]} castShadow>
            <boxGeometry args={[8.4, 0.14, 2.7]} />
            <meshStandardMaterial
              color={darkMetalColor}
              metalness={0.78}
              roughness={0.22}
              envMapIntensity={1.5}
            />
          </mesh>
          <mesh position={[0, 3.22, 1.72]}>
            <boxGeometry args={[8.42, 0.05, 0.04]} />
            <meshBasicMaterial color={accentGlow} />
          </mesh>
          {/* Đèn trần downlight sảnh màu ấm */}
          {[-2.4, -0.8, 0.8, 2.4].map((dlx) => (
            <mesh key={dlx} position={[dlx, 3.14, 0.35]}>
              <cylinderGeometry args={[0.2, 0.2, 0.03, 14]} />
              <meshBasicMaterial color="#FEF3C7" />
            </mesh>
          ))}

          {show3DLabels && (
            <Html
              position={[0, 3.65, 1.65]}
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
                    ? 'Click để mở mái xem mặt bằng 8 phòng bên trong'
                    : 'Click để đóng vỏ kính xem toàn tòa nhà'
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
                AI TECH TOWER · TRỤ SỞ KỸ THUẬT PHẦN MỀM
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
              metalness={0.82}
              roughness={0.22}
              envMapIntensity={1.6}
            />
          </mesh>
        ))}

        {SIDE_LOUVER_Z.map((lz) => (
          <React.Fragment key={lz}>
            <mesh position={[-12.36, 1.9, lz]} rotation={[0, 0.35, 0]} castShadow>
              <boxGeometry args={[0.08, 3.7, 0.28]} />
              <meshStandardMaterial
                color={brushedSteel}
                metalness={0.75}
                roughness={0.25}
                envMapIntensity={1.45}
              />
            </mesh>
            <mesh position={[12.36, 1.9, lz]} rotation={[0, -0.35, 0]} castShadow>
              <boxGeometry args={[0.08, 3.7, 0.28]} />
              <meshStandardMaterial
                color={brushedSteel}
                metalness={0.75}
                roughness={0.25}
                envMapIntensity={1.45}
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
              metalness={0.8}
              roughness={0.22}
              envMapIntensity={1.5}
            />
          </mesh>
        ))}

        {/* 4. KHỐI THÁP KÍNH TRUNG TÂM PB3D AI HQ (z = -10.55 .. -15.35) */}
        <group position={[0, 0, -12.95]}>
          {/* Khối lõi mặt dựng kính PBR phản chiếu bầu trời + nội thất phát sáng */}
          <mesh position={[0, 5.5, 0]} castShadow receiveShadow>
            <boxGeometry args={[14.4, 11.0, 4.4]} />
            <meshStandardMaterial
              map={texPack.facadeMap}
              roughnessMap={texPack.facadeRoughness}
              emissiveMap={texPack.facadeEmissive}
              emissive="#FFFFFF"
              emissiveIntensity={facadeEmissiveStrength}
              metalness={0.26}
              roughness={0.14}
              envMapIntensity={1.85}
            />
          </mesh>

          {/* Tầng Penthouse kính giật cấp trên đỉnh tháp */}
          <mesh position={[0, 12.0, -0.1]} castShadow receiveShadow>
            <boxGeometry args={[10.8, 1.8, 3.3]} />
            <meshStandardMaterial
              map={texPack.facadeMap}
              roughnessMap={texPack.facadeRoughness}
              emissiveMap={texPack.facadeEmissive}
              emissive="#FFFFFF"
              emissiveIntensity={facadeEmissiveStrength * 0.9}
              metalness={0.3}
              roughness={0.14}
              envMapIntensity={1.85}
            />
          </mesh>
          <mesh position={[0, 12.96, -0.1]}>
            <boxGeometry args={[11.1, 0.14, 3.55]} />
            <meshStandardMaterial color={brushedSteel} metalness={0.78} roughness={0.24} />
          </mesh>

          {/* Các dầm sàn nhô kiến trúc giữa các tầng tháp */}
          {[3.6, 6.2, 8.8, 11.1].map((fy, idx) => (
            <group key={fy} position={[0, fy, 0]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[14.8, 0.22, 4.75]} />
                <meshStandardMaterial
                  map={texPack.concreteMap}
                  bumpMap={texPack.concreteBump}
                  bumpScale={0.02}
                  metalness={0.25}
                  roughness={0.38}
                />
              </mesh>
              <mesh position={[0, 0.13, 2.39]}>
                <boxGeometry args={[14.7, 0.04, 0.04]} />
                <meshBasicMaterial
                  color={idx === 1 ? '#A78BFA' : accentGlow}
                  transparent
                  opacity={0.7}
                />
              </mesh>
            </group>
          ))}

          {/* Hệ cột mặt đứng nhôm kính */}
          {[-7.25, -4.4, -1.6, 1.6, 4.4, 7.25].map((tx) => (
            <mesh key={tx} position={[tx, 5.55, 2.34]} castShadow>
              <boxGeometry args={[0.2, 11.1, 0.22]} />
              <meshStandardMaterial
                color={brushedSteel}
                metalness={0.82}
                roughness={0.22}
                envMapIntensity={1.6}
              />
            </mesh>
          ))}

          {/* Giếng thang máy kính toàn cảnh + Cabin phát sáng di chuyển */}
          <group position={[0, 0, 2.45]}>
            <mesh position={[0, 5.5, 0]}>
              <boxGeometry args={[2.1, 11.0, 0.95]} />
              <meshPhysicalMaterial
                color="#BAE6FD"
                transparent
                opacity={0.22}
                roughness={0.06}
                clearcoat={1}
                envMapIntensity={2.0}
              />
            </mesh>
            {[-0.95, 0.95].map((rx) => (
              <mesh key={rx} position={[rx, 5.5, 0.45]}>
                <boxGeometry args={[0.06, 11.0, 0.06]} />
                <meshBasicMaterial color={accentGlow} transparent opacity={0.65} />
              </mesh>
            ))}
            <group ref={elevatorCarRef} position={[0, 4.9, 0]}>
              <mesh>
                <boxGeometry args={[1.55, 1.65, 0.72]} />
                <meshStandardMaterial
                  color="#1E293B"
                  emissive="#F59E0B"
                  emissiveIntensity={0.45}
                  metalness={0.7}
                />
              </mesh>
              <mesh position={[0, 0, 0.38]}>
                <boxGeometry args={[1.3, 1.3, 0.03]} />
                <meshBasicMaterial color="#FEF3C7" transparent opacity={0.88} />
              </mesh>
            </group>
          </group>

          {/* Thiết bị HVAC & Lan can kính sân thượng tầng mái (y = 11.22) */}
          <mesh position={[-4.6, 11.55, 0.2]}>
            <boxGeometry args={[1.9, 0.65, 1.3]} />
            <meshStandardMaterial color={steelColor} metalness={0.55} roughness={0.45} />
          </mesh>
          <mesh position={[4.6, 11.55, 0.2]}>
            <boxGeometry args={[1.6, 0.55, 1.2]} />
            <meshStandardMaterial color={steelColor} metalness={0.55} roughness={0.45} />
          </mesh>

          {/* Bãi đáp Drone / Helipad 'H' trên mái Penthouse (y = 13.04) */}
          <group position={[0, 13.04, -0.1]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[1.25, 1.46, 36]} />
              <meshBasicMaterial color={accentGlow} transparent opacity={0.88} side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.44, 0.005, 0]}>
              <planeGeometry args={[0.22, 1.2]} />
              <meshBasicMaterial color={accentGlow} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.44, 0.005, 0]}>
              <planeGeometry args={[0.22, 1.2]} />
              <meshBasicMaterial color={accentGlow} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
              <planeGeometry args={[0.88, 0.22]} />
              <meshBasicMaterial color={accentGlow} />
            </mesh>
          </group>

          {/* Cột thu phát tín hiệu đỉnh tháp */}
          <mesh position={[4.6, 14.35, -0.1]}>
            <cylinderGeometry args={[0.04, 0.09, 2.8, 8]} />
            <meshStandardMaterial color={brushedSteel} metalness={0.88} />
          </mesh>
          <mesh position={[4.6, 15.8, -0.1]}>
            <sphereGeometry args={[0.12, 12, 12]} />
            <meshBasicMaterial color="#EF4444" />
          </mesh>

          {show3DLabels && (
            <Html
              position={[0, 13.65, 2.0]}
              center
              distanceFactor={24}
              zIndexRange={[5, 0]}
              style={{ pointerEvents: 'none', userSelect: 'none' }}
            >
              <div
                className="px-3 py-0.5 rounded-lg text-[11px] font-extrabold tracking-widest uppercase whitespace-nowrap shadow-lg"
                style={{
                  background: isLight
                    ? 'rgba(15, 23, 42, 0.85)'
                    : 'rgba(14, 165, 233, 0.25)',
                  border: `1px solid ${accentGlow}`,
                  color: '#E0F2FE',
                }}
              >
                PB3D AI HQ
              </div>
            </Html>
          )}
        </group>

        {/* 5. MÁI KÍNH LOW-IRON PHẢN CHIẾU BẦU TRỜI & VÁCH MẶT TIỀN */}
        <group
          ref={roofShellRef}
          onClick={handleFacadeClick}
          onPointerOver={handleFacadeOver}
          onPointerOut={handleFacadeOut}
        >
          {[-8, -4, 0, 4, 8].map((rx) => (
            <mesh key={`rx-${rx}`} position={[rx, 3.96, 0]}>
              <boxGeometry args={[0.14, 0.14, 20.6]} />
              <meshStandardMaterial
                color={brushedSteel}
                metalness={0.82}
                roughness={0.22}
                envMapIntensity={1.6}
              />
            </mesh>
          ))}
          {[-6.5, -2.2, 2.2, 6.5].map((rz) => (
            <mesh key={`rz-${rz}`} position={[0, 3.96, rz]}>
              <boxGeometry args={[24.8, 0.14, 0.14]} />
              <meshStandardMaterial
                color={brushedSteel}
                metalness={0.82}
                roughness={0.22}
                envMapIntensity={1.6}
              />
            </mesh>
          ))}

          {/* Mái kính phản chiếu IBL sắc nét */}
          <mesh position={[0, 4.02, 0]}>
            <boxGeometry args={[24.7, 0.08, 20.5]} />
            <meshPhysicalMaterial
              ref={roofGlassMatRef}
              color={hoveredFacade ? '#67E8F9' : isLight ? '#BAE6FD' : '#38BDF8'}
              transparent
              opacity={0.28}
              roughness={0.05}
              metalness={0.2}
              clearcoat={1}
              clearcoatRoughness={0.05}
              envMapIntensity={2.0}
              depthWrite={false}
            />
          </mesh>

          {/* Mặt kính bao phía Nam tầng trệt */}
          {[-8.1, 8.1].map((fx) => (
            <mesh key={`fg-${fx}`} position={[fx, 2.25, 10.22]}>
              <boxGeometry args={[8.5, 3.05, 0.08]} />
              <meshPhysicalMaterial
                ref={fx < 0 ? frontLeftMatRef : frontRightMatRef}
                color={hoveredFacade ? '#67E8F9' : '#7DD3FC'}
                transparent
                opacity={0.22}
                roughness={0.06}
                clearcoat={1}
                clearcoatRoughness={0.05}
                envMapIntensity={1.8}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      </group>
    );
  },
);

ModernBuilding3D.displayName = 'ModernBuilding3D';
