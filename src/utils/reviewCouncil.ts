import {
  PipelineTask,
  ReviewCouncilMemberId,
  ReviewCouncilMemberVote,
  ReviewCouncilRecord,
} from '../types/agent';

export interface ReviewCouncilMemberMeta {
  id: ReviewCouncilMemberId;
  nameVi: string;
  roleTitle: string;
  focusArea: string;
  accentHex: string;
}

export const REVIEW_COUNCIL_MEMBER_ORDER: readonly ReviewCouncilMemberId[] = [
  'architect',
  'qa_security',
  'product_ux',
  'release_ops',
] as const;

export const REVIEW_COUNCIL_MEMBERS: Record<
  ReviewCouncilMemberId,
  ReviewCouncilMemberMeta
> = {
  architect: {
    id: 'architect',
    nameVi: 'Kiến Trúc Sư Trưởng',
    roleTitle: 'Chief Architect',
    focusArea: 'Cấu trúc hệ thống, Clean Architecture & độ ổn định lõi',
    accentHex: '#38BDF8',
  },
  qa_security: {
    id: 'qa_security',
    nameVi: 'Trưởng QA & Bảo Mật',
    roleTitle: 'Head of QA & SecOps',
    focusArea: 'Kiểm thử QA 7 điểm, Typecheck/Build & bảo mật dữ liệu',
    accentHex: '#10B981',
  },
  product_ux: {
    id: 'product_ux',
    nameVi: 'Giám Đốc Sản Phẩm & UX',
    roleTitle: 'Product & UX Director',
    focusArea: 'Trải nghiệm UI/UX, đúng yêu cầu nghiệp vụ & luồng người dùng',
    accentHex: '#A855F7',
  },
  release_ops: {
    id: 'release_ops',
    nameVi: 'Trưởng Phát Hành & Vận Hành',
    roleTitle: 'Release & SRE Lead',
    focusArea: 'Đóng gói APK/EXE/Web, runtime emulator & sẵn sàng bảo hành',
    accentHex: '#F59E0B',
  },
};

export function createDefaultCouncilRecord(
  taskId: string,
  now = Date.now(),
): ReviewCouncilRecord {
  const votes = REVIEW_COUNCIL_MEMBER_ORDER.reduce(
    (acc, memberId) => {
      acc[memberId] = {
        memberId,
        decision: 'pending',
        score: 0,
        comment: '',
        updatedAt: now,
      };
      return acc;
    },
    {} as Record<ReviewCouncilMemberId, ReviewCouncilMemberVote>,
  );

  return {
    taskId,
    status: 'pending',
    votes,
    executiveSummary: '',
    finalizedAt: null,
    updatedAt: now,
  };
}

export function deriveCouncilStatusFromVotes(
  votes: Record<ReviewCouncilMemberId, ReviewCouncilMemberVote>,
): ReviewCouncilRecord['status'] {
  const list = REVIEW_COUNCIL_MEMBER_ORDER.map((id) => votes[id]);
  if (list.some((v) => v.decision === 'revision')) {
    return 'changes_requested';
  }
  if (list.every((v) => v.decision === 'approved')) {
    return 'approved';
  }
  if (list.some((v) => v.decision !== 'pending')) {
    return 'in_review';
  }
  return 'pending';
}

export interface CouncilConsensusSummary {
  approvedCount: number;
  revisionCount: number;
  pendingCount: number;
  totalCount: number;
  averageScore: number;
  quorumReached: boolean;
  status: ReviewCouncilRecord['status'];
}

export function summarizeCouncilConsensus(
  record: ReviewCouncilRecord,
): CouncilConsensusSummary {
  const list = REVIEW_COUNCIL_MEMBER_ORDER.map((id) => record.votes[id]);
  const approvedCount = list.filter((v) => v.decision === 'approved').length;
  const revisionCount = list.filter((v) => v.decision === 'revision').length;
  const pendingCount = list.filter((v) => v.decision === 'pending').length;
  const scored = list.filter((v) => v.score > 0);
  const averageScore =
    scored.length > 0
      ? Math.round(scored.reduce((sum, v) => sum + v.score, 0) / scored.length)
      : 0;
  const quorumReached = approvedCount >= 3 && revisionCount === 0;

  return {
    approvedCount,
    revisionCount,
    pendingCount,
    totalCount: REVIEW_COUNCIL_MEMBER_ORDER.length,
    averageScore,
    quorumReached,
    status: record.status,
  };
}

