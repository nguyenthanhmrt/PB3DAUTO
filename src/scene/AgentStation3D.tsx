import React, { useEffect, useMemo, useRef } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AgentConfig,
  AgentId,
  AgentRuntimeStatus,
  AgentState,
  UiColorMode,
} from '../types/agent';
import { createMonitorScreenTexture } from './officeTextures';

interface AgentStation3DProps {
  config: AgentConfig;
  status: AgentRuntimeStatus;
  isSelected: boolean;
  isHovered: boolean;
  show3DLabels?: boolean;
  colorMode?: UiColorMode;
  onSelect: (id: AgentId) => void;
  onFocusAgent?: (id: AgentId) => void;
  onHover: (id: AgentId | null) => void;
}

const STATE_LABEL_VI: Record<AgentState, string> = {
  idle: 'Sẵn sàng',
  thinking: 'Đang suy nghĩ',
  working: 'Đang làm việc',
  handoff: 'Đang bàn giao',
  done: 'Hoàn tất',
  speaking: 'Đang báo cáo',
  error: 'Sự cố / Lỗi',
};

const STATE_DOT_COLOR: Record<AgentState, string> = {
  idle: '#64748B',
  thinking: '#FBBF24',
  working: '#10B981',
  handoff: '#A855F7',
  done: '#38BDF8',
  speaking: '#22D3EE',
  error: '#EF4444',
};

function MonitorUnit({
  position,
  rotationY = 0,
  width = 0.72,
  height = 0.38,
  accentColor,
  screenTex,
  agentState = 'idle',
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  accentColor: string;
  screenTex: THREE.CanvasTexture;
  agentState?: AgentState;
}) {
  const glowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const backLedMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const glowColor =
    agentState === 'error'
      ? '#EF4444'
      : agentState === 'thinking'
        ? '#FBBF24'
        : agentState === 'working' || agentState === 'speaking'
          ? accentColor
          : '#334155';

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (glowMatRef.current) {
      glowMatRef.current.opacity =
        agentState === 'working' || agentState === 'speaking'
          ? 0.24 + Math.sin(t * 4) * 0.08
          : agentState === 'thinking'
            ? 0.16 + Math.abs(Math.sin(t * 3.5)) * 0.22
            : agentState === 'error'
              ? 0.28 + Math.abs(Math.sin(t * 8)) * 0.32
              : 0.03;
    }
    if (backLedMatRef.current) {
      backLedMatRef.current.opacity =
        agentState === 'idle'
          ? 0.32
          : agentState === 'thinking' || agentState === 'error'
            ? 0.55 + Math.abs(Math.sin(t * 5)) * 0.4
            : 0.95;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Chân đế màn hình */}
      <mesh position={[0, 0.015, 0]} castShadow>
        <boxGeometry args={[0.24, 0.025, 0.16]} />
        <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.12, 0.02]} castShadow>
        <boxGeometry args={[0.05, 0.22, 0.04]} />
        <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Khung màn hình */}
      <mesh position={[0, 0.25, 0]} castShadow>
        <boxGeometry args={[width, height, 0.035]} />
        <meshStandardMaterial color="#0F172A" metalness={0.55} roughness={0.35} />
      </mesh>

      {/* Mặt hiển thị hướng về Agent (-Z) */}
      <mesh position={[0, 0.25, -0.019]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[width - 0.04, height - 0.04]} />
        <meshBasicMaterial map={screenTex} />
      </mesh>

      {/* Lớp phủ phát sáng trạng thái trên mặt màn hình */}
      <mesh position={[0, 0.25, -0.021]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[width - 0.035, height - 0.035]} />
        <meshBasicMaterial
          ref={glowMatRef}
          color={glowColor}
          transparent
          opacity={0.08}
        />
      </mesh>

      {/* Dải đèn LED mặt sau màn hình (+Z) để nổi bật từ góc nhìn Isometric */}
      <mesh position={[0, 0.25, 0.019]}>
        <boxGeometry args={[width * 0.58, 0.032, 0.006]} />
        <meshBasicMaterial
          ref={backLedMatRef}
          color={glowColor === '#334155' ? accentColor : glowColor}
          transparent
          opacity={0.45}
        />
      </mesh>
    </group>
  );
}

