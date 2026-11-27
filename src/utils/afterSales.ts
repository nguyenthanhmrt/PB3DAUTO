import {
  AfterSalesState,
  MaintenanceTicket,
  MaintenanceTicketCategory,
  MaintenanceTicketPriority,
  MaintenanceTicketStatus,
  PipelineTask,
  TargetPlatform,
  WarrantyCheckId,
  WarrantyPlanTier,
  WarrantyRecord,
} from '../types/agent';

export const WARRANTY_PLAN_META: Record<
  WarrantyPlanTier,
  { label: string; slaText: string; defaultMonths: number; badgeCls: string }
> = {
  standard: {
    label: 'Tiêu Chuẩn',
    slaText: 'SLA phản hồi 24h',
    defaultMonths: 6,
    badgeCls: 'bg-sky-500/20 border-sky-400/45 text-sky-200',
  },
  business: {
    label: 'Doanh Nghiệp',
    slaText: 'SLA xử lý 4h',
    defaultMonths: 12,
    badgeCls: 'bg-violet-500/20 border-violet-400/45 text-violet-200',
  },
  vip: {
    label: 'VIP 24/7',
    slaText: 'Ưu tiên Hotfix 1h',
    defaultMonths: 24,
    badgeCls: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
  },
};

export const MAINTENANCE_CATEGORY_META: Record<
  MaintenanceTicketCategory,
  { label: string; cls: string }
> = {
  bugfix: {
    label: 'Sửa lỗi / Crash',
    cls: 'bg-rose-500/20 border-rose-400/45 text-rose-200',
  },
  security: {
    label: 'Vá bảo mật',
    cls: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
  },
  upgrade: {
    label: 'Nâng cấp',
    cls: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200',
  },
  support: {
    label: 'Hỗ trợ vận hành',
    cls: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
  },
};

export const MAINTENANCE_PRIORITY_META: Record<
  MaintenanceTicketPriority,
  { label: string; cls: string }
> = {
  P0: { label: 'P0 Khẩn cấp', cls: 'bg-rose-600/35 border-rose-400 text-rose-100' },
  P1: { label: 'P1 Cao', cls: 'bg-amber-500/30 border-amber-400 text-amber-100' },
  P2: { label: 'P2 Trung bình', cls: 'bg-sky-500/25 border-sky-400/60 text-sky-100' },
  P3: { label: 'P3 Thấp', cls: 'bg-slate-600/35 border-slate-400/50 text-slate-200' },
};

export const MAINTENANCE_STATUS_META: Record<
  MaintenanceTicketStatus,
  { label: string; cls: string }
> = {
  open: { label: 'Mới tiếp nhận', cls: 'bg-rose-500/20 border-rose-400/45 text-rose-200' },
  in_progress: {
    label: 'Đang bảo trì',
    cls: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
  },
  patched: {
    label: 'Đã ra bản vá',
    cls: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200',
  },
  closed: {
    label: 'Hoàn tất & Đóng',
    cls: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
  },
};

export const PERIODIC_MAINTENANCE_CHECKS: ReadonlyArray<{
  id: WarrantyCheckId;
  label: string;
  detail: string;
}> = [
  {
    id: 'backup',
    label: 'Sao lưu mã nguồn & cấu hình phát hành',
    detail: 'Kiểm tra bản backup APK / EXE / DB gần nhất',
  },
  {
    id: 'crash_logcat',
    label: 'Rà soát Log lỗi, ANR & Crash Analytics',
    detail: 'Theo dõi Logcat Android / Event Viewer Windows / Console Web',
  },
  {
    id: 'security_deps',
    label: 'Kiểm tra lỗ hổng thư viện & chữ ký số',
    detail: 'Cập nhật dependencies và chứng chỉ ký phát hành',
  },
  {
    id: 'perf_audit',
    label: 'Đo hiệu năng & bộ nhớ sau triển khai',
    detail: 'Đánh giá tốc độ khởi động, FPS và tài nguyên sử dụng',
  },
];

