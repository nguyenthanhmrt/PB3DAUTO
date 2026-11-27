import { AGENTS_BY_ID } from '../agents/departmentConfig';
import {
  AGENT_PIPELINE_ORDER,
  AgentId,
  AgentStepResult,
  PipelineTask,
} from '../types/agent';

export interface StepInputSnapshot {
  inputSourceLabel: string;
  inputSummary: string;
  inputDetail: string;
}

function formatPlatformText(platform: PipelineTask['targetPlatform']): string {
  if (platform === 'android') return 'Android';
  if (platform === 'windows') return 'Windows';
  if (platform === 'web') return 'Web';
  return 'Windows, Android và Web (đa nền tảng)';
}

function truncateText(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

export function buildStepInputSnapshot(
  task: PipelineTask,
  agentId: AgentId,
  previousResults?: Partial<Record<AgentId, AgentStepResult>>,
): StepInputSnapshot {
  const steps = previousResults ?? task.steps;
  const platformText = formatPlatformText(task.targetPlatform);
  const cleanPrompt = task.prompt.trim() || task.title;
  const idx = AGENT_PIPELINE_ORDER.indexOf(agentId);

  if (idx <= 0) {
    return {
      inputSourceLabel: 'Yêu cầu gốc từ Người dùng',
      inputSummary: truncateText(cleanPrompt, 240),
      inputDetail: [
        `Nhiệm vụ: ${task.title}`,
        `Nền tảng mục tiêu: ${platformText}`,
        `Yêu cầu gốc:\n${cleanPrompt}`,
      ].join('\n'),
    };
  }

  const prevAgentId = AGENT_PIPELINE_ORDER[idx - 1];
  const prevCfg = prevAgentId ? AGENTS_BY_ID[prevAgentId] : undefined;
  const prevStep = prevAgentId ? steps[prevAgentId] : undefined;

  const hasRevisionForAgent =
    Boolean(task.latestRevisionPrompt?.trim()) &&
    (agentId === 'AntigravityAgent' ||
      agentId === 'QaAgent' ||
      agentId === 'ReviewAgent');

  const unresolvedQaErrors =
    task.qaVerification &&
    !task.qaVerification.passed &&
    task.qaVerification.errorDetails.length > 0 &&
    (agentId === 'AntigravityAgent' || agentId === 'ReviewAgent')
      ? task.qaVerification.errorDetails
      : [];

  let inputSourceLabel = prevCfg
    ? `B${prevCfg.stepNumber} ${prevCfg.shortName.replace(/^\d+\.\s*/, '')} + Yêu cầu gốc`
    : 'Yêu cầu gốc';

  if (agentId === 'AntigravityAgent') {
    if (hasRevisionForAgent && unresolvedQaErrors.length > 0) {
      inputSourceLabel = 'Prompt Tổng Duyệt B8 + Lỗi QA B7 → B6';
    } else if (hasRevisionForAgent) {
      inputSourceLabel = 'Prompt chỉnh sửa Tổng Duyệt B8 → B6';
    } else if (unresolvedQaErrors.length > 0) {
      inputSourceLabel = 'Lỗi chi tiết QA B7 → B6';
    }
  } else if (hasRevisionForAgent) {
    inputSourceLabel = `${inputSourceLabel} + Prompt B8`;
  }

  let inputSummary: string;
  if (hasRevisionForAgent && task.latestRevisionPrompt) {
    inputSummary = `Prompt chỉnh sửa #${task.revisionCount || 1}: ${truncateText(task.latestRevisionPrompt, 180)}`;
  } else if (unresolvedQaErrors.length > 0) {
    const firstErr = unresolvedQaErrors[0];
    inputSummary = `${unresolvedQaErrors.length} lỗi QA cần xử lý (vd: [${firstErr.code}] ${truncateText(firstErr.message, 120)})`;
  } else if (prevStep?.summary && prevCfg) {
    inputSummary = `Đầu ra B${prevCfg.stepNumber} (${prevCfg.shortName.replace(/^\d+\.\s*/, '')}): ${truncateText(prevStep.summary, 180)}`;
  } else {
    inputSummary = truncateText(cleanPrompt, 200);
  }

  const detailLines: string[] = [
    `Yêu cầu gốc (${platformText}): ${cleanPrompt}`,
  ];

  if (hasRevisionForAgent && task.latestRevisionPrompt) {
    detailLines.push(
      `Prompt chỉnh sửa Tổng Duyệt (Lần #${task.revisionCount || 1}): ${task.latestRevisionPrompt.trim()}`,
    );
  }

  if (unresolvedQaErrors.length > 0) {
    const qaLines = unresolvedQaErrors
      .slice(0, 6)
      .map(
        (ed, errIdx) =>
          `  ${errIdx + 1}. [${ed.code}] ${ed.title}${ed.file ? ` (${ed.file}${ed.line ? `:${ed.line}` : ''})` : ''}: ${ed.message}`,
      );
    detailLines.push(
      `Lỗi QA cần khắc phục (${unresolvedQaErrors.length} lỗi):\n${qaLines.join('\n')}`,
    );
  }

  const inheritedSummaries: string[] = [];
  for (let i = 0; i < idx; i += 1) {
    const priorId = AGENT_PIPELINE_ORDER[i];
    const priorStep = steps[priorId];
    if (!priorStep || priorStep.status !== 'completed' || !priorStep.summary) {
      continue;
    }
    inheritedSummaries.push(
      `  • B${priorStep.stepNumber} (${priorStep.agentNameVi}): ${priorStep.summary}`,
    );
  }

  if (inheritedSummaries.length > 0) {
    detailLines.push(
      `Kế thừa từ các bước trước:\n${inheritedSummaries.join('\n')}`,
    );
  }

  return {
    inputSourceLabel,
    inputSummary,
    inputDetail: detailLines.join('\n\n'),
  };
}

export function extractAnalysisPreview(
  content: string,
  maxLines = 4,
  maxChars = 280,
): string {
  const cleanedLines = content
    .replace(/```[\w-]*\r?\n?/g, '')
    .replace(/```/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (cleanedLines.length === 0) return '';

  const joined = cleanedLines.slice(0, maxLines).join('\n');
  return truncateText(joined, maxChars);
}
