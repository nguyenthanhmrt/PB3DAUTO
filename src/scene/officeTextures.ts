import * as THREE from 'three';
import { AgentId } from '../types/agent';

/**
 * Tạo texture màn hình máy tính sắc nét theo vai trò của từng Agent.
 * Caller chịu trách nhiệm gọi .dispose() khi unmount.
 */
export function createMonitorScreenTexture(
  agentId: AgentId,
  accentColor: string,
): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([8, 16, 30, 255]), 1, 1);
    fallback.needsUpdate = true;
    return fallback as unknown as THREE.CanvasTexture;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Nền IDE / Dashboard tối hiện đại
    ctx.fillStyle = '#08101E';
    ctx.fillRect(0, 0, 512, 256);

    // Thanh tiêu đề cửa sổ
    ctx.fillStyle = '#111C31';
    ctx.fillRect(0, 0, 512, 28);
    ctx.fillStyle = '#FF5F56';
    ctx.beginPath();
    ctx.arc(16, 14, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFBD2E';
    ctx.beginPath();
    ctx.arc(32, 14, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#27C93F';
    ctx.beginPath();
    ctx.arc(48, 14, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accentColor;
    ctx.font = 'bold 13px monospace';
    ctx.fillText(getHeaderTitle(agentId), 68, 18);

    // Viền sáng tinh tế
    ctx.strokeStyle = accentColor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 508, 252);
    ctx.globalAlpha = 1;

    switch (agentId) {
      case 'IdeaAgent':
        drawIdeaScreen(ctx, accentColor);
        break;
      case 'EditorAgent':
        drawEditorScreen(ctx, accentColor);
        break;
      case 'CoderAgent':
        drawCoderScreen(ctx, accentColor);
        break;
      case 'UiAgent':
        drawUiScreen(ctx, accentColor);
        break;
      case 'IntegratorAgent':
        drawIntegratorScreen(ctx, accentColor);
        break;
      case 'QaAgent':
        drawQaScreen(ctx, accentColor);
        break;
      case 'ReviewAgent':
        drawReviewScreen(ctx, accentColor);
        break;
      case 'GitHubAgent':
        drawGitHubScreen(ctx, accentColor);
        break;
      case 'AntigravityAgent':
        drawAntigravityScreen(ctx, accentColor);
        break;
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function getHeaderTitle(agentId: AgentId): string {
  switch (agentId) {
    case 'IdeaAgent':
      return 'ARCHITECTURE · ANDROID + WINDOWS';
    case 'EditorAgent':
      return 'SRS SPEC · ACCEPTANCE CRITERIA';
    case 'CoderAgent':
      return 'CORE IDE · CLEAN ARCHITECTURE';
    case 'UiAgent':
      return 'UI STUDIO · MATERIAL 3 & FLUENT';
    case 'IntegratorAgent':
      return 'MERGE PIPELINE · DATA FLOW';
    case 'QaAgent':
      return 'QA DIAGNOSTICS · TEST MATRIX';
    case 'ReviewAgent':
      return 'EXECUTIVE REVIEW · APPROVAL GATE';
    case 'GitHubAgent':
      return 'GITHUB RELEASE · GIT WORKFLOW';
    case 'AntigravityAgent':
      return 'ANTIGRAVITY IDE · AUTO CODE HANDOFF';
  }
}

function drawIdeaScreen(ctx: CanvasRenderingContext2D, accent: string): void {
  const boxes = [
    { x: 24, y: 48, w: 130, h: 64, label: 'ANDROID MVP' },
    { x: 190, y: 48, w: 130, h: 64, label: 'CORE SYNC' },
    { x: 356, y: 48, w: 130, h: 64, label: 'WINDOWS UI' },
  ];
  ctx.font = 'bold 12px monospace';
  for (const b of boxes) {
    ctx.fillStyle = '#0F223B';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = accent;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(b.label, b.x + 14, b.y + 36);
  }
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(154, 80);
  ctx.lineTo(190, 80);
  ctx.moveTo(320, 80);
  ctx.lineTo(356, 80);
  ctx.stroke();

  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = i === 0 ? accent : '#1E293B';
    ctx.fillRect(24, 134 + i * 24, 462 - i * 45, 14);
  }
}

function drawEditorScreen(ctx: CanvasRenderingContext2D, accent: string): void {
  const rows = [
    { label: 'AC-01 Offline Queue', ok: true },
    { label: 'AC-02 Android Scoped Storage', ok: true },
    { label: 'AC-03 Windows LocalAppData', ok: true },
    { label: 'AC-04 Secret Redaction', ok: true },
  ];
  ctx.font = '13px monospace';
  rows.forEach((row, idx) => {
    const y = 48 + idx * 46;
    ctx.fillStyle = '#121E33';
    ctx.fillRect(24, y, 464, 34);
    ctx.fillStyle = accent;
    ctx.fillRect(24, y, 6, 34);
    ctx.fillStyle = '#10B981';
    ctx.fillText('[OK]', 40, y + 22);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(row.label, 86, y + 22);
  });
}

function drawCoderScreen(ctx: CanvasRenderingContext2D, accent: string): void {
  // File tree sidebar
  ctx.fillStyle = '#0B1528';
  ctx.fillRect(14, 38, 112, 204);
  const treeWidths = [74, 88, 66, 92, 80, 70];
  treeWidths.forEach((w, idx) => {
    ctx.fillStyle = idx === 2 ? accent : '#334155';
    ctx.fillRect(24, 52 + idx * 24, w, 10);
  });

  // Code lines
  const lines = [
    { w: 190, color: '#60A5FA' },
    { w: 260, color: '#C084FC' },
    { w: 220, color: '#34D399' },
    { w: 290, color: '#E2E8F0' },
    { w: 170, color: '#FBBF24' },
    { w: 245, color: '#38BDF8' },
  ];
  lines.forEach((line, idx) => {
    ctx.fillStyle = line.color;
    ctx.fillRect(142 + (idx % 2) * 18, 48 + idx * 22, line.w, 10);
  });

  // Terminal bottom bar
  ctx.fillStyle = '#060B16';
  ctx.fillRect(140, 190, 354, 52);
  ctx.fillStyle = '#10B981';
  ctx.font = '12px monospace';
  ctx.fillText('> tsc --noEmit && vitest: 0 errors', 152, 220);
}

function drawUiScreen(ctx: CanvasRenderingContext2D, accent: string): void {
  // Mobile Android mockup
  ctx.fillStyle = '#16112B';
  ctx.fillRect(28, 46, 96, 186);
  ctx.strokeStyle = accent;
  ctx.strokeRect(28, 46, 96, 186);
  ctx.fillStyle = accent;
  ctx.fillRect(40, 62, 72, 26);
  ctx.fillStyle = '#334155';
  ctx.fillRect(40, 100, 72, 48);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(40, 162, 72, 24);

  // Windows Desktop mockup
  ctx.fillStyle = '#0F1B2E';
  ctx.fillRect(148, 46, 336, 186);
  ctx.strokeStyle = '#38BDF8';
  ctx.strokeRect(148, 46, 336, 186);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(156, 56, 78, 166);
  ctx.fillStyle = accent;
  ctx.fillRect(246, 56, 226, 44);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(246, 112, 108, 110);
  ctx.fillRect(364, 112, 108, 110);
}

function drawIntegratorScreen(ctx: CanvasRenderingContext2D, accent: string): void {
  ctx.strokeStyle = '#2979FF';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(40, 74);
  ctx.bezierCurveTo(160, 74, 210, 134, 300, 134);
  ctx.stroke();

  ctx.strokeStyle = '#E040FB';
  ctx.beginPath();
  ctx.moveTo(40, 194);
  ctx.bezierCurveTo(160, 194, 210, 134, 300, 134);
  ctx.stroke();

  ctx.strokeStyle = accent;
  ctx.beginPath();
  ctx.moveTo(300, 134);
  ctx.lineTo(470, 134);
  ctx.stroke();

  const nodes = [
    { x: 40, y: 74, c: '#2979FF' },
    { x: 40, y: 194, c: '#E040FB' },
    { x: 300, y: 134, c: accent },
    { x: 465, y: 134, c: '#10B981' },
  ];
  for (const n of nodes) {
    ctx.fillStyle = n.c;
    ctx.beginPath();
    ctx.arc(n.x, n.y, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('MERGE SYNC: 100% ALIGNED', 250, 214);
}

function drawQaScreen(ctx: CanvasRenderingContext2D, accent: string): void {
  ctx.fillStyle = '#10B981';
  ctx.font = 'bold 28px monospace';
  ctx.fillText('QA SCORE: 95/100', 28, 84);

  const metrics = [
    { label: 'Unit Tests', pct: 0.98, color: '#10B981' },
    { label: 'Android Edge', pct: 0.94, color: '#38BDF8' },
    { label: 'Windows DPI', pct: 0.96, color: accent },
  ];
  metrics.forEach((m, idx) => {
    const y = 114 + idx * 42;
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '13px monospace';
    ctx.fillText(m.label, 28, y + 14);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(160, y, 320, 18);
    ctx.fillStyle = m.color;
    ctx.fillRect(160, y, 320 * m.pct, 18);
  });
}

function drawGitHubScreen(ctx: CanvasRenderingContext2D, accent: string): void {
  ctx.fillStyle = '#0F1B2E';
  ctx.fillRect(24, 48, 464, 184);
  ctx.strokeStyle = accent;
  ctx.strokeRect(24, 48, 464, 184);

  ctx.font = 'bold 14px monospace';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('$ git checkout -b feat/pb3d-v4', 42, 84);
  ctx.fillStyle = '#10B981';
  ctx.fillText('$ git commit -m "feat: 7-agent delivery"', 42, 118);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText('$ git push -u origin feat/pb3d-v4', 42, 152);
  ctx.fillStyle = '#FBBF24';
  ctx.fillText('RELEASE READY · PR #402 MERGED', 42, 198);
}

function drawAntigravityScreen(ctx: CanvasRenderingContext2D, accent: string): void {
  ctx.fillStyle = '#130F2E';
  ctx.fillRect(24, 48, 464, 184);
  ctx.strokeStyle = accent;
  ctx.strokeRect(24, 48, 464, 184);

  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = '#C4B5FD';
  ctx.fillText('ANTIGRAVITY HANDOFF READY', 42, 82);

  ctx.font = '13px monospace';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('+ ANTIGRAVITY_HANDOFF.md', 42, 114);
  ctx.fillStyle = '#34D399';
  ctx.fillText('+ PROMPT_CHO_ANTIGRAVITY.txt', 42, 140);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText('+ src/core/bootstrap.ts', 42, 166);

  ctx.fillStyle = accent;
  ctx.font = 'bold 14px monospace';
  ctx.fillText('> READY TO CODE IN ANTIGRAVITY IDE', 42, 206);
}

function drawReviewScreen(ctx: CanvasRenderingContext2D, accent: string): void {
  ctx.fillStyle = '#14110A';
  ctx.fillRect(24, 48, 464, 184);
  ctx.strokeStyle = accent;
  ctx.strokeRect(24, 48, 464, 184);

  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = '#FBBF24';
  ctx.fillText('APPROVAL GATE · STEP 8 REVIEW', 42, 80);

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(42, 96, 428, 44);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '12px monospace';
  ctx.fillText('PROMPT: Tuy chinh tinh nang / sua loi -> B6', 54, 122);

  ctx.fillStyle = '#064E3B';
  ctx.fillRect(42, 156, 205, 52);
  ctx.strokeStyle = '#10B981';
  ctx.strokeRect(42, 156, 205, 52);
  ctx.fillStyle = '#6EE7B7';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('[APPROVE -> GITHUB]', 58, 187);

  ctx.fillStyle = '#451A03';
  ctx.fillRect(262, 156, 208, 52);
  ctx.strokeStyle = accent;
  ctx.strokeRect(262, 156, 208, 52);
  ctx.fillStyle = '#FDE68A';
  ctx.fillText('[REVISE -> ANTIGRAV]', 278, 187);
}
