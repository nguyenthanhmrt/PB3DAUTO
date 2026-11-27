import {
  ConsultationBudgetTier,
  ConsultationChecklistKey,
  ConsultationProposalSummary,
  ConsultationRecord,
  ConsultationServiceType,
  ConsultationStage,
  TargetPlatform,
  WarrantyPlanTier,
} from '../types/agent';

export const CONSULTATION_STAGE_ORDER: readonly ConsultationStage[] = [
  'intake',
  'discovery',
  'proposal',
  'approved',
  'handed_off',
] as const;

export const CONSULTATION_STAGE_META: Record<
  ConsultationStage,
  { step: number; label: string; shortLabel: string; badgeCls: string }
> = {
  intake: {
    step: 1,
    label: '1. Tiếp nhận nhu cầu',
    shortLabel: 'Tiếp nhận',
    badgeCls: 'bg-sky-500/20 border-sky-400/45 text-sky-200',
  },
  discovery: {
    step: 2,
    label: '2. Khảo sát & Chốt phạm vi',
    shortLabel: 'Khảo sát',
    badgeCls: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200',
  },
  proposal: {
    step: 3,
    label: '3. Đề xuất giải pháp & Báo giá',
    shortLabel: 'Đề xuất',
    badgeCls: 'bg-violet-500/20 border-violet-400/45 text-violet-200',
  },
  approved: {
    step: 4,
    label: '4. Khách hàng chốt ký duyệt',
    shortLabel: 'Đã chốt',
    badgeCls: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
  },
  handed_off: {
    step: 5,
    label: '5. Đã bàn giao sản xuất / dịch vụ',
    shortLabel: 'Đã bàn giao',
    badgeCls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
  },
};

export const CONSULTATION_SERVICE_META: Record<
  ConsultationServiceType,
  {
    label: string;
    platform: TargetPlatform;
    floorLabel: string;
    stack: string;
    badgeCls: string;
  }
> = {
  android_app: {
    label: 'Ứng dụng Android (.apk)',
    platform: 'android',
    floorLabel: 'Tầng 1 · Dự án Android',
    stack: 'Kotlin · Jetpack Compose · Room/DataStore · Android 14+ ApkStart QA',
    badgeCls: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
  },
  windows_software: {
    label: 'Phần mềm Windows (.exe)',
    platform: 'windows',
    floorLabel: 'Tầng 2 · Software Windows',
    stack: 'TypeScript / Electron / .NET Desktop · SQLite Offline · Inno Setup (.exe)',
    badgeCls: 'bg-sky-500/20 border-sky-400/45 text-sky-200',
  },
  website_portal: {
    label: 'Website / Web App Portal',
    platform: 'web',
    floorLabel: 'Tầng 3 · Website',
    stack: 'React 18 · TypeScript · Tailwind CSS · REST API / Cloudflare Edge',
    badgeCls: 'bg-purple-500/20 border-purple-400/45 text-purple-200',
  },
  multi_platform: {
    label: 'Hệ sinh thái Đa nền tảng (Android + Win + Web)',
    platform: 'both',
    floorLabel: 'Tầng 1–4 · Toàn Tòa Nhà',
    stack: 'Shared REST/WebSocket API · Android Compose + Windows App + Web Admin',
    badgeCls: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
  },
  maintenance_service: {
    label: 'Dịch vụ Nâng cấp / Bảo trì Hệ thống',
    platform: 'both',
    floorLabel: 'Tầng 4 · Xuất Bản & Hậu mãi',
    stack: 'Audit Hiệu năng & Bảo mật · Hotfix Pipeline · Giám sát Crash/Log & SLA',
    badgeCls: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200',
  },
};

export const CONSULTATION_BUDGET_META: Record<
  ConsultationBudgetTier,
  {
    label: string;
    rangeText: string;
    defaultWeeks: number;
    suggestedWarranty: WarrantyPlanTier;
  }
> = {
  starter: {
    label: 'Khởi động (MVP gọn)',
    rangeText: '10 – 25 triệu VNĐ',
    defaultWeeks: 2,
    suggestedWarranty: 'standard',
  },
  growth: {
    label: 'Tăng trưởng (Tiêu chuẩn)',
    rangeText: '25 – 75 triệu VNĐ',
    defaultWeeks: 4,
    suggestedWarranty: 'business',
  },
  enterprise: {
    label: 'Doanh nghiệp (Toàn diện)',
    rangeText: '80 – 200+ triệu VNĐ',
    defaultWeeks: 8,
    suggestedWarranty: 'vip',
  },
};

