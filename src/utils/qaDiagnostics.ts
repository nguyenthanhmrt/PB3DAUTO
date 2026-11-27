import {
  DepartmentProviderConfig,
  PipelineTask,
  QaErrorCategory,
  QaErrorDetail,
  QaWorkspaceCheckItem,
  QaWorkspaceCheckResult,
} from '../types/agent';
import { extractCodeBlocksToFiles } from './antigravityExporter';
import { redactEmbeddedSecrets } from './reportExporter';

function isBridgeOfflineFallback(bridgeResult?: QaWorkspaceCheckResult | null): boolean {
  if (!bridgeResult) return true;
  return (
    bridgeResult.checks.length === 1 &&
    bridgeResult.checks[0]?.id === 'bridge_offline'
  );
}

function inferCategoryFromCheckId(checkId: string): QaErrorCategory {
  if (/ts|typecheck/i.test(checkId)) return 'typecheck';
  if (/test|vitest|unit/i.test(checkId)) return 'test';
  if (/build|npm/i.test(checkId)) return 'build';
  if (/secret|security|token/i.test(checkId)) return 'security';
  if (/spec|ac/i.test(checkId)) return 'spec';
  return 'structure';
}

export function analyzeTaskQaDiagnostics(params: {
  task: PipelineTask;
  qaContent: string;
  qaScore?: number;
  bridgeResult?: QaWorkspaceCheckResult | null;
  config?: DepartmentProviderConfig;
  simulateQaErrorOnce?: boolean;
}): QaWorkspaceCheckResult {
  const { task, qaContent, qaScore, bridgeResult, config } = params;
  const simulateError =
    Boolean(
      params.simulateQaErrorOnce ??
        config?.antigravity?.simulateQaErrorOnce ??
        false,
    ) || /#test-qa-fail/i.test(task.prompt);
  const fixAttempts = task.qaFixAttempts ?? 0;

  const checks: QaWorkspaceCheckItem[] = [];
  const issues: string[] = [];
  const errorDetails: QaErrorDetail[] = [];

  const realBridgeRan = Boolean(bridgeResult && !isBridgeOfflineFallback(bridgeResult));

  if (realBridgeRan && bridgeResult) {
    for (const chk of bridgeResult.checks) {
      checks.push({ ...chk });
    }
    if (Array.isArray(bridgeResult.errorDetails)) {
      for (const err of bridgeResult.errorDetails) {
        errorDetails.push({ ...err });
      }
    }
    for (const iss of bridgeResult.issues) {
      if (!issues.includes(iss)) issues.push(iss);
    }

    // Bảo đảm mọi check thất bại từ Bridge đều có errorDetail chi tiết tương ứng.
    for (const chk of bridgeResult.checks) {
      if (chk.passed) continue;
      const alreadyHas = errorDetails.some(
        (ed) =>
          ed.id.includes(chk.id) ||
          ed.message === chk.detail ||
          (chk.file && ed.file === chk.file),
      );
      if (!alreadyHas) {
        errorDetails.push({
          id: `qa-${chk.id}`,
          code: `QA-${chk.id.toUpperCase()}`,
          category: inferCategoryFromCheckId(chk.id),
          severity: chk.severity || 'error',
          title: chk.label,
          file: chk.file,
          message: chk.detail,
          suggestedFix:
            'Kiểm tra lại mã nguồn trong workspace Bước 6 và chạy lệnh kiểm chứng tương ứng trước khi nghiệm thu.',
          rawLog: chk.rawOutput,
        });
      }
    }
  }

  // Phát hiện trường hợp Antigravity CLI thất bại hoàn toàn mà chưa tạo được tệp hay chạy script kiểm chứng.
  if (
    task.antigravityExportInfo?.agyStatus === 'failed' &&
    (task.antigravityExportInfo.agyFilesChanged?.length ?? 0) === 0 &&
    !bridgeResult?.npmScriptRan
  ) {
    const agyErrMsg =
      task.antigravityExportInfo.message ||
      'Tiến trình Antigravity CLI (agy.exe) thất bại và chưa tạo được mã nguồn mới.';
    if (!issues.includes(agyErrMsg)) issues.push(agyErrMsg);
    checks.push({
      id: 'agy_execution',
      label: 'Thực thi Antigravity Auto-Code (Bước 6)',
      passed: false,
      severity: 'critical',
      detail: agyErrMsg,
    });
    errorDetails.push({
      id: 'qa-agy-exec-fail',
      code: 'QA-AGY-FAIL',
      category: 'structure',
      severity: 'critical',
      title: 'Antigravity CLI (agy.exe) chưa tạo được mã nguồn ở Bước 6',
      message: agyErrMsg,
      suggestedFix:
        'Kiểm tra cấu hình agyMode (nên dùng auto) hoặc chạy lại Bước 6 Antigravity Auto-Code.',
      rawLog: task.antigravityExportInfo.agyOutput?.slice(0, 600),
    });
  }

  // Kiểm tra tĩnh nội dung mã nguồn trích xuất từ các bước AI.
  const extractedFiles = extractCodeBlocksToFiles(task);
  const codeLikeFiles = extractedFiles.filter((f) =>
    /\.(ts|tsx|js|jsx|kt|cs|py|json|java|go|rs)$/i.test(f.relativePath),
  );

  if (!realBridgeRan) {
    checks.push({
      id: 'static_code_artifacts',
      label: 'Tạo mã nguồn & tệp kế hoạch từ Blueprint',
      passed: codeLikeFiles.length > 0,
      severity: codeLikeFiles.length > 0 ? undefined : 'error',
      detail:
        codeLikeFiles.length > 0
          ? `Đã tạo ${codeLikeFiles.length} tệp cấu trúc & mã nguồn (${codeLikeFiles
              .slice(0, 3)
              .map((f) => f.relativePath)
              .join(', ')}).`
          : 'Chưa phát hiện block mã nguồn khởi tạo (ts/kt/cs/json) để bàn giao sang Antigravity.',
    });
    if (codeLikeFiles.length === 0) {
      const msg =
        'Chưa tạo được tệp mã nguồn khởi tạo từ các bước Kiến trúc / UI / Antigravity.';
      issues.push(msg);
      errorDetails.push({
        id: 'qa-static-missing-code',
        code: 'QA-STRUCT-101',
        category: 'structure',
        severity: 'error',
        title: 'Thiếu mã nguồn khởi tạo trong Artifact',
        file: 'src/core/bootstrap.ts',
        message: msg,
        suggestedFix:
          'Yêu cầu Bước 6 Antigravity sinh tối thiểu các tệp Domain Model, Adapter nền tảng và file cấu hình antigravity.plan.json.',
      });
    }
  }

  // Kiểm tra cú pháp JSON hợp lệ nếu có antigravity.plan.json trong code blocks.
  for (const file of extractedFiles) {
    if (!file.relativePath.toLowerCase().endsWith('.json')) continue;
    try {
      JSON.parse(file.content);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Invalid JSON syntax';
      const detailMsg = `${file.relativePath} lỗi cú pháp JSON: ${errMsg}`;
      if (!issues.includes(detailMsg)) issues.push(detailMsg);
      checks.push({
        id: `json_${file.relativePath}`,
        label: `Kiểm tra cú pháp ${file.relativePath}`,
        passed: false,
        severity: 'error',
        file: file.relativePath,
        detail: detailMsg,
      });
      errorDetails.push({
        id: `qa-json-${file.relativePath}`,
        code: 'QA-JSON-102',
        category: 'build',
        severity: 'error',
        title: `Lỗi cú pháp JSON trong ${file.relativePath}`,
        file: file.relativePath,
        line: 1,
        message: detailMsg,
        suggestedFix: `Chuẩn hóa lại dấu phẩy, ngoặc kép và cấu trúc JSON hợp lệ trong \`${file.relativePath}\`.`,
        rawLog: errMsg,
      });
    }
  }

  // Quét bảo mật không rò rỉ API key/token thô trong nội dung các bước.
  const leakedStepIds: string[] = [];
  for (const [stepAgentId, stepRes] of Object.entries(task.steps)) {
    if (!stepRes?.content || stepAgentId === 'QaAgent') continue;
    if (redactEmbeddedSecrets(stepRes.content) !== stepRes.content) {
      leakedStepIds.push(stepAgentId);
    }
  }
  const secretPass = leakedStepIds.length === 0;
  if (!realBridgeRan || !secretPass) {
    checks.push({
      id: 'static_secret_scan',
      label: 'Quét bảo mật Secret / Token trong đặc tả & code',
      passed: secretPass,
      severity: secretPass ? undefined : 'critical',
      detail: secretPass
        ? 'An toàn: Không phát hiện API Key hay GitHub Token thô trong đầu ra dự án.'
        : `Phát hiện khóa bí mật chưa che trong đầu ra của: ${leakedStepIds.join(', ')}.`,
    });
  }
  if (!secretPass) {
    const msg = `Phát hiện rò rỉ chuỗi bí mật (API Key / Token) tại: ${leakedStepIds.join(', ')}.`;
    if (!issues.includes(msg)) issues.push(msg);
    errorDetails.push({
      id: 'qa-security-leak',
      code: 'QA-SEC-001',
      category: 'security',
      severity: 'critical',
      title: 'Phát hiện API Key / Token chưa được che chắn',
      file: leakedStepIds[0],
      message: msg,
      suggestedFix:
        'Loại bỏ ngay khóa bí mật hardcode, chuyển sang biến môi trường (.env) và chạy hàm redactEmbeddedSecrets() trước khi lưu.',
    });
  }

  // Kiểm tra điểm số & kết luận từ LLM QaAgent (nếu AI thật báo lỗi hoặc điểm < 75).
  const explicitFailSignal =
    (typeof qaScore === 'number' && qaScore < 75) ||
    /(?:^|\n)\s*[-*|]?\s*(?:\[lỗi\]|thất bại|chưa đạt nghiệm thu|fail(?:ed)?)/i.test(
      qaContent,
    );

  if (explicitFailSignal && errorDetails.length === 0) {
    const firstErrLine =
      qaContent
        .split(/\r?\n/)
        .find((l) => /lỗi|thất bại|chưa đạt|fail|error|thiếu/i.test(l))
        ?.replace(/^[-*\s]+/, '')
        .trim() || 'Chuyên Viên Kiểm Thử QA đánh giá chưa đạt ngưỡng nghiệm thu.';
    issues.push(firstErrLine);
    checks.push({
      id: 'qa_spec_review',
      label: 'Đánh giá nghiệp vụ & tiêu chí nghiệm thu QA',
      passed: false,
      severity: 'error',
      detail: firstErrLine,
    });
    errorDetails.push({
      id: 'qa-spec-fail',
      code: 'QA-SPEC-301',
      category: 'spec',
      severity: 'error',
      title: 'Chưa đạt tiêu chí nghiệm thu QA',
      message: firstErrLine,
      suggestedFix:
        'Bổ sung đầy đủ xử lý lỗi biên, test case còn thiếu hoặc sửa theo khuyến nghị chi tiết của QA ở Bước 6 Antigravity.',
      rawLog: qaContent.slice(0, 600),
    });
  }

  // Chế độ mô phỏng lỗi QA ở lần kiểm thử đầu để test trực tiếp luồng 7→6 và 7→8 (cả online & simulation).
  if (simulateError && fixAttempts === 0) {
    const simErr1: QaErrorDetail = {
      id: 'qa-sim-ts-101',
      code: 'QA-TS-101',
      category: 'typecheck',
      severity: 'error',
      title: 'Thiếu xử lý fallback cho adapter đồng bộ nền đa nền tảng',
      file: 'src/core/bootstrap.ts',
      line: 24,
      message:
        "Type 'PlatformStorageBridge | undefined' chưa được kiểm tra null/retry trước khi lưu snapshot offline.",
      suggestedFix:
        'Thêm lớp bảo vệ fallback SafeMemoryStorage khi PlatformStorageBridge chưa sẵn sàng hoặc bị thu hồi quyền.',
      rawLog:
        "src/core/bootstrap.ts(24,11): error TS2532: Object is possibly 'undefined' (targetAdapter).",
    };
    const simErr2: QaErrorDetail = {
      id: 'qa-sim-test-204',
      code: 'QA-TEST-204',
      category: 'test',
      severity: 'warning',
      title: 'Thiếu Unit Test kiểm chứng khôi phục hàng đợi khi mất mạng / Process Death',
      file: 'src/tests/offlineQueue.spec.ts',
      line: 42,
      message:
        'Kịch bản AC-02 (khôi phục trạng thái trong 500ms khi tắt app đột ngột) chưa có assertion kiểm tra idempotency.',
      suggestedFix:
        'Bổ sung test case mô phỏng ngắt kết nối giữa chừng trong Bước 6 để xác nhận không trùng bản ghi hàng đợi.',
      rawLog:
        'FAIL src/tests/offlineQueue.spec.ts > should restore queued jobs idempotently after process kill',
    };

    errorDetails.push(simErr1, simErr2);
    issues.push(
      `${simErr1.code} (${simErr1.file}:${simErr1.line}): ${simErr1.title}`,
      `${simErr2.code} (${simErr2.file}:${simErr2.line}): ${simErr2.title}`,
    );
    checks.push(
      {
        id: 'sim_typecheck_gate',
        label: 'Kiểm tra TypeScript & Null-Safety hợp đồng dữ liệu',
        passed: false,
        severity: 'error',
        file: simErr1.file,
        detail: simErr1.message,
        rawOutput: simErr1.rawLog,
      },
      {
        id: 'sim_unit_edge_gate',
        label: 'Kiểm thử Unit Edge Cases (AC-02 Offline Queue Recovery)',
        passed: false,
        severity: 'warning',
        file: simErr2.file,
        detail: simErr2.message,
        rawOutput: simErr2.rawLog,
      },
    );
  } else if (fixAttempts > 0 && simulateError) {
    checks.push({
      id: 'sim_fix_verified',
      label: 'Xác minh lại các lỗi QA sau vòng tự sửa Bước 6',
      passed: true,
      detail: `Đã xác nhận sửa xong ${fixAttempts} vòng: SafeMemoryStorage fallback và test AC-02 đều đạt 100%.`,
    });
  }

  const criticalOrErrorCount = errorDetails.filter(
    (e) => e.severity === 'critical' || e.severity === 'error',
  ).length;
  const passed =
    checks.every((c) => c.passed) &&
    errorDetails.length === 0 &&
    criticalOrErrorCount === 0 &&
    issues.length === 0;

  let score: number;
  if (realBridgeRan && bridgeResult) {
    const extraPenalty = Math.max(0, (errorDetails.length - (bridgeResult.errorDetails?.length ?? 0)) * 12);
    score = bridgeResult.score - extraPenalty;
  } else {
    const base = typeof qaScore === 'number' ? qaScore : 94;
    const penalty = errorDetails.reduce(
      (sum, item) =>
        sum + (item.severity === 'critical' ? 35 : item.severity === 'error' ? 20 : 10),
      0,
    );
    score = passed ? Math.max(82, base) : Math.min(72, Math.max(25, base - penalty));
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  const summary = passed
    ? `QA Đạt (${score}/100): Tất cả ${checks.length} hạng mục kiểm thử hợp lệ, sẵn sàng sang Bước 8 Tổng Duyệt.`
    : `QA phát hiện ${errorDetails.length || issues.length} lỗi (${score}/100) — Cần đưa về Bước 6 Antigravity tự động sửa hoặc chuyển qua Bước 8 Tổng Duyệt.`;

  return {
    passed,
    score,
    summary,
    checkedAt: Date.now(),
    checks,
    issues,
    errorDetails,
    source: realBridgeRan ? 'combined' : 'static-analysis',
    workspaceFileCount: bridgeResult?.workspaceFileCount || extractedFiles.length,
    codeFileCount: bridgeResult?.codeFileCount || codeLikeFiles.length,
    npmScriptRan: bridgeResult?.npmScriptRan,
  };
}

export function buildQaFixPromptForAntigravity(
  task: PipelineTask,
  qaResult: QaWorkspaceCheckResult,
  extraNote?: string,
): string {
  const attemptNum = (task.qaFixAttempts ?? 0) + 1;
  const lines: string[] = [
    `# YÊU CẦU TỰ ĐỘNG SỬA LỖI TỪ BƯỚC 7 KIỂM THỬ QA (Lần ${attemptNum})`,
    `- **Dự án:** ${task.title}`,
    `- **Điểm QA hiện tại:** ${qaResult.score}/100 (${qaResult.errorDetails.length || qaResult.issues.length} lỗi cần khắc phục)`,
    '',
    `## Danh Sách Lỗi Chi Tiết Cần Sửa`,
  ];

  if (qaResult.errorDetails.length > 0) {
    qaResult.errorDetails.forEach((err, idx) => {
      const loc = err.file
        ? `${err.file}${err.line ? `:${err.line}` : ''}`
        : 'workspace';
      lines.push(
        `${idx + 1}. **[${err.code}] [${err.severity.toUpperCase()}] ${err.title}** (\`${loc}\`)`,
        `   - **Chi tiết:** ${err.message}`,
        `   - **Hướng khắc phục:** ${err.suggestedFix}`,
      );
      if (err.rawLog) {
        lines.push(`   - **Log:** \`${err.rawLog.replace(/[\r\n]+/g, ' ').slice(0, 260)}\``);
      }
    });
  } else {
    qaResult.issues.forEach((iss, idx) => {
      lines.push(`${idx + 1}. ${iss}`);
    });
  }

  if (extraNote && extraNote.trim()) {
    lines.push('', `## Ghi Chú Bổ Sung Từ Điều Phối Viên`, extraNote.trim());
  }

  lines.push(
    '',
    `Hãy sửa triệt để toàn bộ lỗi trên trong workspace, chạy lại kiểm tra compile/test/build và bàn giao lại cho Bước 7 QA.`,
  );

  return redactEmbeddedSecrets(lines.join('\n'));
}

export function buildApprovalRevisionPrompt(
  task: PipelineTask,
  userPrompt: string,
  revisionNum: number,
): string {
  const cleanPrompt = userPrompt.trim();
  const lines: string[] = [
    `# YÊU CẦU CHỈNH SỬA DỰ ÁN TỪ BƯỚC 8 HỘI ĐỒNG TỔNG DUYỆT (Lần #${revisionNum})`,
    `- **Dự án:** ${task.title}`,
    '',
    `## Prompt Chỉ Đạo Chỉnh Sửa Từ Người Điều Hành`,
    cleanPrompt,
  ];

  if (task.qaVerification && !task.qaVerification.passed && task.qaVerification.errorDetails.length > 0) {
    lines.push('', `## Các Lỗi QA Tồn Đọng Đính Kèm Cần Xử Lý Đồng Thời`);
    task.qaVerification.errorDetails.forEach((err, idx) => {
      lines.push(
        `${idx + 1}. [${err.code}] ${err.title} (${err.file || 'workspace'}): ${err.message} — Gợi ý: ${err.suggestedFix}`,
      );
    });
  }

  lines.push(
    '',
    `Hãy áp dụng chính xác yêu cầu chỉnh sửa trên vào mã nguồn ở Bước 6 Antigravity Auto-Code, chạy kiểm tra lại và chuyển qua Bước 7 QA -> Bước 8 Tổng Duyệt.`,
  );

  return redactEmbeddedSecrets(lines.join('\n'));
}
