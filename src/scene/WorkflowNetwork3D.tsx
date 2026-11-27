import React, { useEffect, useMemo, useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AGENTS_BY_ID,
  AGENTS_LIST,
  WORKFLOW_LINK_DESCRIPTIONS,
} from '../agents/departmentConfig';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AgentRuntimeStatus,
  HandoffPacket,
  PipelineTask,
  UiColorMode,
} from '../types/agent';

interface WorkflowNetwork3DProps {
  agentStatuses: Record<AgentId, AgentRuntimeStatus>;
  handoffPackets: HandoffPacket[];
  selectedTask: PipelineTask | null;
  show3DLabels: boolean;
  colorMode: UiColorMode;
}

interface LinkSpec {
  id: string;
  stepIndex: number;
  from: AgentId;
  to: AgentId;
  label: string;
  isPrimary: boolean;
  color: string;
  curve: THREE.CatmullRomCurve3;
  tubeGeo: THREE.TubeGeometry;
  midpoint: THREE.Vector3;
  arrows: Array<{ pos: THREE.Vector3; quat: THREE.Quaternion }>;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const HUB_WAYPOINT = new THREE.Vector3(0, 2.85, 0);
const HUB_CORE_TARGET = new THREE.Vector3(0, 2.25, 0);

function PipelineLink3D({
  link,
  isCompleted,
  isActiveHandoff,
  show3DLabels,
  colorMode,
}: {
  link: LinkSpec;
  isCompleted: boolean;
  isActiveHandoff: boolean;
  show3DLabels: boolean;
  colorMode: UiColorMode;
}) {
  const pulse1Ref = useRef<THREE.Mesh>(null);
  const pulse2Ref = useRef<THREE.Mesh>(null);
  const scratchPos = useMemo(() => new THREE.Vector3(), []);

  const lineColor = isActiveHandoff
    ? '#FFFFFF'
    : isCompleted
      ? '#10B981'
      : link.color;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const speed = isActiveHandoff ? 0.85 : isCompleted ? 0.34 : 0.16;
    const p1 = (t * speed + link.stepIndex * 0.17) % 1;
    const p2 = (p1 + 0.5) % 1;

    if (pulse1Ref.current) {
      link.curve.getPointAt(p1, scratchPos);
      pulse1Ref.current.position.copy(scratchPos);
    }
    if (pulse2Ref.current) {
      link.curve.getPointAt(p2, scratchPos);
      pulse2Ref.current.position.copy(scratchPos);
    }
  });

  const isLight = colorMode === 'light';

  return (
    <group>
      {/* Ống dẫn liên kết thường trực giữa các phòng Agent */}
      <mesh geometry={link.tubeGeo}>
        <meshBasicMaterial
          color={lineColor}
          transparent
          opacity={
            isActiveHandoff
              ? 0.92
              : isCompleted
                ? 0.68
                : link.isPrimary
                  ? isLight
                    ? 0.55
                    : 0.38
                  : 0.24
          }
        />
      </mesh>

      {/* Hai mũi tên 3D chỉ hướng luồng dữ liệu */}
      {link.arrows.map((arrow, idx) => (
        <mesh
          key={idx}
          position={arrow.pos}
          quaternion={arrow.quat}
        >
          <coneGeometry args={[0.095, 0.24, 10]} />
          <meshBasicMaterial
            color={lineColor}
            transparent
            opacity={isActiveHandoff ? 0.98 : isCompleted ? 0.85 : 0.65}
          />
        </mesh>
      ))}

      {/* Hai hạt tín hiệu chạy liên tục dọc tuyến kết nối */}
      <mesh ref={pulse1Ref}>
        <sphereGeometry args={[isActiveHandoff ? 0.11 : 0.075, 10, 10]} />
        <meshBasicMaterial color={isActiveHandoff ? '#FFFFFF' : lineColor} />
      </mesh>
      <mesh ref={pulse2Ref}>
        <sphereGeometry args={[isActiveHandoff ? 0.09 : 0.06, 10, 10]} />
        <meshBasicMaterial color={lineColor} transparent opacity={0.85} />
      </mesh>

      {/* Nhãn thứ tự liên kết B1→B2, B2→B3... */}
      {show3DLabels && link.isPrimary && (
        <Html
          position={[link.midpoint.x, link.midpoint.y + 0.22, link.midpoint.z]}
          center
          distanceFactor={22}
          zIndexRange={[4, 0]}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          <div
            className="px-1.5 py-0.5 rounded text-[9px] font-bold whitespace-nowrap backdrop-blur-md shadow"
            style={{
              background: isActiveHandoff
                ? 'rgba(14, 165, 233, 0.88)'
                : isLight
                  ? 'rgba(255, 255, 255, 0.82)'
                  : 'rgba(10, 18, 32, 0.72)',
              border: `1px solid ${isActiveHandoff ? '#FFFFFF' : lineColor}`,
              color: isActiveHandoff
                ? '#FFFFFF'
                : isLight
                  ? '#0F172A'
                  : '#E2E8F0',
            }}
          >
            {link.label}
          </div>
        </Html>
      )}
    </group>
  );
}