export const CONSULTATION_CHECKLIST_ITEMS: ReadonlyArray<{
  key: ConsultationChecklistKey;
  label: string;
  hint: string;
}> = [
  {
    key: 'business_goal',
    label: 'Xác định mục tiêu kinh doanh & KPI cốt lõi',
    hint: 'Khách hàng giải quyết bài toán gì, đo lường hiệu quả thế nào?',
  },
  {
    key: 'target_platform',
    label: 'Chốt nền tảng triển khai & thiết bị mục tiêu',
    hint: 'Android APK, Windows EXE, Website hay kết hợp đa nền tảng',
  },
  {
    key: 'mvp_scope',
    label: 'Phân tách tính năng MVP (đợt 1) vs Mở rộng (v2)',
    hint: 'Tránh phình phạm vi làm chậm ngày bàn giao đầu tiên',
  },
  {
    key: 'security_data',
    label: 'Yêu cầu bảo mật, phân quyền & chế độ Offline',
    hint: 'Sao lưu cục bộ, đăng nhập, mã hóa dữ liệu & quyền hệ điều hành',
  },
  {
    key: 'integrations',
    label: 'Tích hợp API ngoài, máy in, thanh toán hoặc hệ thống cũ',
    hint: 'QR thanh toán, hóa đơn điện tử, phần cứng POS hoặc webhook nội bộ',
  },
  {
    key: 'warranty_sla',
    label: 'Thống nhất gói Bảo hành & SLA sau bán hàng',
    hint: '6 / 12 / 24 tháng, thời gian phản hồi sự cố & bảo trì định kỳ',
  },
];

export interface ConsultationTemplateItem {
  id: string;
  label: string;
  customerName: string;
  projectTitle: string;
  serviceType: ConsultationServiceType;
  targetUsers: string;
  budgetTier: ConsultationBudgetTier;
  desiredWeeks: number;
  problemStatement: string;
}

export const CONSULTATION_TEMPLATES: readonly ConsultationTemplateItem[] = [
  {
    id: 'tpl-android-retail',
    label: 'App Android Bán Hàng',
    customerName: 'Chuỗi Cửa Hàng Tiện Lợi An Tâm',
    projectTitle: 'Ứng Dụng Android Quản Lý Bán Hàng & Tích Điểm',
    serviceType: 'android_app',
    targetUsers: 'Nhân viên thu ngân tại quầy và khách hàng thành viên mobile',
    budgetTier: 'growth',
    desiredWeeks: 4,
    problemStatement:
      'Cần ứng dụng Android quét mã vạch bằng camera, tạo đơn nhanh cả khi mất mạng Wi-Fi, tích điểm khách hàng và tự đồng bộ khi có kết nối.',
  },
  {
    id: 'tpl-windows-warehouse',
    label: 'Phần mềm Windows Kho',
    customerName: 'Công Ty Phân Phối Đông Nam Á',
    projectTitle: 'Phần Mềm Windows Quản Lý Kho, Công Nợ & In Hóa Đơn',
    serviceType: 'windows_software',
    targetUsers: 'Kế toán kho, thủ kho và ban giám đốc xem báo cáo ngày',
    budgetTier: 'growth',
    desiredWeeks: 4,
    problemStatement:
      'Thủ kho đang dùng Excel rời rạc dễ sai tồn kho. Cần phần mềm Windows chạy mượt trên máy cấu hình vừa, hỗ trợ in phiếu xuất nhập khổ A5/K80 và sao lưu tự động.',
  },
  {
    id: 'tpl-web-booking',
    label: 'Website & CRM Đặt Lịch',
    customerName: 'Phòng Khám Nha Khoa Nụ Cười Mới',
    projectTitle: 'Website Đặt Lịch Hẹn & Cổng Chăm Sóc Khách Hàng',
    serviceType: 'website_portal',
    targetUsers: 'Khách hàng đặt lịch online trên điện thoại & lễ tân quản lý lịch hẹn',
    budgetTier: 'starter',
    desiredWeeks: 3,
    problemStatement:
      'Khách hàng cần xem bảng giá minh bạch, đặt lịch theo bác sĩ/khung giờ trực tuyến và nhận nhắc lịch tự động thay vì nhắn tin thủ công.',
  },
  {
    id: 'tpl-maintenance',
    label: 'Dịch vụ Bảo Trì & Tối Ưu',
    customerName: 'Doanh Nghiệp Vận Tải Sao Việt',
    projectTitle: 'Gói Bảo Trì, Vá Lỗi & Nâng Cấp Hệ Thống Điều Vận 24/7',
    serviceType: 'maintenance_service',
    targetUsers: 'Đội ngũ vận hành nội bộ & tài xế dùng app hàng ngày',
    budgetTier: 'enterprise',
    desiredWeeks: 2,
    problemStatement:
      'Hệ thống hiện tại bị chậm vào giờ cao điểm và thiếu cơ chế giám sát crash/backup định kỳ. Cần kiểm toán mã nguồn, vá lỗi tồn đọng và ký SLA bảo trì 12 tháng.',
  },
];

