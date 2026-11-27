import { describe, expect, it } from 'vitest';
import {
  BUILTIN_COMPANY_SKILLS,
  getSkillsForAgent,
  selectRelevantSkillsForTask,
} from '../../agents/companySkills';
import { createDefaultProviderConfig } from '../../agents/departmentConfig';
import { AGENT_PIPELINE_ORDER, PipelineTask } from '../../types/agent';
import { buildAntigravityMasterPrompt } from '../antigravityExporter';
// @ts-expect-error ESM script module without .d.ts
import { scanInstalledSkills } from '../../../scripts/skill-registry.js';

function makeTask(overrides: Partial<PipelineTask> = {}): PipelineTask {
  return {
    id: 'task-skill-1',
    title: 'Ứng dụng Mobile Thiết Kế UI & CameraX',
    prompt: 'Thiết kế giao diện mobile UI/UX mượt mà edge-to-edge và tích hợp CameraX quét QR.',
    targetPlatform: 'android',
    createdAt: 1700000000000,
    startedAt: null,
    completedAt: null,
    status: 'queued',
    currentStepIndex: 0,
    currentAgentId: null,
    steps: {},
    qualityScore: null,
    ...overrides,
  };
}

describe('companySkills & skill-registry', () => {
  it('contains all 51 unique skills and assigns skills to every one of the 9 agents', () => {
    expect(BUILTIN_COMPANY_SKILLS.length).toBe(51);
    const ids = new Set(BUILTIN_COMPANY_SKILLS.map((s) => s.id));
    expect(ids.size).toBe(51);

    for (const agentId of AGENT_PIPELINE_ORDER) {
      const assigned = getSkillsForAgent(agentId);
      expect(assigned.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('routes relevant skills per agent and honors disabledSkillIds / enabled=false', () => {
    const uiTask = makeTask();
    const uiSkills = selectRelevantSkillsForTask({
      agentId: 'UiAgent',
      task: uiTask,
      limit: 5,
    }).map((s) => s.id);
    expect(uiSkills).toContain('mobile-app-ui-design');
    expect(uiSkills).toContain('edge-to-edge');

    const lucianSkills = selectRelevantSkillsForTask({
      agentId: 'UiAgent',
      task: makeTask({ prompt: 'Dùng lucian-uxui tạo dashboard landing UI chuyên nghiệp' }),
      limit: 5,
    }).map((s) => s.id);
    expect(lucianSkills).toContain('lucian-uxui');

    const camSkills = selectRelevantSkillsForTask({
      agentId: 'CoderAgent',
      task: uiTask,
      limit: 5,
    }).map((s) => s.id);
    expect(camSkills).toContain('camerax');

    const qaSkills = selectRelevantSkillsForTask({
      agentId: 'QaAgent',
      task: makeTask({ prompt: 'Kiểm thử unit test và bảo mật quyền AndroidManifest' }),
      limit: 5,
    }).map((s) => s.id);
    expect(qaSkills).toContain('testing-setup');
    expect(qaSkills).toContain('android-permissions-security');

    const gitSkills = selectRelevantSkillsForTask({
      agentId: 'GitHubAgent',
      task: uiTask,
      limit: 5,
    }).map((s) => s.id);
    expect(gitSkills).toContain('git-commit-formatter');

    const cfg = createDefaultProviderConfig();
    expect(cfg.skills.enabled).toBe(true);
    expect(
      selectRelevantSkillsForTask({
        agentId: 'UiAgent',
        task: uiTask,
        skillsConfig: { ...cfg.skills, enabled: false },
      }),
    ).toEqual([]);

    const withoutUiDesign = selectRelevantSkillsForTask({
      agentId: 'UiAgent',
      task: uiTask,
      skillsConfig: { ...cfg.skills, disabledSkillIds: ['mobile-app-ui-design'] },
    }).map((s) => s.id);
    expect(withoutUiDesign).not.toContain('mobile-app-ui-design');
  });

  it('filters out irrelevant Android/car/XR/GCP skills for Windows desktop/web apps', () => {
    const winTask = makeTask({
      id: 'task-win-1',
      title: 'Tách Ảnh Studio',
      prompt: 'Ứng dụng tách nền hình ảnh như remove.bg cho Windows desktop',
      targetPlatform: 'windows',
    });

    const agSkills = selectRelevantSkillsForTask({
      agentId: 'AntigravityAgent',
      task: winTask,
      limit: 5,
    }).map((s) => s.id);

    expect(agSkills).toContain('lucian-uxui');
    expect(agSkills).toContain('testing-setup');
    expect(agSkills).not.toContain('agp-9-upgrade');
    expect(agSkills).not.toContain('android-for-cars-parked-apps');
    expect(agSkills).not.toContain('display-glasses-with-jetpack-compose-glimmer');
    expect(agSkills).not.toContain('always-verify-gcp');
    expect(agSkills).not.toContain('credential-holder');

    const handoff = buildAntigravityMasterPrompt(winTask, 'Phiên Windows');
    expect(handoff).toContain('lucian-uxui');
    expect(handoff).not.toContain('android-for-cars-parked-apps');
    expect(handoff).not.toContain('always-verify-gcp');
  });

  it('injects matched company skills and SKILL.md paths into ANTIGRAVITY_HANDOFF.md', () => {
    const prompt = buildAntigravityMasterPrompt(makeTask(), 'Phiên Skills');
    expect(prompt).toContain('Kỹ Năng Chuyên Môn Công Ty Áp Dụng');
    expect(prompt).toContain('mobile-app-ui-design');
    expect(prompt).toContain('SKILL.md');
  });

  it('scans all 51 installed SKILL.md files from global Antigravity skills folder', () => {
    const { skills } = scanInstalledSkills() as {
      skills: Array<{ id: string; description: string; skillFilePath?: string }>;
    };
    expect(skills.length).toBeGreaterThanOrEqual(51);
    const uiSkill = skills.find((s) => s.id === 'mobile-app-ui-design');
    expect(uiSkill).toBeDefined();
    expect(uiSkill?.description.length).toBeGreaterThan(20);
    expect(uiSkill?.skillFilePath).toContain('SKILL.md');

    const lucianSkill = skills.find((s) => s.id === 'lucian-uxui');
    expect(lucianSkill).toBeDefined();
    expect(lucianSkill?.description.length).toBeGreaterThan(20);
    expect(lucianSkill?.skillFilePath).toContain('SKILL.md');
  });
});
