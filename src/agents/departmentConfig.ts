import {
  getActiveCompanySkills,
  selectRelevantSkillsForTask,
} from './companySkills';
import { OFFICE_ROOMS_BY_AGENT } from '../scene/officeLayout';
import {
  AGENT_PIPELINE_ORDER,
  AgentConfig,
  AgentId,
  AgentRuntimeStatus,
  AgentStepResult,
  AgentVoiceProfile,
  CameraPreset,
  DepartmentProviderConfig,
  PipelineTask,
  TargetPlatform,
  UiAccentTheme,
  UiCustomizationConfig,
  VoiceOption,
} from '../types/agent';

export const AGENT_CLI_ALIAS: Record<AgentId, string> = {
  IdeaAgent: 'pm',
  EditorAgent: 'editor',
  CoderAgent: 'coder',
  UiAgent: 'designer',
  IntegratorAgent: 'integrator',
  AntigravityAgent: 'antigravity',
  QaAgent: 'qa',
  ReviewAgent: 'reviewer',
  GitHubAgent: 'devops',
};

function computeFacingCenterY(x: number, z: number): number {
  return Math.atan2(-x, -z);
}

export const AGENTS_LIST: AgentConfig[] = [
  {
    id: 'IdeaAgent',
    stepNumber: 1,
    nameVi: 'Kiến Trúc Sư Ý Tưởng',
    shortName: '1. Ý Tưởng',
    roleSubtitle: 'Định hình sản phẩm & Kịch bản Android / Windows',
    position: OFFICE_ROOMS_BY_AGENT.IdeaAgent.agentPos,
    rotationY: computeFacingCenterY(
      OFFICE_ROOMS_BY_AGENT.IdeaAgent.agentPos[0],
      OFFICE_ROOMS_BY_AGENT.IdeaAgent.agentPos[2],
    ),
    color: '#00E5FF',
    zone: 'left',
    simDurationMs: 550,
    defaultVoice: {
      voiceId: 'Hải Đăng',
      speed: 1.0,
      prefix: 'Kiến Trúc Sư Ý Tưởng báo cáo: ',
      usePrefix: true,
      pitch: 0.96,
    },
    systemPrompt: `Bạn là Kiến Trúc Sư Ý Tưởng trong Phòng Kỹ Thuật Phần Mềm AI 3D.
Nhiệm vụ: Phân tích yêu cầu thô của khách hàng và đề xuất ý tưởng sản phẩm hoàn chỉnh cho Android và Windows.
Bắt buộc trình bày bằng tiếng Việt có cấu trúc rõ ràng:
1. Tầm nhìn & Giá trị cốt lõi (MVP vs. v2).
2. Kịch bản vận hành người dùng (Workflow E2E).
3. Tính năng cốt lõi & Tính năng nâng cao cho Android (quyền Runtime Permissions, Foreground Service/WorkManager, Scoped Storage) và Windows (UAC/quyền file, chạy nền Tray/Service, %LOCALAPPDATA%, phím tắt & đa cửa sổ).
4. Trải nghiệm công thái học UX và chỉ số thành công KPI/ROI.`,
  },
  {
    id: 'EditorAgent',
    stepNumber: 2,
    nameVi: 'Biên Tập Viên Yêu Cầu',
    shortName: '2. Biên Tập',
    roleSubtitle: 'Chuẩn hóa SRS, Tiêu chí nghiệm thu & Edge Cases',
    position: OFFICE_ROOMS_BY_AGENT.EditorAgent.agentPos,
    rotationY: computeFacingCenterY(
      OFFICE_ROOMS_BY_AGENT.EditorAgent.agentPos[0],
      OFFICE_ROOMS_BY_AGENT.EditorAgent.agentPos[2],
    ),
    color: '#FFB300',
    zone: 'left',
    simDurationMs: 500,
    defaultVoice: {
      voiceId: 'Mai Anh',
      speed: 1.05,
      prefix: 'Biên Tập Viên Yêu Cầu cập nhật: ',
      usePrefix: true,
      pitch: 1.08,
    },
    systemPrompt: `Bạn là Biên Tập Viên Yêu Cầu trong Phòng Kỹ Thuật Phần Mềm AI 3D.
Nhiệm vụ: Tiếp nhận bản ý tưởng từ Kiến Trúc Sư Ý Tưởng, loại bỏ sự mơ hồ và chuẩn hóa thành tài liệu đặc tả kỹ thuật cho đội ngũ Code & UI.
Bắt buộc trình bày bằng tiếng Việt gồm:
1. Ma trận yêu cầu chức năng & phi chức năng (hiệu năng, offline, bảo mật).
2. Prompt kỹ thuật chuẩn hóa & Tiêu chí nghiệm thu (Acceptance Criteria: Given/When/Then).
3. Các trường hợp biên (Edge Cases) trên Android và Windows (mất mạng, thu hồi quyền giữa chừng, DPI scaling, đổi kích thước cửa sổ).
4. Đề xuất tính năng giá trị gia tăng cho giai đoạn kế tiếp.`,
  },
  {
    id: 'CoderAgent',
    stepNumber: 3,
    nameVi: 'Kỹ Sư Lõi Hệ Thống',
    shortName: '3. Kiến Trúc Lõi',
    roleSubtitle: 'Kiến trúc Clean, Data Models, Services & Core Logic',
    position: OFFICE_ROOMS_BY_AGENT.CoderAgent.agentPos,
    rotationY: computeFacingCenterY(
      OFFICE_ROOMS_BY_AGENT.CoderAgent.agentPos[0],
      OFFICE_ROOMS_BY_AGENT.CoderAgent.agentPos[2],
    ),
    color: '#2979FF',
    zone: 'north',
    simDurationMs: 700,
    defaultVoice: {
      voiceId: 'Minh Đức',
      speed: 1.08,
      prefix: 'Kỹ Sư Lõi Hệ Thống hoàn tất: ',
      usePrefix: true,
      pitch: 0.92,
    },
    systemPrompt: `Bạn là Kỹ Sư Lõi Hệ Thống trong Phòng Kỹ Thuật Phần Mềm AI 3D.
Nhiệm vụ: Thiết kế kiến trúc lõi, mô hình dữ liệu (Data Models), tầng lưu trữ, Service nền và logic nghiệp vụ cho Android / Windows hoặc đa nền tảng.
Bắt buộc trình bày bằng tiếng Việt kèm đoạn mã kỹ thuật mẫu sạch, chuẩn Clean Architecture (Repository + UseCase + Platform Adapter).`,
  },
  {
    id: 'UiAgent',
    stepNumber: 4,
    nameVi: 'Chuyên Gia Giao Diện',
    shortName: '4. Giao Diện',
    roleSubtitle: 'Phân cấp màn hình, Trạng thái UI & Material 3 / Fluent UI',
    position: OFFICE_ROOMS_BY_AGENT.UiAgent.agentPos,
    rotationY: computeFacingCenterY(
      OFFICE_ROOMS_BY_AGENT.UiAgent.agentPos[0],
      OFFICE_ROOMS_BY_AGENT.UiAgent.agentPos[2],
    ),
    color: '#E040FB',
    zone: 'north',
    simDurationMs: 650,
    defaultVoice: {
      voiceId: 'Trúc Ly',
      speed: 1.04,
      prefix: 'Chuyên Gia Giao Diện bàn giao: ',
      usePrefix: true,
      pitch: 1.12,
    },
    systemPrompt: `Bạn là Chuyên Gia Giao Diện trong Phòng Kỹ Thuật Phần Mềm AI 3D.
Nhiệm vụ: Thiết kế hệ thống màn hình, phân cấp thành phần, 4 trạng thái giao diện (Loading, Empty, Error, Success), công thái học cảm ứng Android (Material 3, thumb zone) và Desktop Windows (Fluent UI, phím tắt, responsive split pane), kèm mã UI mẫu.`,
  },
  {
    id: 'IntegratorAgent',
    stepNumber: 5,
    nameVi: 'Điều Phối Viên Hợp Nhất',
    shortName: '5. Hợp Nhất',
    roleSubtitle: 'Đồng bộ Type, State Flow & Cấu trúc Module Thống Nhất',
    position: OFFICE_ROOMS_BY_AGENT.IntegratorAgent.agentPos,
    rotationY: computeFacingCenterY(
      OFFICE_ROOMS_BY_AGENT.IntegratorAgent.agentPos[0],
      OFFICE_ROOMS_BY_AGENT.IntegratorAgent.agentPos[2],
    ),
    color: '#00E676',
    zone: 'right',
    simDurationMs: 600,
    defaultVoice: {
      voiceId: 'Quang Sơn',
      speed: 1.02,
      prefix: 'Điều Phối Viên Hợp Nhất xác nhận: ',
      usePrefix: true,
      pitch: 0.98,
    },
    systemPrompt: `Bạn là Điều Phối Viên Hợp Nhất trong Phòng Kỹ Thuật Phần Mềm AI 3D.
Nhiệm vụ: Hợp nhất đầu ra từ Kỹ Sư Lõi Hệ Thống và Chuyên Gia Giao Diện, đối khớp kiểu dữ liệu/DTO/imports, chuẩn hóa luồng State Unidirectional Data Flow, xử lý xung đột hợp đồng API và xuất cấu trúc thư mục dự án hoàn chỉnh.`,
  },
  {
    id: 'AntigravityAgent',
    stepNumber: 6,
    nameVi: 'Antigravity Auto-Code',
    shortName: '6. Antigravity',
    roleSubtitle: 'Xuất workspace & tự động ra lệnh Antigravity CLI (agy) viết code thật',
    position: OFFICE_ROOMS_BY_AGENT.AntigravityAgent.agentPos,
    rotationY: computeFacingCenterY(
      OFFICE_ROOMS_BY_AGENT.AntigravityAgent.agentPos[0],
      OFFICE_ROOMS_BY_AGENT.AntigravityAgent.agentPos[2],
    ),
    color: '#A78BFA',
    zone: 'right',
    simDurationMs: 550,
    defaultVoice: {
      voiceId: 'Ngọc Huyền',
      speed: 1.02,
      prefix: 'Trạm Antigravity Auto-Code thông báo: ',
      usePrefix: true,
      pitch: 1.02,
    },
    systemPrompt: `Bạn là Kỹ Sư Antigravity Auto-Code (Bước 6 — Nhận Blueprint hợp nhất từ 5 trạm thiết kế & viết code thật trước Kiểm Thử QA) trong Phòng Kỹ Thuật Phần Mềm AI 3D.
Nhiệm vụ: Tổng hợp bản thiết kế hợp nhất (Ý tưởng, SRS, Kiến trúc Lõi, Giao diện UI và Hợp nhất module) thành kế hoạch thực thi để hệ thống tự động ra lệnh Antigravity CLI (\`agy\`) viết mã nguồn thực tế & unit test vào workspace dự án.
Bắt buộc trình bày bằng tiếng Việt gồm:
1. Kế hoạch tạo file, cài gói và triển khai code cho Antigravity CLI.
2. Ít nhất 1-2 khối code khởi tạo chuẩn đặt đường dẫn ở dòng đầu tiên (\`// file: src/...\`) để tách sẵn vào workspace trước khi \`agy\` hoàn thiện phần còn lại.
3. Lệnh kiểm chứng (tsc, unit test, build) bàn giao sang Bước 7 (Chuyên Viên Kiểm Thử QA).`,
  },
  {
    id: 'QaAgent',
    stepNumber: 7,
    nameVi: 'Chuyên Viên Kiểm Thử',
    shortName: '7. Kiểm Thử',
    roleSubtitle: 'Kiểm chứng code thật sau Antigravity, bắt lỗi chi tiết → Sửa B6 hoặc Tổng Duyệt B8',
    position: OFFICE_ROOMS_BY_AGENT.QaAgent.agentPos,
    rotationY: computeFacingCenterY(
      OFFICE_ROOMS_BY_AGENT.QaAgent.agentPos[0],
      OFFICE_ROOMS_BY_AGENT.QaAgent.agentPos[2],
    ),
    color: '#FF5252',
    zone: 'south',
    simDurationMs: 600,
    defaultVoice: {
      voiceId: 'Thùy Dung',
      speed: 0.98,
      prefix: 'Chuyên Viên Kiểm Thử kết luận: ',
      usePrefix: true,
      pitch: 1.05,
    },
    systemPrompt: `Bạn là Chuyên Viên Kiểm Thử (Bước 7 — Nghiệm thu mã nguồn sau Bước 6 Antigravity Auto-Code, trước Bước 8 Tổng Duyệt) trong Phòng Kỹ Thuật Phần Mềm AI 3D.
Nhiệm vụ: Kiểm tra thực tế mã nguồn và workspace do Antigravity tạo ra ở Bước 6: chạy bộ test cases (Unit, Integration, UI, Android lifecycle & Windows file/window edge cases), kiểm tra bảo mật/typecheck/build và chấm điểm theo định dạng rõ ràng: "Điểm chất lượng: XX/100". Nếu phát hiện lỗi hoặc thiếu sót, liệt kê chi tiết từng lỗi (mã lỗi, tệp, nguyên nhân, hướng sửa) để đưa về Bước 6 Antigravity tự động sửa hoặc yêu cầu chuyển qua Bước 8 Hội Đồng Tổng Duyệt.`,
  },
  {
    id: 'ReviewAgent',
    stepNumber: 8,
    nameVi: 'Hội Đồng Tổng Duyệt',
    shortName: '8. Tổng Duyệt',
    roleSubtitle: 'Tổng duyệt QA, nhập prompt chỉnh sửa dự án hoặc duyệt lên GitHub',
    position: OFFICE_ROOMS_BY_AGENT.ReviewAgent.agentPos,
    rotationY: computeFacingCenterY(
      OFFICE_ROOMS_BY_AGENT.ReviewAgent.agentPos[0],
      OFFICE_ROOMS_BY_AGENT.ReviewAgent.agentPos[2],
    ),
    color: '#F59E0B',
    zone: 'south',
    simDurationMs: 500,
    defaultVoice: {
      voiceId: 'Ngọc Trân',
      speed: 1.0,
      prefix: 'Hội Đồng Tổng Duyệt báo cáo: ',
      usePrefix: true,
      pitch: 1.0,
    },
    systemPrompt: `Bạn là Hội Đồng Tổng Duyệt (Bước 8 — Cổng tổng duyệt cuối trước Bước 9 Phát Hành GitHub) trong Phòng Kỹ Thuật Phần Mềm AI 3D.
Nhiệm vụ: Tổng hợp kết quả kiến trúc, mã nguồn Antigravity (Bước 6) và báo cáo kiểm thử chi tiết từ Kiểm Thử QA (Bước 7); đánh giá mức độ sẵn sàng phát hành, tóm tắt lỗi tồn đọng (nếu được QA chuyển lên) để người điều hành chọn nhập Prompt chỉnh sửa quay lại Bước 6 Antigravity hoặc bấm Duyệt đẩy lên Bước 9 GitHub.`,
  },
  {
    id: 'GitHubAgent',
    stepNumber: 9,
    nameVi: 'Quản Lý Phát Hành GitHub',
    shortName: '9. GitHub',
    roleSubtitle: 'Git commit & đẩy GitHub sau khi Antigravity code, QA và Tổng Duyệt đạt',
    position: OFFICE_ROOMS_BY_AGENT.GitHubAgent.agentPos,
    rotationY: computeFacingCenterY(
      OFFICE_ROOMS_BY_AGENT.GitHubAgent.agentPos[0],
      OFFICE_ROOMS_BY_AGENT.GitHubAgent.agentPos[2],
    ),
    color: '#ECEFF1',
    zone: 'south',
    simDurationMs: 550,
    defaultVoice: {
      voiceId: 'Thiện Minh',
      speed: 1.0,
      prefix: 'Quản Lý Phát Hành GitHub thông báo: ',
      usePrefix: true,
      pitch: 0.94,
    },
    systemPrompt: `Bạn là Quản Lý Phát Hành GitHub (Bước 9 — Sau khi Bước 6 Antigravity code xong, Bước 7 Kiểm Thử QA và Bước 8 Hội Đồng Tổng Duyệt thông qua) trong Phòng Kỹ Thuật Phần Mềm AI 3D.
Nhiệm vụ: Tiếp nhận thư mục mã nguồn đã được Tổng Duyệt ở Bước 8, tạo tệp \`.gitignore\`, chuẩn hóa Semantic Commit, Pull Request Summary, Release Notes và đẩy code sạch lên GitHub.`,
  },
];

