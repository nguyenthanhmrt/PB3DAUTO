import { describe, expect, it } from 'vitest';
import { AGENTS_LIST, CAMERA_PRESETS } from '../../agents/departmentConfig';
import { AGENT_PIPELINE_ORDER, AgentId } from '../../types/agent';
import { BUILDING_FLOORS_META } from '../BuildingFloors3D';
import {
  ATRIUM_RING_STOPS,
  CORNER_AMENITY_ZONES,
  OFFICE_FLOOR_BOUNDS,
  OFFICE_ROOM_SPECS,
  validateOfficeLayout,
} from '../officeLayout';

describe('officeLayout 9-room 3D floorplan integrity', () => {
  it('defines all 9 agent rooms with zero overlaps and full clearance', () => {
    expect(OFFICE_ROOM_SPECS.length).toBe(9);
    const agentPosMap: Partial<Record<AgentId, [number, number, number]>> = {};
    for (const ag of AGENTS_LIST) {
      agentPosMap[ag.id] = ag.position;
    }

    const result = validateOfficeLayout(agentPosMap, 0.25, 0.7);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.minRoomGap).toBeGreaterThanOrEqual(0.25);
  });

  it('places all 4 corner amenity zones cleanly inside floor bounds', () => {
    expect(CORNER_AMENITY_ZONES.length).toBe(4);
    for (const zone of CORNER_AMENITY_ZONES) {
      expect(zone.xMin).toBeGreaterThanOrEqual(OFFICE_FLOOR_BOUNDS.xMin);
      expect(zone.xMax).toBeLessThanOrEqual(OFFICE_FLOOR_BOUNDS.xMax);
      expect(zone.zMin).toBeGreaterThanOrEqual(OFFICE_FLOOR_BOUNDS.zMin);
      expect(zone.zMax).toBeLessThanOrEqual(OFFICE_FLOOR_BOUNDS.zMax);
    }
  });

  it('routes manager atrium patrol stops for all 9 agents outside room interiors', () => {
    const ids = new Set(ATRIUM_RING_STOPS.map((s) => s.agentId));
    expect(ATRIUM_RING_STOPS.length).toBe(9);
    for (const id of AGENT_PIPELINE_ORDER) {
      expect(ids.has(id)).toBe(true);
    }

    for (const stop of ATRIUM_RING_STOPS) {
      const [sx, sz] = stop.pos;
      for (const room of OFFICE_ROOM_SPECS) {
        const strictlyInsideRoom =
          sx > room.xMin && sx < room.xMax && sz > room.zMin && sz < room.zMax;
        expect(strictlyInsideRoom).toBe(false);
      }
    }
  });

  it('defines 4 specialized company floors mapped cleanly to camera presets', () => {
    expect(BUILDING_FLOORS_META.map((f) => f.level)).toEqual([1, 2, 3, 4]);
    expect(BUILDING_FLOORS_META.map((f) => f.baseY)).toEqual([0, 4.2, 8.4, 12.6]);
    expect(BUILDING_FLOORS_META[0].titleVi).toContain('ANDROID');
    expect(BUILDING_FLOORS_META[1].titleVi).toContain('WINDOWS');
    expect(BUILDING_FLOORS_META[2].titleVi).toContain('WEBSITE');
    expect(BUILDING_FLOORS_META[3].titleVi).toContain('XUẤT BẢN');

    const presetIds = new Set(CAMERA_PRESETS.map((p) => p.id));
    for (const floor of BUILDING_FLOORS_META) {
      expect(presetIds.has(floor.presetId)).toBe(true);
    }
  });
});
