import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Package,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { departmentStore } from '../store/departmentStore';
import {
  DepartmentProviderConfig,
  PipelineTask,
  ReleaseDeliveryMode,
  ReviewCouncilMemberId,
  ReviewCouncilRecord,
  ReviewCouncilVoteDecision,
} from '../types/agent';
import {
  createDefaultCouncilRecord,
  REVIEW_COUNCIL_MEMBER_ORDER,
  REVIEW_COUNCIL_MEMBERS,
  summarizeCouncilConsensus,
} from '../utils/reviewCouncil';

interface ReviewCouncilPanelProps {
  tasks: PipelineTask[];
  selectedTaskId: string | null;
  reviewCouncils: Record<string, ReviewCouncilRecord>;
  config: DepartmentProviderConfig;
}

const VOTE_BUTTONS: ReadonlyArray<{
  decision: ReviewCouncilVoteDecision;
  label: string;
  activeCls: string;
}> = [
  {
    decision: 'approved',
    label: 'Phê duyệt',
    activeCls: 'bg-emerald-500/30 border-emerald-400 text-emerald-100',
  },
  {
    decision: 'revision',
    label: 'Yêu cầu sửa',
    activeCls: 'bg-rose-500/30 border-rose-400 text-rose-100',
  },
  {
    decision: 'pending',
    label: 'Chờ',
    activeCls: 'bg-slate-600/35 border-slate-400/60 text-slate-200',
  },
];

