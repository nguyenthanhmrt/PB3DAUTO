import { describe, expect, it } from 'vitest';
import {
  buildConsultationMarkdownReport,
  buildDispatchPromptFromConsultation,
  computeConsultationReadiness,
  createInitialConsultationState,
  generateConsultationProposal,
} from '../consultationWorkflow';

describe('consultationWorkflow helpers', () => {
  it('computes consultation readiness cleanly for incomplete vs complete records', () => {
    const [demo1, demo2] = createInitialConsultationState();
    const r1 = computeConsultationReadiness(demo1);
    const r2 = computeConsultationReadiness(demo2);

    expect(r1.fieldsComplete).toBe(true);
    expect(r1.completedChecklist).toBe(5);
    expect(r1.readyForHandoff).toBe(true);
    expect(r1.percent).toBeGreaterThanOrEqual(85);

    expect(r2.completedChecklist).toBe(2);
    expect(r2.readyForHandoff).toBe(false);
  });

  it('generates tailored proposals for different service types', () => {
    const [androidRec] = createInitialConsultationState();
    const androidProposal = generateConsultationProposal(androidRec);
    expect(androidProposal.buildingFloorLabel).toContain('Tầng 1');
    expect(androidProposal.deliverables.some((d) => d.includes('.apk'))).toBe(true);

    const maintenanceProposal = generateConsultationProposal({
      ...androidRec,
      serviceType: 'maintenance_service',
      budgetTier: 'enterprise',
      desiredWeeks: 2,
    });
    expect(maintenanceProposal.suggestedWarrantyTier).toBe('vip');
    expect(maintenanceProposal.deliverables.some((d) => d.includes('SLA'))).toBe(
      true,
    );
  });

  it('builds structured dispatch prompt and markdown brief cleanly', () => {
    const [demo1] = createInitialConsultationState();
    const prompt = buildDispatchPromptFromConsultation(demo1);
    expect(prompt).toContain(demo1.code);
    expect(prompt).toContain(demo1.projectTitle);
    expect(prompt).toContain('9 AI AGENTS');

    const md = buildConsultationMarkdownReport(demo1);
    expect(md).toContain('# HỒ SƠ TƯ VẤN & TIẾP NHẬN');
    expect(md).toContain('Checklist khảo sát tư vấn');
  });
});
