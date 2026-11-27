/**
 * Live Agent Hub (In-memory real-time state + 50-line Activity Log + SSE broadcast)
 * Cho phép các script Local CLI Hooks / Webhook cập nhật trạng thái AI Agent trong văn phòng 3D.
 */

export const AGENT_METADATA = [
  { id: 'IdeaAgent', alias: 'pm', name: 'Kiến Trúc Sư Ý Tưởng', role: 'PM Agent', color: '#00E5FF' },
  { id: 'EditorAgent', alias: 'editor', name: 'Biên Tập Viên Yêu Cầu', role: 'Spec Editor', color: '#FFB300' },
  { id: 'CoderAgent', alias: 'coder', name: 'Kỹ Sư Lõi Hệ Thống', role: 'Coder Agent', color: '#2979FF' },
  { id: 'UiAgent', alias: 'designer', name: 'Kiến Trúc Sư UI/UX', role: 'Designer Agent', color: '#EC4899' },
  { id: 'IntegratorAgent', alias: 'integrator', name: 'Kỹ Sư Tích Hợp', role: 'Integrator', color: '#A855F7' },
  { id: 'AntigravityAgent', alias: 'antigravity', name: 'Antigravity Auto-Code', role: 'Auto-Code CLI', color: '#7C3AED' },
  { id: 'QaAgent', alias: 'qa', name: 'Kiểm Thử Viên QA', role: 'QA Tester', color: '#F97316' },
  { id: 'ReviewAgent', alias: 'reviewer', name: 'Hội Đồng Tổng Duyệt', role: 'Code Reviewer', color: '#8B5CF6' },
  { id: 'GitHubAgent', alias: 'devops', name: 'Kỹ Sư Phát Hành', role: 'DevOps Agent', color: '#EAB308' },
];

export const VALID_LIVE_STATUSES = new Set([
  'idle',
  'thinking',
  'working',
  'error',
  'done',
  'handoff',
]);

const DEMO_SAMPLE_TASKS = {
  IdeaAgent: [
    'Đang phân tích luồng nghiệp vụ & User Journey...',
    'Chốt phạm vi MVP đa nền tảng Android + Web',
    'Đang chuẩn bị tài liệu PRD phiên bản mới',
  ],
  EditorAgent: [
    'Đang chuẩn hóa đặc tả SRS & Edge Cases',
    'Rà soát tiêu chí nghiệm thu Given/When/Then',
    'Đang đối chiếu prompt kỹ thuật cho đội Coder',
  ],
  CoderAgent: [
    'Đang tối ưu REST API & Webhook thời gian thực...',
    'Refactor state store và xử lý concurrency',
    'Đang build module lõi & unit tests',
  ],
  UiAgent: [
    'Đang tinh chỉnh bảng màu Dark Tech & Responsive HUD',
    'Thiết kế micro-interaction cho thẻ trạng thái 3D',
    'Kiểm tra độ tương phản trên Mobile & Desktop',
  ],
  IntegratorAgent: [
    'Đang ghép nối Local Bridge Port 5050 với HUD 3D',
    'Kiểm tra luồng dữ liệu đồng bộ giữa 9 phòng ban',
    'Xác minh schema JSON giữa Frontend & Backend',
  ],
  AntigravityAgent: [
    'Đang chạy agy.exe tự động sinh mã nguồn dự án',
    'Kiểm tra workspace exports và cấu trúc module',
    'Tối ưu script đóng gói tự động trên Windows',
  ],
  QaAgent: [
    'Đang chạy Vitest & kiểm thử giao diện headless',
    'Phát hiện cảnh báo timeout kết nối — đang tái hiện lỗi',
    'Đang kiểm thử APK trên ApkStart Android Emulator',
  ],
  ReviewAgent: [
    'Đang rà soát bảo mật & Clean Architecture trước xuất bản',
    'Hội đồng 4 thành viên đang bỏ phiếu tổng duyệt',
    'Kiểm tra checklist phát hành Bước 8→9',
  ],
  GitHubAgent: [
    'Đang đóng gói bản phát hành .apk / .exe / Web .zip',
    'Kiểm tra CI/CD pipeline & tag phiên bản release',
    'Sẵn sàng đồng bộ commit lên kho lưu trữ GitHub',
  ],
};

const DEMO_STATUS_POOL = ['working', 'working', 'thinking', 'done', 'idle', 'error'];

