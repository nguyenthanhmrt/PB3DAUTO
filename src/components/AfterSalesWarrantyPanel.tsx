import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { departmentStore } from '../store/departmentStore';
import {
  AfterSalesState,
  MaintenanceTicketCategory,
  MaintenanceTicketPriority,
  MaintenanceTicketStatus,
  PipelineTask,
  TargetPlatform,
  WarrantyPlanTier,
} from '../types/agent';
import {
  computeWarrantyHealth,
  MAINTENANCE_CATEGORY_META,
  MAINTENANCE_PRIORITY_META,
  MAINTENANCE_STATUS_META,
  PERIODIC_MAINTENANCE_CHECKS,
  PLATFORM_BADGE_VI,
  WARRANTY_PLAN_META,
} from '../utils/afterSales';

interface AfterSalesWarrantyPanelProps {
  afterSales: AfterSalesState;
  tasks: PipelineTask[];
}

type AfterSalesTab = 'warranties' | 'tickets' | 'schedule';

export const AfterSalesWarrantyPanel: React.FC<
  AfterSalesWarrantyPanelProps
> = ({ afterSales, tasks }) => {
  const [activeTab, setActiveTab] = useState<AfterSalesTab>('warranties');
  const [ticketFilter, setTicketFilter] = useState<
    'all' | MaintenanceTicketStatus
  >('all');
  const [showNewWarrantyForm, setShowNewWarrantyForm] = useState(false);
  const [showNewTicketForm, setShowNewTicketForm] = useState(false);

  // Form cấp phiếu bảo hành mới
  const [warProjectTitle, setWarProjectTitle] = useState('');
  const [warPlatform, setWarPlatform] = useState<TargetPlatform>('android');
  const [warVersion, setWarVersion] = useState('v1.0.0');
  const [warCustomer, setWarCustomer] = useState('');
  const [warPlan, setWarPlan] = useState<WarrantyPlanTier>('business');
  const [warMonths, setWarMonths] = useState(12);
  const [warNotes, setWarNotes] = useState('');

  // Form tạo phiếu bảo trì mới
  const [tktWarrantyId, setTktWarrantyId] = useState<string>('');
  const [tktProjectTitle, setTktProjectTitle] = useState('');
  const [tktPlatform, setTktPlatform] = useState<TargetPlatform>('android');
  const [tktTitle, setTktTitle] = useState('');
  const [tktDescription, setTktDescription] = useState('');
  const [tktCategory, setTktCategory] =
    useState<MaintenanceTicketCategory>('bugfix');
  const [tktPriority, setTktPriority] =
    useState<MaintenanceTicketPriority>('P1');
  const [tktReporter, setTktReporter] = useState('Khách hàng');

  const stats = useMemo(() => {
    const now = Date.now();
    let activeCount = 0;
    let expiringCount = 0;
    for (const w of afterSales.warranties) {
      const health = computeWarrantyHealth(w, now);
      if (health.status === 'active') activeCount += 1;
      else if (health.status === 'expiring') expiringCount += 1;
    }
    const openTickets = afterSales.tickets.filter(
      (t) => t.status === 'open' || t.status === 'in_progress',
    ).length;
    const patchedTickets = afterSales.tickets.filter(
      (t) => t.status === 'patched' || t.status === 'closed',
    ).length;
    return { activeCount, expiringCount, openTickets, patchedTickets };
  }, [afterSales]);

  const completedTasksCount = useMemo(
    () =>
      tasks.filter((t) => t.status === 'completed' || t.releasePackageInfo?.ok)
        .length,
    [tasks],
  );

  const filteredTickets = useMemo(() => {
    if (ticketFilter === 'all') return afterSales.tickets;
    return afterSales.tickets.filter((t) => t.status === ticketFilter);
  }, [afterSales.tickets, ticketFilter]);

  const handleCreateWarranty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!warProjectTitle.trim()) return;
    departmentStore.registerWarrantyRecord({
      projectTitle: warProjectTitle,
      platform: warPlatform,
      releaseVersion: warVersion,
      customerName: warCustomer || 'Khách hàng',
      planTier: warPlan,
      durationMonths: warMonths,
      notes: warNotes,
    });
    setWarProjectTitle('');
    setWarCustomer('');
    setWarNotes('');
    setShowNewWarrantyForm(false);
  };

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tktTitle.trim()) return;
    const linkedWarranty = afterSales.warranties.find(
      (w) => w.id === tktWarrantyId,
    );
    departmentStore.createMaintenanceTicket({
      warrantyId: linkedWarranty ? linkedWarranty.id : null,
      projectTitle:
        linkedWarranty?.projectTitle || tktProjectTitle || 'Sản phẩm phần mềm',
      platform: linkedWarranty?.platform || tktPlatform,
      title: tktTitle,
      description: tktDescription,
      category: tktCategory,
      priority: tktPriority,
      reporterName: tktReporter,
    });
    setTktTitle('');
    setTktDescription('');
    setShowNewTicketForm(false);
    setActiveTab('tickets');
  };

  const openTicketQuickForWarranty = (
    warrantyId: string,
    projectTitle: string,
    platform: TargetPlatform,
  ) => {
    setTktWarrantyId(warrantyId);
    setTktProjectTitle(projectTitle);
    setTktPlatform(platform);
    setShowNewTicketForm(true);
    setActiveTab('tickets');
  };

  return (
    <div className="h-full flex flex-col gap-2 text-[11px] text-slate-100">
      {/* THỐNG KÊ NHANH SAU BÁN HÀNG */}
      <div className="grid grid-cols-4 gap-1.5 shrink-0">
        <div className="p-2 rounded-xl glass-subcard border border-emerald-400/30">
          <div className="text-[9.5px] text-slate-400">Đang bảo hành</div>
          <div className="text-sm font-bold text-emerald-300">
            {stats.activeCount}
          </div>
        </div>
        <div className="p-2 rounded-xl glass-subcard border border-amber-400/30">
          <div className="text-[9.5px] text-slate-400">Sắp hết hạn</div>
          <div className="text-sm font-bold text-amber-300">
            {stats.expiringCount}
          </div>
        </div>
        <div className="p-2 rounded-xl glass-subcard border border-rose-400/30">
          <div className="text-[9.5px] text-slate-400">Sự cố đang mở</div>
          <div className="text-sm font-bold text-rose-300">
            {stats.openTickets}
          </div>
        </div>
        <div className="p-2 rounded-xl glass-subcard border border-cyan-400/30">
          <div className="text-[9.5px] text-slate-400">Đã vá / Xong</div>
          <div className="text-sm font-bold text-cyan-300">
            {stats.patchedTickets}
          </div>
        </div>
      </div>

      {/* TABS ĐIỀU HƯỚNG */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1 p-1 rounded-xl glass-subcard">
          {(
            [
              {
                id: 'warranties',
                label: `Bảo Hành (${afterSales.warranties.length})`,
                icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />,
              },
              {
                id: 'tickets',
                label: `Sự Cố & Bảo Trì (${afterSales.tickets.length})`,
                icon: <Wrench className="w-3.5 h-3.5 text-amber-300" />,
              },
              {
                id: 'schedule',
                label: 'Bảo Trì Định Kỳ',
                icon: <CalendarCheck className="w-3.5 h-3.5 text-cyan-300" />,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 transition ${
                activeTab === tab.id
                  ? 'bg-emerald-500/25 border border-emerald-400/60 text-emerald-100'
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
          onClick={() => departmentStore.syncTasksToWarranty()}
          className="px-2.5 py-1 rounded-lg glass-pill hover:border-emerald-400/60 text-[10px] font-semibold text-emerald-200 flex items-center gap-1 transition"
          title="Tự động tạo phiếu bảo hành cho các dự án đã hoàn tất/đóng gói"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Đồng bộ ({completedTasksCount} dự án)</span>
        </button>
      </div>

      {/* NỘI DUNG TỪNG TAB */}
      <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll pr-1 space-y-2">
        {activeTab === 'warranties' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-slate-300">
                Hồ sơ bảo hành sản phẩm Android / Windows / Website &amp; cam kết SLA
              </span>
              <button
                type="button"
                onClick={() => setShowNewWarrantyForm((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/55 text-emerald-100 text-[10.5px] font-semibold flex items-center gap-1 transition shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showNewWarrantyForm ? 'Đóng form' : 'Cấp phiếu mới'}</span>
              </button>
            </div>

            {showNewWarrantyForm && (
              <form
                onSubmit={handleCreateWarranty}
                className="p-2.5 rounded-xl border border-emerald-400/45 bg-emerald-950/25 space-y-2"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    required
                    value={warProjectTitle}
                    onChange={(e) => setWarProjectTitle(e.target.value)}
                    placeholder="Tên dự án / sản phẩm..."
                    className="rounded-lg glass-input px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-emerald-400"
                  />
                  <input
                    type="text"
                    value={warCustomer}
                    onChange={(e) => setWarCustomer(e.target.value)}
                    placeholder="Tên khách hàng / đơn vị..."
                    className="rounded-lg glass-input px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  <select
                    value={warPlatform}
                    onChange={(e) =>
                      setWarPlatform(e.target.value as TargetPlatform)
                    }
                    className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
                  >
                    <option value="android" className="bg-slate-900">
                      Android APK
                    </option>
                    <option value="windows" className="bg-slate-900">
                      Windows EXE
                    </option>
                    <option value="web" className="bg-slate-900">
                      Website
                    </option>
                    <option value="both" className="bg-slate-900">
                      Đa nền tảng
                    </option>
                  </select>
                  <select
                    value={warPlan}
                    onChange={(e) => {
                      const nextPlan = e.target.value as WarrantyPlanTier;
                      setWarPlan(nextPlan);
                      setWarMonths(WARRANTY_PLAN_META[nextPlan].defaultMonths);
                    }}
                    className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
                  >
                    <option value="standard" className="bg-slate-900">
                      Tiêu Chuẩn (6T)
                    </option>
                    <option value="business" className="bg-slate-900">
                      Doanh Nghiệp (12T)
                    </option>
                    <option value="vip" className="bg-slate-900">
                      VIP 24/7 (24T)
                    </option>
                  </select>
                  <input
                    type="text"
                    value={warVersion}
                    onChange={(e) => setWarVersion(e.target.value)}
                    placeholder="v1.0.0"
                    className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] font-mono text-slate-100"
                  />
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={warMonths}
                    onChange={(e) =>
                      setWarMonths(Math.max(1, Number(e.target.value) || 6))
                    }
                    className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
                    title="Số tháng bảo hành"
                  />
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={warNotes}
                    onChange={(e) => setWarNotes(e.target.value)}
                    placeholder="Ghi chú phạm vi bảo hành / SLA..."
                    className="flex-1 rounded-lg glass-input px-2.5 py-1 text-[10.5px] text-slate-100"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[10.5px]"
                  >
                    Lưu phiếu
                  </button>
                </div>
              </form>
            )}

            {afterSales.warranties.map((w) => {
              const health = computeWarrantyHealth(w);
              const planMeta = WARRANTY_PLAN_META[w.planTier];
              const statusBadge =
                health.status === 'expired'
                  ? {
                      text: 'Hết hạn BH',
                      cls: 'bg-rose-500/20 border-rose-400/50 text-rose-200',
                    }
                  : health.status === 'expiring'
                    ? {
                        text: `Còn ${health.daysRemaining} ngày`,
                        cls: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
                      }
                    : {
                        text: `Còn ${health.daysRemaining} ngày`,
                        cls: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
                      };

              return (
                <div
                  key={w.id}
                  className="p-2.5 rounded-xl glass-subcard border border-white/10 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-100 truncate">
                        {w.projectTitle}
                      </div>
                      <div className="text-[10px] text-slate-300/90 flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span className="px-1.5 py-0.5 rounded bg-black/30 border border-white/10 font-mono">
                          {w.releaseVersion}
                        </span>
                        <span>{PLATFORM_BADGE_VI[w.platform]}</span>
                        <span>•</span>
                        <span>{w.customerName}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-wrap shrink-0">
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold ${planMeta.badgeCls}`}
                      >
                        {planMeta.label} · {planMeta.slaText}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold ${statusBadge.cls}`}
                      >
                        {statusBadge.text}
                      </span>
                    </div>
                  </div>

                  {/* THANH THỜI HẠN BẢO HÀNH */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[9.5px] text-slate-400 font-mono">
                      <span>
                        Bắt đầu:{' '}
                        {new Date(w.startDate).toLocaleDateString('vi-VN')}
                      </span>
                      <span>
                        Hết hạn:{' '}
                        {new Date(w.endDate).toLocaleDateString('vi-VN')} (
                        {w.durationMonths} tháng)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-black/35 overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          health.status === 'expired'
                            ? 'bg-rose-400'
                            : health.status === 'expiring'
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                        }`}
                        style={{ width: `${health.progressPct}%` }}
                      />
                    </div>
                  </div>

                  {w.notes && (
                    <div className="text-[10px] text-slate-300/85">
                      {w.notes}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-white/10">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          departmentStore.extendWarrantyRecord(w.id, 6)
                        }
                        className="px-2 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-100 text-[10px] font-semibold"
                      >
                        + Gia hạn 6 tháng
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openTicketQuickForWarranty(
                            w.id,
                            w.projectTitle,
                            w.platform,
                          )
                        }
                        className="px-2 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-100 text-[10px] font-semibold flex items-center gap-1"
                      >
                        <Wrench className="w-3 h-3" />
                        <span>Báo sự cố / Bảo trì</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => departmentStore.deleteWarrantyRecord(w.id)}
                      className="p-1 rounded hover:bg-rose-500/25 text-slate-400 hover:text-rose-200 transition"
                      title="Xóa phiếu bảo hành"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {activeTab === 'tickets' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'open', label: 'Mới nhận' },
                    { id: 'in_progress', label: 'Đang sửa' },
                    { id: 'patched', label: 'Đã vá' },
                    { id: 'closed', label: 'Đã đóng' },
                  ] as const
                ).map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setTicketFilter(flt.id)}
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold transition ${
                      ticketFilter === flt.id
                        ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                        : 'glass-subcard text-slate-300 border-white/10'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowNewTicketForm((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/55 text-amber-100 text-[10.5px] font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showNewTicketForm ? 'Đóng' : 'Tạo phiếu sự cố'}</span>
              </button>
            </div>

            {showNewTicketForm && (
              <form
                onSubmit={handleCreateTicket}
                className="p-2.5 rounded-xl border border-amber-400/45 bg-amber-950/25 space-y-2"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <select
                    value={tktWarrantyId}
                    onChange={(e) => setTktWarrantyId(e.target.value)}
                    className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
                  >
                    <option value="" className="bg-slate-900">
                      -- Chọn sản phẩm bảo hành (hoặc nhập tay) --
                    </option>
                    {afterSales.warranties.map((w) => (
                      <option key={w.id} value={w.id} className="bg-slate-900">
                        {w.projectTitle} ({PLATFORM_BADGE_VI[w.platform]})
                      </option>
                    ))}
                  </select>
                  {!tktWarrantyId && (
                    <input
                      type="text"
                      value={tktProjectTitle}
                      onChange={(e) => setTktProjectTitle(e.target.value)}
                      placeholder="Tên sản phẩm..."
                      className="rounded-lg glass-input px-2.5 py-1.5 text-[10.5px] text-slate-100"
                    />
                  )}
                  <input
                    type="text"
                    value={tktReporter}
                    onChange={(e) => setTktReporter(e.target.value)}
                    placeholder="Người báo sự cố..."
                    className="rounded-lg glass-input px-2.5 py-1.5 text-[10.5px] text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={tktCategory}
                    onChange={(e) =>
                      setTktCategory(
                        e.target.value as MaintenanceTicketCategory,
                      )
                    }
                    className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
                  >
                    <option value="bugfix" className="bg-slate-900">
                      Sửa lỗi / Crash
                    </option>
                    <option value="security" className="bg-slate-900">
                      Vá bảo mật
                    </option>
                    <option value="upgrade" className="bg-slate-900">
                      Nâng cấp
                    </option>
                    <option value="support" className="bg-slate-900">
                      Hỗ trợ vận hành
                    </option>
                  </select>
                  <select
                    value={tktPriority}
                    onChange={(e) =>
                      setTktPriority(
                        e.target.value as MaintenanceTicketPriority,
                      )
                    }
                    className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
                  >
                    <option value="P0" className="bg-slate-900">
                      P0 · Khẩn cấp
                    </option>
                    <option value="P1" className="bg-slate-900">
                      P1 · Cao
                    </option>
                    <option value="P2" className="bg-slate-900">
                      P2 · Trung bình
                    </option>
                    <option value="P3" className="bg-slate-900">
                      P3 · Thấp
                    </option>
                  </select>
                  {!tktWarrantyId && (
                    <select
                      value={tktPlatform}
                      onChange={(e) =>
                        setTktPlatform(e.target.value as TargetPlatform)
                      }
                      className="rounded-lg glass-input px-2 py-1.5 text-[10.5px] text-slate-100"
                    >
                      <option value="android" className="bg-slate-900">
                        Android
                      </option>
                      <option value="windows" className="bg-slate-900">
                        Windows
                      </option>
                      <option value="web" className="bg-slate-900">
                        Website
                      </option>
                      <option value="both" className="bg-slate-900">
                        Đa nền tảng
                      </option>
                    </select>
                  )}
                </div>

                <input
                  type="text"
                  required
                  value={tktTitle}
                  onChange={(e) => setTktTitle(e.target.value)}
                  placeholder="Tiêu đề lỗi / yêu cầu bảo trì..."
                  className="w-full rounded-lg glass-input px-2.5 py-1.5 text-[11px] text-slate-100"
                />
                <div className="flex gap-1.5">
                  <textarea
                    rows={2}
                    value={tktDescription}
                    onChange={(e) => setTktDescription(e.target.value)}
                    placeholder="Mô tả triệu chứng, phiên bản, log lỗi hoặc kỳ vọng..."
                    className="flex-1 rounded-lg glass-input px-2.5 py-1 text-[10.5px] text-slate-100 resize-none"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[10.5px] self-end"
                  >
                    Tạo phiếu
                  </button>
                </div>
              </form>
            )}

            {filteredTickets.length === 0 ? (
              <div className="p-4 rounded-xl glass-subcard text-center text-slate-400">
                Không có phiếu bảo trì nào trong bộ lọc này.
              </div>
            ) : (
              filteredTickets.map((tkt) => {
                const cat = MAINTENANCE_CATEGORY_META[tkt.category];
                const pri = MAINTENANCE_PRIORITY_META[tkt.priority];
                const st = MAINTENANCE_STATUS_META[tkt.status];
                return (
                  <div
                    key={tkt.id}
                    className="p-2.5 rounded-xl glass-subcard border border-white/10 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-100">
                          {tkt.title}
                        </div>
                        <div className="text-[10px] text-slate-300/90 mt-0.5">
                          {tkt.projectTitle} · {PLATFORM_BADGE_VI[tkt.platform]}{' '}
                          · Báo bởi: {tkt.reporterName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-wrap shrink-0">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${pri.cls}`}
                        >
                          {pri.label}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold ${cat.cls}`}
                        >
                          {cat.label}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </div>
                    </div>

                    {tkt.description && (
                      <div className="text-[10.5px] text-slate-200/90 leading-snug">
                        {tkt.description}
                      </div>
                    )}

                    <input
                      type="text"
                      value={tkt.resolutionNote || ''}
                      onChange={(e) =>
                        departmentStore.updateMaintenanceTicketStatus(
                          tkt.id,
                          tkt.status,
                          e.target.value,
                        )
                      }
                      placeholder="Ghi chú nguyên nhân / bản vá khắc phục..."
                      className="w-full rounded-md glass-input px-2 py-1 text-[10px] text-slate-100 placeholder-slate-400"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-white/10">
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            departmentStore.dispatchHotfixFromTicket(tkt.id)
                          }
                          className="px-2.5 py-1 rounded-md bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-slate-950 font-bold text-[10px] flex items-center gap-1 shadow"
                          title="Đẩy yêu cầu vá lỗi vào dây chuyền 9 AI Agents ngay"
                        >
                          <Rocket className="w-3 h-3" />
                          <span>Đẩy Hotfix cho 9 AI Agents</span>
                        </button>

                        {tkt.status === 'open' && (
                          <button
                            type="button"
                            onClick={() =>
                              departmentStore.updateMaintenanceTicketStatus(
                                tkt.id,
                                'in_progress',
                              )
                            }
                            className="px-2 py-1 rounded-md bg-amber-500/20 border border-amber-400/45 text-amber-100 text-[10px] font-semibold"
                          >
                            Tiếp nhận
                          </button>
                        )}
                        {(tkt.status === 'open' ||
                          tkt.status === 'in_progress') && (
                          <button
                            type="button"
                            onClick={() =>
                              departmentStore.updateMaintenanceTicketStatus(
                                tkt.id,
                                'patched',
                              )
                            }
                            className="px-2 py-1 rounded-md bg-cyan-500/20 border border-cyan-400/45 text-cyan-100 text-[10px] font-semibold"
                          >
                            Đã ra bản vá
                          </button>
                        )}
                        {tkt.status !== 'closed' && (
                          <button
                            type="button"
                            onClick={() =>
                              departmentStore.updateMaintenanceTicketStatus(
                                tkt.id,
                                'closed',
                              )
                            }
                            className="px-2 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/45 text-emerald-100 text-[10px] font-semibold"
                          >
                            Đóng phiếu
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {tkt.linkedHotfixTaskId && (
                          <span className="text-[9.5px] font-mono text-cyan-300">
                            Hotfix #{tkt.linkedHotfixTaskId.slice(-4)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            departmentStore.deleteMaintenanceTicket(tkt.id)
                          }
                          className="p-1 rounded hover:bg-rose-500/25 text-slate-400 hover:text-rose-200"
                          title="Xóa phiếu bảo trì"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {activeTab === 'schedule' && (
          <div className="space-y-2">
            <div className="text-[10.5px] text-slate-300">
              Checklist bảo trì định kỳ cho từng sản phẩm đã bàn giao sau bán hàng:
            </div>
            {afterSales.warranties.map((w) => {
              const completedCount = PERIODIC_MAINTENANCE_CHECKS.filter((c) =>
                Boolean(w.checksCompleted?.[c.id]),
              ).length;
              return (
                <div
                  key={w.id}
                  className="p-2.5 rounded-xl glass-subcard border border-white/10 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-100">
                        {w.projectTitle}
                      </div>
                      <div className="text-[9.5px] text-slate-400 flex items-center gap-1.5">
                        <span>{PLATFORM_BADGE_VI[w.platform]}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {w.lastMaintenanceAt
                            ? `Bảo trì gần nhất: ${new Date(
                                w.lastMaintenanceAt,
                              ).toLocaleDateString('vi-VN')}`
                            : 'Chưa ghi nhận lần kiểm tra'}
                        </span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 text-[10px] font-bold">
                      {completedCount}/{PERIODIC_MAINTENANCE_CHECKS.length} mục
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {PERIODIC_MAINTENANCE_CHECKS.map((chk) => {
                      const doneTs = w.checksCompleted?.[chk.id];
                      const checked = Boolean(doneTs);
                      return (
                        <button
                          key={chk.id}
                          type="button"
                          onClick={() =>
                            departmentStore.toggleWarrantyMaintenanceCheck(
                              w.id,
                              chk.id,
                            )
                          }
                          className={`p-2 rounded-lg border text-left transition flex items-start gap-2 ${
                            checked
                              ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-100'
                              : 'bg-black/20 border-white/10 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              checked ? 'text-emerald-300' : 'text-slate-500'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[10.5px] leading-tight">
                              {chk.label}
                            </div>
                            <div className="text-[9.5px] opacity-80 mt-0.5 leading-snug">
                              {checked && doneTs
                                ? `Đã kiểm tra: ${new Date(
                                    doneTs,
                                  ).toLocaleDateString('vi-VN')}`
                                : chk.detail}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
