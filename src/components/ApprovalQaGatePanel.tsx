import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  GitBranch,
  GripHorizontal,
  HardDrive,
  Minimize2,
  Maximize2,
  Package,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { departmentStore } from '../store/departmentStore';
import {
  AgentId,
  PipelineTask,
  QaErrorDetail,
  ReleaseDeliveryMode,
} from '../types/agent';
import {
  clampDragDelta,
  loadOverlayOffset,
  OVERLAY_POS_GATE,
  OVERLAY_RESET_EVENT,
  OverlayOffset,
  saveOverlayOffset,
} from '../utils/overlayPosition';

const SEVERITY_META: Record<
  QaErrorDetail['severity'],
  { label: string; badgeCls: string; borderCls: string }
> = {
  critical: {
    label: 'NGHIÊM TRỌNG',
    badgeCls: 'bg-rose-500/25 text-rose-100 border-rose-400/60',
    borderCls: 'border-rose-400/50 bg-rose-950/35',
  },
  error: {
    label: 'LỖI',
    badgeCls: 'bg-red-500/20 text-red-100 border-red-400/50',
    borderCls: 'border-red-400/40 bg-red-950/25',
  },
  warning: {
    label: 'CẢNH BÁO',
    badgeCls: 'bg-amber-500/20 text-amber-100 border-amber-400/50',
    borderCls: 'border-amber-400/40 bg-amber-950/20',
  },
};

const QUICK_REVISION_CHIPS = [
  'Khắc phục toàn bộ lỗi QA & chạy lại unit test',
  'Tối ưu hiệu năng, xử lý retry & cache offline an toàn',
  'Hoàn thiện giao diện 4 trạng thái (Loading/Empty/Error/Success) & responsive',
  'Bổ sung comment JSDoc, tài liệu README & dọn sạch code trước khi lên GitHub',
];