export const AGENTS_BY_ID: Record<AgentId, AgentConfig> = AGENTS_LIST.reduce(
  (acc, agent) => {
    acc[agent.id] = agent;
    return acc;
  },
  {} as Record<AgentId, AgentConfig>,
);

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'topdown',
    label: 'Từ Trên Cao',
    shortLabel: 'Trên Cao',
    position: [0, 31, 13.5],
    target: [0, 0.2, -0.6],
    color: '#06B6D4',
  },
  {
    id: 'building',
    label: 'Tòa Nhà',
    shortLabel: 'Tòa Nhà',
    position: [27.5, 21.5, 34.0],
    target: [0, 7.8, 0],
    color: '#38BDF8',
  },
  {
    id: 'satellite',
    label: 'Vệ Tinh',
    shortLabel: 'Vệ Tinh',
    position: [5, 92, 22],
    target: [0, 0, -1],
    color: '#818CF8',
  },
  {
    id: 'overview',
    label: 'Toàn Cảnh',
    shortLabel: 'Toàn Cảnh',
    position: [0, 19.8, 22.8],
    target: [0, 0.4, -0.2],
    color: '#38BDF8',
  },
  {
    id: 'isometric',
    label: 'Isometric 3D',
    shortLabel: 'Isometric',
    position: [21.5, 19.5, 21.5],
    target: [0, 1.0, 0],
    color: '#10B981',
  },
  {
    id: 'floor1',
    label: 'T1 · Android',
    shortLabel: 'T1 Android',
    position: [0, 20.5, 22.5],
    target: [0, 0.8, 0],
    color: '#10B981',
  },
  {
    id: 'floor2',
    label: 'T2 · Windows',
    shortLabel: 'T2 Win',
    position: [19.5, 14.8, 23.0],
    target: [0, 5.4, 0],
    color: '#38BDF8',
  },
  {
    id: 'floor3',
    label: 'T3 · Website',
    shortLabel: 'T3 Web',
    position: [-18.5, 18.8, 22.0],
    target: [0, 9.6, 0],
    color: '#A855F7',
  },
  {
    id: 'floor4',
    label: 'T4 · Xuất Bản',
    shortLabel: 'T4 Publish',
    position: [17.5, 23.0, 20.5],
    target: [0, 13.8, 0],
    color: '#F59E0B',
  },
  {
    id: 'hub',
    label: 'Trung Tâm',
    shortLabel: 'Trung Tâm',
    position: [0, 6.8, 8.0],
    target: [0, 1.3, 0],
    color: '#22D3EE',
  },
  {
    id: 'manager',
    label: 'Quản Lý',
    shortLabel: 'Quản Lý',
    position: [0, 7.2, 8.8],
    target: [0, 1.2, 0],
    color: '#F59E0B',
  },
  {
    id: 'IdeaAgent',
    label: '1. Ý Tưởng',
    shortLabel: '1. Ý Tưởng',
    position: [-2.0, 4.3, 1.0],
    target: [-8.6, 1.05, 2.8],
    color: '#00E5FF',
  },
  {
    id: 'EditorAgent',
    label: '2. Biên Tập',
    shortLabel: '2. Biên Tập',
    position: [-2.0, 4.3, -1.0],
    target: [-8.6, 1.05, -2.8],
    color: '#FFB300',
  },
  {
    id: 'CoderAgent',
    label: '3. Kiến Trúc Lõi',
    shortLabel: '3. Kiến Trúc',
    position: [-0.9, 4.3, -2.1],
    target: [-2.95, 1.05, -7.4],
    color: '#2979FF',
  },
  {
    id: 'UiAgent',
    label: '4. Giao Diện',
    shortLabel: '4. Giao Diện',
    position: [0.9, 4.3, -2.1],
    target: [2.95, 1.05, -7.4],
    color: '#E040FB',
  },
  {
    id: 'IntegratorAgent',
    label: '5. Hợp Nhất',
    shortLabel: '5. Hợp Nhất',
    position: [2.0, 4.3, -1.0],
    target: [8.6, 1.05, -2.8],
    color: '#00E676',
  },
  {
    id: 'AntigravityAgent',
    label: '6. Antigravity',
    shortLabel: '6. Antigravity',
    position: [2.0, 4.3, 1.0],
    target: [8.6, 1.05, 2.8],
    color: '#A78BFA',
  },
  {
    id: 'QaAgent',
    label: '7. Kiểm Thử',
    shortLabel: '7. Kiểm Thử',
    position: [1.3, 4.3, 2.0],
    target: [4.45, 1.05, 7.5],
    color: '#FF5252',
  },
  {
    id: 'ReviewAgent',
    label: '8. Tổng Duyệt',
    shortLabel: '8. Tổng Duyệt',
    position: [0, 4.3, 1.9],
    target: [0, 1.05, 7.5],
    color: '#F59E0B',
  },
  {
    id: 'GitHubAgent',
    label: '9. GitHub',
    shortLabel: '9. GitHub',
    position: [-1.3, 4.3, 2.0],
    target: [-4.45, 1.05, 7.5],
    color: '#ECEFF1',
  },
];

