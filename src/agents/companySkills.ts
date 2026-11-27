import {
  AgentId,
  CompanySkillCategory,
  CompanySkillItem,
  CompanySkillsConfig,
  PipelineTask,
} from '../types/agent';

export const SKILL_CATEGORY_META: Record<
  CompanySkillCategory,
  { label: string; badgeCls: string }
> = {
  ui_ux: {
    label: 'UI/UX & Compose',
    badgeCls: 'bg-fuchsia-500/20 border-fuchsia-400/45 text-fuchsia-200',
  },
  android_core: {
    label: 'Android Lõi & Build',
    badgeCls: 'bg-sky-500/20 border-sky-400/45 text-sky-200',
  },
  ai_media: {
    label: 'On-Device AI & Media',
    badgeCls: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200',
  },
  security_qa: {
    label: 'Bảo Mật & QA',
    badgeCls: 'bg-rose-500/20 border-rose-400/45 text-rose-200',
  },
  multi_device: {
    label: 'Wear · TV · Auto · XR',
    badgeCls: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
  },
  devops_git: {
    label: 'Play · Cloud · Git',
    badgeCls: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
  },
};

function defSkill(
  id: string,
  category: CompanySkillCategory,
  assignedAgents: AgentId[],
  keywords: string[],
  description: string,
): CompanySkillItem {
  return {
    id,
    name: id,
    description,
    category,
    assignedAgents,
    keywords,
    skillFilePath: `C:\\Users\\MRT\\.gemini\\config\\skills\\${id}\\SKILL.md`,
    source: 'builtin',
  };
}