function HubDataBeam({
  agentId,
  color,
  curve,
  tubeGeo,
  active,
}: {
  agentId: AgentId;
  color: string;
  curve: THREE.CatmullRomCurve3;
  tubeGeo: THREE.TubeGeometry;
  active: boolean;
}) {
  const beadRef = useRef<THREE.Mesh>(null);
  const scratchPos = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    if (!active || !beadRef.current) return;
    const p = (clock.getElapsedTime() * 0.95) % 1;
    curve.getPointAt(p, scratchPos);
    beadRef.current.position.copy(scratchPos);
  });

  if (!active) return null;

  return (
    <group key={agentId}>
      <mesh geometry={tubeGeo}>
        <meshBasicMaterial color={color} transparent opacity={0.55} />
      </mesh>
      <mesh ref={beadRef}>
        <sphereGeometry args={[0.11, 12, 12]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
    </group>
  );
}

function RichHandoffPacket3D({
  packet,
  show3DLabels,
  colorMode,
}: {
  packet: HandoffPacket;
  show3DLabels: boolean;
  colorMode: UiColorMode;
}) {
  const cubeGroupRef = useRef<THREE.Group>(null);
  const tail1Ref = useRef<THREE.Mesh>(null);
  const tail2Ref = useRef<THREE.Mesh>(null);
  const posScratch = useMemo(() => new THREE.Vector3(), []);

  const { curve, tubeGeo } = useMemo(() => {
    const fromCfg = AGENTS_BY_ID[packet.fromAgent];
    const toCfg = AGENTS_BY_ID[packet.toAgent];
    const start = new THREE.Vector3(fromCfg.position[0], 1.65, fromCfg.position[2]);
    const end = new THREE.Vector3(toCfg.position[0], 1.65, toCfg.position[2]);
    const c = new THREE.CatmullRomCurve3([start, HUB_WAYPOINT, end]);
    const g = new THREE.TubeGeometry(c, 40, 0.048, 8, false);
    return { curve: c, tubeGeo: g };
  }, [packet.fromAgent, packet.toAgent]);

  useEffect(() => {
    return () => {
      tubeGeo.dispose();
    };
  }, [tubeGeo]);

  useFrame(({ clock }) => {
    const elapsed = Date.now() - packet.startedAt;
    const progress = Math.min(1, Math.max(0, elapsed / packet.durationMs));
    if (cubeGroupRef.current) {
      curve.getPointAt(progress, posScratch);
      cubeGroupRef.current.position.copy(posScratch);
      cubeGroupRef.current.rotation.y = clock.getElapsedTime() * 3.2;
      cubeGroupRef.current.rotation.x = clock.getElapsedTime() * 1.6;
    }
    if (tail1Ref.current) {
      curve.getPointAt(Math.max(0, progress - 0.06), posScratch);
      tail1Ref.current.position.copy(posScratch);
    }
    if (tail2Ref.current) {
      curve.getPointAt(Math.max(0, progress - 0.12), posScratch);
      tail2Ref.current.position.copy(posScratch);
    }
  });

  const fromCfg = AGENTS_BY_ID[packet.fromAgent];
  const toCfg = AGENTS_BY_ID[packet.toAgent];
  const isLight = colorMode === 'light';

  return (
    <group>
      <mesh geometry={tubeGeo}>
        <meshBasicMaterial color={packet.color} transparent opacity={0.55} />
      </mesh>
      <group ref={cubeGroupRef}>
        <mesh>
          <boxGeometry args={[0.28, 0.28, 0.28]} />
          <meshStandardMaterial
            color={packet.color}
            emissive={packet.color}
            emissiveIntensity={1.1}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.26, 0.02, 8, 24]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
        {show3DLabels && (
          <Html
            position={[0, 0.48, 0]}
            center
            distanceFactor={16}
            zIndexRange={[4, 0]}
            style={{ pointerEvents: 'none', userSelect: 'none' }}
          >
            <div
              className="px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shadow-xl backdrop-blur-md"
              style={{
                background: isLight
                  ? 'rgba(255, 255, 255, 0.92)'
                  : 'rgba(8, 15, 28, 0.88)',
                border: `1.5px solid ${packet.color}`,
                color: isLight ? '#0F172A' : '#F8FAFC',
              }}
            >
              B{fromCfg.stepNumber}→B{toCfg.stepNumber} · {packet.payloadSummary.slice(0, 28)}
            </div>
          </Html>
        )}
      </group>
      <mesh ref={tail1Ref}>
        <sphereGeometry args={[0.13, 12, 12]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.8} />
      </mesh>
      <mesh ref={tail2Ref}>
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshBasicMaterial color={packet.color} transparent opacity={0.65} />
      </mesh>
    </group>
  );
}

