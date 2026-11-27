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
    ctx.fillText('SPRINT BOARD · 9 AGENTS · 51 AI SKILLS', 22, 34);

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
  timberColor = '#6B4423',
}: {
  position: [number, number, number];
  rotationY?: number;
  fabricColor: string;
  timberColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* 4 Angled tapered timber legs */}
      {[
        [-0.28, 0.08, -0.28],
        [0.28, 0.08, -0.28],
        [-0.28, 0.08, 0.28],
        [0.28, 0.08, 0.28],
      ].map(([lx, ly, lz], idx) => (
        <mesh key={idx} position={[lx, ly, lz]} castShadow>
          <cylinderGeometry args={[0.028, 0.018, 0.16, 8]} />
          <meshStandardMaterial color={timberColor} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.74, 0.22, 0.74]} />
        <meshStandardMaterial color={fabricColor} roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.52, -0.28]} rotation={[-0.08, 0, 0]} castShadow>
        <boxGeometry args={[0.72, 0.46, 0.15]} />
        <meshStandardMaterial color={fabricColor} roughness={0.72} />
      </mesh>
      <mesh position={[-0.31, 0.41, 0]} castShadow>
        <boxGeometry args={[0.12, 0.26, 0.7]} />
        <meshStandardMaterial color={fabricColor} roughness={0.72} />
      </mesh>
      <mesh position={[0.31, 0.41, 0]} castShadow>
        <boxGeometry args={[0.12, 0.26, 0.7]} />
        <meshStandardMaterial color={fabricColor} roughness={0.72} />
      </mesh>
      {/* Accent throw pillow */}
      <mesh position={[0.12, 0.42, -0.14]} rotation={[-0.25, -0.2, 0.15]} castShadow>
        <boxGeometry args={[0.26, 0.22, 0.08]} />
        <meshStandardMaterial color="#F59E0B" roughness={0.8} />
      </mesh>
    </group>
  );
}

