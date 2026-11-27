import { AGENT_PIPELINE_ORDER, AgentId } from '../types/agent';

export const OFFICE_FLOOR_BOUNDS = {
  xMin: -11.8,
  xMax: 11.8,
  zMin: -9.8,
  zMax: 9.8,
} as const;

export const CENTRAL_CORE_RADIUS = 2.4;

export interface RectBounds2D {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

export interface OfficeRoomSpec extends RectBounds2D {
  agentId: AgentId;
  roomLabel: string;
  titleVi: string;
  color: string;
  doorSide: 'east' | 'west' | 'south' | 'north';
  doorCenter: number;
  doorWidth: number;
  agentPos: [number, number, number];
}

export interface CornerAmenityZone extends RectBounds2D {
  id: 'pantry' | 'meeting' | 'archive' | 'lounge';
  label: string;
  center: [number, number, number];
}

export interface AtriumRingStop {
  agentId: AgentId;
  pos: [number, number];
  lookAt: [number, number];
  label: string;
}

export const OFFICE_ROOM_SPECS: OfficeRoomSpec[] = [
  {
    agentId: 'IdeaAgent',
    roomLabel: 'PHÒNG 01',
    titleVi: 'Ý Tưởng',
    color: '#00E5FF',
    xMin: -11.6,
    xMax: -6.2,
    zMin: 0.6,
    zMax: 5.0,
    doorSide: 'east',
    doorCenter: 2.8,
    doorWidth: 2.1,
    agentPos: [-8.6, 0, 2.8],
  },
  {
    agentId: 'EditorAgent',
    roomLabel: 'PHÒNG 02',
    titleVi: 'Biên Tập',
    color: '#FFB300',
    xMin: -11.6,
    xMax: -6.2,
    zMin: -5.0,
    zMax: -0.6,
    doorSide: 'east',
    doorCenter: -2.8,
    doorWidth: 2.1,
    agentPos: [-8.6, 0, -2.8],
  },
  {
    agentId: 'CoderAgent',
    roomLabel: 'PHÒNG 03',
    titleVi: 'Kiến Trúc Lõi',
    color: '#2979FF',
    xMin: -5.6,
    xMax: -0.3,
    zMin: -9.6,
    zMax: -5.2,
    doorSide: 'south',
    doorCenter: -2.95,
    doorWidth: 2.1,
    agentPos: [-2.95, 0, -7.4],
  },
  {
    agentId: 'UiAgent',
    roomLabel: 'PHÒNG 04',
    titleVi: 'Giao Diện',
    color: '#E040FB',
    xMin: 0.3,
    xMax: 5.6,
    zMin: -9.6,
    zMax: -5.2,
    doorSide: 'south',
    doorCenter: 2.95,
    doorWidth: 2.1,
    agentPos: [2.95, 0, -7.4],
  },
  {
    agentId: 'IntegratorAgent',
    roomLabel: 'PHÒNG 05',
    titleVi: 'Hợp Nhất',
    color: '#00E676',
    xMin: 6.2,
    xMax: 11.6,
    zMin: -5.0,
    zMax: -0.6,
    doorSide: 'west',
    doorCenter: -2.8,
    doorWidth: 2.1,
    agentPos: [8.6, 0, -2.8],
  },
  {
    agentId: 'AntigravityAgent',
    roomLabel: 'PHÒNG 06',
    titleVi: 'Antigravity Auto-Code',
    color: '#A78BFA',
    xMin: 6.2,
    xMax: 11.6,
    zMin: 0.6,
    zMax: 5.0,
    doorSide: 'west',
    doorCenter: 2.8,
    doorWidth: 2.1,
    agentPos: [8.6, 0, 2.8],
  },
  {
    agentId: 'QaAgent',
    roomLabel: 'PHÒNG 07',
    titleVi: 'Kiểm Thử QA',
    color: '#FF5252',
    xMin: 2.3,
    xMax: 6.6,
    zMin: 5.4,
    zMax: 9.6,
    doorSide: 'north',
    doorCenter: 4.45,
    doorWidth: 2.0,
    agentPos: [4.45, 0, 7.5],
  },
  {
    agentId: 'ReviewAgent',
    roomLabel: 'PHÒNG 08',
    titleVi: 'Tổng Duyệt',
    color: '#F59E0B',
    xMin: -2.0,
    xMax: 2.0,
    zMin: 5.4,
    zMax: 9.6,
    doorSide: 'north',
    doorCenter: 0,
    doorWidth: 2.0,
    agentPos: [0, 0, 7.5],
  },
  {
    agentId: 'GitHubAgent',
    roomLabel: 'PHÒNG 09',
    titleVi: 'Phát Hành GitHub',
    color: '#ECEFF1',
    xMin: -6.6,
    xMax: -2.3,
    zMin: 5.4,
    zMax: 9.6,
    doorSide: 'north',
    doorCenter: -4.45,
    doorWidth: 2.0,
    agentPos: [-4.45, 0, 7.5],
  },
];

export const OFFICE_ROOMS_BY_AGENT: Record<AgentId, OfficeRoomSpec> =
  OFFICE_ROOM_SPECS.reduce(
    (acc, room) => {
      acc[room.agentId] = room;
      return acc;
    },
    {} as Record<AgentId, OfficeRoomSpec>,
  );

export const CORNER_AMENITY_ZONES: CornerAmenityZone[] = [
  {
    id: 'pantry',
    label: 'Pantry & Cà Phê',
    xMin: -11.6,
    xMax: -6.2,
    zMin: -9.6,
    zMax: -5.6,
    center: [-8.9, 0, -7.6],
  },
  {
    id: 'meeting',
    label: 'Khu Họp Nhanh',
    xMin: 6.2,
    xMax: 11.6,
    zMin: -9.6,
    zMax: -5.6,
    center: [8.9, 0, -7.6],
  },
  {
    id: 'archive',
    label: 'Hồ Sơ & Máy In',
    xMin: -11.6,
    xMax: -7.1,
    zMin: 5.6,
    zMax: 9.6,
    center: [-9.35, 0, 7.6],
  },
  {
    id: 'lounge',
    label: 'Góc Thư Giãn',
    xMin: 7.1,
    xMax: 11.6,
    zMin: 5.6,
    zMax: 9.6,
    center: [9.35, 0, 7.6],
  },
];

export const ATRIUM_RING_STOPS: AtriumRingStop[] = [
  {
    agentId: 'IdeaAgent',
    pos: [-5.0, 2.8],
    lookAt: [-8.6, 2.8],
    label: 'Phòng 01 · Ý Tưởng',
  },
  {
    agentId: 'EditorAgent',
    pos: [-5.0, -2.8],
    lookAt: [-8.6, -2.8],
    label: 'Phòng 02 · Biên Tập',
  },
  {
    agentId: 'CoderAgent',
    pos: [-2.95, -4.1],
    lookAt: [-2.95, -7.4],
    label: 'Phòng 03 · Kiến Trúc Lõi',
  },
  {
    agentId: 'UiAgent',
    pos: [2.95, -4.1],
    lookAt: [2.95, -7.4],
    label: 'Phòng 04 · Giao Diện',
  },
  {
    agentId: 'IntegratorAgent',
    pos: [5.0, -2.8],
    lookAt: [8.6, -2.8],
    label: 'Phòng 05 · Hợp Nhất',
  },
  {
    agentId: 'AntigravityAgent',
    pos: [5.0, 2.8],
    lookAt: [8.6, 2.8],
    label: 'Phòng 06 · Antigravity',
  },
  {
    agentId: 'QaAgent',
    pos: [4.0, 4.2],
    lookAt: [4.45, 7.5],
    label: 'Phòng 07 · Kiểm Thử QA',
  },
  {
    agentId: 'ReviewAgent',
    pos: [0, 4.2],
    lookAt: [0, 7.5],
    label: 'Phòng 08 · Tổng Duyệt',
  },
  {
    agentId: 'GitHubAgent',
    pos: [-4.0, 4.2],
    lookAt: [-4.45, 7.5],
    label: 'Phòng 09 · GitHub',
  },
];

function rectDistance2D(a: RectBounds2D, b: RectBounds2D): number {
  const dx = Math.max(0, a.xMin - b.xMax, b.xMin - a.xMax);
  const dz = Math.max(0, a.zMin - b.zMax, b.zMin - a.zMax);
  return Math.hypot(dx, dz);
}

function rectIntersectsCircle(rect: RectBounds2D, cx: number, cz: number, r: number): boolean {
  const closestX = Math.max(rect.xMin, Math.min(cx, rect.xMax));
  const closestZ = Math.max(rect.zMin, Math.min(cz, rect.zMax));
  return Math.hypot(closestX - cx, closestZ - cz) < r;
}

export interface LayoutValidationResult {
  valid: boolean;
  errors: string[];
  minRoomGap: number;
}

/**
 * Kiểm tra tính toàn vẹn kiến trúc mặt bằng 3D:
 * 9 phòng không chồng lấn, nằm trong sàn, trạm Agent lọt lòng phòng (>= 0.7m),
 * không chạm Lõi Trung Tâm và 4 khu tiện ích góc.
 */
export function validateOfficeLayout(
  agentPositions?: Partial<Record<AgentId, [number, number, number]>>,
  minGapMeters = 0.25,
  minAgentMarginMeters = 0.7,
): LayoutValidationResult {
  const errors: string[] = [];
  let minRoomGap = Infinity;

  if (OFFICE_ROOM_SPECS.length !== AGENT_PIPELINE_ORDER.length) {
    errors.push(
      `Expected ${AGENT_PIPELINE_ORDER.length} rooms, found ${OFFICE_ROOM_SPECS.length}`,
    );
  }

  for (const agentId of AGENT_PIPELINE_ORDER) {
    if (!OFFICE_ROOMS_BY_AGENT[agentId]) {
      errors.push(`Missing room for ${agentId}`);
    }
  }

  for (let i = 0; i < OFFICE_ROOM_SPECS.length; i += 1) {
    const room = OFFICE_ROOM_SPECS[i];

    if (
      room.xMin < OFFICE_FLOOR_BOUNDS.xMin ||
      room.xMax > OFFICE_FLOOR_BOUNDS.xMax ||
      room.zMin < OFFICE_FLOOR_BOUNDS.zMin ||
      room.zMax > OFFICE_FLOOR_BOUNDS.zMax
    ) {
      errors.push(`${room.agentId} exceeds OFFICE_FLOOR_BOUNDS`);
    }

    if (rectIntersectsCircle(room, 0, 0, CENTRAL_CORE_RADIUS)) {
      errors.push(`${room.agentId} intersects CENTRAL_CORE_RADIUS`);
    }

    const pos = agentPositions?.[room.agentId] ?? room.agentPos;
    const [ax, , az] = pos;
    const margin = Math.min(
      ax - room.xMin,
      room.xMax - ax,
      az - room.zMin,
      room.zMax - az,
    );
    if (margin < minAgentMarginMeters) {
      errors.push(
        `${room.agentId} station margin ${margin.toFixed(2)}m < ${minAgentMarginMeters}m`,
      );
    }

    for (let j = i + 1; j < OFFICE_ROOM_SPECS.length; j += 1) {
      const other = OFFICE_ROOM_SPECS[j];
      const gap = rectDistance2D(room, other);
      if (gap < minRoomGap) minRoomGap = gap;
      if (gap < minGapMeters) {
        errors.push(
          `Overlap/gap too small (${gap.toFixed(2)}m < ${minGapMeters}m) between ${room.agentId} and ${other.agentId}`,
        );
      }
    }

    for (const zone of CORNER_AMENITY_ZONES) {
      const gap = rectDistance2D(room, zone);
      if (gap < minGapMeters) {
        errors.push(
          `Room ${room.agentId} overlaps/crowds corner zone ${zone.id} (gap=${gap.toFixed(2)}m)`,
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    minRoomGap: Number.isFinite(minRoomGap) ? minRoomGap : 0,
  };
}