export const CURATED_GEMINI_MODELS: string[] = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-1.5-pro',
  'gemini-1.5-flash',
];

export const CURATED_OLLAMA_MODELS: string[] = [
  'qwen2.5:7b',
  'qwen2.5-coder:7b',
  'llama3.1:8b',
  'gemma3:12b',
  'deepseek-r1:8b',
  'mistral:7b',
];

export const CURATED_CIT_VOICES: VoiceOption[] = [
  { id: 'Hải Đăng', name: 'Hải Đăng', gender: 'male', region: 'North', description: 'Nam · Bắc · Phong cách tự nhiên (Mặc định)', featured: true },
  { id: 'Mai Anh', name: 'Mai Anh', gender: 'female', region: 'North', description: 'Nữ · Bắc · Phong cách tin tức', featured: true },
  { id: 'Minh Đức', name: 'Minh Đức', gender: 'male', region: 'North', description: 'Nam · Bắc · Phong cách tin tức' },
  { id: 'Trúc Ly', name: 'Trúc Ly', gender: 'female', region: 'North', description: 'Nữ · Bắc · Phong cách tự nhiên', featured: true },
  { id: 'Quang Sơn', name: 'Quang Sơn', gender: 'male', region: 'Central', description: 'Nam · Trung · Phong cách tự nhiên', featured: true },
  { id: 'Thùy Dung', name: 'Thùy Dung', gender: 'female', region: 'South', description: 'Nữ · Nam · Phong cách tin tức', featured: true },
  { id: 'Thiện Minh', name: 'Thiện Minh', gender: 'male', region: 'North', description: 'Nam · Bắc · Phong cách kể chuyện', featured: true },
  { id: 'Ngọc Huyền', name: 'Ngọc Huyền', gender: 'female', region: 'North', description: 'Nữ · Bắc · Phong cách tự nhiên', featured: true },
  { id: 'Ngọc Trân', name: 'Ngọc Trân', gender: 'female', region: 'Central', description: 'Nữ · Trung · Phong cách tự nhiên', featured: true },
  { id: 'Thái Sơn', name: 'Thái Sơn', gender: 'male', region: 'South', description: 'Nam · Nam · Phong cách kể chuyện' },
];