export interface ConsultationReadinessInfo {
  completedChecklist: number;
  totalChecklist: number;
  fieldsComplete: boolean;
  percent: number;
  readyForHandoff: boolean;
}

export function computeConsultationReadiness(
  record: ConsultationRecord,
): ConsultationReadinessInfo {
  const completedChecklist = CONSULTATION_CHECKLIST_ITEMS.filter((item) =>
    Boolean(record.checklist?.[item.key]),
  ).length;
  const totalChecklist = CONSULTATION_CHECKLIST_ITEMS.length;
  const fieldsComplete = Boolean(
    record.customerName.trim() &&
      record.projectTitle.trim() &&
      record.problemStatement.trim(),
  );

  const checklistScore = Math.round((completedChecklist / totalChecklist) * 70);
  const fieldsScore = fieldsComplete ? 30 : 10;
  const percent = Math.min(100, checklistScore + fieldsScore);
  const readyForHandoff = fieldsComplete && completedChecklist >= 3;

  return {
    completedChecklist,
    totalChecklist,
    fieldsComplete,
    percent,
    readyForHandoff,
  };
}

export function generateConsultationProposal(
  record: ConsultationRecord,
  now = Date.now(),
): ConsultationProposalSummary {
  const svcMeta = CONSULTATION_SERVICE_META[record.serviceType];
  const budgetMeta = CONSULTATION_BUDGET_META[record.budgetTier];
  const estimatedWeeks = Math.max(
    1,
    record.desiredWeeks || budgetMeta.defaultWeeks,
  );

  const deliverables: string[] = [
    `Tài liệu đặc tả SRS & Kiến trúc hệ thống cho ${svcMeta.label}`,
    `Bộ giao diện UI/UX chuẩn Dark/Light & Responsive đa kích thước`,
  ];

  if (record.serviceType === 'android_app') {
    deliverables.push(
      'Mã nguồn Kotlin / Jetpack Compose + gói cài đặt Android (.apk) đã kiểm thử ApkStart',
    );
  } else if (record.serviceType === 'windows_software') {
    deliverables.push(
      'Ứng dụng Windows Desktop (.exe / .zip) hỗ trợ dữ liệu offline & sao lưu cục bộ',
    );
  } else if (record.serviceType === 'website_portal') {
    deliverables.push(
      'Bản build Website tối ưu hiệu năng (dist/ + .zip) sẵn sàng triển khai domain/Cloudflare',
    );
  } else if (record.serviceType === 'multi_platform') {
    deliverables.push(
      'Trọn bộ đồng bộ Android (.apk) + Windows (.exe) + Website quản trị',
    );
  } else {
    deliverables.push(
      'Báo cáo Audit hệ thống, bản vá Hotfix ưu tiên & hợp đồng SLA bảo trì định kỳ',
    );
  }

  deliverables.push(
    `Hồ sơ nghiệm thu Hội Đồng Tổng Duyệt 4 thành viên & phiếu bảo hành sau bán hàng`,
  );

  const risksAndNotes: string[] = [
    record.checklist?.security_data
      ? 'Đã xác nhận yêu cầu phân quyền, sao lưu và an toàn dữ liệu.'
      : 'Cần chốt thêm chính sách sao lưu & phân quyền người dùng ở Bước 2.',
    record.checklist?.integrations
      ? 'Đã ghi nhận phạm vi tích hợp bên thứ 3 — cần kiểm thử API sandbox sớm.'
      : 'Nếu phát sinh tích hợp cổng thanh toán / thiết bị ngoại vi sẽ ước lượng bổ sung.',
  ];

  return {
    recommendedStack: svcMeta.stack,
    buildingFloorLabel: svcMeta.floorLabel,
    estimatedWeeks,
    estimatedBudgetRange: budgetMeta.rangeText,
    suggestedWarrantyTier: budgetMeta.suggestedWarranty,
    deliverables,
    risksAndNotes,
    generatedAt: now,
  };
}

