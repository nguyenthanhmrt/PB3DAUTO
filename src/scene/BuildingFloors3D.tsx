import React, { useEffect, useMemo, useRef } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { UiColorMode } from '../types/agent';
import { ArchitecturalTexturePack } from './architecturalTextures';

export type FloorPresetId = 'floor1' | 'floor2' | 'floor3' | 'floor4';
export type BuildingFloorLevel = 1 | 2 | 3 | 4;

export interface BuildingFloorSpec {
  level: BuildingFloorLevel;
  presetId: FloorPresetId;
  shortTag: string;
  titleVi: string;
  subtitleVi: string;
  accentColor: string;
  baseY: number;
  width: number;
  depth: number;
}

export const BUILDING_FLOORS_META: BuildingFloorSpec[] = [
  {
    level: 1,
    presetId: 'floor1',
    shortTag: 'TẦNG 1',
    titleVi: 'DỰ ÁN ANDROID',
    subtitleVi: 'APK · Mobile Studio · 9 AI Agents',
    accentColor: '#10B981',
    baseY: 0,
    width: 24.4,
    depth: 20.2,
  },
  {
    level: 2,
    presetId: 'floor2',
    shortTag: 'TẦNG 2',
    titleVi: 'SOFTWARE WINDOWS',
    subtitleVi: '.EXE · Electron · Native Desktop',
    accentColor: '#38BDF8',
    baseY: 4.2,
    width: 24.0,
    depth: 19.8,
  },
  {
    level: 3,
    presetId: 'floor3',
    shortTag: 'TẦNG 3',
    titleVi: 'WEBSITE',
    subtitleVi: 'React · Vite · Web App · UI/UX',
    accentColor: '#A855F7',
    baseY: 8.4,
    width: 22.6,
    depth: 18.6,
  },
  {
    level: 4,
    presetId: 'floor4',
    shortTag: 'TẦNG 4',
    titleVi: 'XUẤT BẢN',
    subtitleVi: 'Release · Store · CI/CD · GitHub',
    accentColor: '#F59E0B',
    baseY: 12.6,
    width: 20.8,
    depth: 16.8,
  },
];

interface BuildingFloors3DProps {
  visibleMaxFloor: 1 | 2 | 3 | 4 | 5;
  activeFloorHighlight?: BuildingFloorLevel | null;
  show3DLabels?: boolean;
  colorMode?: UiColorMode;
  texPack: ArchitecturalTexturePack;
  onSelectFloor?: (preset: FloorPresetId) => void;
  onClickRoof?: () => void;
}