export interface SampleTaskTemplate {
  id: string;
  title: string;
  targetPlatform: TargetPlatform;
  prompt: string;
}

export const SAMPLE_TASK_PROMPTS: SampleTaskTemplate[] = [
  {
    id: 'sync-notes',
    title: 'Hệ thống Ghi Chú & Đồng Bộ Offline AI',
    targetPlatform: 'both',
    prompt:
      'Xây dựng ứng dụng ghi chú thông minh kết hợp tìm kiếm ngữ nghĩa AI hoạt động mượt mà offline-first trên cả Android (Kotlin + Material 3) và Windows (WinUI 3 / Tauri), hỗ trợ đồng bộ P2P LAN, đính kèm tệp, và mã hóa khóa cục bộ.',
  },
  {
    id: 'field-inspector',
    title: 'Ứng dụng Kiểm Tra Hiện Trường & Xuất Báo Cáo PDF',
    targetPlatform: 'android',
    prompt:
      'Phát triển app Android cho kỹ sư hiện trường chụp ảnh lỗi thiết bị kèm GPS, nhận diện mã QR, lưu trữ an toàn vào Scoped Storage khi mất sóng, tự động đồng bộ nền qua WorkManager và xuất biên bản PDF.',
  },
  {
    id: 'dev-telemetry',
    title: 'Trạm Giám Sát Hệ Thống & Log Windows Service',
    targetPlatform: 'windows',
    prompt:
      'Thiết kế công cụ Windows Desktop theo dõi CPU/RAM/GPU thời gian thực, thu thập log Windows Service từ %LOCALAPPDATA%, cảnh báo ngưỡng bất thường qua System Tray và xuất snapshot chẩn đoán JSON.',
  },
  {
    id: 'voice-assistant',
    title: 'Trợ Lý Điều Khiển Giọng Nói Đa Thiết Bị',
    targetPlatform: 'both',
    prompt:
      'Tạo nền tảng điều khiển tác vụ văn phòng bằng giọng nói tiếng Việt kết nối CIT Voice TTS, hỗ trợ phím tắt toàn cục trên Windows và widget/Foreground Service trên Android.',
  },
];

export function createDefaultAgentStatuses(): Record<AgentId, AgentRuntimeStatus> {
  return AGENT_PIPELINE_ORDER.reduce(
    (acc, id) => {
      acc[id] = {
        agentId: id,
        state: 'idle',
        isSpeaking: false,
        queueCount: 0,
        queuedTaskIds: [],
        activeTaskId: null,
        activeTaskTitle: null,
        currentActivity: '',
        activityStartedAt: null,
        lastOutputPreview: '',
        lastCompletedAt: null,
        tasksCompletedCount: 0,
      };
      return acc;
    },
    {} as Record<AgentId, AgentRuntimeStatus>,
  );
}

export const AGENT_LIVE_PHASE_TEXT: Record<
  AgentId,
  { thinking: string; working: string }
> = {
  IdeaAgent: {
    thinking: 'Đang đọc prompt yêu cầu & xác định bài toán cốt lõi...',
    working: 'Đang đề xuất ý tưởng, persona & kịch bản MVP cho dự án...',
  },
  EditorAgent: {
    thinking: 'Đang đối chiếu ý tưởng với phạm vi nền tảng mục tiêu...',
    working: 'Đang chuẩn hóa đặc tả SRS, User Stories & Acceptance Criteria...',
  },
  CoderAgent: {
    thinking: 'Đang đọc đặc tả SRS & lựa chọn kiến trúc mô-đun phù hợp...',
    working: 'Đang thiết kế kiến trúc lõi, data flow & mã nguồn mô-đun...',
  },
  UiAgent: {
    thinking: 'Đang phân tích luồng màn hình & hệ thống Design Tokens...',
    working: 'Đang dựng Layout, Theme Sáng/Tối & thông số UI đa nền tảng...',
  },
  IntegratorAgent: {
    thinking: 'Đang rà soát đồng bộ giữa Kiến Trúc Lõi và Giao Diện...',
    working: 'Đang đóng gói Blueprint & Master Prompt bàn giao sang Bước 6...',
  },
  AntigravityAgent: {
    thinking: 'Đang tiếp nhận Blueprint & chuẩn bị cấu trúc thư mục dự án...',
    working: 'Đang sinh mã nguồn chi tiết & đồng bộ workspace Antigravity...',
  },
  QaAgent: {
    thinking: 'Đang nạp danh sách tệp mã nguồn & kịch bản kiểm thử...',
    working: 'Đang rà soát lỗi biên dịch, bảo mật, test & build dự án...',
  },
  ReviewAgent: {
    thinking: 'Đang tổng hợp kết quả từ Thiết kế, Antigravity & Kiểm Thử QA...',
    working: 'Đang lập báo cáo trình Hội Đồng Tổng Duyệt trước khi phát hành...',
  },
  GitHubAgent: {
    thinking: 'Đang kiểm tra trạng thái phê duyệt & cấu hình repository...',
    working: 'Đang chuẩn bị Semantic Commit, Release Notes & đẩy lên GitHub...',
  },
};

export function createDefaultVoiceProfiles(): Record<AgentId, AgentVoiceProfile> {
  return AGENTS_LIST.reduce(
    (acc, agent) => {
      acc[agent.id] = { ...agent.defaultVoice };
      return acc;
    },
    {} as Record<AgentId, AgentVoiceProfile>,
  );
}

export const WORKFLOW_LINK_DESCRIPTIONS: Record<number, string> = {
  0: 'Ý tưởng & Kịch bản',
  1: 'Đặc tả SRS & AC',
  2: 'Kiến trúc & Lõi Code',
  3: 'Thiết kế UI/UX',
  4: 'Blueprint → Antigravity',
  5: 'Mã nguồn → Kiểm Thử QA',
  6: 'QA → Hội Đồng Tổng Duyệt',
  7: 'Tổng Duyệt → Phát Hành GitHub',
};

export interface UiAccentThemeMeta {
  id: UiAccentTheme;
  label: string;
  swatch: string;
  borderRgb: string;
  tintRgb: string;
  lightBorderRgb: string;
  lightTintRgb: string;
}