export const PLATFORM_BADGE_VI: Record<TargetPlatform, string> = {
  android: 'Android (.apk)',
  windows: 'Windows (.exe)',
  web: 'Website',
  both: 'Đa nền tảng',
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function addMonthsTimestamp(startMs: number, months: number): number {
  const d = new Date(startMs);
  d.setMonth(d.getMonth() + Math.max(1, months));
  return d.getTime();
}

export interface WarrantyHealthInfo {
  status: 'active' | 'expiring' | 'expired';
  daysRemaining: number;
  progressPct: number;
}

export function computeWarrantyHealth(
  record: WarrantyRecord,
  now = Date.now(),
): WarrantyHealthInfo {
  const totalMs = Math.max(DAY_MS, record.endDate - record.startDate);
  const remainingMs = record.endDate - now;
  const daysRemaining = Math.ceil(remainingMs / DAY_MS);
  const elapsedPct = Math.min(
    100,
    Math.max(0, Math.round(((now - record.startDate) / totalMs) * 100)),
  );

  if (remainingMs <= 0) {
    return { status: 'expired', daysRemaining: 0, progressPct: 100 };
  }
  if (daysRemaining <= 30) {
    return { status: 'expiring', daysRemaining, progressPct: elapsedPct };
  }
  return { status: 'active', daysRemaining, progressPct: elapsedPct };
}

export function buildWarrantyFromTask(
  task: PipelineTask,
  options?: {
    customerName?: string;
    planTier?: WarrantyPlanTier;
    durationMonths?: number;
    releaseVersion?: string;
  },
  now = Date.now(),
): WarrantyRecord {
  const planTier = options?.planTier || 'business';
  const durationMonths =
    options?.durationMonths || WARRANTY_PLAN_META[planTier].defaultMonths;
  const startDate = task.completedAt || task.releasePackageInfo?.packagedAt || now;
  const endDate = addMonthsTimestamp(startDate, durationMonths);

  return {
    id: `war-${now}-${Math.random().toString(36).slice(2, 6)}`,
    sourceTaskId: task.id,
    projectTitle: task.title,
    platform: task.targetPlatform,
    releaseVersion: options?.releaseVersion || 'v1.0.0',
    customerName: options?.customerName || 'Khách hàng Doanh nghiệp',
    planTier,
    durationMonths,
    startDate,
    endDate,
    notes: task.releasePackageInfo?.summary || 'Đã nghiệm thu qua quy trình 9 AI Agents',
    checksCompleted: {},
    lastMaintenanceAt: null,
    createdAt: now,
  };
}

export function buildHotfixPromptFromTicket(
  ticket: MaintenanceTicket,
  warranty?: WarrantyRecord | null,
): string {
  const lines = [
    `[YÊU CẦU HOTFIX / BẢO TRÌ SAU BÁN HÀNG - ${ticket.priority}]`,
    `Sản phẩm: ${ticket.projectTitle} (${PLATFORM_BADGE_VI[ticket.platform]})`,
    `Phiên bản: ${warranty?.releaseVersion || 'v1.0.0'} · Khách hàng: ${ticket.reporterName}`,
    `Phân loại: ${MAINTENANCE_CATEGORY_META[ticket.category].label}`,
    `Tiêu đề sự cố: ${ticket.title}`,
    `Mô tả chi tiết: ${ticket.description || 'Cần kiểm tra, vá lỗi và kiểm thử hồi quy.'}`,
    'Yêu cầu thực hiện: Tái hiện vấn đề, sửa tận gốc, chạy kiểm thử QA / Emulator hoặc Web Preview và đóng gói bản vá mới.',
  ];
  return lines.join('\n');
}

export function createInitialAfterSalesState(now = Date.now()): AfterSalesState {
  const start1 = now - 12 * DAY_MS;
  const start2 = now - 340 * DAY_MS;
  const war1Id = 'war-demo-android-1';
  const war2Id = 'war-demo-windows-2';

  return {
    warranties: [
      {
        id: war1Id,
        projectTitle: 'Pomodoro Studio Mini (Android APK)',
        platform: 'android',
        releaseVersion: 'v1.0.4',
        customerName: 'Nội bộ & Người dùng Mobile',
        contactInfo: 'support@pb3d.local',
        planTier: 'vip',
        durationMonths: 24,
        startDate: start1,
        endDate: addMonthsTimestamp(start1, 24),
        notes: 'Đã kiểm thử ApkStart Emulator 100/100 và phát hành gói .apk',
        checksCompleted: {
          backup: now - 5 * DAY_MS,
          crash_logcat: now - 2 * DAY_MS,
        },
        lastMaintenanceAt: now - 2 * DAY_MS,
        createdAt: start1,
      },
      {
        id: war2Id,
        projectTitle: 'Hệ Thống Quản Lý Kho Desktop & Web',
        platform: 'windows',
        releaseVersion: 'v2.1.0',
        customerName: 'Công ty Vận Tải Minh Phát',
        contactInfo: 'it@minhphat.vn',
        planTier: 'business',
        durationMonths: 12,
        startDate: start2,
        endDate: addMonthsTimestamp(start2, 12),
        notes: 'Gói bảo trì 12 tháng sắp đến kỳ gia hạn — cần kiểm tra định kỳ.',
        checksCompleted: {
          backup: now - 20 * DAY_MS,
        },
        lastMaintenanceAt: now - 20 * DAY_MS,
        createdAt: start2,
      },
    ],
    tickets: [
      {
        id: 'tkt-demo-1',
        warrantyId: war1Id,
        projectTitle: 'Pomodoro Studio Mini (Android APK)',
        platform: 'android',
        title: 'Tối ưu thông báo chuông khi chuyển nền trên Android 14+',
        description:
          'Người dùng báo khi khóa màn hình lâu cần đảm bảo notification channel chuông báo hết giờ vẫn phát ổn định.',
        category: 'upgrade',
        priority: 'P2',
        status: 'open',
        reporterName: 'QA Hậu Kiểm',
        createdAt: now - 2 * DAY_MS,
        updatedAt: now - 2 * DAY_MS,
        resolvedAt: null,
      },
      {
        id: 'tkt-demo-2',
        warrantyId: war2Id,
        projectTitle: 'Hệ Thống Quản Lý Kho Desktop & Web',
        platform: 'windows',
        title: 'Xuất hóa đơn Excel bị trễ với hơn 5.000 dòng dữ liệu',
        description:
          'Cần thêm tiến trình worker/chunked export để không đơ giao diện Windows khi xuất báo cáo cuối tháng.',
        category: 'bugfix',
        priority: 'P1',
        status: 'in_progress',
        reporterName: 'Anh Tuấn · Minh Phát',
        resolutionNote: 'Đang tối ưu batch export theo từng 500 dòng.',
        createdAt: now - 1 * DAY_MS,
        updatedAt: now - 12 * 60 * 60 * 1000,
        resolvedAt: null,
      },
    ],
  };
}