export function buildDispatchPromptFromConsultation(
  record: ConsultationRecord,
): string {
  const svcMeta = CONSULTATION_SERVICE_META[record.serviceType];
  const checkedItems = CONSULTATION_CHECKLIST_ITEMS.filter((item) =>
    Boolean(record.checklist?.[item.key]),
  ).map((item) => `- [Đã chốt] ${item.label}`);

  const lines = [
    `[HỒ SƠ TƯ VẤN & TIẾP NHẬN DỰ ÁN: ${record.code}]`,
    `Khách hàng: ${record.customerName}${record.contactInfo ? ` (${record.contactInfo})` : ''}`,
    `Tên dự án / dịch vụ: ${record.projectTitle}`,
    `Loại hình: ${svcMeta.label} (${svcMeta.floorLabel})`,
    `Đối tượng sử dụng: ${record.targetUsers || 'Người dùng cuối & Quản trị viên'}`,
    `Ngân sách / Tiến độ mục tiêu: ${CONSULTATION_BUDGET_META[record.budgetTier].rangeText} · ${record.desiredWeeks} tuần`,
    '',
    '1. BÀI TOÁN & NHU CẦU GỐC TỪ KHÁCH HÀNG:',
    record.problemStatement || 'Xây dựng giải pháp hoàn chỉnh, dễ sử dụng và ổn định.',
  ];

  if (checkedItems.length > 0) {
    lines.push('', '2. HẠNG MỤC KHẢO SÁT ĐÃ THỐNG NHẤT:', ...checkedItems);
  }

  if (record.proposal) {
    lines.push(
      '',
      '3. ĐỀ XUẤT KIẾN TRÚC & BÀN GIAO TỪ TƯ VẤN VIÊN:',
      `- Công nghệ đề xuất: ${record.proposal.recommendedStack}`,
      ...record.proposal.deliverables.map((d) => `- Sản phẩm bàn giao: ${d}`),
    );
  }

  if (record.consultantNotes.trim()) {
    lines.push('', `4. GHI CHÚ BỔ SUNG CỦA TƯ VẤN VIÊN: ${record.consultantNotes.trim()}`);
  }

  lines.push(
    '',
    'YÊU CẦU CHO ĐỘI NGŨ 9 AI AGENTS: Thiết kế đầy đủ (B1–B5), tự động lập trình thực tế tại Antigravity (B6), kiểm thử QA & Runtime/APK (B7), trình Hội Đồng Tổng Duyệt (B8) và đóng gói phát hành kèm hồ sơ bảo hành (B9).',
  );

  return lines.join('\n');
}