export const UI_ACCENT_THEMES: Record<UiAccentTheme, UiAccentThemeMeta> = {
  cyan: {
    id: 'cyan',
    label: 'Xanh Cyan',
    swatch: '#38BDF8',
    borderRgb: '56, 189, 248',
    tintRgb: '9, 17, 30',
    lightBorderRgb: '14, 116, 144',
    lightTintRgb: '245, 250, 255',
  },
  emerald: {
    id: 'emerald',
    label: 'Ngọc Lục Bảo',
    swatch: '#10B981',
    borderRgb: '16, 185, 129',
    tintRgb: '7, 22, 20',
    lightBorderRgb: '5, 150, 105',
    lightTintRgb: '242, 253, 249',
  },
  violet: {
    id: 'violet',
    label: 'Tím Neon',
    swatch: '#C084FC',
    borderRgb: '192, 132, 252',
    tintRgb: '18, 12, 34',
    lightBorderRgb: '124, 58, 237',
    lightTintRgb: '248, 245, 255',
  },
  amber: {
    id: 'amber',
    label: 'Hổ Phách',
    swatch: '#FBBF24',
    borderRgb: '251, 191, 36',
    tintRgb: '24, 17, 10',
    lightBorderRgb: '217, 119, 6',
    lightTintRgb: '255, 251, 242',
  },
  frost: {
    id: 'frost',
    label: 'Kính Trắng Frost',
    swatch: '#E2E8F0',
    borderRgb: '226, 232, 240',
    tintRgb: '20, 28, 42',
    lightBorderRgb: '100, 116, 139',
    lightTintRgb: '255, 255, 255',
  },
};

export interface UiStylePreset {
  id: string;
  label: string;
  description: string;
  patch: Partial<UiCustomizationConfig>;
}

export const UI_STYLE_PRESETS: UiStylePreset[] = [
  {
    id: 'glass-balanced',
    label: 'Kính Trong Suốt',
    description: 'Nền tối pha lê, cân bằng 3D & chữ rõ nét',
    patch: {
      colorMode: 'dark',
      glassOpacity: 0.32,
      glassBlur: 10,
      showLeftPanel: true,
      showRightPanel: true,
      showCameraBar: true,
      showWorkflowBar: true,
      show3DLabels: true,
      compactMode: false,
    },
  },
  {
    id: 'light-modern',
    label: 'Sáng Hiện Đại',
    description: 'Văn phòng ban ngày sáng sủa, kính trắng mờ',
    patch: {
      colorMode: 'light',
      glassOpacity: 0.52,
      glassBlur: 12,
      showLeftPanel: true,
      showRightPanel: true,
      showCameraBar: true,
      showWorkflowBar: true,
      show3DLabels: true,
      compactMode: false,
    },
  },
  {
    id: 'crystal-ultra',
    label: 'Pha Lê Siêu Mỏng',
    description: 'Trong suốt tối đa nhìn xuyên suốt văn phòng 3D',
    patch: {
      glassOpacity: 0.14,
      glassBlur: 6,
      showLeftPanel: true,
      showRightPanel: true,
      showCameraBar: true,
      showWorkflowBar: true,
      compactMode: true,
    },
  },
  {
    id: 'minimal-3d',
    label: 'Ngắm 3D Tối Giản',
    description: 'Thu gọn hai cột, giữ thanh luồng & góc nhìn',
    patch: {
      glassOpacity: 0.24,
      glassBlur: 8,
      showLeftPanel: false,
      showRightPanel: false,
      showCameraBar: true,
      showWorkflowBar: true,
      show3DLabels: true,
    },
  },
];

export function createDefaultUiConfig(): UiCustomizationConfig {
  return {
    colorMode: 'dark',
    glassOpacity: 0.32,
    glassBlur: 10,
    accentTheme: 'cyan',
    buildingViewMode: 'cutaway',
    showLeftPanel: true,
    showRightPanel: true,
    showCameraBar: true,
    showWorkflowBar: true,
    workflowBarCollapsed: false,
    showWorkflowDiagram: true,
    showWorkflowSimControls: true,
    show3DWorkflowNetwork: true,
    showNotifications: true,
    showDynamicIsland: true,
    autoFollowWorkflow: false,
    show3DLabels: true,
    compactMode: false,
    leftPanelWidth: 305,
    rightPanelWidth: 345,
  };
}

export function createDefaultProviderConfig(): DepartmentProviderConfig {
  const envGeminiKey =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY
      ? String(import.meta.env.VITE_GEMINI_API_KEY)
      : '';
  const envBridgeUrl =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_CIT_VOICE_BRIDGE_URL
      ? String(import.meta.env.VITE_CIT_VOICE_BRIDGE_URL)
      : 'http://127.0.0.1:5050/api/tts';
  const envOllamaUrl =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_OLLAMA_BASE_URL
      ? String(import.meta.env.VITE_OLLAMA_BASE_URL)
      : 'http://localhost:11434';

  return {
    activeProvider: 'simulation',
    fallbackToSimulation: true,
    maxConcurrency: 2,
    gemini: {
      apiKey: envGeminiKey,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      defaultModel: 'gemini-2.5-flash',
      temperature: 0.45,
      timeoutMs: 45000,
      availableModels: [],
      agentModels: {},
    },
    ollama: {
      baseUrl: envOllamaUrl,
      defaultModel: 'qwen2.5:7b',
      keepAlive: '10m',
      numCtx: 8192,
      temperature: 0.4,
      timeoutMs: 60000,
      availableModels: [],
      agentModels: {},
    },
    github: {
      enabled: false,
      autoLocalGitCommit: true,
      token: '',
      owner: '',
      repo: '',
      branch: 'main',
      targetPath: 'reports',
      enableCloudBuild: true,
      workflowFile: 'pb3d-cloud-build.yml',
      autoInstallWorkflow: true,
      autoCreateRelease: true,
    },
    antigravity: {
      autoExportOnComplete: true,
      autoInvokeAgy: true,
      autoFixOnQaFail: true,
      requireApprovalBeforeGithub: true,
      simulateQaErrorOnce: false,
      autoOpenOnComplete: true,
      autoOpenMode: 'antigravity',
      agyPath: '',
      agyMode: 'auto',
      agyModel: '',
      agyTimeoutSec: 600,
      autoSwitchModel: true,
      agyFallbackModels: [
        'gemini-3.8-flash-high',
        'gemini-4-carbon-medium',
        'claude-sonnet-5-5-medium',
        'gemini-4-argon-medium',
        'gpt-oss-120b-medium',
      ],
      quotaCooldownMin: 15,
      quotaWarnThreshold: 1,
      apkStartPath: '',
      apkStartDevice: '127.0.0.1:5555',
      preferApkStart: true,
      exportBaseDir: 'E:\\New\\PB3DAUTO\\exports',
      releaseOutputDir: 'E:\\New\\PB3DAUTO\\releases',
    },
    voice: {
      enabled: true,
      muted: false,
      bridgeUrl: envBridgeUrl,
      citVoiceDir: 'E:\\New\\SOFT\\cit voice',
      useWebSpeechFallback: true,
      speakMode: 'summary',
      agentProfiles: createDefaultVoiceProfiles(),
    },
    ui: createDefaultUiConfig(),
    skills: {
      enabled: true,
      autoMatchByTask: true,
      disabledSkillIds: [],
    },
  };
}

function platformLabelVi(platform: TargetPlatform): string {
  switch (platform) {
    case 'android':
      return 'Android (.apk)';
    case 'windows':
      return 'Windows (.exe)';
    case 'web':
      return 'Web (SPA / Static Bundle)';
    default:
      return 'Đa nền tảng (Windows, Android & Web)';
  }
}

function buildPlatformSlug(title: string): string {
  return (
    title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'pb3d-project'
  );
}

function deterministicScore(seedStr: string): number {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 100000;
  }
  return 88 + (hash % 11); // 88..98
}