function ComputerWorkstation3D({
  agentId,
  accentColor,
  agentState,
  isLight,
}: {
  agentId: AgentId;
  accentColor: string;
  agentState: AgentState;
  isLight: boolean;
}) {
  const isWorking = agentState === 'working' || agentState === 'thinking';
  const floatRef = useRef<THREE.Group>(null);
  const scannerRef = useRef<THREE.Mesh>(null);
  const orbitRef = useRef<THREE.Group>(null);

  const screenTex = useMemo(
    () => createMonitorScreenTexture(agentId, accentColor),
    [agentId, accentColor],
  );

  useEffect(() => {
    return () => {
      screenTex.dispose();
    };
  }, [screenTex]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (floatRef.current) {
      floatRef.current.position.y = Math.sin(t * 1.9) * 0.045;
    }
    if (scannerRef.current) {
      scannerRef.current.position.y = 1.24 + Math.sin(t * 2.4) * 0.16;
      scannerRef.current.rotation.z = t * 1.4;
    }
    if (orbitRef.current) {
      orbitRef.current.rotation.y = t * 1.1;
      orbitRef.current.rotation.x = Math.sin(t * 0.7) * 0.22;
    }
  });

  return (
    <group position={[0, 0, 0.24]}>
      {/* Mặt bàn làm việc hiện đại (y = 0.74) */}
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.16, 0.06, 0.88]} />
        <meshStandardMaterial
          color={isLight ? '#F8FAFC' : '#1E293B'}
          metalness={isLight ? 0.15 : 0.35}
          roughness={0.42}
        />
      </mesh>
      {/* Viền LED mặt trước bàn */}
      <mesh position={[0, 0.74, 0.445]}>
        <boxGeometry args={[2.06, 0.02, 0.01]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.8} />
      </mesh>
      {/* Khung chân bàn kim loại */}
      {[
        [-0.98, 0.36, -0.34],
        [0.98, 0.36, -0.34],
        [-0.98, 0.36, 0.34],
        [0.98, 0.36, 0.34],
      ].map(([lx, ly, lz]) => (
        <mesh key={`${lx}:${lz}`} position={[lx, ly, lz]} castShadow>
          <boxGeometry args={[0.06, 0.72, 0.06]} />
          <meshStandardMaterial
            color={isLight ? '#94A3B8' : '#334155'}
            metalness={0.6}
            roughness={0.3}
          />
        </mesh>
      ))}
      {/* Tấm chắn trước bàn */}
      <mesh position={[0, 0.5, 0.36]} receiveShadow>
        <boxGeometry args={[1.9, 0.42, 0.03]} />
        <meshStandardMaterial
          color={isLight ? '#CBD5E1' : '#111A2B'}
          metalness={isLight ? 0.15 : 0.4}
          roughness={0.6}
        />
      </mesh>

      {/* Thùng máy tính Desktop PC Tower RGB trên bàn (góc phải) */}
      <group position={[0.88, 0.99, 0.08]}>
        <mesh castShadow>
          <boxGeometry args={[0.24, 0.44, 0.46]} />
          <meshStandardMaterial color="#0F172A" metalness={0.65} roughness={0.28} />
        </mesh>
        {/* Cửa kính hông thùng PC */}
        <mesh position={[-0.122, 0, 0]}>
          <boxGeometry args={[0.01, 0.36, 0.38]} />
          <meshPhysicalMaterial color="#1E293B" transparent opacity={0.45} roughness={0.1} />
        </mesh>
        {/* 3 Quạt tản nhiệt RGB mặt trước/sau */}
        {[-0.12, 0, 0.12].map((fy) => (
          <mesh key={fy} position={[0, fy, -0.232]}>
            <ringGeometry args={[0.03, 0.055, 16]} />
            <meshBasicMaterial color={accentColor} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {/* Đèn nguồn PC */}
        <mesh position={[0, 0.18, 0.232]}>
          <boxGeometry args={[0.14, 0.018, 0.01]} />
          <meshBasicMaterial color={isWorking ? '#10B981' : accentColor} />
        </mesh>
      </group>

      {/* Bàn phím cơ RGB + Chuột + Lót chuột (hướng về Agent ở -Z) */}
      <group position={[-0.08, 0.775, -0.22]}>
        {/* Tấm lót chuột */}
        <mesh position={[0.12, 0, 0]} receiveShadow>
          <boxGeometry args={[0.78, 0.008, 0.28]} />
          <meshStandardMaterial color="#0B1220" roughness={0.85} />
        </mesh>
        {/* Bàn phím */}
        <mesh position={[-0.04, 0.015, 0]} rotation={[0.08, 0, 0]} castShadow>
          <boxGeometry args={[0.38, 0.02, 0.14]} />
          <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[-0.04, 0.026, 0]} rotation={[0.08, 0, 0]}>
          <boxGeometry args={[0.34, 0.005, 0.1]} />
          <meshBasicMaterial color={accentColor} transparent opacity={0.65} />
        </mesh>
        {/* Chuột máy tính */}
        <mesh position={[0.32, 0.016, 0]} castShadow>
          <capsuleGeometry args={[0.028, 0.045, 6, 10]} />
          <meshStandardMaterial color="#334155" metalness={0.4} roughness={0.35} />
        </mesh>
      </group>

      {/* Cốc cà phê trên bàn (góc trái) */}
      <group position={[-0.86, 0.82, -0.18]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.045, 0.04, 0.1, 12]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.3} />
        </mesh>
      </group>

      {/* Đèn bàn kiến trúc bên góc trái mặt bàn */}
      <group position={[-0.92, 0.77, 0.26]}>
        <mesh position={[0, 0.015, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.085, 0.03, 14]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.2, -0.02]} rotation={[0.25, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.014, 0.36, 8]} />
          <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.36, -0.07]} rotation={[0.45, 0, 0]}>
          <coneGeometry args={[0.065, 0.09, 14]} />
          <meshStandardMaterial
            color="#1E293B"
            emissive={
              agentState === 'error'
                ? '#EF4444'
                : agentState === 'thinking'
                  ? '#FBBF24'
                  : accentColor
            }
            emissiveIntensity={agentState === 'idle' ? 0.15 : 0.85}
          />
        </mesh>
      </group>

      {/* Hệ thống màn hình máy tính + đạo cụ chuyên biệt từng Agent */}
      {agentId === 'IdeaAgent' && (
        <group>
          <MonitorUnit
            position={[-0.06, 0.77, 0.18]}
            width={1.12}
            height={0.38}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <group ref={floatRef}>
            <mesh position={[-0.06, 1.44, 0.18]} rotation={[-0.12, 0, 0]}>
              <planeGeometry args={[0.92, 0.34]} />
              <meshBasicMaterial color={accentColor} wireframe transparent opacity={0.65} />
            </mesh>
          </group>
        </group>
      )}

      {agentId === 'EditorAgent' && (
        <group>
          <MonitorUnit
            position={[-0.4, 0.77, 0.16]}
            rotationY={-0.22}
            width={0.64}
            height={0.36}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <MonitorUnit
            position={[0.32, 0.77, 0.16]}
            rotationY={0.22}
            width={0.64}
            height={0.36}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <group ref={floatRef}>
            {[-0.38, -0.02, 0.34].map((cx, idx) => (
              <mesh
                key={cx}
                position={[cx, 1.46 + (idx % 2) * 0.05, 0.16]}
                rotation={[-0.08, (idx - 1) * 0.12, 0]}
              >
                <boxGeometry args={[0.26, 0.16, 0.015]} />
                <meshStandardMaterial
                  color="#1E293B"
                  emissive={accentColor}
                  emissiveIntensity={0.45}
                />
              </mesh>
            ))}
          </group>
        </group>
      )}

      {agentId === 'CoderAgent' && (
        <group>
          <MonitorUnit
            position={[-0.04, 0.77, 0.2]}
            width={0.68}
            height={0.38}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <MonitorUnit
            position={[-0.68, 0.77, 0.06]}
            rotationY={-0.45}
            width={0.56}
            height={0.36}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <MonitorUnit
            position={[0.56, 0.77, 0.06]}
            rotationY={0.45}
            width={0.56}
            height={0.36}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
        </group>
      )}

      {agentId === 'UiAgent' && (
        <group>
          <MonitorUnit
            position={[-0.04, 0.77, 0.18]}
            width={0.98}
            height={0.39}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          {/* Giá đỡ điện thoại Android + máy tính bảng Windows */}
          <mesh position={[-0.72, 0.94, 0.04]} rotation={[-0.2, -0.3, 0]} castShadow>
            <boxGeometry args={[0.14, 0.26, 0.02]} />
            <meshStandardMaterial
              color="#1E1B4B"
              emissive={accentColor}
              emissiveIntensity={0.65}
            />
          </mesh>
          <mesh position={[0.56, 0.92, 0.04]} rotation={[-0.25, 0.25, 0]} castShadow>
            <boxGeometry args={[0.32, 0.22, 0.02]} />
            <meshStandardMaterial
              color="#0F172A"
              emissive="#38BDF8"
              emissiveIntensity={0.55}
            />
          </mesh>
        </group>
      )}

      {agentId === 'IntegratorAgent' && (
        <group>
          <MonitorUnit
            position={[-0.38, 0.77, 0.16]}
            rotationY={-0.2}
            width={0.64}
            height={0.36}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <MonitorUnit
            position={[0.32, 0.77, 0.16]}
            rotationY={0.2}
            width={0.64}
            height={0.36}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <group ref={floatRef}>
            <mesh position={[-0.03, 1.42, 0.16]} rotation={[0.4, 0.6, 0]}>
              <octahedronGeometry args={[0.17, 0]} />
              <meshStandardMaterial
                color={accentColor}
                emissive={accentColor}
                emissiveIntensity={0.75}
                wireframe
              />
            </mesh>
          </group>
        </group>
      )}

      {agentId === 'QaAgent' && (
        <group>
          <MonitorUnit
            position={[-0.38, 0.77, 0.16]}
            rotationY={-0.2}
            width={0.64}
            height={0.36}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <MonitorUnit
            position={[0.32, 0.77, 0.16]}
            rotationY={0.2}
            width={0.64}
            height={0.36}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <mesh ref={scannerRef} position={[-0.03, 1.24, 0.16]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.46, 0.018, 10, 32]} />
            <meshBasicMaterial color={accentColor} transparent opacity={0.8} />
          </mesh>
        </group>
      )}

      {agentId === 'GitHubAgent' && (
        <group>
          <MonitorUnit
            position={[-0.38, 0.77, 0.16]}
            rotationY={-0.18}
            width={0.66}
            height={0.37}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <MonitorUnit
            position={[0.34, 0.77, 0.16]}
            rotationY={0.18}
            width={0.66}
            height={0.37}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <group ref={orbitRef} position={[-0.02, 1.48, 0.16]}>
            <mesh>
              <icosahedronGeometry args={[0.14, 1]} />
              <meshStandardMaterial
                color={accentColor}
                emissive={accentColor}
                emissiveIntensity={0.5}
              />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.28, 0.012, 8, 28]} />
              <meshBasicMaterial color="#38BDF8" transparent opacity={0.7} />
            </mesh>
          </group>
        </group>
      )}

      {agentId === 'ReviewAgent' && (
        <group>
          <MonitorUnit
            position={[-0.36, 0.77, 0.16]}
            rotationY={-0.2}
            width={0.64}
            height={0.37}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <MonitorUnit
            position={[0.32, 0.77, 0.16]}
            rotationY={0.2}
            width={0.64}
            height={0.37}
            accentColor="#10B981"
            screenTex={screenTex}
            agentState={agentState}
          />
          <group ref={orbitRef} position={[-0.02, 1.48, 0.16]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.18, 0.18, 0.04, 6]} />
              <meshStandardMaterial
                color="#F59E0B"
                emissive="#F59E0B"
                emissiveIntensity={0.75}
                metalness={0.5}
                roughness={0.2}
              />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.3, 0.014, 8, 28]} />
              <meshBasicMaterial color="#10B981" transparent opacity={0.8} />
            </mesh>
          </group>
        </group>
      )}

      {agentId === 'AntigravityAgent' && (
        <group>
          <MonitorUnit
            position={[-0.14, 0.77, 0.16]}
            width={1.06}
            height={0.4}
            accentColor={accentColor}
            screenTex={screenTex}
            agentState={agentState}
          />
          <MonitorUnit
            position={[0.56, 0.77, 0.12]}
            rotationY={0.34}
            width={0.36}
            height={0.44}
            accentColor="#22D3EE"
            screenTex={screenTex}
            agentState={agentState}
          />
          <group ref={orbitRef} position={[-0.06, 1.5, 0.16]}>
            <mesh>
              <octahedronGeometry args={[0.16, 0]} />
              <meshStandardMaterial
                color={accentColor}
                emissive={accentColor}
                emissiveIntensity={0.75}
                metalness={0.4}
                roughness={0.2}
              />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.3, 0.014, 8, 32]} />
              <meshBasicMaterial color="#38BDF8" transparent opacity={0.8} />
            </mesh>
            <mesh rotation={[Math.PI / 3, Math.PI / 4, 0]}>
              <torusGeometry args={[0.24, 0.01, 8, 28]} />
              <meshBasicMaterial color="#C084FC" transparent opacity={0.7} />
            </mesh>
          </group>
        </group>
      )}
    </group>
  );
}

