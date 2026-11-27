import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  Layers,
  MessageSquarePlus,
  Plus,
  Rocket,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { departmentStore } from '../store/departmentStore';
import {
  ConsultationBudgetTier,
  ConsultationRecord,
  ConsultationServiceType,
} from '../types/agent';
import {
  buildConsultationMarkdownReport,
  computeConsultationReadiness,
  CONSULTATION_BUDGET_META,
  CONSULTATION_CHECKLIST_ITEMS,
  CONSULTATION_SERVICE_META,
  CONSULTATION_STAGE_META,
  CONSULTATION_STAGE_ORDER,
  CONSULTATION_TEMPLATES,
} from '../utils/consultationWorkflow';

interface ConsultationIntakePanelProps {
  consultations: ConsultationRecord[];
}

type ConsultationTab = 'intake' | 'proposal' | 'handoff';

export const ConsultationIntakePanel: React.FC<ConsultationIntakePanelProps> = ({
  consultations,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    () => consultations[0]?.id || '',
  );
  const [activeTab, setActiveTab] = useState<ConsultationTab>('intake');
  const [showCreateForm, setShowCreateForm] = useState(
    () => consultations.length === 0,
  );

  // Form tiếp nhận mới
  const [newCustomer, setNewCustomer] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newServiceType, setNewServiceType] =
    useState<ConsultationServiceType>('android_app');
  const [newBudgetTier, setNewBudgetTier] =
    useState<ConsultationBudgetTier>('growth');
  const [newWeeks, setNewWeeks] = useState(4);
  const [newUsers, setNewUsers] = useState('');
  const [newProblem, setNewProblem] = useState('');

  useEffect(() => {
    if (consultations.length === 0) {
      setSelectedId('');
      return;
    }
    if (!consultations.some((c) => c.id === selectedId)) {
      setSelectedId(consultations[0].id);
    }
  }, [consultations, selectedId]);

  const activeRecord = useMemo(
    () =>
      consultations.find((c) => c.id === selectedId) || consultations[0] || null,
    [consultations, selectedId],
  );

  const readiness = useMemo(
    () => (activeRecord ? computeConsultationReadiness(activeRecord) : null),
    [activeRecord],
  );

  const applyTemplate = (tplId: string) => {
    const tpl = CONSULTATION_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setNewCustomer(tpl.customerName);
    setNewTitle(tpl.projectTitle);
    setNewServiceType(tpl.serviceType);
    setNewBudgetTier(tpl.budgetTier);
    setNewWeeks(tpl.desiredWeeks);
    setNewUsers(tpl.targetUsers);
    setNewProblem(tpl.problemStatement);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const created = departmentStore.createConsultationRecord({
      customerName: newCustomer || 'Khách hàng mới',
      contactInfo: newContact,
      projectTitle: newTitle,
      serviceType: newServiceType,
      budgetTier: newBudgetTier,
      desiredWeeks: newWeeks,
      targetUsers: newUsers,
      problemStatement: newProblem,
    });
    setSelectedId(created.id);
    setShowCreateForm(false);
    setActiveTab('intake');
    setNewCustomer('');
    setNewContact('');
    setNewTitle('');
    setNewUsers('');
    setNewProblem('');
  };

  const handleDownloadMarkdown = (rec: ConsultationRecord) => {
    const md = buildConsultationMarkdownReport(rec);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rec.code.toLowerCase()}-tu-van.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full flex flex-col gap-2 text-[11px] text-slate-100">
      {/* THANH CHỌN HỒ SƠ + TẠO MỚI */}
      <div className="p-2 rounded-xl glass-subcard flex flex-wrap items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
          <MessageSquarePlus className="w-4 h-4 text-sky-300 shrink-0" />
          <select
            value={activeRecord?.id || ''}
            onChange={(e) => setSelectedId(e.target.value)}
            className="flex-1 min-w-0 rounded-lg glass-input px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:border-sky-400"
          >
            {consultations.length === 0 ? (
              <option value="" className="bg-slate-900">
                Chưa có hồ sơ tư vấn nào
              </option>
            ) : (
              consultations.map((rec) => (
                <option key={rec.id} value={rec.id} className="bg-slate-900">
                  [{rec.code}] {rec.projectTitle} — {rec.customerName}
                </option>
              ))
            )}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-sky-400 to-violet-400 hover:from-sky-300 hover:to-violet-300 text-slate-950 font-bold text-[10.5px] flex items-center gap-1 shadow transition shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showCreateForm ? 'Đóng form' : 'Tiếp nhận mới'}</span>
        </button>
      </div>

      {/* FORM TIẾP NHẬN NHU CẦU MỚI TỪ ĐẦU */}
      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="p-2.5 rounded-xl border border-sky-400/50 bg-sky-950/30 space-y-2 shrink-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-bold text-sky-200 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-sky-300" />
              <span>Phiếu Tiếp Nhận Sản Phẩm / Dịch Vụ Mới (Bước 0)</span>
            </span>
            <div className="flex flex-wrap gap-1">
              {CONSULTATION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.id)}
                  className="px-1.5 py-0.5 rounded glass-pill hover:border-sky-400/60 text-[9.5px] text-slate-200 transition"
                >
                  + {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Tên dự án / dịch vụ cần tư vấn..."
              className="rounded-lg glass-input px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-400"
            />
            <input
              type="text"
              value={newCustomer}
              onChange={(e) => setNewCustomer(e.target.value)}
              placeholder="Tên khách hàng / công ty..."
              className="rounded-lg glass-input px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <select
              value={newServiceType}
              onChange={(e) =>
                setNewServiceType(e.target.value as ConsultationServiceType)
              }
              className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
            >
              {Object.entries(CONSULTATION_SERVICE_META).map(([key, meta]) => (
                <option key={key} value={key} className="bg-slate-900">
                  {meta.label}
                </option>
              ))}
            </select>
            <select
              value={newBudgetTier}
              onChange={(e) => {
                const tier = e.target.value as ConsultationBudgetTier;
                setNewBudgetTier(tier);
                setNewWeeks(CONSULTATION_BUDGET_META[tier].defaultWeeks);
              }}
              className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
            >
              {Object.entries(CONSULTATION_BUDGET_META).map(([key, meta]) => (
                <option key={key} value={key} className="bg-slate-900">
                  {meta.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newContact}
              onChange={(e) => setNewContact(e.target.value)}
              placeholder="SĐT / Email / Zalo..."
              className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
            />
            <input
              type="number"
              min={1}
              max={52}
              value={newWeeks}
              onChange={(e) =>
                setNewWeeks(Math.max(1, Number(e.target.value) || 2))
              }
              className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
              title="Thời gian kỳ vọng (tuần)"
            />
          </div>

          <input
            type="text"
            value={newUsers}
            onChange={(e) => setNewUsers(e.target.value)}
            placeholder="Đối tượng người dùng chính (VD: Nhân viên kho, Khách đặt lịch...)"
            className="w-full rounded-lg glass-input px-2.5 py-1 text-[10.5px] text-slate-100"
          />

          <div className="flex gap-1.5">
            <textarea
              rows={2}
              value={newProblem}
              onChange={(e) => setNewProblem(e.target.value)}
              placeholder="Mô tả bài toán, nỗi đau hiện tại hoặc kỳ vọng sản phẩm của khách hàng..."
              className="flex-1 rounded-lg glass-input px-2.5 py-1 text-[10.5px] text-slate-100 resize-none"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-[10.5px] self-end shrink-0"
            >
              Tạo hồ sơ
            </button>
          </div>
        </form>
      )}

      {/* NỘI DUNG HỒ SƠ ĐANG CHỌN */}
      {!activeRecord || !readiness ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-4 space-y-2 text-slate-400">
          <MessageSquarePlus className="w-8 h-8 text-sky-300/70" />
          <div className="text-xs font-semibold text-slate-200">
            Chưa có hồ sơ tư vấn nào
          </div>
          <p className="text-[10.5px] max-w-xs">
            Bấm &ldquo;Tiếp nhận mới&rdquo; hoặc chọn mẫu có sẵn để khởi tạo quy trình tư vấn &amp; tiếp nhận sản phẩm từ đầu.
          </p>
        </div>
      ) : (
        <>
          {/* STEPPER 5 GIAI ĐOẠN TƯ VẤN -> BÀN GIAO */}
          <div className="p-2 rounded-xl glass-subcard space-y-2 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-black/35 border border-white/15 font-mono text-[10px] text-sky-300 font-bold">
                  {activeRecord.code}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                    CONSULTATION_SERVICE_META[activeRecord.serviceType].badgeCls
                  }`}
                >
                  {CONSULTATION_SERVICE_META[activeRecord.serviceType].floorLabel}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                    CONSULTATION_STAGE_META[activeRecord.stage].badgeCls
                  }`}
                >
                  {CONSULTATION_STAGE_META[activeRecord.stage].label}
                </span>
              </div>

              <span className="text-[10px] font-mono text-cyan-200 font-bold">
                Hoàn thiện: {readiness.percent}%
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {CONSULTATION_STAGE_ORDER.map((stageKey) => {
                const stMeta = CONSULTATION_STAGE_META[stageKey];
                const currentStep = CONSULTATION_STAGE_META[activeRecord.stage].step;
                const isDone = stMeta.step < currentStep;
                const isCurrent = stageKey === activeRecord.stage;
                return (
                  <button
                    key={stageKey}
                    type="button"
                    onClick={() =>
                      departmentStore.advanceConsultationStage(
                        activeRecord.id,
                        stageKey,
                      )
                    }
                    className={`px-1.5 py-1 rounded-lg border text-[9.5px] font-semibold truncate transition ${
                      isCurrent
                        ? 'bg-sky-500/30 border-sky-400 text-sky-100 shadow'
                        : isDone
                          ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                          : 'bg-black/20 border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                    title={stMeta.label}
                  >
                    {stMeta.step}. {stMeta.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* TABS NỘI BỘ: HỒ SƠ & KHẢO SÁT | ĐỀ XUẤT GIẢI PHÁP | CHỐT & BÀN GIAO */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
            <div className="flex items-center gap-1 p-1 rounded-xl glass-subcard">
              {(
                [
                  {
                    id: 'intake',
                    label: `1. Tiếp nhận & Khảo sát (${readiness.completedChecklist}/${readiness.totalChecklist})`,
                    icon: <FileText className="w-3.5 h-3.5 text-sky-300" />,
                  },
                  {
                    id: 'proposal',
                    label: '2. Đề xuất & Báo giá',
                    icon: <Layers className="w-3.5 h-3.5 text-violet-300" />,
                  },
                  {
                    id: 'handoff',
                    label: '3. Chốt & Bàn giao',
                    icon: <Rocket className="w-3.5 h-3.5 text-emerald-300" />,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition ${
                    activeTab === tab.id
                      ? 'bg-sky-500/25 border border-sky-400/60 text-sky-100'
                      : 'text-slate-300 hover:text-white border border-transparent'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => departmentStore.deleteConsultationRecord(activeRecord.id)}
              className="p-1.5 rounded-lg glass-subcard hover:bg-rose-500/25 text-slate-400 hover:text-rose-200 transition"
              title="Xóa hồ sơ tư vấn này"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* THÂN NỘI DUNG TAB */}
          <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll pr-1 space-y-2">
            {activeTab === 'intake' && (
              <>
                <div className="p-2.5 rounded-xl glass-subcard border border-white/10 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[9.5px] text-slate-400">
                        Tên dự án / dịch vụ
                      </label>
                      <input
                        type="text"
                        value={activeRecord.projectTitle}
                        onChange={(e) =>
                          departmentStore.updateConsultationRecord(activeRecord.id, {
                            projectTitle: e.target.value,
                          })
                        }
                        className="w-full mt-0.5 rounded-md glass-input px-2 py-1 text-[10.5px] text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="text-[9.5px] text-slate-400">
                        Khách hàng &amp; Liên hệ
                      </label>
                      <input
                        type="text"
                        value={activeRecord.customerName}
                        onChange={(e) =>
                          departmentStore.updateConsultationRecord(activeRecord.id, {
                            customerName: e.target.value,
                          })
                        }
                        className="w-full mt-0.5 rounded-md glass-input px-2 py-1 text-[10.5px] text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="text-[9.5px] text-slate-400">
                        Loại sản phẩm / dịch vụ
                      </label>
                      <select
                        value={activeRecord.serviceType}
                        onChange={(e) =>
                          departmentStore.updateConsultationRecord(activeRecord.id, {
                            serviceType: e.target.value as ConsultationServiceType,
                          })
                        }
                        className="w-full mt-0.5 rounded-md glass-input px-2 py-1 text-[10px] text-slate-100"
                      >
                        {Object.entries(CONSULTATION_SERVICE_META).map(([k, m]) => (
                          <option key={k} value={k} className="bg-slate-900">
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9.5px] text-slate-400">
                        Gói ngân sách
                      </label>
                      <select
                        value={activeRecord.budgetTier}
                        onChange={(e) =>
                          departmentStore.updateConsultationRecord(activeRecord.id, {
                            budgetTier: e.target.value as ConsultationBudgetTier,
                          })
                        }
                        className="w-full mt-0.5 rounded-md glass-input px-2 py-1 text-[10px] text-slate-100"
                      >
                        {Object.entries(CONSULTATION_BUDGET_META).map(([k, m]) => (
                          <option key={k} value={k} className="bg-slate-900">
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9.5px] text-slate-400">
                        Tuần dự kiến
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={52}
                        value={activeRecord.desiredWeeks}
                        onChange={(e) =>
                          departmentStore.updateConsultationRecord(activeRecord.id, {
                            desiredWeeks: Math.max(1, Number(e.target.value) || 2),
                          })
                        }
                        className="w-full mt-0.5 rounded-md glass-input px-2 py-1 text-[10px] text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[9.5px] text-slate-400">
                      Nhu cầu gốc &amp; Bài toán khách hàng
                    </label>
                    <textarea
                      rows={2}
                      value={activeRecord.problemStatement}
                      onChange={(e) =>
                        departmentStore.updateConsultationRecord(activeRecord.id, {
                          problemStatement: e.target.value,
                        })
                      }
                      className="w-full mt-0.5 rounded-md glass-input px-2 py-1 text-[10.5px] text-slate-100 resize-none"
                    />
                  </div>
                </div>

                {/* CHECKLIST KHẢO SÁT 6 HẠNG MỤC */}
                <div className="p-2.5 rounded-xl glass-subcard border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-cyan-200">
                      Checklist Khảo Sát &amp; Chốt Phạm Vi (Bước 0→1)
                    </span>
                    <span className="text-[10px] font-mono text-slate-300">
                      {readiness.completedChecklist}/{readiness.totalChecklist} mục
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {CONSULTATION_CHECKLIST_ITEMS.map((item) => {
                      const checked = Boolean(activeRecord.checklist?.[item.key]);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            departmentStore.toggleConsultationChecklistItem(
                              activeRecord.id,
                              item.key,
                            )
                          }
                          className={`p-2 rounded-lg border text-left flex items-start gap-2 transition ${
                            checked
                              ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                              : 'bg-black/20 border-white/10 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              checked ? 'text-emerald-300' : 'text-slate-500'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[10px] leading-snug">
                              {item.label}
                            </div>
                            <div className="text-[9.5px] opacity-80 leading-snug mt-0.5">
                              {item.hint}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'proposal' && (
              <div className="space-y-2">
                <div className="p-2.5 rounded-xl glass-subcard border border-violet-400/35 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-violet-200">
                      Tư Vấn Kiến Trúc, Lộ Trình &amp; Báo Giá Sơ Bộ
                    </div>
                    <div className="text-[10px] text-slate-300">
                      Tự động gợi ý công nghệ, tầng sản xuất, thời gian &amp; gói bảo hành SLA
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDownloadMarkdown(activeRecord)}
                      className="px-2.5 py-1.5 rounded-lg glass-pill hover:border-cyan-400/60 text-[10px] font-semibold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Tải Biên Bản (.md)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        departmentStore.generateProposalForConsultation(
                          activeRecord.id,
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-400 to-sky-400 hover:from-violet-300 hover:to-sky-300 text-slate-950 font-bold text-[10.5px] flex items-center gap-1 shadow"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {activeRecord.proposal
                          ? 'Cập nhật Đề xuất'
                          : 'Lập Đề xuất Tự động'}
                      </span>
                    </button>
                  </div>
                </div>

                {activeRecord.proposal ? (
                  <div className="p-2.5 rounded-xl glass-subcard border border-white/10 space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                      <div className="p-2 rounded-lg bg-black/25 border border-white/10">
                        <div className="text-slate-400">Phân khu tòa nhà</div>
                        <div className="font-bold text-sky-200 mt-0.5">
                          {activeRecord.proposal.buildingFloorLabel}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-black/25 border border-white/10">
                        <div className="text-slate-400">Ngân sách dự kiến</div>
                        <div className="font-bold text-amber-200 mt-0.5">
                          {activeRecord.proposal.estimatedBudgetRange}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-black/25 border border-white/10">
                        <div className="text-slate-400">Tiến độ triển khai</div>
                        <div className="font-bold text-emerald-200 mt-0.5">
                          {activeRecord.proposal.estimatedWeeks} tuần
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-black/25 border border-white/10">
                        <div className="text-slate-400">Bảo hành đề xuất</div>
                        <div className="font-bold text-cyan-200 mt-0.5 uppercase">
                          Gói {activeRecord.proposal.suggestedWarrantyTier}
                        </div>
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-black/25 border border-white/10">
                      <div className="text-[9.5px] text-slate-400">
                        Tech Stack đề xuất
                      </div>
                      <div className="font-mono text-[10.5px] text-cyan-200 mt-0.5">
                        {activeRecord.proposal.recommendedStack}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-slate-200">
                        Danh mục sản phẩm / dịch vụ bàn giao:
                      </div>
                      {activeRecord.proposal.deliverables.map((d, idx) => (
                        <div
                          key={idx}
                          className="text-[10.5px] text-slate-200 flex items-start gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
                          <span>{d}</span>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-amber-200">
                        Lưu ý &amp; Quản trị rủi ro:
                      </div>
                      {activeRecord.proposal.risksAndNotes.map((r, idx) => (
                        <div
                          key={idx}
                          className="text-[10px] text-slate-300 pl-2 border-l-2 border-amber-400/50"
                        >
                          {r}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl glass-subcard text-center text-slate-300">
                    Bấm &ldquo;Lập Đề xuất Tự động&rdquo; để hệ thống tổng hợp giải pháp kỹ thuật &amp; báo giá theo hồ sơ khảo sát.
                  </div>
                )}

                <div className="p-2.5 rounded-xl glass-subcard border border-white/10 space-y-1">
                  <label className="text-[10px] font-semibold text-slate-300">
                    Ghi chú của Chuyên viên Tư vấn:
                  </label>
                  <textarea
                    rows={2}
                    value={activeRecord.consultantNotes}
                    onChange={(e) =>
                      departmentStore.updateConsultationRecord(activeRecord.id, {
                        consultantNotes: e.target.value,
                      })
                    }
                    placeholder="Ghi nhận cam kết đặc biệt, lịch demo hoặc yêu cầu riêng từ khách hàng..."
                    className="w-full rounded-md glass-input px-2 py-1 text-[10.5px] text-slate-100 resize-none"
                  />
                </div>
              </div>
            )}

            {activeTab === 'handoff' && (
              <div className="p-2.5 rounded-xl border border-emerald-400/45 bg-emerald-500/10 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-emerald-200 flex items-center gap-1.5">
                    <Rocket className="w-4 h-4 text-emerald-300" />
                    <span>Chốt Phạm Vi &amp; Chuyển Giao Thực Thi</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[9.5px] font-bold ${
                      readiness.readyForHandoff
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                        : 'bg-amber-500/20 border-amber-400/50 text-amber-100'
                    }`}
                  >
                    {readiness.readyForHandoff
                      ? 'Hồ sơ đủ điều kiện bàn giao'
                      : `Khuyến nghị hoàn thiện thêm (${readiness.percent}%)`}
                  </span>
                </div>

                <div className="p-2 rounded-lg bg-black/25 border border-white/10 text-[10.5px] space-y-1">
                  <div>
                    <strong>Dự án:</strong> {activeRecord.projectTitle}
                  </div>
                  <div>
                    <strong>Khách hàng:</strong> {activeRecord.customerName}
                  </div>
                  <div>
                    <strong>Đơn vị tiếp nhận:</strong>{' '}
                    {CONSULTATION_SERVICE_META[activeRecord.serviceType].floorLabel}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      departmentStore.handoffConsultationToProduction(
                        activeRecord.id,
                      )
                    }
                    className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-lg transition"
                  >
                    <Rocket className="w-4 h-4" />
                    <span>Chốt &amp; Giao 9 AI Agents (B1→B9)</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      departmentStore.handoffConsultationToAfterSales(
                        activeRecord.id,
                      )
                    }
                    className="px-3 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/55 text-amber-100 font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-300" />
                    <span>Tiếp nhận sang Bảo Hành &amp; Bảo Trì</span>
                  </button>
                </div>

                {(activeRecord.linkedTaskId || activeRecord.linkedWarrantyId) && (
                  <div className="p-2 rounded-lg bg-emerald-950/50 border border-emerald-400/45 text-[10.5px] text-emerald-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                      {activeRecord.linkedTaskId
                        ? `Đã đẩy vào Pipeline 9 AI Agents (${activeRecord.linkedTaskId})`
                        : `Đã mở hợp đồng Bảo Trì / SLA (${activeRecord.linkedWarrantyId})`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        departmentStore.openHudWindow(
                          activeRecord.linkedTaskId ? 'taskMonitor' : 'afterSales',
                        )
                      }
                      className="px-2 py-0.5 rounded bg-emerald-400/20 border border-emerald-400/50 text-[10px] font-bold"
                    >
                      Mở theo dõi
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