export function createLiveAgentHub() {
  const aliasToId = new Map();
  const agentsMap = new Map();

  for (const meta of AGENT_METADATA) {
    aliasToId.set(meta.id.toLowerCase(), meta.id);
    aliasToId.set(meta.alias.toLowerCase(), meta.id);
    agentsMap.set(meta.id, {
      id: meta.id,
      alias: meta.alias,
      name: meta.name,
      role: meta.role,
      color: meta.color,
      status: 'idle',
      task: 'Đang chờ sự kiện từ Local CLI / Pipeline...',
      lastUpdated: Date.now(),
    });
  }

  let logs = [
    {
      id: `live-init-${Date.now()}`,
      timestamp: Date.now(),
      agentId: 'IdeaAgent',
      alias: 'pm',
      agentName: 'Kiến Trúc Sư Ý Tưởng',
      status: 'idle',
      task: 'Văn phòng 3D Live Local Session đã sẵn sàng nhận Local CLI Hooks.',
      source: 'system',
    },
  ];

  const sseClients = new Set();
  let simulating = false;
  let simTimer = null;

  function resolveAgentId(rawId) {
    if (!rawId || typeof rawId !== 'string') return null;
    const cleaned = rawId.trim().toLowerCase();
    return aliasToId.get(cleaned) || null;
  }

  function broadcastSse(eventName, dataObj) {
    if (sseClients.size === 0) return;
    const payload = `event: ${eventName}\ndata: ${JSON.stringify(dataObj)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  function getAgentsList() {
    return AGENT_METADATA.map((m) => agentsMap.get(m.id));
  }

  function getSnapshot() {
    const agents = getAgentsList();
    const activeCount = agents.filter((a) => a.status !== 'idle').length;
    return {
      ok: true,
      simulating,
      activeCount,
      totalCount: agents.length,
      agents,
      logs,
    };
  }

  function applyAgentEvent({ agentId, status = 'working', task = '', source = 'cli-hook' } = {}) {
    const resolvedId = resolveAgentId(agentId);
    if (!resolvedId) {
      return {
        ok: false,
        error: `Không nhận diện được agentId "${String(agentId || '')}". Hợp lệ: pm, editor, coder, designer, integrator, antigravity, qa, reviewer, devops.`,
      };
    }

    const normalizedStatus = VALID_LIVE_STATUSES.has(String(status || '').toLowerCase())
      ? String(status).toLowerCase()
      : 'working';
    const current = agentsMap.get(resolvedId);
    const now = Date.now();
    const cleanTask =
      typeof task === 'string' && task.trim()
        ? task.trim()
        : normalizedStatus === 'idle'
          ? 'Đã chuyển về trạng thái nghỉ sẵn sàng.'
          : `${current.name} đang chuyển sang trạng thái ${normalizedStatus}.`;

    const updatedAgent = {
      ...current,
      status: normalizedStatus,
      task: cleanTask,
      lastUpdated: now,
    };
    agentsMap.set(resolvedId, updatedAgent);

    const logEntry = {
      id: `evt-${now}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      agentId: updatedAgent.id,
      alias: updatedAgent.alias,
      agentName: updatedAgent.name,
      status: updatedAgent.status,
      task: updatedAgent.task,
      source,
    };
    logs = [logEntry, ...logs].slice(0, 50);

    const activeCount = getAgentsList().filter((a) => a.status !== 'idle').length;
    broadcastSse('agent_update', {
      agent: updatedAgent,
      logEntry,
      activeCount,
      totalCount: AGENT_METADATA.length,
      simulating,
    });

    return {
      ok: true,
      agent: updatedAgent,
      logEntry,
      activeCount,
    };
  }

  function scheduleNextDemoTick() {
    if (!simulating) return;
    const delayMs = 2000 + Math.floor(Math.random() * 1900);
    simTimer = setTimeout(() => {
      if (!simulating) return;
      const meta =
        AGENT_METADATA[Math.floor(Math.random() * AGENT_METADATA.length)];
      const status =
        DEMO_STATUS_POOL[Math.floor(Math.random() * DEMO_STATUS_POOL.length)];
      const samples = DEMO_SAMPLE_TASKS[meta.id] || ['Đang xử lý tác vụ...'];
      const taskText =
        status === 'error'
          ? `Cảnh báo giả lập: cần kiểm tra lại tiến trình tại ${meta.role}`
          : status === 'idle'
            ? 'Hoàn tất phiên ngắn — tạm nghỉ tại trạm làm việc.'
            : samples[Math.floor(Math.random() * samples.length)];

      applyAgentEvent({
        agentId: meta.id,
        status,
        task: taskText,
        source: 'demo-mode',
      });
      scheduleNextDemoTick();
    }, delayMs);
  }

  function setSimulating(explicitEnabled) {
    const next =
      typeof explicitEnabled === 'boolean' ? explicitEnabled : !simulating;
    simulating = next;
    if (simTimer) {
      clearTimeout(simTimer);
      simTimer = null;
    }
    if (simulating) {
      scheduleNextDemoTick();
    }
    broadcastSse('simulate_state', { simulating });
    return {
      ok: true,
      simulating,
      message: simulating
        ? 'Đã BẬT Demo Mode (tự động giả lập 9 AI Agents mỗi 2-4 giây).'
        : 'Đã TẮT Demo Mode.',
    };
  }

  function addSseClient(res) {
    sseClients.add(res);
  }

  function removeSseClient(res) {
    sseClients.delete(res);
  }

  function dispose() {
    simulating = false;
    if (simTimer) {
      clearTimeout(simTimer);
      simTimer = null;
    }
    for (const res of sseClients) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
  }

  return {
    resolveAgentId,
    getSnapshot,
    applyAgentEvent,
    setSimulating,
    addSseClient,
    removeSseClient,
    dispose,
  };
}