function createFloorDashboardTexture(
  kind: 'windows' | 'website' | 'publish',
  accentColor: string,
): THREE.Texture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([15, 23, 42, 255]), 1, 1);
    tex.needsUpdate = true;
    return tex;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#071120';
    ctx.fillRect(0, 0, 512, 256);

    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
    grad.addColorStop(1, 'rgba(9, 17, 32, 0.98)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 248);

    ctx.fillStyle = accentColor;
    ctx.font = 'bold 20px monospace';

    if (kind === 'windows') {
      ctx.fillText('TANG 2 · SOFTWARE WINDOWS BUILD LAB', 24, 38);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '13px monospace';
      ctx.fillText('EXE · NSIS INSTALLER · ELECTRON · DESKTOP NATIVE', 24, 62);
      const cards = ['CORE.EXE OK', 'INSTALLER 64MB', 'WIN32 UI 60FPS', 'BUILD TEST 100%'];
      cards.forEach((label, idx) => {
        const cx = 24 + idx * 118;
        ctx.fillStyle = '#0F223A';
        ctx.fillRect(cx, 84, 108, 132);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx, 84, 108, 132);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(cx + 12, 102, 84, 54);
        ctx.fillStyle = '#E0F2FE';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(label, cx + 10, 185);
      });
    } else if (kind === 'website') {
      ctx.fillText('TANG 3 · WEBSITE & WEB APP STUDIO', 24, 38);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '13px monospace';
      ctx.fillText('REACT · VITE · THREE.JS · RESPONSIVE LAYOUTS', 24, 62);
      ctx.fillStyle = '#141B36';
      ctx.fillRect(24, 84, 300, 146);
      ctx.strokeStyle = '#A855F7';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 84, 300, 146);
      ctx.fillStyle = '#A855F7';
      ctx.fillRect(40, 100, 268, 34);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(40, 146, 126, 68);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(180, 146, 128, 68);
      // Mobile responsive viewport panel
      ctx.fillStyle = '#171C3A';
      ctx.fillRect(348, 84, 136, 146);
      ctx.strokeRect(348, 84, 136, 146);
      ctx.fillStyle = '#C084FC';
      ctx.fillRect(366, 104, 100, 104);
    } else {
      ctx.fillText('TANG 4 · TRUNG TAM XUAT BAN & PHAT HANH', 24, 38);
      ctx.fillStyle = '#FDE68A';
      ctx.font = '13px monospace';
      ctx.fillText('APK PLAY STORE · WIN .EXE RELEASE · WEB CDN · GITHUB', 24, 62);
      const channels = [
        { name: 'ANDROID .APK', color: '#10B981' },
        { name: 'WINDOWS .EXE', color: '#38BDF8' },
        { name: 'WEBSITE DIST', color: '#A855F7' },
        { name: 'GITHUB TAG v4', color: '#F59E0B' },
      ];
      channels.forEach((ch, idx) => {
        const y = 84 + idx * 38;
        ctx.fillStyle = '#172033';
        ctx.fillRect(24, y, 464, 30);
        ctx.fillStyle = ch.color;
        ctx.fillRect(24, y, 8, 30);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(ch.name, 46, y + 20);
        ctx.fillStyle = ch.color;
        ctx.fillText('PUBLISHED · VERIFIED', 292, y + 20);
      });
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Open atrium perimeter slab leaving the center lightwell open so the Quantum Core beam
 * illuminates all 4 floors vertically.
 */
function AtriumFloorSlab({
  width,
  depth,
  voidHalfX,
  voidHalfZ,
  accentColor,
  isLight,
  texPack,
}: {
  width: number;
  depth: number;
  voidHalfX: number;
  voidHalfZ: number;
  accentColor: string;
  isLight: boolean;
  texPack: ArchitecturalTexturePack;
}) {
  const northSouthBandDepth = Math.max(1.2, (depth - voidHalfZ * 2) / 2);
  const eastWestBandWidth = Math.max(1.2, (width - voidHalfX * 2) / 2);
  const zNorthCenter = -(voidHalfZ + northSouthBandDepth / 2);
  const zSouthCenter = voidHalfZ + northSouthBandDepth / 2;
  const xWestCenter = -(voidHalfX + eastWestBandWidth / 2);
  const xEastCenter = voidHalfX + eastWestBandWidth / 2;
  const balustradeColor = isLight ? '#E0F2FE' : '#38BDF8';

  return (
    <group>
      {/* 4 Perimeter Structural Deck Segments around Open Atrium */}
      <mesh position={[0, 0, zNorthCenter]} receiveShadow castShadow>
        <boxGeometry args={[width, 0.2, northSouthBandDepth]} />
        <meshStandardMaterial
          map={texPack.concreteMap}
          bumpMap={texPack.concreteBump}
          bumpScale={0.02}
          metalness={0.2}
          roughness={0.42}
        />
      </mesh>
      <mesh position={[0, 0, zSouthCenter]} receiveShadow castShadow>
        <boxGeometry args={[width, 0.2, northSouthBandDepth]} />
        <meshStandardMaterial
          map={texPack.concreteMap}
          bumpMap={texPack.concreteBump}
          bumpScale={0.02}
          metalness={0.2}
          roughness={0.42}
        />
      </mesh>
      <mesh position={[xWestCenter, 0, 0]} receiveShadow castShadow>
        <boxGeometry args={[eastWestBandWidth, 0.2, voidHalfZ * 2]} />
        <meshStandardMaterial
          map={texPack.concreteMap}
          bumpMap={texPack.concreteBump}
          bumpScale={0.02}
          metalness={0.2}
          roughness={0.42}
        />
      </mesh>
      <mesh position={[xEastCenter, 0, 0]} receiveShadow castShadow>
        <boxGeometry args={[eastWestBandWidth, 0.2, voidHalfZ * 2]} />
        <meshStandardMaterial
          map={texPack.concreteMap}
          bumpMap={texPack.concreteBump}
          bumpScale={0.02}
          metalness={0.2}
          roughness={0.42}
        />
      </mesh>

      {/* Perimeter Glass Balustrades & Glowing Handrail around Central Atrium Lightwell */}
      {[
        { pos: [0, 0.56, -voidHalfZ] as [number, number, number], size: [voidHalfX * 2, 0.86, 0.05] as [number, number, number] },
        { pos: [0, 0.56, voidHalfZ] as [number, number, number], size: [voidHalfX * 2, 0.86, 0.05] as [number, number, number] },
        { pos: [-voidHalfX, 0.56, 0] as [number, number, number], size: [0.05, 0.86, voidHalfZ * 2] as [number, number, number] },
        { pos: [voidHalfX, 0.56, 0] as [number, number, number], size: [0.05, 0.86, voidHalfZ * 2] as [number, number, number] },
      ].map((rail, idx) => (
        <group key={`atrium-rail-${idx}`}>
          <mesh position={rail.pos}>
            <boxGeometry args={rail.size} />
            <meshPhysicalMaterial
              color={balustradeColor}
              transparent
              opacity={0.22}
              roughness={0.06}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[rail.pos[0], 1.0, rail.pos[2]]}>
            <boxGeometry args={[rail.size[0] + 0.02, 0.035, rail.size[2] + 0.02]} />
            <meshBasicMaterial color={accentColor} transparent opacity={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Exterior Glass Curtain Shell + Structural Columns + Diagrid Bracing + Glowing Cornice for Floors 2..4.
 */
function FloorGlassShell({
  width,
  depth,
  height = 4.0,
  accentColor,
  isLight,
  isHighlighted,
  brushedSteel,
}: {
  width: number;
  depth: number;
  height?: number;
  accentColor: string;
  isLight: boolean;
  isHighlighted: boolean;
  brushedSteel: string;
}) {
  const halfW = width / 2;
  const halfD = depth / 2;

  return (
    <group>
      {/* Low-iron architectural curtain glass walls around perimeter */}
      {[
        { pos: [0, height / 2, halfD] as [number, number, number], args: [width - 0.2, height - 0.35, 0.06] as [number, number, number] },
        { pos: [0, height / 2, -halfD] as [number, number, number], args: [width - 0.2, height - 0.35, 0.06] as [number, number, number] },
        { pos: [-halfW, height / 2, 0] as [number, number, number], args: [0.06, height - 0.35, depth - 0.2] as [number, number, number] },
        { pos: [halfW, height / 2, 0] as [number, number, number], args: [0.06, height - 0.35, depth - 0.2] as [number, number, number] },
      ].map((pane, idx) => (
        <mesh key={`glass-${idx}`} position={pane.pos}>
          <boxGeometry args={pane.args} />
          <meshPhysicalMaterial
            color={isLight ? '#BAE6FD' : '#38BDF8'}
            transparent
            opacity={isHighlighted ? 0.28 : isLight ? 0.2 : 0.16}
            roughness={0.05}
            metalness={0.22}
            clearcoat={1}
            clearcoatRoughness={0.05}
            envMapIntensity={1.95}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* Corner & intermediate titanium curtain-wall structural mullions */}
      {[
        [-halfW, -halfD],
        [0, -halfD],
        [halfW, -halfD],
        [-halfW, halfD],
        [-halfW * 0.45, halfD],
        [halfW * 0.45, halfD],
        [halfW, halfD],
        [-halfW, 0],
        [halfW, 0],
      ].map(([cx, cz], idx) => (
        <mesh key={`col-${idx}`} position={[cx, height / 2, cz]} castShadow>
          <boxGeometry args={[0.24, height, 0.24]} />
          <meshStandardMaterial color={brushedSteel} metalness={0.84} roughness={0.2} envMapIntensity={1.65} />
        </mesh>
      ))}

      {/* Subtle diagonal diagrid accent ribs on South facade */}
      {[-halfW * 0.68, halfW * 0.68].map((dx, idx) => (
        <mesh
          key={`diag-${idx}`}
          position={[dx, height / 2, halfD + 0.05]}
          rotation={[0, 0, dx > 0 ? 0.28 : -0.28]}
          castShadow
        >
          <boxGeometry args={[0.1, height * 1.04, 0.1]} />
          <meshStandardMaterial color={brushedSteel} metalness={0.88} roughness={0.18} />
        </mesh>
      ))}

      {/* Glowing architectural perimeter LED cornice strip */}
      {[
        { pos: [0, 0.04, halfD + 0.06] as [number, number, number], args: [width + 0.12, 0.07, 0.05] as [number, number, number] },
        { pos: [0, 0.04, -halfD - 0.06] as [number, number, number], args: [width + 0.12, 0.07, 0.05] as [number, number, number] },
        { pos: [-halfW - 0.06, 0.04, 0] as [number, number, number], args: [0.05, 0.07, depth + 0.12] as [number, number, number] },
        { pos: [halfW + 0.06, 0.04, 0] as [number, number, number], args: [0.05, 0.07, depth + 0.12] as [number, number, number] },
      ].map((strip, idx) => (
        <mesh key={`cornice-${idx}`} position={strip.pos}>
          <boxGeometry args={strip.args} />
          <meshBasicMaterial
            color={accentColor}
            transparent
            opacity={isHighlighted ? 0.98 : 0.78}
          />
        </mesh>
      ))}
    </group>
  );
}

function FloorBadgePill({
  floor,
  position,
  isHighlighted,
  isLight,
  onClick,
}: {
  floor: BuildingFloorSpec;
  position: [number, number, number];
  isHighlighted: boolean;
  isLight: boolean;
  onClick?: () => void;
}) {
  return (
    <Html
      position={position}
      center
      distanceFactor={24}
      zIndexRange={[5, 0]}
      style={{ pointerEvents: 'auto', userSelect: 'none' }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick?.();
        }}
        title={`Click để phóng camera tới ${floor.shortTag} · ${floor.titleVi}`}
        className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold tracking-wider uppercase whitespace-nowrap shadow-lg backdrop-blur-md transition cursor-pointer hover:scale-105 flex items-center gap-1.5"
        style={{
          background: isHighlighted
            ? isLight
              ? 'rgba(255, 255, 255, 0.96)'
              : 'rgba(15, 23, 42, 0.92)'
            : isLight
              ? 'rgba(255, 255, 255, 0.86)'
              : 'rgba(8, 15, 28, 0.78)',
          border: `1px solid ${floor.accentColor}`,
          color: isLight ? '#0F172A' : floor.accentColor,
          boxShadow: isHighlighted ? `0 0 12px ${floor.accentColor}66` : undefined,
        }}
      >
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: floor.accentColor }}
        />
        <span>
          {floor.shortTag} · {floor.titleVi}
        </span>
      </button>
    </Html>
  );
}

function StudioDeskCluster({
  position,
  rotationY = 0,
  accentColor,
  isLight,
}: {
  position: [number, number, number];
  rotationY?: number;
  accentColor: string;
  isLight: boolean;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.07, 1.15]} />
        <meshStandardMaterial color={isLight ? '#F8FAFC' : '#1E293B'} roughness={0.35} metalness={0.28} />
      </mesh>
      <mesh position={[0, 0.74, 0.58]}>
        <boxGeometry args={[3.2, 0.025, 0.015]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.85} />
      </mesh>
      {[-1.55, 1.55].map((lx) => (
        <mesh key={lx} position={[lx, 0.37, 0]} castShadow>
          <boxGeometry args={[0.08, 0.74, 0.96]} />
          <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.28} />
        </mesh>
      ))}
      {/* 2 Dual-monitor developer workstations per bench */}
      {[-0.85, 0.85].map((mx) => (
        <group key={mx} position={[mx, 0.98, -0.1]}>
          <mesh castShadow>
            <boxGeometry args={[1.05, 0.42, 0.04]} />
            <meshStandardMaterial color="#0F172A" metalness={0.5} />
          </mesh>
          <mesh position={[0, 0, 0.024]}>
            <planeGeometry args={[0.98, 0.36]} />
            <meshBasicMaterial color={accentColor} transparent opacity={0.78} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export const BuildingFloors3D: React.FC<BuildingFloors3DProps> = React.memo(
  ({
    visibleMaxFloor,
    activeFloorHighlight = null,
    show3DLabels = true,
    colorMode = 'dark',
    texPack,
    onSelectFloor,
    onClickRoof,
  }) => {
    const isLight = colorMode === 'light';
    const brushedSteel = isLight ? '#E2E8F0' : '#475569';
    const darkMetalColor = isLight ? '#64748B' : '#0F172A';

    const f2Ref = useRef<THREE.Group>(null);
    const f3Ref = useRef<THREE.Group>(null);
    const f4Ref = useRef<THREE.Group>(null);
    const roofRef = useRef<THREE.Group>(null);
    const elevatorCarRef = useRef<THREE.Group>(null);

    const alphaRef = useRef({
      f2: visibleMaxFloor >= 2 ? 0 : 1,
      f3: visibleMaxFloor >= 3 ? 0 : 1,
      f4: visibleMaxFloor >= 4 ? 0 : 1,
      roof: visibleMaxFloor >= 5 ? 0 : 1,
    });

    const dashTex = useMemo(() => {
      return {
        windows: createFloorDashboardTexture('windows', '#38BDF8'),
        website: createFloorDashboardTexture('website', '#A855F7'),
        publish: createFloorDashboardTexture('publish', '#F59E0B'),
      };
    }, []);

    useEffect(() => {
      return () => {
        dashTex.windows.dispose();
        dashTex.website.dispose();
        dashTex.publish.dispose();
      };
    }, [dashTex]);

    useFrame(({ clock }, rawDelta) => {
      const delta = Math.min(0.05, rawDelta);
      const t = clock.getElapsedTime();
      const stepAlpha = (key: 'f2' | 'f3' | 'f4' | 'roof', shouldShow: boolean) => {
        const target = shouldShow ? 0 : 1;
        const cur = alphaRef.current[key];
        const next = cur + (target - cur) * Math.min(1, delta * 5.8);
        alphaRef.current[key] = Math.abs(target - next) < 0.004 ? target : next;
        return alphaRef.current[key];
      };

      const a2 = stepAlpha('f2', visibleMaxFloor >= 2);
      const a3 = stepAlpha('f3', visibleMaxFloor >= 3);
      const a4 = stepAlpha('f4', visibleMaxFloor >= 4);
      const aRoof = stepAlpha('roof', visibleMaxFloor >= 5);

      if (f2Ref.current) {
        f2Ref.current.position.y = 4.2 + a2 * 8.5;
        f2Ref.current.visible = a2 < 0.96;
      }
      if (f3Ref.current) {
        f3Ref.current.position.y = 8.4 + a3 * 9.5;
        f3Ref.current.visible = a3 < 0.96;
      }
      if (f4Ref.current) {
        f4Ref.current.position.y = 12.6 + a4 * 10.5;
        f4Ref.current.visible = a4 < 0.96;
      }
      if (roofRef.current) {
        roofRef.current.position.y = 16.8 + aRoof * 9.0;
        roofRef.current.visible = aRoof < 0.96;
      }
      if (elevatorCarRef.current) {
        elevatorCarRef.current.position.y = 8.1 + Math.sin(t * 0.42) * 6.5;
      }
    });

    const handleRoofClick = (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onClickRoof?.();
    };

    const floor1Meta = BUILDING_FLOORS_META[0];
    const floor2Meta = BUILDING_FLOORS_META[1];
    const floor3Meta = BUILDING_FLOORS_META[2];
    const floor4Meta = BUILDING_FLOORS_META[3];

    return (
      <group>
        {/* Dải LED Emerald Tầng 1 + Nhãn Tầng 1 · Dự Án Android */}
        {[
          { pos: [-12.52, 3.82, 0] as [number, number, number], args: [0.06, 0.07, 21.0] as [number, number, number] },
          { pos: [12.52, 3.82, 0] as [number, number, number], args: [0.06, 0.07, 21.0] as [number, number, number] },
          { pos: [0, 3.82, 10.42] as [number, number, number], args: [25.1, 0.07, 0.06] as [number, number, number] },
          { pos: [0, 3.82, -10.42] as [number, number, number], args: [25.1, 0.07, 0.06] as [number, number, number] },
        ].map((strip, idx) => (
          <mesh key={`f1-band-${idx}`} position={strip.pos}>
            <boxGeometry args={strip.args} />
            <meshBasicMaterial
              color={floor1Meta.accentColor}
              transparent
              opacity={activeFloorHighlight === 1 ? 0.96 : 0.72}
            />
          </mesh>
        ))}
        {show3DLabels && (
          <FloorBadgePill
            floor={floor1Meta}
            position={[9.6, 3.55, 10.85]}
            isHighlighted={activeFloorHighlight === 1}
            isLight={isLight}
            onClick={() => onSelectFloor?.('floor1')}
          />
        )}

        {/* Giếng thang máy kính toàn cảnh chạy xuyên suốt 4 tầng ở mặt Bắc */}
        <group position={[0, 0, -10.72]}>
          <mesh position={[0, 8.4, 0]}>
            <boxGeometry args={[2.25, 16.8, 1.05]} />
            <meshPhysicalMaterial
              color="#BAE6FD"
              transparent
              opacity={0.22}
              roughness={0.05}
              clearcoat={1}
              envMapIntensity={2.0}
              depthWrite={false}
            />
          </mesh>
          {[-1.02, 1.02].map((rx) => (
            <mesh key={rx} position={[rx, 8.4, -0.46]}>
              <boxGeometry args={[0.06, 16.8, 0.06]} />
              <meshBasicMaterial color="#22D3EE" transparent opacity={0.75} />
            </mesh>
          ))}
          <group ref={elevatorCarRef} position={[0, 8.1, 0]}>
            <mesh>
              <boxGeometry args={[1.65, 1.8, 0.76]} />
              <meshStandardMaterial
                color="#1E293B"
                emissive="#F59E0B"
                emissiveIntensity={0.65}
                metalness={0.75}
              />
            </mesh>
            <mesh position={[0, 0, -0.39]}>
              <boxGeometry args={[1.38, 1.38, 0.03]} />
              <meshBasicMaterial color="#FEF3C7" transparent opacity={0.92} />
            </mesh>
          </group>
        </group>

        {/* TẦNG 2 (y = 4.2m): SOFTWARE WINDOWS (#38BDF8 Sky Blue) */}
        <group ref={f2Ref} position={[0, 4.2, 0]}>
          <AtriumFloorSlab
            width={floor2Meta.width}
            depth={floor2Meta.depth}
            voidHalfX={4.4}
            voidHalfZ={3.8}
            accentColor={floor2Meta.accentColor}
            isLight={isLight}
            texPack={texPack}
          />
          <FloorGlassShell
            width={floor2Meta.width}
            depth={floor2Meta.depth}
            accentColor={floor2Meta.accentColor}
            isLight={isLight}
            isHighlighted={activeFloorHighlight === 2}
            brushedSteel={brushedSteel}
          />
          {/* Bàn làm việc Windows Engineering 4 khu + Tháp Server Build */}
          <StudioDeskCluster position={[-7.6, 0.1, -6.4]} accentColor="#38BDF8" isLight={isLight} />
          <StudioDeskCluster position={[7.6, 0.1, -6.4]} accentColor="#38BDF8" isLight={isLight} />
          <StudioDeskCluster position={[-7.6, 0.1, 6.4]} accentColor="#38BDF8" isLight={isLight} />
          <StudioDeskCluster position={[7.6, 0.1, 6.4]} accentColor="#38BDF8" isLight={isLight} />
          {[-10.4, 10.4].map((rx) => (
            <group key={`win-srv-${rx}`} position={[rx, 0.1, 0]}>
              <mesh position={[0, 1.15, 0]} castShadow>
                <boxGeometry args={[0.9, 2.3, 2.8]} />
                <meshStandardMaterial color="#0F172A" metalness={0.75} roughness={0.25} />
              </mesh>
              {[0.5, 1.0, 1.5, 2.0].map((ly) => (
                <mesh key={ly} position={[rx < 0 ? 0.47 : -0.47, ly, 0]}>
                  <boxGeometry args={[0.02, 0.08, 2.2]} />
                  <meshBasicMaterial color="#38BDF8" />
                </mesh>
              ))}
            </group>
          ))}
          {/* Màn hình hiển thị Windows Software Studio tường Bắc */}
          <mesh position={[0, 2.1, -9.4]}>
            <planeGeometry args={[6.4, 2.6]} />
            <meshBasicMaterial map={dashTex.windows} />
          </mesh>
          {/* Đèn tuyến tính trần tầng 2 */}
          {[-6.5, 6.5].map((lz) => (
            <mesh key={`f2-l-${lz}`} position={[0, 3.85, lz]}>
              <boxGeometry args={[16.5, 0.05, 0.18]} />
              <meshBasicMaterial color="#BAE6FD" transparent opacity={0.62} />
            </mesh>
          ))}
          {show3DLabels && (
            <FloorBadgePill
              floor={floor2Meta}
              position={[-8.4, 3.4, 10.2]}
              isHighlighted={activeFloorHighlight === 2}
              isLight={isLight}
              onClick={() => onSelectFloor?.('floor2')}
            />
          )}
        </group>

        {/* TẦNG 3 (y = 8.4m): WEBSITE STUDIO (#A855F7 Violet) + Ban công vườn treo Đông/Tây */}
        <group ref={f3Ref} position={[0, 8.4, 0]}>
          <AtriumFloorSlab
            width={floor3Meta.width}
            depth={floor3Meta.depth}
            voidHalfX={4.0}
            voidHalfZ={3.5}
            accentColor={floor3Meta.accentColor}
            isLight={isLight}
            texPack={texPack}
          />
          <FloorGlassShell
            width={floor3Meta.width}
            depth={floor3Meta.depth}
            accentColor={floor3Meta.accentColor}
            isLight={isLight}
            isHighlighted={activeFloorHighlight === 3}
            brushedSteel={brushedSteel}
          />
          {/* Ban công vườn treo Sky-Garden nhô ra Đông/Tây tầng 3 */}
          {[-11.8, 11.8].map((bx) => (
            <group key={`f3-bal-${bx}`} position={[bx, 0, 0]}>
              <mesh receiveShadow>
                <boxGeometry args={[1.1, 0.16, 12.6]} />
                <meshStandardMaterial color={darkMetalColor} metalness={0.5} roughness={0.4} />
              </mesh>
              <mesh position={[bx < 0 ? -0.5 : 0.5, 0.45, 0]}>
                <boxGeometry args={[0.05, 0.72, 12.4]} />
                <meshPhysicalMaterial color="#C084FC" transparent opacity={0.28} roughness={0.05} />
              </mesh>
              {[-3.6, 3.6].map((tz) => (
                <mesh key={tz} position={[0, 0.48, tz]} castShadow>
                  <dodecahedronGeometry args={[0.42, 1]} />
                  <meshStandardMaterial color="#10B981" roughness={0.76} />
                </mesh>
              ))}
            </group>
          ))}
          <StudioDeskCluster position={[-6.8, 0.1, -5.8]} accentColor="#A855F7" isLight={isLight} />
          <StudioDeskCluster position={[6.8, 0.1, -5.8]} accentColor="#A855F7" isLight={isLight} />
          <StudioDeskCluster position={[-6.8, 0.1, 5.8]} accentColor="#22D3EE" isLight={isLight} />
          <StudioDeskCluster position={[6.8, 0.1, 5.8]} accentColor="#22D3EE" isLight={isLight} />
          {/* Màn hình thiết kế Website lớn tường Bắc */}
          <mesh position={[0, 2.05, -8.8]}>
            <planeGeometry args={[6.2, 2.5]} />
            <meshBasicMaterial map={dashTex.website} />
          </mesh>
          {/* Vòng đèn Neon Tím trần tầng 3 */}
          <mesh position={[0, 3.85, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[4.8, 0.045, 10, 48]} />
            <meshBasicMaterial color="#C084FC" transparent opacity={0.68} />
          </mesh>
          {show3DLabels && (
            <FloorBadgePill
              floor={floor3Meta}
              position={[8.2, 3.4, 9.6]}
              isHighlighted={activeFloorHighlight === 3}
              isLight={isLight}
              onClick={() => onSelectFloor?.('floor3')}
            />
          )}
        </group>

        {/* TẦNG 4 (y = 12.6m): XUẤT BẢN & PHÁT HÀNH (#F59E0B Amber Gold) */}
        <group ref={f4Ref} position={[0, 12.6, 0]}>
          <AtriumFloorSlab
            width={floor4Meta.width}
            depth={floor4Meta.depth}
            voidHalfX={3.6}
            voidHalfZ={3.2}
            accentColor={floor4Meta.accentColor}
            isLight={isLight}
            texPack={texPack}
          />
          <FloorGlassShell
            width={floor4Meta.width}
            depth={floor4Meta.depth}
            accentColor={floor4Meta.accentColor}
            isLight={isLight}
            isHighlighted={activeFloorHighlight === 4}
            brushedSteel={brushedSteel}
          />
          {/* Bàn điều phối Xuất Bản 360 độ + Tủ Store Vaults */}
          <StudioDeskCluster position={[-6.0, 0.1, -5.2]} accentColor="#F59E0B" isLight={isLight} />
          <StudioDeskCluster position={[6.0, 0.1, -5.2]} accentColor="#F59E0B" isLight={isLight} />
          <StudioDeskCluster position={[-6.0, 0.1, 5.2]} accentColor="#10B981" isLight={isLight} />
          <StudioDeskCluster position={[6.0, 0.1, 5.2]} accentColor="#10B981" isLight={isLight} />
          {[-8.8, 8.8].map((vx) => (
            <group key={`pub-vault-${vx}`} position={[vx, 0.1, 0]}>
              <mesh position={[0, 1.15, 0]} castShadow>
                <boxGeometry args={[0.95, 2.3, 3.2]} />
                <meshStandardMaterial color="#18120B" metalness={0.78} roughness={0.22} />
              </mesh>
              {[0.55, 1.15, 1.75].map((ly) => (
                <mesh key={ly} position={[vx < 0 ? 0.5 : -0.5, ly, 0]}>
                  <boxGeometry args={[0.025, 0.09, 2.5]} />
                  <meshBasicMaterial color="#F59E0B" />
                </mesh>
              ))}
            </group>
          ))}
          {/* Màn hình Trung Tâm Xuất Bản tường Bắc */}
          <mesh position={[0, 2.0, -8.0]}>
            <planeGeometry args={[6.0, 2.4]} />
            <meshBasicMaterial map={dashTex.publish} />
          </mesh>
          {/* Đèn vương miện hổ phách trần tầng 4 */}
          <mesh position={[0, 3.85, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[4.4, 0.05, 10, 48]} />
            <meshBasicMaterial color="#FBBF24" transparent opacity={0.75} />
          </mesh>
          {show3DLabels && (
            <FloorBadgePill
              floor={floor4Meta}
              position={[-7.6, 3.4, 8.7]}
              isHighlighted={activeFloorHighlight === 4}
              isLight={isLight}
              onClick={() => onSelectFloor?.('floor4')}
            />
          )}
        </group>

        {/* MÁI VÒM GIẾNG TRỜI + VÒNG HALO BIỂU TƯỢNG + HELIPAD H (y = 16.8m) */}
        <group ref={roofRef} position={[0, 16.8, 0]} onClick={handleRoofClick}>
          {/* Kết cấu viền mái Penthouse */}
          <mesh position={[0, 0.1, 0]} receiveShadow castShadow>
            <boxGeometry args={[21.2, 0.22, 17.2]} />
            <meshStandardMaterial color={darkMetalColor} metalness={0.82} roughness={0.2} />
          </mesh>
          {/* Vòm kính giếng trời Space-Frame */}
          <mesh position={[0, 0.48, 0]}>
            <boxGeometry args={[11.8, 0.14, 9.6]} />
            <meshStandardMaterial color={brushedSteel} metalness={0.86} roughness={0.18} wireframe />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <boxGeometry args={[19.8, 0.08, 15.8]} />
            <meshPhysicalMaterial
              color={isLight ? '#BAE6FD' : '#38BDF8'}
              transparent
              opacity={0.3}
              roughness={0.04}
              metalness={0.22}
              clearcoat={1}
              envMapIntensity={2.1}
              depthWrite={false}
            />
          </mesh>

          {/* Vòng Halo Điêu Khắc Nghiêng trên nóc 4 tầng */}
          <group position={[0, 1.85, 0]} rotation={[0.28, 0, -0.07]}>
            <mesh>
              <torusGeometry args={[4.45, 0.14, 14, 64]} />
              <meshStandardMaterial color={brushedSteel} metalness={0.88} roughness={0.16} envMapIntensity={1.95} />
            </mesh>
            <mesh>
              <torusGeometry args={[4.45, 0.055, 10, 64]} />
              <meshBasicMaterial color="#22D3EE" />
            </mesh>
          </group>

          {/* Bãi đáp Drone / Helipad 'H' */}
          <group position={[0, 0.34, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[1.65, 1.92, 36]} />
              <meshBasicMaterial color="#F59E0B" transparent opacity={0.92} side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.58, 0.005, 0]}>
              <planeGeometry args={[0.28, 1.55]} />
              <meshBasicMaterial color="#F59E0B" />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.58, 0.005, 0]}>
              <planeGeometry args={[0.28, 1.55]} />
              <meshBasicMaterial color="#F59E0B" />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
              <planeGeometry args={[1.16, 0.28]} />
              <meshBasicMaterial color="#F59E0B" />
            </mesh>
          </group>

          {/* Cặp ăng-ten đỉnh tháp + Đèn hàng không */}
          {[-7.6, 7.6].map((ax, idx) => (
            <group key={`ant-${idx}`} position={[ax, 0.2, -5.8]}>
              <mesh position={[0, idx === 1 ? 1.85 : 1.35, 0]}>
                <cylinderGeometry args={[0.04, 0.1, idx === 1 ? 3.7 : 2.7, 8]} />
                <meshStandardMaterial color={brushedSteel} metalness={0.9} />
              </mesh>
              <mesh position={[0, idx === 1 ? 3.75 : 2.75, 0]}>
                <sphereGeometry args={[0.14, 12, 12]} />
                <meshBasicMaterial color="#EF4444" />
              </mesh>
            </group>
          ))}

          {show3DLabels && (
            <Html
              position={[0, 3.1, 0]}
              center
              distanceFactor={26}
              zIndexRange={[5, 0]}
              style={{ pointerEvents: 'auto', userSelect: 'none' }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClickRoof?.();
                }}
                title="Click để mở/đóng mặt cắt các tầng"
                className="px-3.5 py-1 rounded-xl text-[11px] font-extrabold tracking-widest uppercase whitespace-nowrap shadow-xl backdrop-blur-md cursor-pointer hover:scale-105 transition"
                style={{
                  background: isLight ? 'rgba(15, 23, 42, 0.88)' : 'rgba(8, 17, 32, 0.84)',
                  border: '1px solid #38BDF8',
                  color: '#E0F2FE',
                }}
              >
                PB3D AI HQ · TÒA NHÀ 4 TẦNG
              </button>
            </Html>
          )}
        </group>
      </group>
    );
  },
);

BuildingFloors3D.displayName = 'BuildingFloors3D';