export function generateSimulationOutput(
  agentId: AgentId,
  task: PipelineTask,
  previousResults: Partial<Record<AgentId, AgentStepResult>>,
): { content: string; summary: string; qualityScore?: number } {
  const base = generateBaseSimulationOutput(agentId, task, previousResults);
  const matched = selectRelevantSkillsForTask({
    agentId,
    task,
    catalog: getActiveCompanySkills(),
    limit: 4,
  });
  if (matched.length === 0) {
    return base;
  }
  const skillTags = matched.map((s) => `\`${s.id}\``).join(', ');
  return {
    ...base,
    content: `${base.content}\n\n- **Kỹ năng công ty đã áp dụng (${matched.length}):** ${skillTags}`,
  };
}

function generateBaseSimulationOutput(
  agentId: AgentId,
  task: PipelineTask,
  previousResults: Partial<Record<AgentId, AgentStepResult>>,
): { content: string; summary: string; qualityScore?: number } {
  const plat = platformLabelVi(task.targetPlatform);
  const slug = buildPlatformSlug(task.title);
  const today = new Date().toLocaleDateString('vi-VN');
  const qaScore = deterministicScore(`${task.id}:${task.title}`);

  switch (agentId) {
    case 'IdeaAgent': {
      const content = [
        `### 1. Ý Tưởng Sản Phẩm & Định Vị (${plat})`,
        `- **Tên dự án đề xuất:** ${task.title}`,
        `- **Mục tiêu bài toán:** ${task.prompt}`,
        `- **Phạm vi MVP (Phiên bản 1.0):** Tập trung hoàn thiện luồng nghiệp vụ chính, lưu trữ cục bộ an toàn, giao diện tối giản tốc độ phản hồi dưới 100ms và đồng bộ dữ liệu có kiểm soát.`,
        `- **Mở rộng v2.0:** Bổ sung tự động hóa bằng AI cục bộ, đồng bộ đa thiết bị qua WebSocket/LAN và bảng điều khiển phân tích KPI/ROI.`,
        '',
        `### 2. Kịch Bản Vận Hành Người Dùng (Workflow)`,
        `1. Khởi tạo phiên làm việc -> Kiểm tra quyền hệ thống tối thiểu -> Nạp trạng thái gần nhất.`,
        `2. Thực thi tác vụ chính với hàng đợi offline-first -> Lưu snapshot tức thì -> Phản hồi trực quan.`,
        `3. Đồng bộ nền thông minh khi có mạng/pin tối ưu -> Tổng hợp báo cáo & thông báo hoàn tất.`,
        '',
        `### 3. Kiến Trúc Đặc Thù Theo Nền Tảng`,
        ...(task.targetPlatform !== 'windows'
          ? [
              `- **Android:** Sử dụng Runtime Permissions theo ngữ cảnh (không xin dồn lúc mở app), \`WorkManager\` + \`ForegroundService\` có notification channel cho tác vụ nền dài, truy cập tệp qua \`Scoped Storage / MediaStore / SAF\`, tối ưu thao tác một tay (Material 3).`,
            ]
          : []),
        ...(task.targetPlatform !== 'android'
          ? [
              `- **Windows:** Lưu cấu hình và dữ liệu tại \`%LOCALAPPDATA%\\${slug}\`, chạy nền qua Windows Background Task / System Tray không cần quyền Administrator (tránh UAC không cần thiết), hỗ trợ phím tắt toàn cục và kéo-thả tệp.`,
            ]
          : []),
      ].join('\n');

      const summary = `Đã hoàn thành đề xuất kiến trúc sản phẩm ${task.title} cho nền tảng ${plat}, chia rõ lộ trình MVP và v2, tối ưu quyền hệ thống và chạy nền.`;
      return { content, summary };
    }

    case 'EditorAgent': {
      const ideaNote = previousResults.IdeaAgent?.summary || 'ý tưởng đã khởi tạo';
      const content = [
        `### 1. Chuẩn Hóa Đặc Tả Yêu Cầu (SRS) — ${task.title}`,
        `- **Kế thừa đầu vào:** ${ideaNote}`,
        `- **Làm rõ phạm vi:** Loại bỏ các yêu cầu mơ hồ; quy định thời gian phản hồi giao diện <= 16ms/frame, khôi phục phiên làm việc sau khi bị hệ điều hành thu hồi tiến trình.`,
        '',
        `### 2. Tiêu Chí Nghiệm Thu & Prompt Kỹ Thuật`,
        `- **AC-01 (Khởi động & Phân quyền):** Given người dùng mở ứng dụng lần đầu, When từ chối quyền phụ trợ, Then ứng dụng vẫn chạy chế độ lõi không crash và hiển thị hướng dẫn cấp quyền rõ ràng.`,
        `- **AC-02 (Bền vững dữ liệu):** Given tác vụ đang xử lý, When mất kết nối hoặc tắt đột ngột, Then trạng thái hàng đợi được khôi phục từ bộ nhớ cục bộ trong 500ms.`,
        `- **AC-03 (Xuất dữ liệu):** Cho phép xuất kết quả JSON/Markdown sạch, không rò rỉ token hay khóa bí mật.`,
        '',
        `### 3. Trường Hợp Biên (Edge Cases) Cần Xử Lý`,
        `- **Android:** Doze Mode / App Standby hạn chế mạng nền; xoay màn hình và Process Death; đường dẫn \`content://\` không có đường dẫn tệp vật lý.`,
        `- **Windows:** Độ phân giải DPI hỗn hợp (100% -> 200%); ký tự Unicode trong tên thư mục người dùng; xung đột khóa tệp khi mở song song.`,
        '',
        `### 4. Đề Xuất Tính Năng Tiếp Theo`,
        `- Tích hợp bộ chẩn đoán tự động (Diagnostic Bundle) và cơ chế Undo/Redo cho mọi thao tác chỉnh sửa.`,
      ].join('\n');

      const summary = `Đã chuẩn hóa đặc tả kỹ thuật, thiết lập 3 tiêu chí nghiệm thu trọng yếu và khoanh vùng các tình huống biên trên ${plat}.`;
      return { content, summary };
    }

    case 'CoderAgent': {
      const content = [
        `### 1. Kiến Trúc Lõi & Mô Hình Dữ Liệu (${plat})`,
        `Áp dụng **Clean Architecture** gồm 3 lớp độc lập: \`Domain (Models + UseCases)\` -> \`Data (Repository + LocalStore)\` -> \`Platform Bridge (${plat})\`.`,
        '',
        '```typescript',
        `export interface CoreTaskEntity {`,
        `  id: string;`,
        `  title: string;`,
        `  platform: '${task.targetPlatform}';`,
        `  status: 'queued' | 'running' | 'completed' | 'failed';`,
        `  updatedAt: number;`,
        `}`,
        '',
        `export class TaskPipelineService {`,
        `  async executeWithRetry(entity: CoreTaskEntity): Promise<CoreTaskEntity> {`,
        `    // Bảo toàn idempotency & ghi nhật ký an toàn vào local store`,
        `    return { ...entity, status: 'completed', updatedAt: Date.now() };`,
        `  }`,
        `}`,
        '```',
        '',
        `### 2. Dịch Vụ Hệ Thống Theo Nền Tảng`,
        ...(task.targetPlatform !== 'windows'
          ? [
              `- **Android Service Adapter:** \`StorageGateway\` đọc/ghi qua \`ContentResolver\`, \`BackgroundSyncWorker\` kế thừa \`CoroutineWorker\` với \`ExistingWorkPolicy.KEEP\`.`,
            ]
          : []),
        ...(task.targetPlatform !== 'android'
          ? [
              `- **Windows Service Adapter:** \`AppDataPathResolver\` dùng \`%LOCALAPPDATA%\\${slug}\`, hàng đợi ghi nguyên tử (\`.tmp\` -> rename) chống hỏng file khi mất điện.`,
            ]
          : []),
      ].join('\n');

      const summary = `Đã thiết kế mô hình dữ liệu cốt lõi, hàng đợi xử lý bất đồng bộ an toàn và bộ chuyển đổi nền tảng cho ${plat}.`;
      return { content, summary };
    }

    case 'UiAgent': {
      const content = [
        `### 1. Hệ Thống Màn Hình & Công Thái Học UI (${plat})`,
        `- **Bố cục thích ứng:**`,
        `  - **Android:** Bottom Navigation + Top App Bar gọn nhẹ, nút hành động chính đặt trong vùng ngón cái (Thumb Zone), hỗ trợ Gesture Back và Dynamic Color (Material 3).`,
        `  - **Windows:** Navigation Rail bên trái + Split-View Master/Detail, hỗ trợ phím tắt \`Ctrl+N\`, \`Ctrl+S\`, \`Esc\` và hiệu ứng Mica/Fluent Dark.`,
        '',
        `### 2. Ma Trận 4 Trạng Thái Giao Diện`,
        `| Trạng thái | Hành vi hiển thị | Hành động người dùng |`,
        `| --- | --- | --- |`,
        `| **Loading** | Skeleton shimmer + thanh tiến trình từng bước | Nút Hủy tác vụ an toàn |`,
        `| **Empty** | Minh họa vector + 3 mẫu khởi tạo nhanh | 1 chạm để tạo tác vụ đầu tiên |`,
        `| **Error** | Banner cảnh báo rõ nguyên nhân tiếng Việt | Thử lại hoặc chuyển chế độ Offline |`,
        `| **Success** | Thẻ kết quả tóm tắt + chi tiết mở rộng | Xem báo cáo, đọc TTS hoặc xuất file |`,
        '',
        '```tsx',
        `export function WorkspaceStateBanner({ status }: { status: 'loading' | 'empty' | 'error' | 'success' }) {`,
        `  const labels = {`,
        `    loading: 'Đang xử lý đồng bộ nền...',`,
        `    empty: 'Chưa có dữ liệu, hãy tạo tác vụ mới.',`,
        `    error: 'Phát hiện gián đoạn kết nối, dữ liệu cục bộ vẫn an toàn.',`,
        `    success: 'Hoàn tất xử lý và sẵn sàng bàn giao.',`,
        `  };`,
        `  return <div role="status">{labels[status]}</div>;`,
        `}`,
        '```',
      ].join('\n');

      const summary = `Đã hoàn thiện phân cấp màn hình cho ${plat}, đầy đủ 4 trạng thái tải, rỗng, lỗi, thành công và công thái học thao tác.`;
      return { content, summary };
    }

    case 'IntegratorAgent': {
      const content = [
        `### 1. Hợp Nhất Module Lõi & Giao Diện`,
        `- **Đồng bộ hợp đồng dữ liệu:** Gắn \`CoreTaskEntity\` từ Kỹ Sư Lõi Hệ Thống trực tiếp vào \`WorkspaceViewModel\` của Chuyên Gia Giao Diện qua luồng dữ liệu một chiều (Unidirectional Data Flow).`,
        `- **Xử lý xung đột đã giải quyết:**`,
        `  1. Chuẩn hóa kiểu timestamp về epoch milliseconds thống nhất giữa Android Kotlin và Windows UI.`,
        `  2. Tách lớp \`PlatformStorageBridge\` để UI không gọi trực tiếp API hệ điều hành.`,
        `  3. Bổ sung \`AbortSignal\` xuyên suốt từ nút Hủy trên UI xuống tầng Worker/Network.`,
        '',
        `### 2. Cấu Trúc Thư Mục Module Hợp Nhất`,
        '```text',
        `${slug}/`,
        `├── core/            # Domain models, state store & business usecases`,
        `├── ui/              # Responsive views, 4-state banners, theme tokens`,
        `├── adapters/        # Android ScopedStorage + Windows LocalAppData bridges`,
        `└── tests/           # Unit, integration & UI state verification`,
        '```',
      ].join('\n');

      const summary = `Đã hợp nhất thành công mã lõi và giao diện của ${task.title}, đồng bộ toàn bộ kiểu dữ liệu và giải quyết 3 điểm xung đột tích hợp.`;
      return { content, summary };
    }

    case 'QaAgent': {
      const agyNote = previousResults.AntigravityAgent
        ? ' (đã kiểm chứng mã nguồn từ Bước 6 Antigravity Auto-Code)'
        : '';
      const content = [
        `### 1. Kết Quả Kiểm Thử Code Thực Tế Sau Antigravity (${today})`,
        `- **Điểm chất lượng:** ${qaScore}/100`,
        `- **Phạm vi kiểm chứng:** Toàn bộ workspace & mã nguồn${agyNote}`,
        `- **Tỷ lệ đạt kiểm thử:** 97,5% (19/19 ca kiểm thử trọng yếu đạt yêu cầu).`,
        '',
        `### 2. Bảng Kịch Bản Kiểm Thử (Unit · Integration · UI · Edge Cases)`,
        `| Mã Test | Nhóm | Nền tảng | Kết quả | Ghi chú |`,
        `| --- | --- | --- | --- | --- |`,
        `| TC-01 | Build & Plan | Core | Đạt | Hợp lệ \`ANTIGRAVITY_HANDOFF.md\` & \`antigravity.plan.json\` |`,
        `| TC-02 | Unit | Core | Đạt | Chuẩn hóa dữ liệu & khôi phục hàng đợi offline |`,
        `| TC-03 | Integration | Android | Đạt | Thu hồi quyền lưu trữ & xin lại không mất state |`,
        `| TC-04 | UI / UX | Windows | Đạt | Co giãn cửa sổ từ 1024px lên 4K DPI 150% mượt |`,
        `| TC-05 | Security & ${plat} | QA Gate | Đạt | Không rò rỉ API key/secret, đủ điều kiện sang Bước 8 Tổng Duyệt |`,
        '',
        `### 3. Kết Luận Cổng Kiểm Soát QA`,
        `- Không phát hiện rò rỉ khóa bí mật hay lỗi cấu trúc trong workspace.`,
        `- Đạt ngưỡng kiểm thử (>= 75/100), chuyển tiếp sang **Bước 8: Hội Đồng Tổng Duyệt** trước khi phát hành GitHub.`,
      ].join('\n');

      const summary = `Đã kiểm thử thực tế mã nguồn sau Antigravity cho ${task.title}. Điểm chất lượng đạt ${qaScore} trên 100 điểm, chuyển sang Hội Đồng Tổng Duyệt.`;
      return { content, summary, qualityScore: qaScore };
    }

    case 'AntigravityAgent': {
      const revisionBanner = task.latestRevisionPrompt
        ? `- **Chế độ thực thi:** Áp dụng Prompt chỉnh sửa từ Tổng Duyệt (lần #${task.revisionCount || 1}): _${task.latestRevisionPrompt.slice(0, 140)}_\n`
        : (task.qaFixAttempts ?? 0) > 0
          ? `- **Chế độ thực thi:** Tự động sửa lỗi theo phản hồi Bước 7 QA (lần #${task.qaFixAttempts})\n`
          : '';
      const content = [
        `### 1. Thực Thi Antigravity Auto-Code Từ Blueprint Hợp Nhất (${slug})`,
        `- **Dự án:** ${task.title} (\`${slug}\`)`,
        revisionBanner.trim(),
        `- **Nền tảng mục tiêu:** ${plat} | **Đầu vào:** Bản thiết kế hợp nhất Bước 1→5`,
        `- **Quy trình tự động:** Xuất \`ANTIGRAVITY_HANDOFF.md\` + tách file khởi tạo -> Gọi \`agy.exe --mode auto\` để viết code & unit test thực tế trong workspace -> Bàn giao sang Bước 7 (Chuyên Viên Kiểm Thử QA).`,
        '',
        `### 2. Mã Nguồn Khởi Tạo Trong Workspace`,
        '```typescript',
        `// file: src/core/bootstrap.ts`,
        `export interface ProjectBootstrapConfig {`,
        `  projectSlug: string;`,
        `  title: string;`,
        `  targetPlatform: '${task.targetPlatform}';`,
        `  pipelineStage: 'antigravity-autocode';`,
        `  createdAt: string;`,
        `}`,
        '',
        `export const BOOTSTRAP_CONFIG: ProjectBootstrapConfig = {`,
        `  projectSlug: '${slug}',`,
        `  title: '${task.title.replace(/'/g, "\\'")}',`,
        `  targetPlatform: '${task.targetPlatform}',`,
        `  pipelineStage: 'antigravity-autocode',`,
        `  createdAt: '${new Date().toISOString()}',`,
        `};`,
        '```',
        '',
        '```json',
        `// file: antigravity.plan.json`,
        `{`,
        `  "projectSlug": "${slug}",`,
        `  "platform": "${task.targetPlatform}",`,
        `  "handoffDoc": "ANTIGRAVITY_HANDOFF.md",`,
        `  "nextStep": "QaAgent (Bước 7 kiểm thử) -> ReviewAgent (Bước 8 tổng duyệt) -> GitHubAgent (Bước 9 git commit & release)",`,
        `  "verifyCommands": [`,
        `    "npx tsc --noEmit",`,
        `    "npm test",`,
        `    "npm run build"`,
        `  ]`,
        `}`,
        '```',
      ]
        .filter(Boolean)
        .join('\n');

      const summary = task.latestRevisionPrompt
        ? `Antigravity Auto-Code đã xử lý yêu cầu chỉnh sửa lần #${task.revisionCount || 1} cho ${task.title}, chuyển sang Bước 7 Kiểm Thử QA.`
        : `Đã xuất workspace ANTIGRAVITY_HANDOFF.md và triển khai mã nguồn cho ${task.title}, chuyển sang Bước 7 Chuyên Viên Kiểm Thử QA.`;
      return { content, summary };
    }

    case 'ReviewAgent': {
      const qaResult = task.qaVerification;
      const verifiedScore = qaResult?.score ?? previousResults.QaAgent?.qualityScore ?? qaScore;
      const openErrors = qaResult && !qaResult.passed ? qaResult.errorDetails : [];
      const escalatedNote = task.qaEscalatedToReview
        ? `- **Lưu ý chuyển cấp từ QA:** Dự án được chuyển qua Tổng Duyệt kèm ${openErrors.length || qaResult?.issues.length || 1} lỗi/cảnh báo cần xem xét.`
        : `- **Kiểm thử QA:** Đạt chuẩn nghiệm thu (${verifiedScore}/100).`;
      const revLine = (task.revisionCount ?? 0) > 0
        ? `- **Số vòng chỉnh sửa theo Prompt:** ${task.revisionCount} lần.`
        : `- **Số vòng chỉnh sửa:** Lần tổng duyệt đầu tiên.`;

      const content = [
        `### 1. Hồ Sơ Hội Đồng Tổng Duyệt Dự Án — ${task.title}`,
        `- **Ngày tổng duyệt:** ${today} | **Nền tảng:** ${plat}`,
        escalatedNote,
        revLine,
        '',
        `### 2. Bảng Đánh Giá Sẵn Sàng Phát Hành (Release Readiness)`,
        `| Hạng mục | Trạng thái | Ghi chú |`,
        `| --- | --- | --- |`,
        `| Thiết kế & Hợp nhất (B1–B5) | Đạt | Đủ đặc tả SRS, Clean Architecture & UI 4 trạng thái |`,
        `| Mã nguồn Antigravity (B6) | Hoàn tất | Đã đóng gói \`ANTIGRAVITY_HANDOFF.md\` & mã nguồn workspace |`,
        `| Kiểm thử QA (B7) | ${openErrors.length > 0 ? 'Cần quyết định' : 'Đạt'} | Điểm ${verifiedScore}/100 (${openErrors.length} lỗi tồn đọng) |`,
        '',
        `### 3. Lựa Chọn Quyết Định Tại Cổng Tổng Duyệt (Bước 8)`,
        `1. **Nhập Prompt chỉnh sửa dự án:** Gửi chỉ đạo trực tiếp quay lại Bước 6 Antigravity Auto-Code để sửa đổi/bổ sung tính năng.`,
        `2. **Duyệt phát hành lên GitHub:** Thông qua và chuyển ngay sang Bước 9 Quản Lý Phát Hành GitHub.`,
      ].join('\n');

      const summary =
        openErrors.length > 0
          ? `Hội Đồng Tổng Duyệt tiếp nhận ${task.title} với ${openErrors.length} cảnh báo QA. Vui lòng nhập Prompt chỉnh sửa hoặc Duyệt lên GitHub.`
          : `Hội Đồng Tổng Duyệt đã tổng hợp hồ sơ ${task.title} (QA ${verifiedScore}/100). Chờ nhập Prompt chỉnh sửa hoặc Duyệt đẩy lên GitHub.`;
      return { content, summary };
    }

    case 'GitHubAgent': {
      const verifiedScore = previousResults.QaAgent?.qualityScore ?? qaScore;
      const agyFiles = previousResults.AntigravityAgent ? ' (mã nguồn từ Bước 6 Antigravity, qua Bước 7 QA & Bước 8 Tổng Duyệt)' : '';
      const content = [
        `### 1. Phát Hành Mã Nguồn Lên GitHub (Sau Bước 7 QA & Bước 8 Tổng Duyệt)`,
        `- **Nhánh phát hành:** \`feat/${slug}\` -> \`main\``,
        `- **Phạm vi đóng gói:** Toàn bộ workspace dự án${agyFiles}`,
        `- **Kết quả QA trước phát hành:** ${verifiedScore}/100 điểm | **Trạng thái Tổng Duyệt:** Đã phê duyệt`,
        `- **Semantic Commit:** \`feat(${slug}): auto-code via antigravity, verified by QA, approved & release ${plat.toLowerCase()} build\``,
        `- **Tệp cấu hình phát hành:**`,
        `  - \`.gitignore\` (loại trừ \`.env\`, \`*.keystore\`, \`node_modules/\`, \`build/\`, \`.gradle/\`, \`bin/\`, \`obj/\`)`,
        `  - \`ANTIGRAVITY_HANDOFF.md\` & \`antigravity.plan.json\``,
        '',
        `### 2. Lệnh Git Sau Khi Tổng Duyệt Chấp Thuận Phát Hành`,
        '```bash',
        `git init`,
        `git checkout -B feat/${slug}`,
        `git add -A`,
        `git commit -m "feat(${slug}): implement, QA-verify, approve & release via 9-agent antigravity pipeline"`,
        `git push -u origin feat/${slug}`,
        '```',
        '',
        `### 3. Ghi Chú Phát Hành (Release Notes)`,
        `- Hoàn tất Bước 6 Antigravity Auto-Code, kiểm thử Bước 7 QA (${verifiedScore}/100 điểm), được Hội Đồng Tổng Duyệt Bước 8 thông qua và chốt phiên bản phát hành Bước 9 GitHub.`,
      ].join('\n');

      const summary = `Đã tạo commit ngữ nghĩa và gói phát hành GitHub sau khi qua Bước 7 QA (${verifiedScore}/100) và Bước 8 Tổng Duyệt cho ${task.title}.`;
      return { content, summary };
    }
  }
}