export function evaluateCouncilAutomatically(
  task: PipelineTask,
  now = Date.now(),
): ReviewCouncilRecord {
  const qa = task.qaVerification;
  const runtime = task.runtimeTestReport;
  const baseQuality =
    typeof task.qualityScore === 'number'
      ? task.qualityScore
      : qa
        ? qa.score
        : 78;

  const hasCriticalQaFailure = Boolean(qa && !qa.passed);
  const hasRuntimeReport = Boolean(runtime && runtime.status !== 'cancelled');
  const runtimePassed = hasRuntimeReport ? Boolean(runtime?.passed) : true;
  const completedDesignSteps = [
    task.steps.IdeaAgent,
    task.steps.EditorAgent,
    task.steps.CoderAgent,
    task.steps.UiAgent,
    task.steps.IntegratorAgent,
  ].filter((s) => s?.status === 'completed').length;

  const archScore = Math.min(
    100,
    Math.max(40, Math.round(baseQuality * 0.7 + completedDesignSteps * 6)),
  );
  const qaScore = qa
    ? qa.score
    : Math.min(100, Math.max(45, Math.round(baseQuality)));
  const uxScore = Math.min(
    100,
    Math.max(
      45,
      Math.round(baseQuality * 0.8 + (task.steps.UiAgent?.status === 'completed' ? 18 : 6)),
    ),
  );
  const releaseScore = runtime
    ? runtime.score
    : task.releasePackageInfo?.ok
      ? 92
      : Math.min(95, Math.max(55, Math.round(baseQuality - 4)));

  const archDecision =
    archScore >= 75 && completedDesignSteps >= 3 ? 'approved' : 'revision';
  const qaDecision =
    hasCriticalQaFailure || qaScore < 70
      ? 'revision'
      : qaScore >= 75
        ? 'approved'
        : 'pending';
  const uxDecision =
    uxScore >= 72 ? 'approved' : 'revision';
  const releaseDecision =
    hasRuntimeReport && !runtimePassed
      ? 'revision'
      : releaseScore >= 72
        ? 'approved'
        : 'pending';

  const votes: Record<ReviewCouncilMemberId, ReviewCouncilMemberVote> = {
    architect: {
      memberId: 'architect',
      decision: archDecision,
      score: archScore,
      comment:
        archDecision === 'approved'
          ? `Kiến trúc ${completedDesignSteps}/5 phân hệ thiết kế rõ ràng, sẵn sàng mở rộng.`
          : 'Cần hoàn thiện thêm tài liệu kiến trúc trước khi chốt xuất bản.',
      updatedAt: now,
    },
    qa_security: {
      memberId: 'qa_security',
      decision: qaDecision,
      score: qaScore,
      comment:
        qaDecision === 'approved'
          ? `QA đạt ${qaScore}/100, không phát hiện lỗi chặn phát hành.`
          : `QA ${qaScore}/100 (${qa?.errorDetails?.length || qa?.issues?.length || 1} vấn đề cần Antigravity xử lý).`,
      updatedAt: now,
    },
    product_ux: {
      memberId: 'product_ux',
      decision: uxDecision,
      score: uxScore,
      comment:
        uxDecision === 'approved'
          ? `Giao diện & nghiệp vụ cho nền tảng "${task.targetPlatform}" đạt chuẩn trải nghiệm.`
          : 'Cần rà soát lại luồng UX & tính đầy đủ của yêu cầu sản phẩm.',
      updatedAt: now,
    },
    release_ops: {
      memberId: 'release_ops',
      decision: releaseDecision,
      score: releaseScore,
      comment:
        hasRuntimeReport
          ? runtimePassed
            ? `Kiểm thử runtime đạt ${runtime?.score ?? releaseScore}/100, sẵn sàng đóng gói phát hành.`
            : `Kiểm thử runtime báo lỗi (${runtime?.summary || 'chưa đạt'}), cần kiểm tra lại.`
          : task.releasePackageInfo?.ok
            ? `Đã đóng gói ${task.releasePackageInfo.artifacts.length} gói xuất bản hợp lệ.`
            : 'Sẵn sàng đóng gói phát hành APK / EXE / Web ở Bước 9.',
      updatedAt: now,
    },
  };

  const status = deriveCouncilStatusFromVotes(votes);
  const summary =
    status === 'approved'
      ? `Hội đồng 4 thành viên đồng thuận thông qua "${task.title}" (Điểm TB ${Math.round(
          (archScore + qaScore + uxScore + releaseScore) / 4,
        )}/100). Cho phép phát hành Bước 9.`
      : status === 'changes_requested'
        ? `Hội đồng yêu cầu rà soát/chỉnh sửa "${task.title}" trước khi phát hành chính thức.`
        : `Hội đồng đang thẩm định hồ sơ "${task.title}".`;

  return {
    taskId: task.id,
    status,
    votes,
    executiveSummary: summary,
    finalizedAt: status === 'approved' ? now : null,
    updatedAt: now,
  };
}
