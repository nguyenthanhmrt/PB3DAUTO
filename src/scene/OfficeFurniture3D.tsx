import React, { useEffect, useMemo } from 'react';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { UiColorMode } from '../types/agent';

interface OfficeFurniture3DProps {
  colorMode?: UiColorMode;
  show3DLabels?: boolean;
}

function createSprintBoardTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([15, 23, 42, 255]), 1, 1);
    fallback.needsUpdate = true;
    return fallback as unknown as THREE.CanvasTexture;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0B1324';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 248);

    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('SPRINT BOARD · LIVE OFFICE KPI', 22, 34);

    const cols = [
      { x: 22, title: 'TODO', color: '#FBBF24' },
      { x: 184, title: 'IN PROGRESS', color: '#38BDF8' },
      { x: 346, title: 'DONE', color: '#10B981' },
    ];
    cols.forEach((col, cIdx) => {
      ctx.fillStyle = '#132038';
      ctx.fillRect(col.x, 52, 144, 184);
      ctx.fillStyle = col.color;
      ctx.font = 'bold 13px monospace';
      ctx.fillText(col.title, col.x + 12, 74);

      for (let r = 0; r < 3; r += 1) {
        ctx.fillStyle = cIdx === 2 ? '#065F46' : '#1E293B';
        ctx.fillRect(col.x + 10, 90 + r * 44, 124, 34);
        ctx.fillStyle = col.color;
        ctx.fillRect(col.x + 10, 90 + r * 44, 5, 34);
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(col.x + 22, 102 + r * 44, 85 - r * 12, 8);
      }
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function OfficeZoneTag({
  position,
  label,
  isLight,
}: {
  position: [number, number, number];
  label: string;
  isLight: boolean;
}) {
  return (
    <Html
      position={position}
      center
      distanceFactor={20}
      zIndexRange={[4, 0]}
      style={{ pointerEvents: 'none', userSelect: 'none' }}
    >
      <div
        className="px-2 py-0.5 rounded backdrop-blur-md text-[9.5px] font-semibold whitespace-nowrap shadow"
        style={{
          background: isLight ? 'rgba(255, 255, 255, 0.82)' : 'rgba(15, 23, 42, 0.66)',
          border: isLight
            ? '1px solid rgba(15, 23, 42, 0.16)'
            : '1px solid rgba(148, 163, 184, 0.28)',
          color: isLight ? '#334155' : '#CBD5E1',
        }}
      >
        {label}
      </div>
    </Html>
  );
}

function LoungeArmchair({
  position,
  rotationY = 0,
  fabricColor,
}: {
  position: [number, number, number];
  rotationY?: number;
  fabricColor: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.28, 0.72]} />
        <meshStandardMaterial color={fabricColor} roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.5, -0.28]} castShadow>
        <boxGeometry args={[0.72, 0.44, 0.16]} />
        <meshStandardMaterial color={fabricColor} roughness={0.78} />
      </mesh>
      <mesh position={[-0.3, 0.4, 0]} castShadow>
        <boxGeometry args={[0.12, 0.26, 0.68]} />
        <meshStandardMaterial color={fabricColor} roughness={0.78} />
      </mesh>
      <mesh position={[0.3, 0.4, 0]} castShadow>
        <boxGeometry args={[0.12, 0.26, 0.68]} />
        <meshStandardMaterial color={fabricColor} roughness={0.78} />
      </mesh>
    </group>
  );
}

function SmallTreePlant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.24, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.16, 0.48, 14]} />
        <meshStandardMaterial color="#475569" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.65, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.05, 0.46, 8]} />
        <meshStandardMaterial color="#78350F" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.0, 0]} castShadow>
        <dodecahedronGeometry args={[0.34, 0]} />
        <meshStandardMaterial color="#10B981" roughness={0.75} />
      </mesh>
      <mesh position={[0.14, 1.18, 0.08]} castShadow>
        <dodecahedronGeometry args={[0.2, 0]} />
        <meshStandardMaterial color="#34D399" roughness={0.7} />
      </mesh>
    </group>
  );
}

