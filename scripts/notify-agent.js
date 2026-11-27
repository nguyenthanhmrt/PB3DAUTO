#!/usr/bin/env node
/**
 * Local CLI Hook helper (Node ESM)
 * Ví dụ: node scripts/notify-agent.js --agent coder --status working --task "Đang tối ưu API..."
 */

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

const agentId = getArg('agent', getArg('agentId', 'coder'));
const status = getArg('status', 'working');
const task = getArg('task', 'Đang chạy tác vụ Local CLI...');
const url = getArg('url', 'http://127.0.0.1:5050/hook/agent-event');

try {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ agentId, status, task }),
  });
  const data = await resp.json();
  if (!resp.ok || !data.ok) {
    console.error('[PB3D LIVE HOOK] Lỗi:', data.error || `HTTP ${resp.status}`);
    process.exit(1);
  }
  console.log(
    `[PB3D LIVE HOOK] OK -> ${data.agent.name} (${data.agent.alias}) [${data.agent.status}]: ${data.agent.task}`,
  );
} catch (err) {
  console.error(
    `[PB3D LIVE HOOK] Không kết nối được Bridge tại ${url}:`,
    err instanceof Error ? err.message : String(err),
  );
  process.exit(1);
}