function OfficeChair3D({ accentColor }: { accentColor: string }) {
  return (
    <group position={[0, 0, -0.58]}>
      {/* Trụ thủy lực & đế sao 5 chấu */}
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.05, 0.36, 12]} />
        <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.3} />
      </mesh>
      {[0, 1, 2, 3, 4].map((idx) => {
        const ang = (idx * Math.PI * 2) / 5;
        return (
          <mesh
            key={idx}
            position={[Math.sin(ang) * 0.16, 0.05, Math.cos(ang) * 0.16]}
            rotation={[0, ang, 0]}
            castShadow
          >
            <boxGeometry args={[0.04, 0.04, 0.32]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
          </mesh>
        );
      })}
      {/* Đệm ngồi */}
      <mesh position={[0, 0.44, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.08, 0.48]} />
        <meshStandardMaterial color="#1E293B" roughness={0.6} />
      </mesh>
      {/* Tựa lưng công thái học */}
      <mesh position={[0, 0.84, -0.22]} rotation={[-0.1, 0, 0]} castShadow>
        <boxGeometry args={[0.46, 0.7, 0.07]} />
        <meshStandardMaterial color="#1E293B" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.88, -0.26]} rotation={[-0.1, 0, 0]}>
        <boxGeometry args={[0.26, 0.48, 0.02]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.6} />
      </mesh>
      {/* Tay vịn trái/phải */}
      <mesh position={[-0.27, 0.62, 0]} castShadow>
        <boxGeometry args={[0.05, 0.04, 0.34]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0.27, 0.62, 0]} castShadow>
        <boxGeometry args={[0.05, 0.04, 0.34]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  );
}