export const BUILTIN_COMPANY_SKILLS: CompanySkillItem[] = [
  defSkill(
    'mobile-app-ui-design',
    'ui_ux',
    ['IdeaAgent', 'UiAgent', 'AntigravityAgent', 'ReviewAgent'],
    ['ui', 'ux', 'design', 'screen', 'mockup', 'mobile', 'giao dien', 'man hinh', 'onboarding', 'theme', 'layout'],
    'Thiết kế UI/UX mobile chuyên nghiệp (quy tắc 60/30/10, 8pt grid, thumb zone, 4 trạng thái, convention theo ngành).',
  ),
  defSkill(
    'lucian-uxui',
    'ui_ux',
    ['IdeaAgent', 'UiAgent', 'AntigravityAgent', 'ReviewAgent'],
    ['lucian', 'lucian-uxui', 'ui', 'ux', 'design', 'landing', 'dashboard', 'kanban', 'component', 'animation', 'theme', 'giao dien', 'web'],
    'Thư viện thành phần UI/UX tương tác Lucian UX/UI (light/dark theme, buttons, cards, auth, charts, dashboards, kanban, landing sections & motion).',
  ),
  defSkill(
    'adaptive',
    'ui_ux',
    ['UiAgent', 'IntegratorAgent', 'AntigravityAgent'],
    ['adaptive', 'tablet', 'foldable', 'desktop', 'responsive', 'da man hinh', 'window', 'compose'],
    'Thích ứng UI đa thiết bị (phone, tablet, foldable, desktop, TV, Auto, XR) với MediaQuery, Navigation3 Scenes & Grid.',
  ),
  defSkill(
    'edge-to-edge',
    'ui_ux',
    ['UiAgent', 'AntigravityAgent', 'QaAgent'],
    ['edge-to-edge', 'insets', 'status bar', 'navigation bar', 'ime', 'keyboard', 'compose'],
    'Chuẩn hóa edge-to-edge, xử lý WindowInsets, IME bàn phím và độ tương phản thanh hệ thống trên Android.',
  ),
  defSkill(
    'jetpack-compose-performance',
    'ui_ux',
    ['UiAgent', 'QaAgent', 'ReviewAgent', 'AntigravityAgent'],
    ['performance', 'recomposition', 'jank', 'lag', 'frame', 'hieu nang', 'compose', 'muot'],
    'Chẩn đoán và tối ưu hiệu năng Jetpack Compose, giảm recomposition thừa, chống rớt khung hình (jank).',
  ),
  defSkill(
    'migrate-xml-views-to-jetpack-compose',
    'ui_ux',
    ['UiAgent', 'AntigravityAgent', 'IntegratorAgent'],
    ['xml', 'compose', 'migrate', 'view', 'chuyen doi', 'giao dien'],
    'Quy trình chuyển đổi từng bước từ Android XML Views sang Jetpack Compose hiện đại.',
  ),
  defSkill(
    'navigation-3',
    'ui_ux',
    ['UiAgent', 'IntegratorAgent', 'AntigravityAgent'],
    ['navigation', 'nav3', 'backstack', 'deep link', 'scene', 'two-pane', 'bottom sheet', 'dieu huong'],
    'Triển khai Jetpack Navigation 3 (multi-backstack, deep links, dialogs, scenes list-detail/two-pane, Hilt).',
  ),
  defSkill(
    'navigation-event',
    'ui_ux',
    ['UiAgent', 'AntigravityAgent'],
    ['predictive back', 'back gesture', 'navigationevent', 'backhandler'],
    'Xử lý cử chỉ Back và hiệu ứng Predictive Back bằng androidx.navigationevent trên SDK 36+.',
  ),
  defSkill(
    'ink-app-builder',
    'ui_ux',
    ['UiAgent', 'CoderAgent', 'AntigravityAgent'],
    ['ink', 'draw', 'stylus', 'pen', 've', 'but', 'canvas'],
    'Xây dựng tính năng vẽ tay & bút cảm ứng độ trễ thấp với Jetpack Ink (androidx.ink) và Compose.',
  ),
  defSkill(
    'ink-custom-brush-builder',
    'ui_ux',
    ['UiAgent', 'AntigravityAgent'],
    ['brush', 'ink', 'stylus', 'drawing', 'co ve'],
    'Tạo BrushFamily tùy biến theo lực nhấn, độ nghiêng và tốc độ bút trong Jetpack Ink.',
  ),
  defSkill(
    'antigravity-custom-theme',
    'ui_ux',
    ['UiAgent', 'AntigravityAgent'],
    ['theme', 'palette', 'wallpaper', 'antigravity', 'giao dien', 'dark', 'light'],
    'Thiết kế và tùy biến giao diện / bảng màu cho Antigravity IDE & Manager.',
  ),
  defSkill(
    'agp-9-upgrade',
    'android_core',
    ['CoderAgent', 'IntegratorAgent', 'AntigravityAgent'],
    ['gradle', 'agp', 'build', 'android', 'migrate', 'apk'],
    'Nâng cấp và di trú dự án Android lên Android Gradle Plugin (AGP) phiên bản 9.',
  ),
  defSkill(
    'android-cli',
    'android_core',
    ['AntigravityAgent', 'QaAgent', 'GitHubAgent'],
    ['android cli', 'apk', 'emulator', 'avd', 'adb', 'install', 'layout', 'screen'],
    'Sử dụng `android` CLI để tạo dự án, cài/chạy APK, quản lý máy ảo AVD, kiểm tra layout & chụp màn hình.',
  ),
  defSkill(
    'ios-to-android',
    'android_core',
    ['IdeaAgent', 'EditorAgent', 'CoderAgent', 'UiAgent', 'AntigravityAgent'],
    ['ios', 'swift', 'swiftui', 'port', 'migrate', 'ble', 'healthkit', 'coredata', 'room'],
    'Chuyển đổi tính năng hoặc toàn bộ ứng dụng iOS/Swift sang Android (Compose, Room, WorkManager, Billing, BLE).',
  ),
  defSkill(
    'database-schema-validator',
    'android_core',
    ['EditorAgent', 'CoderAgent', 'QaAgent'],
    ['sql', 'schema', 'database', 'room', 'sqlite', 'csdl', 'du lieu'],
    'Kiểm tra tính an toàn, chuẩn đặt tên và tuân thủ quy chuẩn cho SQL Schema / CSDL.',
  ),
  defSkill(
    'json-to-pydantic',
    'android_core',
    ['CoderAgent', 'IntegratorAgent'],
    ['json', 'pydantic', 'model', 'schema', 'python', 'dto'],
    'Chuyển đổi dữ liệu JSON mẫu sang Python Pydantic Data Models chuẩn kiểu.',
  ),
  defSkill(
    'r8-analyzer',
    'android_core',
    ['CoderAgent', 'QaAgent', 'ReviewAgent'],
    ['r8', 'proguard', 'shrink', 'apk size', 'keep rules', 'toi uu', 'build'],
    'Phân tích cấu hình R8 / ProGuard để loại bỏ keep rules dư thừa và tối ưu kích thước APK/AAB.',
  ),
  defSkill(
    'appfunctions',
    'ai_media',
    ['IdeaAgent', 'CoderAgent', 'IntegratorAgent', 'AntigravityAgent'],
    ['appfunctions', 'agent', 'shortcut', 'voice', 'ai', 'automation'],
    'Phơi bày luồng nghiệp vụ app Android qua androidx.appfunctions cho AI Agent và trợ lý giọng nói.',
  ),
  defSkill(
    'camerax',
    'ai_media',
    ['CoderAgent', 'UiAgent', 'AntigravityAgent'],
    ['camera', 'camerax', 'photo', 'video', 'qr', 'chup anh', 'scan'],
    'Phát triển tính năng camera, quay video bất đồng bộ, ML Kit và hiệu ứng Media3 với CameraX.',
  ),
  defSkill(
    'litert-lm',
    'ai_media',
    ['IdeaAgent', 'CoderAgent', 'AntigravityAgent'],
    ['llm', 'litert', 'gemma', 'qwen', 'chat', 'ai offline', 'tom tat', 'on-device'],
    'Chạy mô hình LLM mở (.litertlm như Gemma, Qwen, Llama) trực tiếp trên thiết bị Android CPU/GPU.',
  ),
  defSkill(
    'litert-runtime',
    'ai_media',
    ['CoderAgent', 'IntegratorAgent', 'AntigravityAgent'],
    ['tflite', 'litert', 'ml', 'vision', 'inference', 'ai', 'embedding'],
    'Suy luận on-device với mô hình .tflite (CompiledModel API CPU/GPU, tối ưu bộ nhớ TensorBuffer).',
  ),
  defSkill(
    'media3-cast-integration',
    'ai_media',
    ['CoderAgent', 'UiAgent', 'AntigravityAgent'],
    ['media3', 'cast', 'video', 'audio', 'player', 'streaming'],
    'Tích hợp Google Cast (CastPlayer / RemoteCastPlayer) với Jetpack Media3 trong UI Compose và View.',
  ),
  defSkill(
    'ml-kit-genai-prompt-api',
    'ai_media',
    ['CoderAgent', 'AntigravityAgent'],
    ['ml kit', 'gemini nano', 'prompt api', 'genai', 'ai'],
    'Triển khai ML Kit GenAI Prompt API chạy on-device trên Gemini Nano (structured output, prefix caching).',
  ),
  defSkill(
    'mlkit-agent-api',
    'ai_media',
    ['IdeaAgent', 'CoderAgent', 'IntegratorAgent', 'AntigravityAgent'],
    ['ml kit', 'agent', 'gemini nano', 'aicore', 'chat', 'tool calling'],
    'Xây dựng tác nhân AI tự trị on-device với ML Kit GenAI Agent API, Gemini Nano & AppFunctions.',
  ),
  defSkill(
    'android-intent-security',
    'security_qa',
    ['EditorAgent', 'CoderAgent', 'QaAgent', 'ReviewAgent'],
    ['intent', 'security', 'manifest', 'bao mat', 'exported', 'audit', 'android'],
    'Kiểm toán và vá lỗ hổng Intent Redirection & cấu hình exported component trong AndroidManifest.xml.',
  ),
  defSkill(
    'android-jni-security',
    'security_qa',
    ['CoderAgent', 'QaAgent', 'ReviewAgent'],
    ['jni', 'c++', 'native', 'ndk', 'security', 'so', 'bao mat'],
    'Kiểm toán bảo mật ranh giới JNI và thư viện native C/C++ (tràn bộ đệm, TOCTOU, JNI reference leaks).',
  ),
  defSkill(
    'android-permissions-security',
    'security_qa',
    ['EditorAgent', 'CoderAgent', 'QaAgent', 'ReviewAgent'],
    ['permission', 'quyen', 'ipc', 'binder', 'service', 'bao mat', 'manifest'],
    'Rà soát phân quyền AndroidManifest, bảo mật Service/Receiver/Provider và kiểm tra UID/Signature qua Binder.',
  ),
  defSkill(
    'android-profiler',
    'security_qa',
    ['QaAgent', 'ReviewAgent'],
    ['profiler', 'perfetto', 'cpu', 'memory', 'ram', 'battery', 'jank', 'anr', 'hieu nang'],
    'Ghi và phân tích Perfetto trace (CPU, GPU/RAM, pin, UI jank, khởi động chậm, IPC storm).',
  ),
  defSkill(
    'anr-audit-and-fix',
    'security_qa',
    ['CoderAgent', 'QaAgent', 'ReviewAgent'],
    ['anr', 'freeze', 'hang', 'treo', 'main thread', 'audit'],
    'Kiểm toán rủi ro ANR (Application Not Responding) trên main thread và phân tích stack dump.',
  ),
  defSkill(
    'credential-holder',
    'security_qa',
    ['CoderAgent', 'AntigravityAgent'],
    ['wallet', 'credential', 'mdoc', 'sd-jwt', 'identity'],
    'Triển khai ví lưu trữ thông tin định danh số (SD-JWT/mdoc) qua Jetpack Credential Manager Registry API.',
  ),
  defSkill(
    'credential-issuer',
    'security_qa',
    ['CoderAgent', 'AntigravityAgent'],
    ['issuer', 'credential', 'openid4vci', 'keystore'],
    'Cấp phát chứng chỉ số qua OpenID4VCI với xác thực phần cứng Android Keystore attestation.',
  ),
  defSkill(
    'credential-verifier',
    'security_qa',
    ['CoderAgent', 'QaAgent', 'AntigravityAgent'],
    ['verifier', 'credential', 'openid4vp', 'dcql'],
    'Yêu cầu và xác minh chứng chỉ số (mDL/SD-JWT) qua OpenID4VP & DCQL bằng Credential Manager.',
  ),
  defSkill(
    'phone-number-verification',
    'security_qa',
    ['EditorAgent', 'CoderAgent', 'AntigravityAgent'],
    ['phone', 'sms', 'otp', 'so dien thoai', 'verify', 'xac minh'],
    'Xác minh số điện thoại không cần SMS OTP bằng DigitalCredential API và TS.43 của nhà mạng.',
  ),
  defSkill(
    'play-policy-insights',
    'security_qa',
    ['EditorAgent', 'QaAgent', 'ReviewAgent'],
    ['play policy', 'privacy', 'google play', 'compliance', 'bao mat', 'data safety'],
    'Kiểm tra tuân thủ chính sách Google Play (Permissions, Identity, Data Safety & Privacy).',
  ),
  defSkill(
    'restore-credentials',
    'security_qa',
    ['CoderAgent', 'AntigravityAgent'],
    ['restore', 'credentials', 'sign in', 'dang nhap', 'backup'],
    'Triển khai Restore Credentials để đăng nhập tự động khi người dùng khôi phục thiết bị mới.',
  ),
  defSkill(
    'testing-setup',
    'security_qa',
    ['AntigravityAgent', 'QaAgent', 'ReviewAgent'],
    ['test', 'unit', 'ui test', 'screenshot', 'e2e', 'kiem thu', 'qa'],
    'Thiết lập chiến lược và hạ tầng kiểm thử toàn diện (Unit, UI, Screenshot & End-to-End tests).',
  ),
  defSkill(
    'verified-email',
    'security_qa',
    ['CoderAgent', 'AntigravityAgent'],
    ['email', 'verify', 'otp', 'sign up', 'dang ky'],
    'Xác minh email không cần OTP qua Android Credential Manager API.',
  ),
  defSkill(
    'reverse-engineer-anything',
    'security_qa',
    ['QaAgent', 'ReviewAgent'],
    ['reverse', 'decompile', 'apk', 'binary', 'phan tich'],
    'Phân tích ngược và đối chiếu hành vi nhị phân/APK/Electron/Firmware phục vụ kiểm định.',
  ),
  defSkill(
    'android-for-cars-parked-apps',
    'multi_device',
    ['IdeaAgent', 'UiAgent', 'CoderAgent', 'AntigravityAgent'],
    ['car', 'auto', 'automotive', 'xe hoi', 'video', 'browser'],
    'Chuyển đổi app video/game/browser sang chuẩn Parked Apps cho Android Auto & Automotive OS.',
  ),
  defSkill(
    'display-glasses-with-jetpack-compose-glimmer',
    'multi_device',
    ['IdeaAgent', 'UiAgent', 'AntigravityAgent'],
    ['xr', 'glasses', 'glimmer', 'kinh thong minh', 'ar'],
    'Xây dựng giao diện Android XR cho kính hiển thị thông minh bằng Jetpack Compose Glimmer.',
  ),
  defSkill(
    'glance-appwidget-updates-and-memory',
    'multi_device',
    ['CoderAgent', 'UiAgent', 'QaAgent'],
    ['widget', 'glance', 'appwidget', 'remoteviews', 'bitmap', 'memory'],
    'Quản lý cập nhật trạng thái Widget, WorkManager sync và giới hạn bộ nhớ bitmap trên Android 17.',
  ),
  defSkill(
    'glance-canonical-layouts',
    'multi_device',
    ['UiAgent', 'AntigravityAgent'],
    ['widget', 'glance', 'layout', 'home screen'],
    'Xây dựng home screen widgets chuẩn mẫu bằng Jetpack Glance Canonical Layouts.',
  ),
  defSkill(
    'leanback-to-compose-tv-migration',
    'multi_device',
    ['UiAgent', 'CoderAgent', 'AntigravityAgent'],
    ['tv', 'android tv', 'leanback', 'carousel', 'd-pad'],
    'Di trú ứng dụng Android TV từ Leanback/XML sang Jetpack Compose for TV (androidx.tv).',
  ),
  defSkill(
    'projected-hardware',
    'multi_device',
    ['CoderAgent', 'AntigravityAgent'],
    ['xr', 'glasses', 'hardware', 'camera', 'mic', 'eyewear'],
    'Truy cập camera, micro và vòng đời kết nối phần cứng trên thiết bị Android XR đeo mắt.',
  ),
  defSkill(
    'wear-compose-m3',
    'multi_device',
    ['IdeaAgent', 'UiAgent', 'AntigravityAgent'],
    ['wear', 'watch', 'dong ho', 'wearable'],
    'Thiết kế và di trú app đồng hồ thông minh Wear OS với Compose Material 3.',
  ),
  defSkill(
    'wear-widgets',
    'multi_device',
    ['UiAgent', 'CoderAgent', 'AntigravityAgent'],
    ['wear', 'widget', 'tile', 'watch', 'dong ho'],
    'Tạo Wear OS widgets bằng Glance Wear & Remote Compose (thay thế TileService cũ).',
  ),
  defSkill(
    'always-verify-gcp',
    'devops_git',
    ['CoderAgent', 'AntigravityAgent', 'GitHubAgent'],
    ['gcp', 'gcloud', 'cloud', 'gsutil', 'bq'],
    'Kiểm chứng lệnh gcloud/bq/gsutil theo tài liệu chính thức trước khi thao tác tài nguyên Google Cloud.',
  ),
  defSkill(
    'engage-sdk-integration',
    'devops_git',
    ['IdeaAgent', 'CoderAgent', 'AntigravityAgent'],
    ['engage', 'play engage', 'recommendation', 'google play'],
    'Tích hợp Play Engage SDK, ánh xạ entity và xử lý lỗi xuất bản nội dung lên Google Play.',
  ),
  defSkill(
    'git-commit-formatter',
    'devops_git',
    ['GitHubAgent', 'ReviewAgent'],
    ['git', 'commit', 'conventional', 'github', 'pr', 'release'],
    'Chuẩn hóa thông điệp Git Commit theo quy ước Conventional Commits trước khi phát hành.',
  ),
  defSkill(
    'license-header-adder',
    'devops_git',
    ['AntigravityAgent', 'ReviewAgent', 'GitHubAgent'],
    ['license', 'copyright', 'header', 'ban quyen', 'source'],
    'Bổ sung header bản quyền / giấy phép mã nguồn mở chuẩn cho các tệp mã nguồn mới.',
  ),
  defSkill(
    'play-billing-library-version-upgrade',
    'devops_git',
    ['EditorAgent', 'CoderAgent', 'AntigravityAgent'],
    ['billing', 'in-app purchase', 'subscription', 'thanh toan', 'play'],
    'Nâng cấp Google Play Billing Library (PBL) từ bản cũ lên phiên bản ổn định mới nhất.',
  ),
];