export const ReviewCouncilPanel: React.FC<ReviewCouncilPanelProps> = ({
  tasks,
  selectedTaskId,
  reviewCouncils,
  config,
}) => {
  const activeTask = useMemo(() => {
    if (selectedTaskId) {
      const exact = tasks.find((t) => t.id === selectedTaskId);
      if (exact) return exact;
    }
    return (
      tasks.find((t) => t.status === 'awaiting_approval') ||
      tasks.find((t) => t.status === 'awaiting_qa_decision') ||
      tasks[0] ||
      null
    );
  }, [tasks, selectedTaskId]);

  const councilRecord = useMemo(() => {
    if (!activeTask) return null;
    return (
      reviewCouncils[activeTask.id] || createDefaultCouncilRecord(activeTask.id)
    );
  }, [activeTask, reviewCouncils]);

  const consensus = useMemo(
    () => (councilRecord ? summarizeCouncilConsensus(councilRecord) : null),
    [councilRecord],
  );

  const [summaryDraft, setSummaryDraft] = useState('');
  const [revisionPrompt, setRevisionPrompt] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<ReleaseDeliveryMode>(
    () =>
      activeTask?.releaseDeliveryMode ||
      (config.github.enabled ? 'both' : 'disk'),
  );
  const [releaseOutputDir, setReleaseOutputDir] = useState(
    () => activeTask?.releaseOutputDir || config.antigravity.releaseOutputDir,
  );

  useEffect(() => {
    if (councilRecord) {
      setSummaryDraft(councilRecord.executiveSummary || '');
    }
  }, [activeTask?.id, councilRecord?.executiveSummary]);

  useEffect(() => {
    if (activeTask) {
      setRevisionPrompt(activeTask.latestRevisionPrompt || '');
      setDeliveryMode(
        activeTask.releaseDeliveryMode ||
          (config.github.enabled ? 'both' : 'disk'),
      );
      setReleaseOutputDir(
        activeTask.releaseOutputDir || config.antigravity.releaseOutputDir,
      );
    }
  }, [activeTask?.id]);

  if (!activeTask || !councilRecord || !consensus) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-4 space-y-3">
        <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-400/45 flex items-center justify-center text-amber-300">
          <Scale className="w-5 h-5" />
        </div>
        <div className="space-y-1 max-w-xs">
          <div className="text-xs font-bold text-slate-100">
            Chưa có dự án nào để Hội Đồng Tổng Duyệt thẩm định
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Hãy giao một nhiệm vụ ở cửa sổ Điều Phối hoặc chạy xong các bước 1–7 để Hội Đồng 4 thành viên bỏ phiếu thông qua xuất bản.
          </p>
        </div>
        <button
          type="button"
          onClick={() => departmentStore.openHudWindow('dispatch')}
          className="px-3 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/55 text-amber-100 text-[11px] font-semibold flex items-center gap-1.5 transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Mở Điều Phối Giao Việc</span>
        </button>
      </div>
    );
  }

  const qa = activeTask.qaVerification;
  const runtime = activeTask.runtimeTestReport;
  const isWaitingStep8 = activeTask.status === 'awaiting_approval';

  const statusBadge =
    consensus.status === 'approved'
      ? {
          text: 'Hội đồng đã thông qua',
          cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
        }
      : consensus.status === 'changes_requested'
        ? {
            text: 'Yêu cầu chỉnh sửa',
            cls: 'bg-rose-500/20 border-rose-400/50 text-rose-200',
          }
        : consensus.quorumReached
          ? {
              text: 'Đủ 3/4 phiếu thuận',
              cls: 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200',
            }
          : {
              text: 'Đang lấy ý kiến',
              cls: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
            };

  return (
    <div className="h-full flex flex-col gap-2.5 text-[11px] text-slate-100 overflow-y-auto tactical-scroll pr-1">
      {/* CHỌN DỰ ÁN + TRẠNG THÁI ĐỒNG THUẬN */}
      <div className="p-2.5 rounded-xl glass-subcard space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-amber-200">
            <Scale className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Hồ sơ trình Hội Đồng Tổng Duyệt</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusBadge.cls}`}
          >
            {statusBadge.text}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={activeTask.id}
            onChange={(e) => departmentStore.selectTask(e.target.value)}
            className="flex-1 min-w-[180px] rounded-lg glass-input px-2.5 py-1.5 text-[11px] text-slate-100 focus:outline-none focus:border-amber-400"
          >
            {tasks.map((t) => {
              const gateLabel =
                t.status === 'awaiting_approval'
                  ? '[Chờ Duyệt B8] '
                  : t.status === 'awaiting_qa_decision'
                    ? '[QA Lỗi B7] '
                    : t.status === 'completed'
                      ? '[Hoàn tất] '
                      : '';
              return (
                <option key={t.id} value={t.id} className="bg-slate-900">
                  {gateLabel}
                  {t.title} ({t.targetPlatform})
                </option>
              );
            })}
          </select>

          <button
            type="button"
            onClick={() => departmentStore.autoAuditCouncilForTask(activeTask.id)}
            className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-bold text-[10.5px] flex items-center gap-1 shadow transition shrink-0"
            title="Chấm điểm & biểu quyết tự động dựa trên kết quả QA + Runtime Test"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Biểu quyết tự động QA</span>
          </button>
        </div>

        {/* CHỈ SỐ QA + RUNTIME + QUORUM */}
        <div className="grid grid-cols-3 gap-1.5 text-[10px]">
          <div className="p-1.5 rounded-lg bg-black/25 border border-white/10">
            <div className="text-slate-400">Đồng thuận</div>
            <div className="font-bold text-amber-200 text-xs">
              {consensus.approvedCount}/{consensus.totalCount} phiếu thuận
            </div>
          </div>
          <div className="p-1.5 rounded-lg bg-black/25 border border-white/10">
            <div className="text-slate-400">Điểm Hội Đồng / QA</div>
            <div className="font-bold text-cyan-200 text-xs">
              {consensus.averageScore > 0 ? `${consensus.averageScore}/100` : '--'}
              {qa ? ` · QA ${qa.score}` : ''}
            </div>
          </div>
          <div className="p-1.5 rounded-lg bg-black/25 border border-white/10">
            <div className="text-slate-400">Kiểm thử thực tế</div>
            <div
              className={`font-bold text-xs ${
                runtime
                  ? runtime.passed
                    ? 'text-emerald-300'
                    : 'text-rose-300'
                  : 'text-slate-300'
              }`}
            >
              {runtime
                ? runtime.passed
                  ? `Đạt ${runtime.score}/100`
                  : `Chưa đạt (${runtime.score})`
                : 'Chưa chạy'}
            </div>
          </div>
        </div>

        {/* THANH TIẾN ĐỘ ĐỒNG THUẬN */}
        <div className="w-full h-1.5 rounded-full bg-black/35 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              consensus.revisionCount > 0
                ? 'bg-rose-400'
                : consensus.approvedCount === 4
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
            }`}
            style={{
              width: `${Math.max(
                8,
                Math.round((consensus.approvedCount / consensus.totalCount) * 100),
              )}%`,
            }}
          />
        </div>
      </div>

      {/* DANH SÁCH 4 THÀNH VIÊN HỘI ĐỒNG */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {REVIEW_COUNCIL_MEMBER_ORDER.map((memberId: ReviewCouncilMemberId) => {
          const meta = REVIEW_COUNCIL_MEMBERS[memberId];
          const vote = councilRecord.votes[memberId];
          return (
            <div
              key={memberId}
              className="p-2.5 rounded-xl glass-subcard border border-white/10 flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: meta.accentHex }}
                    />
                    <span className="font-bold text-slate-100 truncate">
                      {meta.nameVi}
                    </span>
                  </div>
                  <div className="text-[9.5px] text-slate-400 mt-0.5 leading-snug">
                    {meta.focusArea}
                  </div>
                </div>
                <span className="px-1.5 py-0.5 rounded bg-black/30 border border-white/10 font-mono text-[10px] text-slate-200 shrink-0">
                  {vote.score > 0 ? `${vote.score}đ` : '--'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {VOTE_BUTTONS.map((btn) => {
                  const active = vote.decision === btn.decision;
                  return (
                    <button
                      key={btn.decision}
                      type="button"
                      onClick={() =>
                        departmentStore.setCouncilMemberVote(
                          activeTask.id,
                          memberId,
                          btn.decision,
                        )
                      }
                      className={`px-1.5 py-1 rounded-md border text-[9.5px] font-semibold transition ${
                        active
                          ? btn.activeCls
                          : 'bg-black/20 border-white/10 text-slate-300 hover:border-white/30'
                      }`}
                    >
                      {btn.label}
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                value={vote.comment}
                onChange={(e) =>
                  departmentStore.setCouncilMemberVote(
                    activeTask.id,
                    memberId,
                    vote.decision,
                    e.target.value,
                  )
                }
                placeholder={`Nhận xét của ${meta.nameVi}...`}
                className="w-full rounded-md glass-input px-2 py-1 text-[10px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>
          );
        })}
      </div>

      {/* NGHỊ QUYẾT & HÀNH ĐỘNG CHỐT DUYỆT / TRẢ SỬA */}
      <div className="p-2.5 rounded-xl border border-amber-400/45 bg-amber-500/10 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-amber-200">
            <UserCheck className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Biên bản & Quyết định Tổng Duyệt</span>
          </div>
          {isWaitingStep8 && (
            <span className="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400 text-[9.5px] font-bold text-amber-100 animate-pulse">
              Đang chờ cổng B8→B9
            </span>
          )}
        </div>

        {qa && !qa.passed && (
          <div className="p-2 rounded-lg bg-rose-950/35 border border-rose-400/45 flex items-center gap-1.5 text-[10px] text-rose-200">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
            <span>
              QA đang báo {qa.errorDetails.length || qa.issues.length} lỗi. Hội đồng vẫn có quyền duyệt ngoại lệ hoặc trả về Antigravity B6.
            </span>
          </div>
        )}

        <textarea
          rows={2}
          value={summaryDraft}
          onChange={(e) => {
            setSummaryDraft(e.target.value);
            departmentStore.updateCouncilExecutiveSummary(
              activeTask.id,
              e.target.value,
            );
          }}
          placeholder="Nhập kết luận của Hội Đồng Tổng Duyệt trước khi thông qua phát hành..."
          className="w-full rounded-lg glass-input px-2.5 py-1.5 text-[10.5px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 resize-none"
        />

        {isWaitingStep8 && (
          <div className="p-2 rounded-lg bg-black/25 border border-emerald-400/35 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-emerald-200 font-semibold">
              <span className="flex items-center gap-1">
                <Package className="w-3.5 h-3.5" />
                <span>Hình thức xuất bản Bước 9:</span>
              </span>
              <div className="flex gap-1">
                {(
                  [
                    { id: 'disk', label: 'Lưu Ổ Đĩa' },
                    { id: 'github', label: 'GitHub' },
                    { id: 'both', label: 'Cả 2' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDeliveryMode(opt.id)}
                    className={`px-2 py-0.5 rounded border text-[9.5px] font-semibold transition ${
                      deliveryMode === opt.id
                        ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100'
                        : 'bg-black/25 border-white/10 text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            {(deliveryMode === 'disk' || deliveryMode === 'both') && (
              <input
                type="text"
                value={releaseOutputDir}
                onChange={(e) => setReleaseOutputDir(e.target.value)}
                placeholder="Thư mục xuất bản .apk / .exe / Website"
                className="w-full rounded-md glass-input px-2 py-1 text-[10px] font-mono text-slate-100 focus:outline-none focus:border-emerald-400"
              />
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              departmentStore.finalizeCouncilApproval(
                activeTask.id,
                summaryDraft,
                isWaitingStep8
                  ? {
                      deliveryMode,
                      outputDir: releaseOutputDir.trim() || undefined,
                    }
                  : undefined,
              )
            }
            className="px-3 py-2 rounded-lg bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 font-bold text-[11px] flex items-center justify-center gap-1.5 shadow transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {isWaitingStep8
                ? 'Thông Qua & Xuất Bản (B9)'
                : 'Chốt Hội Đồng Thông Qua'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const reason =
                revisionPrompt.trim() ||
                summaryDraft.trim() ||
                'Yêu cầu chỉnh sửa theo kết luận Hội Đồng Tổng Duyệt.';
              departmentStore.finalizeCouncilRevision(activeTask.id, reason);
            }}
            className="px-3 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/60 text-rose-100 font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              {isWaitingStep8
                ? 'Trả Về Antigravity Sửa (B6)'
                : 'Yêu Cầu Chỉnh Sửa'}
            </span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[9.5px] text-slate-300/80 pt-0.5">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-300" />
            <span>Biên bản tổng duyệt được lưu tự động theo từng dự án.</span>
          </span>
          {councilRecord.finalizedAt && (
            <span className="font-mono text-emerald-300 flex items-center gap-1">
              <ClipboardCheck className="w-3 h-3" />
              {new Date(councilRecord.finalizedAt).toLocaleTimeString('vi-VN')}
            </span>
          )}
          {!councilRecord.finalizedAt && consensus.revisionCount > 0 && (
            <span className="font-mono text-rose-300 flex items-center gap-1">
              <XCircle className="w-3 h-3" />
              {consensus.revisionCount} phiếu yêu cầu sửa
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