export function buildConsultationMarkdownReport(
  record: ConsultationRecord,
): string {
  const svcMeta = CONSULTATION_SERVICE_META[record.serviceType];
  const stageMeta = CONSULTATION_STAGE_META[record.stage];
  const budgetMeta = CONSULTATION_BUDGET_META[record.budgetTier];
  const checklistLines = CONSULTATION_CHECKLIST_ITEMS.map(
    (item) =>
      `- [${record.checklist?.[item.key] ? 'x' : ' '}] **${item.label}** — ${item.hint}`,
  ).join('\n');

  const proposalBlock = record.proposal
    ? [
        `## 3. Đề xuất giải pháp & Kiến trúc`,
        `- **Phân khu sản xuất:** ${record.proposal.buildingFloorLabel}`,
        `- **Công nghệ đề xuất:** ${record.proposal.recommendedStack}`,
        `- **Ước lượng thời gian:** ${record.proposal.estimatedWeeks} tuần`,
        `- **Khung ngân sách dự kiến:** ${record.proposal.estimatedBudgetRange}`,
        `- **Gói bảo hành đề xuất:** ${record.proposal.suggestedWarrantyTier.toUpperCase()}`,
        '',
        '### Sản phẩm & Dịch vụ bàn giao',
        ...record.proposal.deliverables.map((d) => `- ${d}`),
      ].join('\n')
    : '## 3. Đề xuất giải pháp\n_Chưa khởi tạo đề xuất kỹ thuật._';

  return [
    `# HỒ SƠ TƯ VẤN & TIẾP NHẬN (${record.code})`,
    '',
    `- **Dự án / Dịch vụ:** ${record.projectTitle}`,
    `- **Khách hàng:** ${record.customerName} (${record.contactInfo || 'Chưa cập nhật'})`,
    `- **Loại hình:** ${svcMeta.label}`,
    `- **Trạng thái quy trình:** ${stageMeta.label}`,
    `- **Gói ngân sách:** ${budgetMeta.label} (${budgetMeta.rangeText})`,
    '',
    '## 1. Nhu cầu & Bài toán ban đầu',
    record.problemStatement || '_Chưa mô tả_',
    '',
    `- **Đối tượng sử dụng:** ${record.targetUsers || '_Chưa xác định_'}`,
    '',
    '## 2. Checklist khảo sát tư vấn',
    checklistLines,
    '',
    proposalBlock,
    '',
    record.consultantNotes
      ? `## 4. Ghi chú tư vấn viên\n${record.consultantNotes}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function createInitialConsultationState(
  now = Date.now(),
): ConsultationRecord[] {
  const dayMs = 24 * 60 * 60 * 1000;
  const rec1Base: ConsultationRecord = {
    id: 'cons-demo-1',
    code: 'TV-2601',
    customerName: 'Chuỗi Bán Lẻ An Tâm',
    contactInfo: '0908 112 345 · an.nguyen@antam.vn',
    projectTitle: 'App Android Bán Hàng & Tích Điểm Offline',
    serviceType: 'android_app',
    targetPlatform: 'android',
    problemStatement:
      'Cần ứng dụng Android bán hàng tại quầy quét mã vạch, hoạt động ổn định khi mất mạng và tự đồng bộ đơn cuối ngày.',
    targetUsers: 'Nhân viên thu ngân & quản lý chi nhánh',
    budgetTier: 'growth',
    desiredWeeks: 4,
    stage: 'proposal',
    checklist: {
      business_goal: true,
      target_platform: true,
      mvp_scope: true,
      security_data: true,
      warranty_sla: true,
    },
    consultantNotes:
      'Khách ưu tiên giao diện nút bấm lớn, chạy mượt trên máy POS Android 12–14 và kiểm thử bằng ApkStart trước khi bàn giao.',
    proposal: null,
    createdAt: now - 2 * dayMs,
    updatedAt: now - 4 * 60 * 60 * 1000,
  };
  rec1Base.proposal = generateConsultationProposal(rec1Base, now - 4 * 60 * 60 * 1000);

  const rec2: ConsultationRecord = {
    id: 'cons-demo-2',
    code: 'TV-2602',
    customerName: 'Phòng Khám Nha Khoa Nụ Cười Mới',
    contactInfo: 'contact@nucuoimoi.vn',
    projectTitle: 'Website Đặt Lịch Hẹn & Quản Lý Hồ Sơ Khách Hàng',
    serviceType: 'website_portal',
    targetPlatform: 'web',
    problemStatement:
      'Muốn khách hàng tự chọn bác sĩ, khung giờ khám online trên mobile và lễ tân xác nhận ngay trên trình duyệt.',
    targetUsers: 'Bệnh nhân đặt lịch & Lễ tân phòng khám',
    budgetTier: 'starter',
    desiredWeeks: 3,
    stage: 'discovery',
    checklist: {
      business_goal: true,
      target_platform: true,
      mvp_scope: false,
      security_data: false,
      integrations: false,
      warranty_sla: false,
    },
    consultantNotes: 'Đang khảo sát thêm nhu cầu tích hợp nhắc lịch qua Zalo/SMS.',
    proposal: null,
    createdAt: now - 1 * dayMs,
    updatedAt: now - 6 * 60 * 60 * 1000,
  };

  return [rec1Base, rec2];
}