let activeCompanySkillsCatalog: CompanySkillItem[] = BUILTIN_COMPANY_SKILLS;

export function getActiveCompanySkills(): CompanySkillItem[] {
  return activeCompanySkillsCatalog;
}

export function setActiveCompanySkills(skills: CompanySkillItem[]): void {
  if (Array.isArray(skills) && skills.length > 0) {
    activeCompanySkillsCatalog = skills;
  }
}

export function mergeCompanySkills(
  builtin: CompanySkillItem[],
  diskSkills: CompanySkillItem[],
): CompanySkillItem[] {
  const byId = new Map<string, CompanySkillItem>();
  for (const item of builtin) {
    byId.set(item.id, item);
  }
  for (const disk of diskSkills) {
    const prev = byId.get(disk.id);
    if (prev) {
      byId.set(disk.id, {
        ...prev,
        ...disk,
        description: prev.description || disk.description,
        assignedAgents:
          prev.assignedAgents.length > 0 ? prev.assignedAgents : disk.assignedAgents,
        keywords: Array.from(new Set([...prev.keywords, ...(disk.keywords || [])])),
        source: 'disk',
      });
    } else {
      byId.set(disk.id, { ...disk, source: 'disk' });
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
}

function normalizeSearchText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function getSkillsForAgent(
  agentId: AgentId,
  catalog: CompanySkillItem[] = activeCompanySkillsCatalog,
  skillsConfig?: CompanySkillsConfig,
): CompanySkillItem[] {
  if (skillsConfig && skillsConfig.enabled === false) return [];
  const disabled = new Set(skillsConfig?.disabledSkillIds || []);
  return catalog.filter(
    (s) => !disabled.has(s.id) && s.assignedAgents.includes(agentId),
  );
}

const CORE_CROSS_PLATFORM_SKILL_IDS = new Set([
  'lucian-uxui',
  'mobile-app-ui-design',
  'testing-setup',
  'git-commit-formatter',
  'adaptive',
  'antigravity-custom-theme',
  'license-header-adder',
]);

const GENERIC_SKILL_KEYWORDS = new Set([
  'ui',
  'ux',
  'design',
  'build',
  'app',
  'theme',
  'layout',
  'test',
  'web',
  'android',
  'mobile',
  'giao dien',
  'man hinh',
  'bao mat',
  'kiem thu',
  'toi uu',
  'release',
  'ai',
  'automation',
]);

const EXPLICIT_MOBILE_OR_SPECIALTY_IDS = new Set([
  'camerax',
  'appfunctions',
  'ios-to-android',
  'always-verify-gcp',
  'engage-sdk-integration',
  'phone-number-verification',
  'restore-credentials',
  'verified-email',
  'reverse-engineer-anything',
]);

function isMobileOrSpecialtyOnlySkill(skill: CompanySkillItem): boolean {
  if (skill.category === 'multi_device') return true;
  if (
    skill.category === 'android_core' &&
    skill.id !== 'database-schema-validator' &&
    skill.id !== 'json-to-pydantic'
  ) {
    return true;
  }
  if (EXPLICIT_MOBILE_OR_SPECIALTY_IDS.has(skill.id)) return true;
  return /^(android-|agp-|play-|credential-|litert-|ml-|mlkit-|anr-|r8-|media3-|edge-to-edge|jetpack-|migrate-xml-|navigation-|ink-)/.test(
    skill.id,
  );
}

export function selectRelevantSkillsForTask(params: {
  agentId: AgentId;
  task: PipelineTask;
  catalog?: CompanySkillItem[];
  skillsConfig?: CompanySkillsConfig;
  limit?: number;
}): CompanySkillItem[] {
  const {
    agentId,
    task,
    catalog = activeCompanySkillsCatalog,
    skillsConfig,
    limit = agentId === 'AntigravityAgent' ? 5 : 4,
  } = params;

  if (skillsConfig && skillsConfig.enabled === false) {
    return [];
  }

  const disabled = new Set(skillsConfig?.disabledSkillIds || []);
  const enabledPool = catalog.filter((s) => !disabled.has(s.id));
  if (enabledPool.length === 0) return [];

  const haystack = normalizeSearchText(`${task.title} ${task.prompt}`);
  const isAndroidTarget =
    task.targetPlatform === 'android' || task.targetPlatform === 'both';
  const isDesktopOrWebOnly =
    task.targetPlatform === 'windows' || task.targetPlatform === 'web';

  const platformPool = isDesktopOrWebOnly
    ? enabledPool.filter((skill) => {
        if (!isMobileOrSpecialtyOnlySkill(skill)) return true;
        if (haystack.includes(skill.id.toLowerCase())) return true;
        return skill.keywords.some((kw) => {
          const cleanKw = normalizeSearchText(kw);
          return cleanKw && !GENERIC_SKILL_KEYWORDS.has(cleanKw) && haystack.includes(cleanKw);
        });
      })
    : enabledPool;

  const candidatePool = platformPool.length > 0 ? platformPool : enabledPool;

  if (skillsConfig && skillsConfig.autoMatchByTask === false) {
    const assigned = candidatePool.filter((s) => s.assignedAgents.includes(agentId));
    return (assigned.length > 0 ? assigned : candidatePool).slice(0, limit);
  }

  const scored = candidatePool.map((skill) => {
    let score = 0;
    const isAssigned = skill.assignedAgents.includes(agentId);
    if (isAssigned) score += 24;

    let kwHits = 0;
    let specificHits = 0;
    for (const kw of skill.keywords) {
      const cleanKw = normalizeSearchText(kw);
      if (cleanKw && haystack.includes(cleanKw)) {
        kwHits += 1;
        if (!GENERIC_SKILL_KEYWORDS.has(cleanKw)) {
          specificHits += 1;
        }
      }
    }
    score += Math.min(54, specificHits * 18 + (kwHits - specificHits) * 8);

    if (
      skill.id === 'lucian-uxui' &&
      (agentId === 'UiAgent' ||
        agentId === 'IdeaAgent' ||
        agentId === 'AntigravityAgent' ||
        agentId === 'ReviewAgent')
    ) {
      score += 24;
    }
    if (
      skill.id === 'mobile-app-ui-design' &&
      (agentId === 'UiAgent' || agentId === 'IdeaAgent' || agentId === 'AntigravityAgent')
    ) {
      score += isDesktopOrWebOnly ? 14 : 20;
    }
    if (
      skill.id === 'adaptive' &&
      (agentId === 'UiAgent' || agentId === 'IntegratorAgent')
    ) {
      score += 12;
    }
    if (
      isAndroidTarget &&
      (skill.category === 'android_core' ||
        skill.category === 'ui_ux' ||
        skill.category === 'security_qa')
    ) {
      score += 6;
    }
    if (
      (agentId === 'QaAgent' || agentId === 'AntigravityAgent') &&
      skill.id === 'testing-setup'
    ) {
      score += 20;
    }
    if (agentId === 'GitHubAgent' && skill.id === 'git-commit-formatter') {
      score += 20;
    }
    if (CORE_CROSS_PLATFORM_SKILL_IDS.has(skill.id) && isDesktopOrWebOnly) {
      score += 8;
    }

    return { skill, score, isAssigned, kwHits };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.isAssigned !== b.isAssigned) return a.isAssigned ? -1 : 1;
    return a.skill.id.localeCompare(b.skill.id);
  });

  return scored
    .filter((item) => item.score > 0)
    .slice(0, limit)
    .map((item) => item.skill);
}

export function formatSkillsPromptBlock(
  skills: CompanySkillItem[],
  agentId: AgentId,
): string {
  if (!skills || skills.length === 0) return '';
  const lines = [
    `KỸ NĂNG CHUYÊN MÔN ĐÃ KÍCH HOẠT CHO TRẠM ${agentId} (${skills.length} skills):`,
    ...skills.map((s) => {
      const excerpt = s.excerpt ? ` · Trọng tâm: ${s.excerpt.slice(0, 140)}` : '';
      return `- \`${s.id}\`: ${s.description}${excerpt}`;
    }),
    'Hãy áp dụng trực tiếp các tiêu chuẩn và mẫu thiết kế từ các skill trên vào kết quả bước này.',
  ];
  return lines.join('\n');
}

export function formatSkillsHandoffSection(
  skills: CompanySkillItem[],
  totalActiveCount: number,
): string {
  if (!skills || skills.length === 0) return '';
  const lines = [
    `## Kỹ Năng Chuyên Môn Công Ty Áp Dụng (${skills.length} skill trọng tâm / ${totalActiveCount} skill đang bật)`,
    '> Antigravity CLI (`agy.exe`) hãy tham chiếu trực tiếp các tệp `SKILL.md` bên dưới khi thiết kế UI/UX, kiến trúc, bảo mật và viết unit test:',
    ...skills.map((s) => {
      const pathPart = s.skillFilePath ? ` — \`${s.skillFilePath}\`` : '';
      return `- **\`${s.id}\`**: ${s.description}${pathPart}`;
    }),
    '',
  ];
  return lines.join('\n');
}