function SmallTreePlant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Fluted ceramic architectural planter + rim */}
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.23, 0.16, 0.48, 16]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.18} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.47, 0]}>
        <torusGeometry args={[0.225, 0.016, 8, 20]} />
        <meshStandardMaterial color="#64748B" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.68, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.055, 0.52, 8]} />
        <meshStandardMaterial color="#6B4423" roughness={0.82} />
      </mesh>
      <mesh position={[0, 1.06, 0]} castShadow>
        <dodecahedronGeometry args={[0.36, 1]} />
        <meshStandardMaterial color="#059669" roughness={0.72} />
      </mesh>
      <mesh position={[0.16, 1.24, 0.1]} castShadow>
        <dodecahedronGeometry args={[0.22, 1]} />
        <meshStandardMaterial color="#10B981" roughness={0.68} />
      </mesh>
      <mesh position={[-0.14, 1.18, -0.1]} castShadow>
        <dodecahedronGeometry args={[0.2, 1]} />
        <meshStandardMaterial color="#34D399" roughness={0.68} />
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

    const woodTone = isLight ? '#D6B892' : '#6D4C37';
    const marbleTop = isLight ? '#F8FAFC' : '#1E293B';
    const titaniumTone = isLight ? '#94A3B8' : '#475569';
    const counterColor = isLight ? '#E2E8F0' : '#162235';
    const fabricPrimary = isLight ? '#2563EB' : '#1D4ED8';
    const fabricSecondary = isLight ? '#0284C7' : '#0369A1';
    const rugColor = isLight ? '#DCE6F2' : '#111D30';

    return (
      <group>
        {/* Vành thảm hành lang hình bát giác viền đồng titan */}
        <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 8]} receiveShadow>
          <ringGeometry args={[3.5, 4.82, 8]} />
          <meshStandardMaterial
            color={isLight ? '#DDE7F3' : '#111C2E'}
            roughness={0.84}
          />
        </mesh>
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 8]}>
          <ringGeometry args={[4.79, 4.86, 8]} />
          <meshBasicMaterial color={isLight ? '#0284C7' : '#38BDF8'} transparent opacity={0.42} />
        </mesh>

        {/* Hệ thống đèn tuyến tính kiến trúc & Đèn chùm vòng đôi trung tâm */}
        {[-6.5, 0, 6.5].map((zLight) => (
          <group key={zLight} position={[0, 3.24, zLight]}>
            <mesh>
              <boxGeometry args={[10.6, 0.055, 0.18]} />
              <meshStandardMaterial color={titaniumTone} metalness={0.75} roughness={0.25} />
            </mesh>
            <mesh position={[0, -0.032, 0]}>
              <boxGeometry args={[10.2, 0.02, 0.11]} />
              <meshBasicMaterial
                color={isLight ? '#E0F2FE' : '#BAE6FD'}
                transparent
                opacity={isLight ? 0.62 : 0.45}
              />
            </mesh>
          </group>
        ))}
        {/* Sculpted Double Halo Chandelier above Central Quantum Core */}
        <group position={[0, 3.36, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[3.55, 0.055, 12, 64]} />
            <meshStandardMaterial color={titaniumTone} metalness={0.82} roughness={0.2} />
          </mesh>
          <mesh position={[0, -0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[3.55, 0.028, 10, 64]} />
            <meshBasicMaterial color={isLight ? '#38BDF8' : '#7DD3FC'} transparent opacity={0.62} />
          </mesh>
          <mesh position={[0, -0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.35, 0.038, 12, 56]} />
            <meshStandardMaterial color={titaniumTone} metalness={0.85} roughness={0.2} />
          </mesh>
          <mesh position={[0, -0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.35, 0.02, 10, 56]} />
            <meshBasicMaterial color="#FDE68A" transparent opacity={0.72} />
          </mesh>
        </group>

        {/* 1. GÓC TÂY BẮC: QUẦY PANTRY & ESPRESSO BAR CAO CẤP (-11.6..-6.2, -9.6..-5.6) */}
        <group position={[-8.9, 0, -7.6]}>
          <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[4.6, 2.7]} />
            <meshStandardMaterial color={rugColor} roughness={0.84} />
          </mesh>
          {/* Quầy pha chế ốp gỗ + đá cẩm thạch + hắt LED chân quầy */}
          <mesh position={[0, 0.48, -0.85]} castShadow receiveShadow>
            <boxGeometry args={[2.95, 0.94, 0.66]} />
            <meshStandardMaterial color={counterColor} roughness={0.42} metalness={0.22} />
          </mesh>
          <mesh position={[0, 0.05, -0.51]}>
            <boxGeometry args={[2.86, 0.04, 0.03]} />
            <meshBasicMaterial color="#FDE68A" transparent opacity={0.68} />
          </mesh>
          <mesh position={[0, 0.98, -0.85]} castShadow receiveShadow>
            <boxGeometry args={[3.04, 0.06, 0.74]} />
            <meshPhysicalMaterial
              color={marbleTop}
              roughness={0.18}
              metalness={0.08}
              clearcoat={0.7}
              clearcoatRoughness={0.12}
            />
          </mesh>
          {/* Đèn thả quầy bar ấm áp */}
          {[-0.75, 0, 0.75].map((px) => (
            <group key={px} position={[px, 2.05, -0.78]}>
              <mesh position={[0, 0.45, 0]}>
                <cylinderGeometry args={[0.01, 0.01, 0.9, 6]} />
                <meshStandardMaterial color="#1E293B" />
              </mesh>
              <mesh castShadow>
                <coneGeometry args={[0.14, 0.16, 16]} />
                <meshStandardMaterial color={titaniumTone} metalness={0.78} roughness={0.25} />
              </mesh>
              <mesh position={[0, -0.06, 0]}>
                <sphereGeometry args={[0.055, 10, 10]} />
                <meshBasicMaterial color="#FEF08A" />
              </mesh>
            </group>
          ))}
          {/* Máy pha Espresso thương mại 2 họng */}
          <mesh position={[-0.72, 1.22, -0.85]} castShadow>
            <boxGeometry args={[0.48, 0.42, 0.38]} />
            <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.2} />
          </mesh>
          <mesh position={[-0.72, 1.26, -0.65]}>
            <boxGeometry args={[0.2, 0.045, 0.02]} />
            <meshBasicMaterial color="#10B981" />
          </mesh>
          {/* Ly sứ & bình lọc */}
          {[0.12, 0.34, 0.58].map((cx) => (
            <mesh key={cx} position={[cx, 1.07, -0.8]} castShadow>
              <cylinderGeometry args={[0.045, 0.04, 0.12, 12]} />
              <meshStandardMaterial color="#F8FAFC" roughness={0.2} />
            </mesh>
          ))}
          {/* Bàn Bistro mặt gỗ óc chó + 2 ghế đẩu cong */}
          <group position={[0.95, 0, 0.55]}>
            <mesh position={[0, 0.38, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.06, 0.76, 12]} />
              <meshStandardMaterial color="#334155" metalness={0.7} />
            </mesh>
            <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.5, 0.5, 0.045, 24]} />
              <meshStandardMaterial color={woodTone} roughness={0.32} />
            </mesh>
            {[-0.68, 0.68].map((sx) => (
              <group key={sx} position={[sx, 0, 0]}>
                <mesh position={[0, 0.02, 0]}>
                  <cylinderGeometry args={[0.16, 0.18, 0.03, 14]} />
                  <meshStandardMaterial color="#334155" metalness={0.7} />
                </mesh>
                <mesh position={[0, 0.25, 0]} castShadow>
                  <cylinderGeometry args={[0.03, 0.04, 0.46, 10]} />
                  <meshStandardMaterial color="#475569" metalness={0.65} />
                </mesh>
                <mesh position={[0, 0.49, 0]} castShadow>
                  <cylinderGeometry args={[0.19, 0.18, 0.055, 16]} />
                  <meshStandardMaterial color="#F59E0B" roughness={0.55} />
                </mesh>
              </group>
            ))}
          </group>
          <SmallTreePlant position={[-1.85, 0, 0.65]} />
          {show3DLabels && (
            <OfficeZoneTag position={[0, 1.85, -0.4]} label="Pantry & Cà Phê" isLight={isLight} />
          )}
        </group>

        {/* 2. GÓC ĐÔNG BẮC: KHU HỌP NHANH EXECUTIVE & SOFA (6.2..11.6, -9.6..-5.6) */}
        <group position={[8.9, 0, -7.6]}>
          <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[4.6, 2.7]} />
            <meshStandardMaterial color={rugColor} roughness={0.84} />
          </mesh>
          {/* Ghế Sofa dài bọc nỉ cao cấp + gối tựa */}
          <group position={[0, 0, -0.55]}>
            <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.15, 0.3, 0.8]} />
              <meshStandardMaterial color={fabricPrimary} roughness={0.72} />
            </mesh>
            <mesh position={[0, 0.54, -0.31]} castShadow>
              <boxGeometry args={[2.15, 0.48, 0.18]} />
              <meshStandardMaterial color={fabricPrimary} roughness={0.72} />
            </mesh>
            <mesh position={[-1.0, 0.42, 0]} castShadow>
              <boxGeometry args={[0.14, 0.34, 0.78]} />
              <meshStandardMaterial color={fabricPrimary} roughness={0.72} />
            </mesh>
            <mesh position={[1.0, 0.42, 0]} castShadow>
              <boxGeometry args={[0.14, 0.34, 0.78]} />
              <meshStandardMaterial color={fabricPrimary} roughness={0.72} />
            </mesh>
            {[-0.65, 0.65].map((cx) => (
              <mesh key={cx} position={[cx, 0.46, -0.14]} rotation={[-0.2, 0, cx > 0 ? -0.12 : 0.12]}>
                <boxGeometry args={[0.3, 0.24, 0.09]} />
                <meshStandardMaterial color="#E2E8F0" roughness={0.8} />
              </mesh>
            ))}
          </group>
          {/* Bàn kính cường lực khung thép + laptop */}
          <mesh position={[0, 0.38, 0.55]} castShadow receiveShadow>
            <boxGeometry args={[1.38, 0.04, 0.7]} />
            <meshPhysicalMaterial
              color="#7DD3FC"
              transparent
              opacity={0.45}
              roughness={0.06}
              clearcoat={1}
              envMapIntensity={1.6}
            />
          </mesh>
          <mesh position={[-0.56, 0.19, 0.55]} castShadow>
            <boxGeometry args={[0.06, 0.38, 0.54]} />
            <meshStandardMaterial color="#334155" metalness={0.7} />
          </mesh>
          <mesh position={[0.56, 0.19, 0.55]} castShadow>
            <boxGeometry args={[0.06, 0.38, 0.54]} />
            <meshStandardMaterial color="#334155" metalness={0.7} />
          </mesh>
          <mesh position={[0.15, 0.42, 0.55]} castShadow>
            <boxGeometry args={[0.34, 0.02, 0.24]} />
            <meshStandardMaterial color="#0F172A" metalness={0.75} />
          </mesh>
          <SmallTreePlant position={[1.9, 0, -0.65]} />
          {show3DLabels && (
            <OfficeZoneTag position={[0, 1.85, -0.35]} label="Khu Họp Nhanh" isLight={isLight} />
          )}
        </group>

        {/* 3. GÓC TÂY NAM: TỦ HỒ SƠ & MÁY IN VĂN PHÒNG (-11.6..-7.1, 5.6..9.6) */}
        <group position={[-9.35, 0, 7.6]}>
          <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[3.7, 2.5]} />
            <meshStandardMaterial color={rugColor} roughness={0.84} />
          </mesh>
          {/* Tủ hồ sơ 3 khoang viền nhôm */}
          <mesh position={[-0.95, 0.66, 0.75]} castShadow receiveShadow>
            <boxGeometry args={[1.38, 1.32, 0.54]} />
            <meshStandardMaterial color={counterColor} metalness={0.42} roughness={0.4} />
          </mesh>
          <mesh position={[-0.95, 1.33, 0.75]}>
            <boxGeometry args={[1.4, 0.03, 0.56]} />
            <meshStandardMaterial color={woodTone} roughness={0.35} />
          </mesh>
          {/* Bàn & Máy in đa năng */}
          <mesh position={[0.68, 0.42, 0.65]} castShadow receiveShadow>
            <boxGeometry args={[1.0, 0.84, 0.68]} />
            <meshStandardMaterial color={counterColor} roughness={0.45} metalness={0.25} />
          </mesh>
          <mesh position={[0.68, 1.0, 0.65]} castShadow>
            <boxGeometry args={[0.64, 0.34, 0.52]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.32} />
          </mesh>
          <mesh position={[0.68, 1.08, 0.38]}>
            <boxGeometry args={[0.26, 0.06, 0.02]} />
            <meshBasicMaterial color="#38BDF8" />
          </mesh>
          <SmallTreePlant position={[-1.55, 0, -0.45]} />
          {show3DLabels && (
            <OfficeZoneTag position={[0, 1.85, 0.45]} label="Hồ Sơ & Máy In" isLight={isLight} />
          )}
        </group>

        {/* 4. GÓC ĐÔNG NAM: GÓC THƯ GIÃN ZEN LOUNGE (7.1..11.6, 5.6..9.6) */}
        <group position={[9.35, 0, 7.6]}>
          <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[3.7, 2.5]} />
            <meshStandardMaterial color={rugColor} roughness={0.84} />
          </mesh>
          <LoungeArmchair position={[-0.82, 0, -0.1]} rotationY={0.55} fabricColor={fabricSecondary} timberColor={woodTone} />
          <LoungeArmchair position={[0.82, 0, -0.1]} rotationY={-0.55} fabricColor={fabricSecondary} timberColor={woodTone} />
          {/* Bàn trà tròn mặt đá cẩm thạch + đèn cây đứng */}
          <mesh position={[0, 0.45, 0.25]} castShadow receiveShadow>
            <cylinderGeometry args={[0.38, 0.34, 0.045, 24]} />
            <meshPhysicalMaterial color={marbleTop} roughness={0.18} clearcoat={0.75} />
          </mesh>
          <mesh position={[0, 0.22, 0.25]} castShadow>
            <cylinderGeometry args={[0.045, 0.06, 0.44, 12]} />
            <meshStandardMaterial color={titaniumTone} metalness={0.75} />
          </mesh>
          <group position={[1.45, 0, 0.65]}>
            <mesh position={[0, 0.02, 0]}>
              <cylinderGeometry args={[0.18, 0.2, 0.03, 14]} />
              <meshStandardMaterial color={titaniumTone} metalness={0.75} />
            </mesh>
            <mesh position={[0, 0.92, 0]} castShadow>
              <cylinderGeometry args={[0.025, 0.03, 1.8, 10]} />
              <meshStandardMaterial color="#334155" metalness={0.75} />
            </mesh>
            <mesh position={[0, 1.84, 0]}>
              <cylinderGeometry args={[0.16, 0.25, 0.28, 18]} />
              <meshStandardMaterial
                color="#FEF3C7"
                emissive="#F59E0B"
                emissiveIntensity={0.72}
              />
            </mesh>
          </group>
          <SmallTreePlant position={[-1.45, 0, 0.65]} />
          {show3DLabels && (
            <OfficeZoneTag position={[0, 1.85, 0.2]} label="Góc Thư Giãn" isLight={isLight} />
          )}
        </group>

        {/* 5. TRẠM CÀ PHÊ & NƯỚC UỐNG HÀNH LANG TÂY (-11.05, 0, 0) - Quản Lý ghé tới */}
        <group position={[-11.05, 0, 0]}>
          <mesh position={[0, 0.56, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.68, 1.12, 1.38]} />
            <meshStandardMaterial color={counterColor} metalness={0.35} roughness={0.38} />
          </mesh>
          <mesh position={[0.05, 1.14, 0]} castShadow>
            <boxGeometry args={[0.74, 0.04, 1.44]} />
            <meshPhysicalMaterial color={marbleTop} roughness={0.2} clearcoat={0.65} />
          </mesh>
          <mesh position={[0, 1.38, -0.35]} castShadow>
            <cylinderGeometry args={[0.14, 0.14, 0.44, 14]} />
            <meshPhysicalMaterial color="#38BDF8" transparent opacity={0.55} roughness={0.08} clearcoat={0.9} />
          </mesh>
          <mesh position={[0, 1.34, 0.3]} castShadow>
            <boxGeometry args={[0.3, 0.36, 0.32]} />
            <meshStandardMaterial color="#1E293B" metalness={0.7} />
          </mesh>
        </group>

        {/* 6. BẢNG TIẾN ĐỘ SPRINT HÀNH LANG ĐÔNG (11.15, 0, 0) - Quản Lý ghé kiểm tra */}
        <group position={[11.15, 0, 0]}>
          <mesh position={[0, 0.9, -0.82]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 1.8, 10]} />
            <meshStandardMaterial color={titaniumTone} metalness={0.75} />
          </mesh>
          <mesh position={[0, 0.9, 0.82]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 1.8, 10]} />
            <meshStandardMaterial color={titaniumTone} metalness={0.75} />
          </mesh>
          <mesh position={[0, 1.36, 0]} rotation={[0, -Math.PI / 2, 0]} castShadow>
            <boxGeometry args={[1.65, 0.92, 0.05]} />
            <meshStandardMaterial color="#0F172A" metalness={0.65} />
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