export const AgentStation3D: React.FC<AgentStation3DProps> = React.memo(
  ({
    config,
    status,
    isSelected,
    isHovered,
    show3DLabels = true,
    colorMode = 'dark',
    onSelect,
    onFocusAgent,
    onHover,
  }) => {
    const isLight = colorMode === 'light';
    const torsoGroupRef = useRef<THREE.Group>(null);
    const headRef = useRef<THREE.Group>(null);
    const leftArmRef = useRef<THREE.Group>(null);
    const rightArmRef = useRef<THREE.Group>(null);
    const thinkHaloRef = useRef<THREE.Mesh>(null);
    const statusRingRef = useRef<THREE.Mesh>(null);
    const pulseRingARef = useRef<THREE.Mesh>(null);
    const pulseRingBRef = useRef<THREE.Mesh>(null);

    const statusRingMat = useMemo(
      () =>
        new THREE.MeshBasicMaterial({
          color: config.color,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
        }),
      [config.color],
    );

    const pulseMatA = useMemo(
      () =>
        new THREE.MeshBasicMaterial({
          color: '#22D3EE',
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        }),
      [],
    );

    const pulseMatB = useMemo(
      () =>
        new THREE.MeshBasicMaterial({
          color: config.color,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        }),
      [config.color],
    );

    useEffect(() => {
      return () => {
        statusRingMat.dispose();
        pulseMatA.dispose();
        pulseMatB.dispose();
      };
    }, [statusRingMat, pulseMatA, pulseMatB]);

    const effectiveVisualState: AgentState = status.isSpeaking
      ? 'speaking'
      : status.state;

    useFrame(({ clock }) => {
      const t = clock.getElapsedTime();

      if (
        torsoGroupRef.current &&
        headRef.current &&
        leftArmRef.current &&
        rightArmRef.current
      ) {
        const st = status.state;
        if (st === 'error') {
          torsoGroupRef.current.position.x = Math.sin(t * 44) * 0.032;
          torsoGroupRef.current.position.y = Math.abs(Math.sin(t * 14)) * 0.02;
          headRef.current.rotation.y = Math.sin(t * 18) * 0.18;
          headRef.current.rotation.z = Math.sin(t * 36) * 0.14;
          leftArmRef.current.rotation.x = -1.6 + Math.sin(t * 20) * 0.22;
          rightArmRef.current.rotation.x = -1.6 - Math.sin(t * 20) * 0.22;
        } else if (st === 'thinking') {
          torsoGroupRef.current.position.x = 0;
          torsoGroupRef.current.position.y = Math.sin(t * 2.4) * 0.015;
          headRef.current.rotation.y = Math.sin(t * 1.9) * 0.25;
          headRef.current.rotation.z = Math.sin(t * 1.4) * 0.09;
          leftArmRef.current.rotation.x = -0.75;
          rightArmRef.current.rotation.x = -1.1 + Math.sin(t * 3.5) * 0.1;
        } else if (st === 'working') {
          torsoGroupRef.current.position.x = 0;
          torsoGroupRef.current.position.y = Math.sin(t * 4) * 0.015;
          headRef.current.rotation.y = Math.sin(t * 2.8) * 0.12;
          headRef.current.rotation.z = 0;
          leftArmRef.current.rotation.x = -1.05 + Math.sin(t * 15) * 0.16;
          rightArmRef.current.rotation.x = -1.05 + Math.cos(t * 15) * 0.16;
        } else if (st === 'handoff') {
          torsoGroupRef.current.position.x = 0;
          torsoGroupRef.current.position.y = 0.03;
          headRef.current.rotation.y = 0;
          headRef.current.rotation.z = 0;
          leftArmRef.current.rotation.x = -1.45;
          rightArmRef.current.rotation.x = -1.45;
        } else if (st === 'done') {
          torsoGroupRef.current.position.x = 0;
          torsoGroupRef.current.position.y = Math.abs(Math.sin(t * 4)) * 0.04;
          headRef.current.rotation.y = Math.sin(t * 2) * 0.15;
          leftArmRef.current.rotation.x = -2.35;
          rightArmRef.current.rotation.x = -2.35;
        } else {
          torsoGroupRef.current.position.x = 0;
          torsoGroupRef.current.position.y = Math.sin(t * 1.6 + config.stepNumber) * 0.012;
          headRef.current.rotation.y = Math.sin(t * 0.7 + config.stepNumber) * 0.15;
          headRef.current.rotation.z = 0;
          leftArmRef.current.rotation.x = -0.82 + Math.sin(t * 1.4) * 0.04;
          rightArmRef.current.rotation.x = -0.82 - Math.sin(t * 1.4) * 0.04;
        }

        if (status.isSpeaking) {
          const speakScale = 1 + Math.sin(t * 16) * 0.05;
          headRef.current.scale.set(speakScale, speakScale, speakScale);
          headRef.current.rotation.x = Math.sin(t * 8) * 0.08;
        } else {
          headRef.current.scale.set(1, 1, 1);
          headRef.current.rotation.x = 0;
        }
      }

      if (thinkHaloRef.current) {
        thinkHaloRef.current.visible = status.state === 'thinking';
        thinkHaloRef.current.rotation.z = t * 2.4;
      }

      if (statusRingRef.current) {
        statusRingRef.current.rotation.z = t * (status.state === 'working' ? 1.4 : 0.35);
        const pulse =
          status.state === 'working' || status.state === 'thinking'
            ? 0.7 + Math.sin(t * 5) * 0.25
            : isSelected || isHovered
              ? 0.85
              : 0.34;
        statusRingMat.opacity = pulse;
      }

      if (pulseRingARef.current && pulseRingBRef.current) {
        if (status.isSpeaking) {
          const p1 = (t * 1.15) % 1;
          const p2 = (t * 1.15 + 0.5) % 1;
          const s1 = 1 + p1 * 1.35;
          const s2 = 1 + p2 * 1.35;
          pulseRingARef.current.scale.set(s1, s1, 1);
          pulseRingBRef.current.scale.set(s2, s2, 1);
          pulseMatA.opacity = (1 - p1) * 0.85;
          pulseMatB.opacity = (1 - p2) * 0.65;
        } else {
          pulseMatA.opacity = 0;
          pulseMatB.opacity = 0;
        }
      }
    });

    const handleClick = (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onSelect(config.id);
    };

    const handleDoubleClick = (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onSelect(config.id);
      onFocusAgent?.(config.id);
    };

    const handleOver = (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
      onHover(config.id);
    };

    const handleOut = () => {
      document.body.style.cursor = 'auto';
      onHover(null);
    };

    return (
      <group
        position={config.position}
        rotation={[0, config.rotationY, 0]}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
      >
        {/* Bệ tròn trạm làm việc bên trong phòng */}
        <mesh position={[0, 0.03, -0.05]} receiveShadow>
          <cylinderGeometry args={[1.65, 1.78, 0.05, 36]} />
          <meshStandardMaterial
            color={
              isLight
                ? isSelected
                  ? '#BAE6FD'
                  : '#E2E8F0'
                : isSelected
                  ? '#1E3454'
                  : '#131D2E'
            }
            metalness={isLight ? 0.15 : 0.5}
            roughness={0.45}
          />
        </mesh>

        {/* Vòng trạng thái */}
        <mesh
          ref={statusRingRef}
          position={[0, 0.065, -0.05]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={statusRingMat}
        >
          <ringGeometry args={[1.55, 1.66, 48]} />
        </mesh>

        {/* Vòng sóng âm khi Agent đang nói */}
        <mesh
          ref={pulseRingARef}
          position={[0, 0.075, -0.05]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={pulseMatA}
        >
          <ringGeometry args={[1.3, 1.44, 40]} />
        </mesh>
        <mesh
          ref={pulseRingBRef}
          position={[0, 0.08, -0.05]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={pulseMatB}
        >
          <ringGeometry args={[1.3, 1.44, 40]} />
        </mesh>

        {/* Bàn máy tính + Màn hình + PC + Bàn phím + Chuột */}
        <ComputerWorkstation3D
          agentId={config.id}
          accentColor={config.color}
          agentState={status.state}
          isLight={isLight}
        />

        {/* Ghế công thái học */}
        <OfficeChair3D accentColor={config.color} />

        {/* Nhân vật AI Agent đang ngồi làm việc trước máy tính */}
        <group position={[0, 0, -0.5]}>
          {/* Đùi & cẳng chân ngồi trên ghế */}
          <mesh position={[-0.12, 0.49, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.24, 6, 10]} />
            <meshStandardMaterial color="#1E293B" roughness={0.6} />
          </mesh>
          <mesh position={[0.12, 0.49, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.24, 6, 10]} />
            <meshStandardMaterial color="#1E293B" roughness={0.6} />
          </mesh>
          <mesh position={[-0.12, 0.26, 0.27]} castShadow>
            <capsuleGeometry args={[0.065, 0.3, 6, 10]} />
            <meshStandardMaterial color="#334155" roughness={0.6} />
          </mesh>
          <mesh position={[0.12, 0.26, 0.27]} castShadow>
            <capsuleGeometry args={[0.065, 0.3, 6, 10]} />
            <meshStandardMaterial color="#334155" roughness={0.6} />
          </mesh>

          <group ref={torsoGroupRef}>
            {/* Áo khoác công nghệ của Agent */}
            <mesh position={[0, 0.82, 0]} castShadow>
              <capsuleGeometry args={[0.21, 0.36, 8, 16]} />
              <meshStandardMaterial
                color="#1E293B"
                emissive={config.color}
                emissiveIntensity={status.state === 'working' ? 0.42 : 0.2}
                metalness={0.4}
                roughness={0.35}
              />
            </mesh>
            {/* Lõi logo phát sáng trước ngực */}
            <mesh position={[0, 0.88, 0.19]}>
              <octahedronGeometry args={[0.065, 0]} />
              <meshBasicMaterial color={config.color} />
            </mesh>
            {/* Cổ */}
            <mesh position={[0, 1.12, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.085, 0.12, 12]} />
              <meshStandardMaterial color="#CBD5E1" roughness={0.45} />
            </mesh>

            {/* Đầu Agent + Mắt/Visor + Tai nghe Headset có mic */}
            <group ref={headRef} position={[0, 1.32, 0.02]}>
              <mesh castShadow>
                <sphereGeometry args={[0.185, 22, 22]} />
                <meshStandardMaterial
                  color="#E2E8F0"
                  metalness={0.25}
                  roughness={0.3}
                />
              </mesh>
              {/* Kính Visor / Đôi mắt phát sáng hướng về màn hình (+Z) */}
              <mesh position={[0, 0.015, 0.145]}>
                <boxGeometry args={[0.24, 0.075, 0.06]} />
                <meshStandardMaterial
                  color="#0F172A"
                  emissive={
                    status.state === 'error'
                      ? '#EF4444'
                      : status.state === 'thinking'
                        ? '#FBBF24'
                        : config.color
                  }
                  emissiveIntensity={
                    status.isSpeaking || status.state === 'error' ? 1.15 : 0.6
                  }
                />
              </mesh>
              {/* Vòng chụp tai nghe (Headset) */}
              <mesh position={[0, 0.06, 0]} rotation={[0, 0, Math.PI / 2]}>
                <torusGeometry args={[0.195, 0.022, 8, 24, Math.PI]} />
                <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.3} />
              </mesh>
              <mesh position={[-0.195, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.065, 0.065, 0.045, 14]} />
                <meshStandardMaterial
                  color="#0F172A"
                  emissive={config.color}
                  emissiveIntensity={status.isSpeaking ? 0.95 : 0.35}
                />
              </mesh>
              <mesh position={[0.195, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.065, 0.065, 0.045, 14]} />
                <meshStandardMaterial
                  color="#0F172A"
                  emissive={config.color}
                  emissiveIntensity={status.isSpeaking ? 0.95 : 0.35}
                />
              </mesh>
              {/* Cần micro phát sáng khi nói */}
              <mesh position={[0.15, -0.05, 0.11]} rotation={[0.2, -0.5, 0]}>
                <boxGeometry args={[0.015, 0.015, 0.18]} />
                <meshBasicMaterial color={status.isSpeaking ? '#22D3EE' : '#64748B'} />
              </mesh>
            </group>

            {/* Vòng suy nghĩ xoay phía trên đầu khi state === 'thinking' */}
            <mesh
              ref={thinkHaloRef}
              position={[0, 1.62, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              visible={false}
            >
              <torusGeometry args={[0.24, 0.016, 8, 28]} />
              <meshBasicMaterial color="#FBBF24" />
            </mesh>

            {/* Tay trái & tay phải vươn tới bàn phím */}
            <group ref={leftArmRef} position={[-0.24, 0.96, 0.03]}>
              <mesh position={[0, -0.18, 0.08]} rotation={[0.35, 0, 0]} castShadow>
                <capsuleGeometry args={[0.055, 0.28, 6, 10]} />
                <meshStandardMaterial color="#334155" roughness={0.45} />
              </mesh>
            </group>
            <group ref={rightArmRef} position={[0.24, 0.96, 0.03]}>
              <mesh position={[0, -0.18, 0.08]} rotation={[0.35, 0, 0]} castShadow>
                <capsuleGeometry args={[0.055, 0.28, 6, 10]} />
                <meshStandardMaterial color="#334155" roughness={0.45} />
              </mesh>
            </group>
          </group>
        </group>

        {/* Bảng tên tiếng Việt nổi + Badge hàng đợi + Tooltip khi hover */}
        {show3DLabels && (
          <Html
            position={[0, 2.25, -0.25]}
            center
            distanceFactor={15}
            zIndexRange={[4, 0]}
            style={{ pointerEvents: 'none', userSelect: 'none' }}
          >
            <div className="flex flex-col items-center gap-1 whitespace-nowrap">
              {status.state === 'thinking' && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-black tracking-widest bg-amber-400 text-slate-950 shadow-lg border border-amber-200 animate-bounce">
                  •••
                </span>
              )}
              {status.state === 'error' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white shadow-lg border border-rose-300 animate-pulse">
                  ⚠ Sự cố · Lỗi
                </span>
              )}
              {status.queueCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/90 text-slate-950 shadow-md border border-amber-200/60">
                  Chờ: {status.queueCount}
                </span>
              )}
              <div
                className="px-2.5 py-1 rounded-lg backdrop-blur-md text-xs font-semibold flex items-center gap-1.5 shadow-lg transition-transform"
                style={{
                  background: isLight
                    ? isSelected
                      ? 'rgba(224, 242, 254, 0.94)'
                      : 'rgba(255, 255, 255, 0.88)'
                    : isSelected
                      ? 'rgba(14, 24, 42, 0.72)'
                      : 'rgba(10, 15, 25, 0.56)',
                  border: `1px solid ${isSelected || isHovered ? config.color : isLight ? 'rgba(15,23,42,0.22)' : 'rgba(148,163,184,0.32)'}`,
                  color: isLight ? '#0F172A' : '#F8FAFC',
                }}
              >
                <span
                  className="inline-block w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: STATE_DOT_COLOR[effectiveVisualState],
                    boxShadow: `0 0 8px ${STATE_DOT_COLOR[effectiveVisualState]}`,
                  }}
                />
                <span>
                  {config.stepNumber}. {config.nameVi}
                </span>
              </div>

              <div
                className="px-2 py-0.5 rounded backdrop-blur-md text-[10px]"
                style={{
                  background: isLight ? 'rgba(255, 255, 255, 0.86)' : 'rgba(10, 15, 25, 0.6)',
                  border: isLight ? '1px solid rgba(15, 23, 42, 0.16)' : '1px solid rgba(148, 163, 184, 0.25)',
                  color: isLight ? '#334155' : '#E2E8F0',
                }}
              >
                {STATE_LABEL_VI[effectiveVisualState]}
                {status.activeTaskTitle ? ` · ${status.activeTaskTitle.slice(0, 20)}` : ''}
              </div>

              {isHovered && (
                <div className="mt-1 px-2.5 py-1.5 rounded-md bg-slate-950/80 backdrop-blur-md border border-cyan-500/40 text-[10px] text-slate-200 max-w-[235px] whitespace-normal text-center shadow-xl">
                  <div className="font-semibold text-cyan-300">{config.roleSubtitle}</div>
                  <div className="text-[9px] text-slate-400 mt-0.5">
                    Nhấp đúp để phóng to vào phòng làm việc
                  </div>
                  {status.lastOutputPreview && (
                    <div className="text-slate-300 mt-1 line-clamp-2">
                      {status.lastOutputPreview}
                    </div>
                  )}
                </div>
              )}
            </div>
          </Html>
        )}
      </group>
    );
  },
);

AgentStation3D.displayName = 'AgentStation3D';