export const OfficeFurniture3D: React.FC<OfficeFurniture3DProps> = React.memo(
  ({ colorMode = 'dark', show3DLabels = true }) => {
    const isLight = colorMode === 'light';
    const sprintTex = useMemo(() => createSprintBoardTexture(), []);

    useEffect(() => {
      return () => {
        sprintTex.dispose();
      };
    }, [sprintTex]);

    const woodTone = isLight ? '#D6B892' : '#5C4033';
    const counterColor = isLight ? '#E2E8F0' : '#1E293B';
    const fabricPrimary = isLight ? '#3B82F6' : '#1E3A8A';
    const fabricSecondary = isLight ? '#0EA5E9' : '#0F4C81';
    const rugColor = isLight ? '#CBD5E1' : '#142033';

    return (
      <group>
        {/* Vành thảm hành lang hình bát giác hướng dẫn lối đi quanh Trung Tâm */}
        <mesh position={[0, 0.013, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 8]} receiveShadow>
          <ringGeometry args={[3.55, 4.75, 8]} />
          <meshStandardMaterial
            color={isLight ? '#DDE7F3' : '#121D30'}
            roughness={0.85}
          />
        </mesh>

        {/* Đèn trần văn phòng tuyến tính */}
        {[-6.5, 0, 6.5].map((zLight) => (
          <mesh key={zLight} position={[0, 3.2, zLight]}>
            <boxGeometry args={[10.5, 0.05, 0.16]} />
            <meshBasicMaterial
              color={isLight ? '#E0F2FE' : '#BAE6FD'}
              transparent
              opacity={isLight ? 0.55 : 0.3}
            />
          </mesh>
        ))}

        {/* 1. GÓC TÂY BẮC: QUẦY PANTRY & BÀN CÀ PHÊ (-11.5..-5.8, -9.6..-6.4) */}
        <group position={[-8.6, 0, -8.1]}>
          <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[4.6, 2.7]} />
            <meshStandardMaterial color={rugColor} roughness={0.85} />
          </mesh>
          {/* Quầy pha chế sát tường Bắc */}
          <mesh position={[0, 0.48, -0.85]} castShadow receiveShadow>
            <boxGeometry args={[2.9, 0.96, 0.65]} />
            <meshStandardMaterial color={counterColor} roughness={0.4} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0.98, -0.85]} castShadow>
            <boxGeometry args={[2.96, 0.05, 0.72]} />
            <meshStandardMaterial color={woodTone} roughness={0.35} />
          </mesh>
          {/* Máy pha Espresso */}
          <mesh position={[-0.7, 1.2, -0.85]} castShadow>
            <boxGeometry args={[0.42, 0.4, 0.36]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[-0.7, 1.25, -0.66]}>
            <boxGeometry args={[0.16, 0.04, 0.02]} />
            <meshBasicMaterial color="#10B981" />
          </mesh>
          {/* Ly cà phê & bình giữ nhiệt trên quầy */}
          {[0.1, 0.3, 0.55].map((cx) => (
            <mesh key={cx} position={[cx, 1.07, -0.8]} castShadow>
              <cylinderGeometry args={[0.045, 0.04, 0.12, 12]} />
              <meshStandardMaterial color="#F8FAFC" roughness={0.25} />
            </mesh>
          ))}
          {/* Bàn tròn Bistro + 2 ghế đẩu */}
          <group position={[0.95, 0, 0.55]}>
            <mesh position={[0, 0.38, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.05, 0.76, 10]} />
              <meshStandardMaterial color="#334155" metalness={0.6} />
            </mesh>
            <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.48, 0.48, 0.04, 24]} />
              <meshStandardMaterial color={woodTone} roughness={0.35} />
            </mesh>
            {[-0.65, 0.65].map((sx) => (
              <group key={sx} position={[sx, 0, 0]}>
                <mesh position={[0, 0.24, 0]} castShadow>
                  <cylinderGeometry args={[0.03, 0.04, 0.48, 8]} />
                  <meshStandardMaterial color="#475569" metalness={0.5} />
                </mesh>
                <mesh position={[0, 0.49, 0]} castShadow>
                  <cylinderGeometry args={[0.18, 0.18, 0.05, 16]} />
                  <meshStandardMaterial color="#F59E0B" roughness={0.6} />
                </mesh>
              </group>
            ))}
          </group>
          <SmallTreePlant position={[-1.85, 0, 0.65]} />
          {show3DLabels && (
            <OfficeZoneTag position={[0, 1.85, -0.4]} label="Pantry & Cà Phê" isLight={isLight} />
          )}
        </group>

        {/* 2. GÓC ĐÔNG BẮC: KHU HỌP NHANH & SOFA (5.8..11.5, -9.6..-6.4) */}
        <group position={[8.6, 0, -8.1]}>
          <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[4.6, 2.7]} />
            <meshStandardMaterial color={rugColor} roughness={0.85} />
          </mesh>
          {/* Ghế Sofa dài hiện đại */}
          <group position={[0, 0, -0.55]}>
            <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.1, 0.3, 0.78]} />
              <meshStandardMaterial color={fabricPrimary} roughness={0.78} />
            </mesh>
            <mesh position={[0, 0.54, -0.3]} castShadow>
              <boxGeometry args={[2.1, 0.48, 0.18]} />
              <meshStandardMaterial color={fabricPrimary} roughness={0.78} />
            </mesh>
            <mesh position={[-0.98, 0.42, 0]} castShadow>
              <boxGeometry args={[0.14, 0.34, 0.76]} />
              <meshStandardMaterial color={fabricPrimary} roughness={0.78} />
            </mesh>
            <mesh position={[0.98, 0.42, 0]} castShadow>
              <boxGeometry args={[0.14, 0.34, 0.76]} />
              <meshStandardMaterial color={fabricPrimary} roughness={0.78} />
            </mesh>
          </group>
          {/* Bàn kính trà + laptop */}
          <mesh position={[0, 0.38, 0.55]} castShadow receiveShadow>
            <boxGeometry args={[1.35, 0.04, 0.68]} />
            <meshPhysicalMaterial color="#93C5FD" transparent opacity={0.45} roughness={0.1} />
          </mesh>
          <mesh position={[-0.55, 0.19, 0.55]} castShadow>
            <boxGeometry args={[0.06, 0.38, 0.52]} />
            <meshStandardMaterial color="#334155" metalness={0.6} />
          </mesh>
          <mesh position={[0.55, 0.19, 0.55]} castShadow>
            <boxGeometry args={[0.06, 0.38, 0.52]} />
            <meshStandardMaterial color="#334155" metalness={0.6} />
          </mesh>
          <mesh position={[0.15, 0.42, 0.55]} castShadow>
            <boxGeometry args={[0.34, 0.02, 0.24]} />
            <meshStandardMaterial color="#0F172A" metalness={0.7} />
          </mesh>
          <SmallTreePlant position={[1.9, 0, -0.65]} />
          {show3DLabels && (
            <OfficeZoneTag position={[0, 1.85, -0.35]} label="Khu Họp Nhanh" isLight={isLight} />
          )}
        </group>

        {/* 3. GÓC TÂY NAM: TỦ HỒ SƠ & MÁY IN VĂN PHÒNG (-11.5..-5.8, 6.4..9.6) */}
        <group position={[-8.6, 0, 8.1]}>
          <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[4.4, 2.6]} />
            <meshStandardMaterial color={rugColor} roughness={0.85} />
          </mesh>
          {/* Tủ hồ sơ 3 khoang */}
          <mesh position={[-1.0, 0.65, 0.75]} castShadow receiveShadow>
            <boxGeometry args={[1.5, 1.3, 0.52]} />
            <meshStandardMaterial color={counterColor} metalness={0.35} roughness={0.45} />
          </mesh>
          {/* Bàn & Máy in đa năng */}
          <mesh position={[0.75, 0.42, 0.65]} castShadow receiveShadow>
            <boxGeometry args={[1.05, 0.84, 0.68]} />
            <meshStandardMaterial color={counterColor} roughness={0.5} />
          </mesh>
          <mesh position={[0.75, 1.0, 0.65]} castShadow>
            <boxGeometry args={[0.62, 0.34, 0.5]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.35} />
          </mesh>
          <mesh position={[0.75, 1.08, 0.39]}>
            <boxGeometry args={[0.24, 0.06, 0.02]} />
            <meshBasicMaterial color="#38BDF8" />
          </mesh>
          <SmallTreePlant position={[-1.95, 0, -0.45]} />
          {show3DLabels && (
            <OfficeZoneTag position={[0, 1.85, 0.45]} label="Hồ Sơ & Máy In" isLight={isLight} />
          )}
        </group>

        {/* 4. GÓC ĐÔNG NAM: GÓC THƯ GIÃN LOUNGE (5.8..11.5, 6.4..9.6) */}
        <group position={[8.6, 0, 8.1]}>
          <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[4.6, 2.7]} />
            <meshStandardMaterial color={rugColor} roughness={0.85} />
          </mesh>
          <LoungeArmchair position={[-0.95, 0, -0.1]} rotationY={0.55} fabricColor={fabricSecondary} />
          <LoungeArmchair position={[0.95, 0, -0.1]} rotationY={-0.55} fabricColor={fabricSecondary} />
          {/* Bàn trà tròn nhỏ + đèn cây đứng */}
          <mesh position={[0, 0.45, 0.25]} castShadow>
            <cylinderGeometry args={[0.36, 0.32, 0.04, 20]} />
            <meshStandardMaterial color={woodTone} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.22, 0.25]} castShadow>
            <cylinderGeometry args={[0.04, 0.05, 0.44, 10]} />
            <meshStandardMaterial color="#334155" metalness={0.6} />
          </mesh>
          <group position={[1.75, 0, 0.7]}>
            <mesh position={[0, 0.9, 0]} castShadow>
              <cylinderGeometry args={[0.025, 0.03, 1.8, 10]} />
              <meshStandardMaterial color="#334155" metalness={0.7} />
            </mesh>
            <mesh position={[0, 1.82, 0]}>
              <cylinderGeometry args={[0.16, 0.24, 0.26, 16]} />
              <meshStandardMaterial
                color="#FDE68A"
                emissive="#F59E0B"
                emissiveIntensity={0.65}
              />
            </mesh>
          </group>
          <SmallTreePlant position={[-1.85, 0, 0.65]} />
          {show3DLabels && (
            <OfficeZoneTag position={[0, 1.85, 0.2]} label="Góc Thư Giãn" isLight={isLight} />
          )}
        </group>

        {/* 5. TRẠM CÀ PHÊ & NƯỚC UỐNG HÀNH LANG TÂY (-11.1, 0, 0) - Quản Lý ghé tới */}
        <group position={[-11.05, 0, 0]}>
          <mesh position={[0, 0.56, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.68, 1.12, 1.38]} />
            <meshStandardMaterial color={counterColor} metalness={0.3} roughness={0.4} />
          </mesh>
          <mesh position={[0.05, 1.14, 0]} castShadow>
            <boxGeometry args={[0.74, 0.04, 1.44]} />
            <meshStandardMaterial color={woodTone} roughness={0.35} />
          </mesh>
          {/* Bình lọc nước + máy pha nhanh */}
          <mesh position={[0, 1.38, -0.35]} castShadow>
            <cylinderGeometry args={[0.14, 0.14, 0.44, 14]} />
            <meshPhysicalMaterial color="#38BDF8" transparent opacity={0.55} roughness={0.1} />
          </mesh>
          <mesh position={[0, 1.34, 0.3]} castShadow>
            <boxGeometry args={[0.3, 0.36, 0.32]} />
            <meshStandardMaterial color="#1E293B" metalness={0.65} />
          </mesh>
        </group>

        {/* 6. BẢNG TIẾN ĐỘ SPRINT HÀNH LANG ĐÔNG (11.1, 0, 0) - Quản Lý ghé kiểm tra */}
        <group position={[11.15, 0, 0]}>
          <mesh position={[0, 0.9, -0.82]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 1.8, 10]} />
            <meshStandardMaterial color="#475569" metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.9, 0.82]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 1.8, 10]} />
            <meshStandardMaterial color="#475569" metalness={0.7} />
          </mesh>
          <mesh position={[0, 1.36, 0]} rotation={[0, -Math.PI / 2, 0]} castShadow>
            <boxGeometry args={[1.65, 0.92, 0.05]} />
            <meshStandardMaterial color="#1E293B" metalness={0.55} />
          </mesh>
          <mesh position={[-0.03, 1.36, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[1.55, 0.82]} />
            <meshBasicMaterial map={sprintTex} />
          </mesh>
        </group>
      </group>
    );
  },
);

OfficeFurniture3D.displayName = 'OfficeFurniture3D';