function QaErrorCardList({ errors }: { errors: QaErrorDetail[] }) {
  const [expandedLogIds, setExpandedLogIds] = useState<Record<string, boolean>>({});

  if (errors.length === 0) return null;

  return (
    <div className="space-y-1.5">
      {errors.map((err) => {
        const meta = SEVERITY_META[err.severity] || SEVERITY_META.error;
        const isExpanded = Boolean(expandedLogIds[err.id]);
        const loc = err.file
          ? `${err.file}${err.line ? `:${err.line}` : ''}`
          : null;

        return (
          <div
            key={err.id}
            className={`p-2 rounded-lg border text-[10.5px] space-y-1 ${meta.borderCls}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span
                  className={`px-1.5 py-0.5 rounded border text-[9px] font-bold tracking-wide shrink-0 ${meta.badgeCls}`}
                >
                  {meta.label}
                </span>
                <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-black/30 text-cyan-200 border border-white/10 shrink-0">
                  {err.code}
                </span>
                <span className="font-bold text-slate-100 break-words">
                  {err.title}
                </span>
              </div>
              {loc && (
                <span className="font-mono text-[9.5px] text-amber-200 bg-black/25 px-1.5 py-0.5 rounded truncate max-w-full">
                  {loc}
                </span>
              )}
            </div>

            <div className="text-slate-200 leading-snug">{err.message}</div>

            <div className="text-[10px] text-emerald-200 bg-emerald-950/35 border border-emerald-400/25 rounded px-2 py-1 leading-snug">
              <strong className="text-emerald-300">Gợi ý sửa: </strong>
              {err.suggestedFix}
            </div>

            {err.rawLog && (
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setExpandedLogIds((prev) => ({
                      ...prev,
                      [err.id]: !prev[err.id],
                    }))
                  }
                  className="text-[9.5px] text-slate-300 hover:text-cyan-200 flex items-center gap-1 font-mono"
                >
                  {isExpanded ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                  <span>{isExpanded ? 'Ẩn log chi tiết' : 'Xem log kỹ thuật'}</span>
                </button>
                {isExpanded && (
                  <pre className="mt-1 max-h-24 overflow-y-auto tactical-scroll rounded bg-black/45 p-1.5 font-mono text-[9.5px] text-rose-100 whitespace-pre-wrap break-all">
                    {err.rawLog}
                  </pre>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export const QaDetailedErrorsSection: React.FC<{
  task: PipelineTask;
  compactView?: boolean;
}> = ({ task, compactView = false }) => {
  const [extraNote, setExtraNote] = useState('');
  const qa = task.qaVerification;
  if (!qa) return null;

  const isWaitingQaDecision = task.status === 'awaiting_qa_decision';
  const errCount = qa.errorDetails?.length || qa.issues?.length || 0;

  return (
    <div
      className={`p-2.5 rounded-xl border text-[11px] space-y-2 ${
        qa.passed
          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100'
          : 'bg-rose-500/15 border-rose-400/50 text-rose-100'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-[11px]">
          {qa.passed ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0" />
          )}
          <span>
            {qa.passed
              ? `Kiểm Chứng QA Đạt · ${qa.score}/100`
              : `Phát Hiện ${errCount} Lỗi Chi Tiết · ${qa.score}/100`}
          </span>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {qa.source && (
            <span className="px-1.5 py-0.5 rounded bg-black/25 border border-white/15 text-[9.5px] font-mono text-slate-200">
              {qa.source === 'bridge' || qa.source === 'combined'
                ? 'Bridge Workspace'
                : 'Static QA'}
            </span>
          )}
          {(task.qaFixAttempts ?? 0) > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-violet-500/25 border border-violet-400/40 text-[9.5px] text-violet-100">
              Đã vòng sửa 7→6 ({task.qaFixAttempts}x)
            </span>
          )}
        </div>
      </div>

      <div className="text-[10.5px] opacity-95 leading-snug">{qa.summary}</div>

      {/* Bảng trạng thái các hạng mục kiểm tra */}
      <div className="space-y-1">
        {qa.checks.map((chk) => (
          <div key={chk.id} className="flex items-start gap-1.5 text-[10px]">
            <span
              className={
                chk.passed ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'
              }
            >
              {chk.passed ? '✓' : '✕'}
            </span>
            <div className="min-w-0">
              <span className="font-semibold">{chk.label}: </span>
              <span className="opacity-90">{chk.detail}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Chi tiết từng lỗi có file, dòng, nguyên nhân & gợi ý sửa */}
      {qa.errorDetails && qa.errorDetails.length > 0 && (
        <div className={compactView ? 'max-h-56 overflow-y-auto tactical-scroll pr-1' : ''}>
          <QaErrorCardList errors={qa.errorDetails} />
        </div>
      )}

      {/* Hành động khi QA phát hiện lỗi (7→6 Antigravity tự sửa hoặc 7→8 qua Tổng Duyệt) */}
      {(isWaitingQaDecision || !qa.passed) && task.status === 'awaiting_qa_decision' && (
        <div className="pt-2 border-t border-white/15 space-y-2">
          <textarea
            rows={2}
            value={extraNote}
            onChange={(e) => setExtraNote(e.target.value)}
            placeholder="Nhập chỉ dẫn bổ sung (tùy chọn) gửi cho Antigravity sửa lỗi hoặc báo Hội Đồng Tổng Duyệt..."
            className="w-full rounded-lg glass-input px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 resize-none"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                departmentStore.sendQaErrorsToAntigravity(task.id, extraNote);
                setExtraNote('');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 text-slate-950 font-bold text-[10.5px] flex items-center justify-center gap-1.5 shadow transition"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Đưa Antigravity Tự Sửa (7→6)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                departmentStore.escalateQaToReview(task.id, extraNote);
                setExtraNote('');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/60 text-amber-100 font-bold text-[10.5px] flex items-center justify-center gap-1.5 transition"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Chuyển Qua Tổng Duyệt (7→8)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const ExecutiveApprovalSection: React.FC<{
  task: PipelineTask;
  compactView?: boolean;
}> = ({ task, compactView = false }) => {
  const storeSnap = departmentStore.getSnapshot();
  const [revisionPrompt, setRevisionPrompt] = useState(
    task.latestRevisionPrompt || '',
  );
  const [approvalNote, setApprovalNote] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<ReleaseDeliveryMode>(
    () =>
      task.releaseDeliveryMode ||
      (storeSnap.config.github.enabled ? 'both' : 'disk'),
  );
  const [releaseOutputDir, setReleaseOutputDir] = useState(
    () =>
      task.releaseOutputDir || storeSnap.config.antigravity.releaseOutputDir,
  );
  const [showErrorsDetail, setShowErrorsDetail] = useState(
    Boolean(task.qaEscalatedToReview),
  );

  const qa = task.qaVerification;
  const openErrors = qa && !qa.passed ? qa.errorDetails : [];
  const isWaitingApproval = task.status === 'awaiting_approval';

  return (
    <div className="p-2.5 rounded-xl border border-amber-400/50 bg-amber-500/10 text-slate-100 text-[11px] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-amber-200">
          <ClipboardCheck className="w-4 h-4 text-amber-300 shrink-0" />
          <span>Hội Đồng Tổng Duyệt (Bước 8/9)</span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {task.qualityScore !== null && (
            <span
              className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${
                openErrors.length > 0
                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                  : 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
              }`}
            >
              QA {task.qualityScore}/100
            </span>
          )}
          {(task.revisionCount ?? 0) > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-violet-500/25 border border-violet-400/45 text-violet-100 text-[9.5px] font-semibold">
              Chỉnh sửa #{task.revisionCount}
            </span>
          )}
        </div>
      </div>

      {/* Cảnh báo nếu QA chuyển cấp kèm lỗi */}
      {(task.qaEscalatedToReview || openErrors.length > 0) && (
        <div className="p-2 rounded-lg bg-rose-950/35 border border-rose-400/45 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold text-rose-200 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
              <span>
                QA đã chuyển qua Tổng Duyệt kèm {openErrors.length || qa?.issues.length || 1} cảnh báo/lỗi
              </span>
            </span>
            {openErrors.length > 0 && (
              <button
                type="button"
                onClick={() => setShowErrorsDetail((v) => !v)}
                className="text-[9.5px] text-cyan-200 hover:underline shrink-0"
              >
                {showErrorsDetail ? 'Thu gọn lỗi' : 'Xem chi tiết lỗi'}
              </button>
            )}
          </div>
          {showErrorsDetail && openErrors.length > 0 && (
            <div className="max-h-40 overflow-y-auto tactical-scroll pr-1">
              <QaErrorCardList errors={openErrors} />
            </div>
          )}
        </div>
      )}

      {/* Lịch sử chỉnh sửa / chuyển tiếp gần nhất */}
      {task.revisionHistory && task.revisionHistory.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] font-semibold text-slate-300">
            Lịch sử xử lý qua cổng kiểm duyệt:
          </div>
          <div className="max-h-20 overflow-y-auto tactical-scroll space-y-1 pr-1">
            {task.revisionHistory.slice(-4).map((rec) => (
              <div
                key={rec.id}
                className="px-2 py-1 rounded glass-subcard text-[10px] flex items-start justify-between gap-2"
              >
                <span className="text-slate-200 break-words">
                  <strong>
                    [B{rec.fromStep}→B{rec.toStep}]
                  </strong>{' '}
                  {rec.prompt ? `Prompt: "${rec.prompt}"` : rec.note}
                </span>
                <span className="font-mono text-[9px] text-slate-400 shrink-0">
                  {new Date(rec.timestamp).toLocaleTimeString('vi-VN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {isWaitingApproval ? (
        <div className="space-y-2 pt-1 border-t border-white/15">
          <div className="space-y-1">
            <label className="text-[10.5px] font-semibold text-amber-100 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-300" />
              <span>Nhập Prompt chỉnh sửa dự án (gửi về Bước 6 Antigravity):</span>
            </label>
            <textarea
              rows={compactView ? 2 : 3}
              value={revisionPrompt}
              onChange={(e) => setRevisionPrompt(e.target.value)}
              placeholder="Ví dụ: Bổ sung màn hình thống kê biểu đồ realtime, sửa lỗi validation và thêm unit test cho chế độ offline..."
              className="w-full rounded-lg glass-input px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 resize-none"
            />
            <div className="flex flex-wrap gap-1">
              {QUICK_REVISION_CHIPS.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setRevisionPrompt(chip)}
                  className="px-1.5 py-0.5 rounded glass-subcard hover:border-amber-400/55 text-[9.5px] text-slate-200 transition text-left"
                >
                  + {chip.length > 42 ? `${chip.slice(0, 40)}...` : chip}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={approvalNote}
            onChange={(e) => setApprovalNote(e.target.value)}
            placeholder="Ghi chú duyệt phát hành (tùy chọn)..."
            className="w-full rounded-lg glass-input px-2.5 py-1 text-[10.5px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-emerald-400"
          />

          {/* Tùy chọn phát hành sau Tổng Duyệt: Lưu Ổ Đĩa (.exe/.apk/Web) / Đẩy GitHub / Cả 2 */}
          <div className="p-2 rounded-lg bg-black/25 border border-emerald-400/35 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="font-bold text-emerald-200 flex items-center gap-1">
                <Package className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>Hình thức phát hành Bước 9:</span>
              </span>
              <span className="text-[9.5px] font-mono text-cyan-200">
                {task.targetPlatform === 'windows'
                  ? '.exe + .zip'
                  : task.targetPlatform === 'android'
                    ? '.apk + .zip'
                    : task.targetPlatform === 'web'
                      ? 'dist/ + .zip'
                      : '.exe · .apk · Web .zip'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'disk', label: 'Lưu Ổ Đĩa' },
                  { id: 'github', label: 'Đẩy GitHub' },
                  { id: 'both', label: 'Cả 2' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDeliveryMode(opt.id)}
                  className={`py-1 px-1.5 rounded text-[10px] font-bold border transition ${
                    deliveryMode === opt.id
                      ? 'bg-emerald-400/25 border-emerald-400 text-emerald-100'
                      : 'glass-subcard text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {deliveryMode !== 'github' && (
              <div className="space-y-0.5">
                <label className="text-[9.5px] text-slate-300 flex items-center gap-1">
                  <HardDrive className="w-3 h-3 text-cyan-300" />
                  <span>Thư mục lưu trên ổ đĩa:</span>
                </label>
                <input
                  type="text"
                  value={releaseOutputDir}
                  onChange={(e) => setReleaseOutputDir(e.target.value)}
                  placeholder="E:\New\PB3DAUTO\releases"
                  className="w-full rounded glass-input px-2 py-1 text-[10px] font-mono text-slate-100 focus:outline-none focus:border-emerald-400"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              disabled={!revisionPrompt.trim()}
              onClick={() => {
                departmentStore.requestRevisionFromApproval(task.id, revisionPrompt);
                setRevisionPrompt('');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 disabled:opacity-45 border border-amber-400/60 text-amber-100 font-bold text-[10.5px] flex items-center justify-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Gửi Prompt Chỉnh Sửa (8→6)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                departmentStore.approveTaskForGitHub(task.id, approvalNote, {
                  deliveryMode,
                  outputDir: releaseOutputDir,
                });
                setApprovalNote('');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 font-bold text-[10.5px] flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 transition"
            >
              {deliveryMode === 'disk' ? (
                <HardDrive className="w-3.5 h-3.5" />
              ) : (
                <GitBranch className="w-3.5 h-3.5" />
              )}
              <span>
                {deliveryMode === 'disk'
                  ? 'Duyệt & Lưu Ổ Đĩa (8→9)'
                  : deliveryMode === 'both'
                    ? 'Duyệt Lưu Ổ Đĩa & GitHub'
                    : 'Duyệt & Đẩy Lên GitHub (8→9)'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              departmentStore.selectTask(task.id);
              departmentStore.openHudWindow('reviewCouncil');
            }}
            className="w-full px-2.5 py-1.5 rounded-lg glass-subcard hover:border-amber-400/60 border border-amber-400/35 text-amber-200 font-semibold text-[10.5px] flex items-center justify-center gap-1.5 transition"
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-amber-300" />
            <span>Mở Hội Đồng Tổng Duyệt (4 Thành Viên)</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-[10.5px] text-emerald-200 pt-1 border-t border-white/10">
          <Send className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span>
            {task.status === 'completed'
              ? 'Dự án đã được Tổng Duyệt và hoàn thành phát hành.'
              : 'Hồ sơ Tổng Duyệt đang chờ hoặc đã được xử lý.'}
          </span>
        </div>
      )}
    </div>
  );
};

export const FloatingApprovalQaGateCard: React.FC<{
  task: PipelineTask;
  onInspectStep: (agentId: AgentId) => void;
  onClose?: () => void;
}> = ({ task, onInspectStep, onClose }) => {
  const [minimized, setMinimized] = useState(false);
  const [offset, setOffset] = useState<OverlayOffset>(() =>
    loadOverlayOffset(OVERLAY_POS_GATE),
  );
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const cardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origOffset: OverlayOffset;
    rect: { left: number; top: number; width: number; height: number };
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const onReset = () => setOffset({ dx: 0, dy: 0 });
    window.addEventListener(OVERLAY_RESET_EVENT, onReset);
    return () => window.removeEventListener(OVERLAY_RESET_EVENT, onReset);
  }, []);

  const startDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    if (!cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origOffset: offsetRef.current,
      rect: { left: r.left, top: r.top, width: r.width, height: r.height },
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    const st = dragRef.current;
    if (!st) return;
    const ddx = e.clientX - st.startX;
    const ddy = e.clientY - st.startY;
    if (Math.abs(ddx) > 3 || Math.abs(ddy) > 3) {
      st.moved = true;
    }
    const clamped = clampDragDelta(
      st.origOffset.dx + ddx,
      st.origOffset.dy + ddy,
      st.rect,
      st.origOffset,
      window.innerWidth,
      window.innerHeight,
    );
    setOffset(clamped);
  };

  const endDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    saveOverlayOffset(OVERLAY_POS_GATE, offsetRef.current);
  };

  const resetPos = () => {
    setOffset({ dx: 0, dy: 0 });
    saveOverlayOffset(OVERLAY_POS_GATE, { dx: 0, dy: 0 });
  };

  if (
    task.status !== 'awaiting_qa_decision' &&
    task.status !== 'awaiting_approval'
  ) {
    return null;
  }

  const isQa = task.status === 'awaiting_qa_decision';

  if (minimized) {
    return (
      <div
        ref={cardRef}
        style={{ transform: `translate3d(${offset.dx}px, ${offset.dy}px, 0)` }}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={resetPos}
        className={`pointer-events-auto ui-themed-surface tactical-glass rounded-full px-3 py-1.5 border shadow-xl flex items-center gap-2 text-[11px] font-bold transition cursor-grab active:cursor-grabbing ${
          isQa
            ? 'border-rose-400/70 text-rose-100'
            : 'border-amber-400/70 text-amber-100'
        }`}
        title="Kéo để di chuyển cổng thông báo (Nhấp đúp đặt lại vị trí)"
      >
        <GripHorizontal className="w-3.5 h-3.5 opacity-75 shrink-0" />
        <span
          className={`w-2 h-2 rounded-full animate-ping shrink-0 ${
            isQa ? 'bg-rose-400' : 'bg-amber-400'
          }`}
        />
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="flex items-center gap-1.5 hover:underline"
        >
          <span>
            {isQa
              ? `QA phát hiện lỗi (${task.title}) — Mở`
              : `Chờ Tổng Duyệt B8 (${task.title}) — Mở`}
          </span>
          <Maximize2 className="w-3 h-3" />
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 rounded-full hover:bg-rose-500/30 text-slate-300 hover:text-white"
            title="Đóng cổng thông báo này"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      style={{ transform: `translate3d(${offset.dx}px, ${offset.dy}px, 0)` }}
      className={`pointer-events-auto ui-themed-surface tactical-glass rounded-2xl p-3 w-full shadow-2xl space-y-2 border ${
        isQa ? 'border-rose-400/60' : 'border-amber-400/60'
      }`}
    >
      <div
        className="flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={resetPos}
        title="Kéo thanh tiêu đề để di chuyển cổng thông báo (Nhấp đúp để đặt lại vị trí)"
      >
        <div className="min-w-0 flex items-start gap-1.5">
          <GripHorizontal className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={`w-2.5 h-2.5 rounded-full animate-pulse shrink-0 ${
                  isQa ? 'bg-rose-400' : 'bg-amber-400'
                }`}
              />
              <span className="text-xs font-bold text-slate-100 truncate">
                {isQa
                  ? 'Cổng Kiểm Thử QA (B7) · Phát Hiện Lỗi'
                  : 'Cổng Hội Đồng Tổng Duyệt (B8)'}
              </span>
            </div>
            <div className="text-[10.5px] text-cyan-200 truncate mt-0.5">
              Dự án: <strong>{task.title}</strong>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onInspectStep(isQa ? 'QaAgent' : 'ReviewAgent')}
            className="px-2 py-1 rounded-lg glass-subcard hover:border-cyan-400/50 text-[10px] font-semibold text-cyan-200 transition"
          >
            Xem Báo Cáo
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="p-1 rounded-lg glass-subcard hover:border-white/40 text-slate-300"
            title="Thu gọn để nhìn 3D"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg glass-subcard hover:bg-rose-500/30 hover:border-rose-400/60 text-slate-300 hover:text-rose-100 transition"
              title="Đóng cổng thông báo này"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isQa ? (
        <QaDetailedErrorsSection task={task} compactView />
      ) : (
        <ExecutiveApprovalSection task={task} compactView />
      )}
    </div>
  );
};