export const WorkflowNetwork3D: React.FC<WorkflowNetwork3DProps> = ({
  agentStatuses,
  handoffPackets,
  selectedTask,
  show3DLabels,
  colorMode,
}) => {
  const linkSpecs = useMemo<LinkSpec[]>(() => {
    const specs: LinkSpec[] = [];

    const addCurveLink = (
      id: string,
      stepIndex: number,
      fromId: AgentId,
      toId: AgentId,
      label: string,
      isPrimary: boolean,
      archLift: number,
    ) => {
      const fromCfg = AGENTS_BY_ID[fromId];
      const toCfg = AGENTS_BY_ID[toId];
      const start = new THREE.Vector3(fromCfg.position[0], 1.85, fromCfg.position[2]);
      const end = new THREE.Vector3(toCfg.position[0], 1.85, toCfg.position[2]);
      const mid = new THREE.Vector3()
        .addVectors(start, end)
        .multiplyScalar(0.5);
      mid.y += archLift;

      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const tubeGeo = new THREE.TubeGeometry(
        curve,
        32,
        isPrimary ? 0.032 : 0.022,
        8,
        false,
      );

      const arrows = [0.36, 0.68].map((tVal) => {
        const pos = curve.getPointAt(tVal);
        const tangent = curve.getTangentAt(tVal).normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(UP_AXIS, tangent);
        return { pos, quat };
      });

      specs.push({
        id,
        stepIndex,
        from: fromId,
        to: toId,
        label,
        isPrimary,
        color: fromCfg.color,
        curve,
        tubeGeo,
        midpoint: curve.getPointAt(0.5),
        arrows,
      });
    };

    // Chuỗi liên kết chính thuận chiều kim đồng hồ: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9
    for (let i = 0; i < AGENT_PIPELINE_ORDER.length - 1; i += 1) {
      const fromId = AGENT_PIPELINE_ORDER[i];
      const toId = AGENT_PIPELINE_ORDER[i + 1];
      const desc = WORKFLOW_LINK_DESCRIPTIONS[i] || '';
      addCurveLink(
        `${fromId}->${toId}`,
        i,
        fromId,
        toId,
        `${i + 1}→${i + 2}${desc ? ` · ${desc}` : ''}`,
        true,
        0.65,
      );
    }

    // Liên kết hợp nhất phụ từ Kiến Trúc Lõi (3) sang Hợp Nhất (5)
    addCurveLink(
      'CoderAgent->IntegratorAgent',
      2,
      'CoderAgent',
      'IntegratorAgent',
      '3→5 · Hợp nhất Lõi',
      false,
      1.05,
    );

    // Liên kết phản hồi tự sửa lỗi từ Kiểm Thử QA (7) về Antigravity (6)
    addCurveLink(
      'QaAgent->AntigravityAgent',
      5,
      'QaAgent',
      'AntigravityAgent',
      '7→6 · Sửa lỗi QA',
      false,
      0.95,
    );

    // Liên kết yêu cầu chỉnh sửa theo Prompt từ Hội Đồng Tổng Duyệt (8) về Antigravity (6)
    addCurveLink(
      'ReviewAgent->AntigravityAgent',
      6,
      'ReviewAgent',
      'AntigravityAgent',
      '8→6 · Sửa theo Prompt',
      false,
      1.25,
    );

    return specs;
  }, []);

  const hubBeams = useMemo(() => {
    return AGENTS_LIST.map((ag) => {
      const start = new THREE.Vector3(ag.position[0], 1.55, ag.position[2]);
      const mid = new THREE.Vector3(ag.position[0] * 0.5, 2.35, ag.position[2] * 0.5);
      const curve = new THREE.CatmullRomCurve3([start, mid, HUB_CORE_TARGET]);
      const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.026, 8, false);
      return {
        agentId: ag.id,
        color: ag.color,
        curve,
        tubeGeo,
      };
    });
  }, []);

  useEffect(() => {
    return () => {
      for (const link of linkSpecs) {
        link.tubeGeo.dispose();
      }
      for (const beam of hubBeams) {
        beam.tubeGeo.dispose();
      }
    };
  }, [linkSpecs, hubBeams]);

  return (
    <group>
      {/* Mạng lưới liên kết 3D thường trực giữa 9 AI Agents */}
      {linkSpecs.map((link) => {
        const isActiveHandoff = handoffPackets.some(
          (p) => p.fromAgent === link.from && p.toAgent === link.to,
        );
        const isQaLoopLink = link.id === 'QaAgent->AntigravityAgent';
        const isReviewLoopLink = link.id === 'ReviewAgent->AntigravityAgent';
        const isCompleted = isQaLoopLink
          ? Boolean(
              (selectedTask?.qaFixAttempts ?? 0) > 0 &&
                selectedTask?.steps.QaAgent?.status === 'completed',
            )
          : isReviewLoopLink
            ? Boolean((selectedTask?.revisionCount ?? 0) > 0)
            : Boolean(selectedTask?.steps[link.from]?.status === 'completed') &&
              Boolean(selectedTask?.steps[link.to]?.status === 'completed');

        return (
          <PipelineLink3D
            key={link.id}
            link={link}
            isCompleted={isCompleted}
            isActiveHandoff={isActiveHandoff}
            show3DLabels={show3DLabels}
            colorMode={colorMode}
          />
        );
      })}

      {/* Tia kết nối dữ liệu từ Agent đang xử lý về Trung Tâm Điều Phối */}
      {hubBeams.map((beam) => {
        const st = agentStatuses[beam.agentId]?.state;
        const active = st === 'thinking' || st === 'working' || st === 'handoff';
        return (
          <HubDataBeam
            key={beam.agentId}
            agentId={beam.agentId}
            color={beam.color}
            curve={beam.curve}
            tubeGeo={beam.tubeGeo}
            active={active}
          />
        );
      })}

      {/* Các gói dữ liệu Handoff đang bay giữa các Agent */}
      {handoffPackets.map((pkt) => (
        <RichHandoffPacket3D
          key={pkt.id}
          packet={pkt}
          show3DLabels={show3DLabels}
          colorMode={colorMode}
        />
      ))}
    </group>
  );
};
