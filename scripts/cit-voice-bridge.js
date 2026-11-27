import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFile } from 'node:child_process';
import { packageProjectRelease } from './release-packager.js';
import {
  detectTestEnvironment,
  manageAndroidEmulator,
  manageApkStart,
  runProjectRuntimeTests,
} from './app-test-runner.js';
import { scanInstalledSkills } from './skill-registry.js';
import {
  createAgyQuotaTracker,
  parseAgyModelsOutput,
  classifyAgyQuotaError,
} from './agy-quota-manager.js';
import { createLiveAgentHub } from './live-agent-hub.js';

const PORT = Number(process.env.CIT_VOICE_BRIDGE_PORT || process.env.PORT || 5050);
const HOST = process.env.CIT_VOICE_BRIDGE_HOST || '127.0.0.1';
const CIT_VOICE_DIR = process.env.CIT_VOICE_DIR || 'E:\\New\\SOFT\\cit voice';
const DEFAULT_UPSTREAM_ORIGIN = 'http://127.0.0.1:8001';
const EXPLICIT_UPSTREAM_URL = (process.env.CIT_VOICE_UPSTREAM_URL || '').trim();
const EXPLICIT_ENTRY = (process.env.CIT_VOICE_ENTRY || '').trim();
const AUTO_START = process.env.CIT_VOICE_AUTO_START === '1';

const DEFAULT_EXPORT_DIR = path.resolve(process.cwd(), 'exports');
const DEFAULT_TEST_REPORTS_DIR = path.resolve(process.cwd(), 'test-reports');
const EXPLICIT_AGY_PATH = (process.env.AGY_CLI_PATH || '').trim();
const NON_TTS_MANAGEMENT_SCRIPTS = new Set([
  'stop.bat',
  'update.bat',
  'run_desktop_app.bat',
  'run_stream.bat',
  'run_gpu.bat',
]);

let managedBackendProc = null;
const antigravityJobs = new Map();
const runtimeTestJobs = new Map();
const agyQuotaTracker = createAgyQuotaTracker();
const liveAgentHub = createLiveAgentHub();
let agyModelsLastFetchedAt = 0;

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Content-Type, X-CIT-Voice-Engine, X-CIT-Voice-Fallback, X-Duration-Seconds, X-Sample-Rate',
  );
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 5 * 1024 * 1024) {
        reject(new Error('Payload quá lớn (>5MB)'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('JSON không hợp lệ'));
      }
    });
    req.on('error', reject);
  });
}

function fileExists(targetPath) {
  try {
    return fs.existsSync(targetPath);
  } catch {
    return false;
  }
}

function detectCitVoiceEnvironment() {
  const dirExists = fileExists(CIT_VOICE_DIR);
  if (!dirExists) {
    return {
      dirExists: false,
      detectedMode: 'missing-dir',
      detectedEntries: [],
      pythonPath: null,
      webStreamModule: false,
      cliEntry: null,
    };
  }

  const venvPython = path.join(CIT_VOICE_DIR, '.venv', 'Scripts', 'python.exe');
  const gpuPython = path.join(CIT_VOICE_DIR, 'gpu_venv', 'Scripts', 'python.exe');
  const pythonPath = fileExists(venvPython)
    ? venvPython
    : fileExists(gpuPython)
      ? gpuPython
      : null;

  const webStreamPy = path.join(CIT_VOICE_DIR, 'apps', 'web_stream.py');
  const hasWebStream = fileExists(webStreamPy);

  const detectedEntries = [];
  if (hasWebStream) detectedEntries.push('apps/web_stream.py');
  if (pythonPath) detectedEntries.push(path.relative(CIT_VOICE_DIR, pythonPath));

  let cliEntry = null;
  if (EXPLICIT_ENTRY) {
    const resolved = path.isAbsolute(EXPLICIT_ENTRY)
      ? EXPLICIT_ENTRY
      : path.join(CIT_VOICE_DIR, EXPLICIT_ENTRY);
    if (fileExists(resolved)) {
      cliEntry = resolved;
      detectedEntries.push(path.relative(CIT_VOICE_DIR, resolved));
    }
  }

  try {
    const topFiles = fs.readdirSync(CIT_VOICE_DIR);
    for (const name of topFiles) {
      const lower = name.toLowerCase();
      if (/\.(exe|py|bat|cmd|ps1)$/i.test(lower)) {
        detectedEntries.push(name);
        if (!cliEntry && !NON_TTS_MANAGEMENT_SCRIPTS.has(lower)) {
          if (/tts|voice|speak|synth|cit/i.test(lower)) {
            cliEntry = path.join(CIT_VOICE_DIR, name);
          }
        }
      }
    }
  } catch {
    // ignore readdir failure
  }

  let detectedMode = 'unknown';
  if (EXPLICIT_UPSTREAM_URL) {
    detectedMode = 'explicit-upstream-url';
  } else if (hasWebStream && pythonPath) {
    detectedMode = 'vieneu-fastapi';
  } else if (cliEntry) {
    detectedMode = 'cli-entrypoint';
  } else if (hasWebStream) {
    detectedMode = 'vieneu-fastapi-no-venv';
  }

  return {
    dirExists: true,
    detectedMode,
    detectedEntries: Array.from(new Set(detectedEntries)),
    pythonPath,
    webStreamModule: hasWebStream,
    cliEntry,
  };
}

function resolveUpstreamBaseUrl() {
  if (EXPLICIT_UPSTREAM_URL) {
    try {
      const u = new URL(EXPLICIT_UPSTREAM_URL);
      return `${u.protocol}//${u.host}`;
    } catch {
      return DEFAULT_UPSTREAM_ORIGIN;
    }
  }
  return DEFAULT_UPSTREAM_ORIGIN;
}

function resolveUpstreamTtsEndpoint() {
  if (EXPLICIT_UPSTREAM_URL) {
    if (EXPLICIT_UPSTREAM_URL.includes('/api/') || EXPLICIT_UPSTREAM_URL.endsWith('/stream')) {
      return EXPLICIT_UPSTREAM_URL;
    }
    return `${EXPLICIT_UPSTREAM_URL.replace(/\/+$/, '')}/api/tts/generate`;
  }
  return `${DEFAULT_UPSTREAM_ORIGIN}/api/tts/generate`;
}

async function probeUpstreamHealth() {
  const baseUrl = resolveUpstreamBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);
  try {
    const resp = await fetch(`${baseUrl}/health`, { signal: controller.signal });
    if (!resp.ok) {
      return {
        reachable: false,
        status: `http-${resp.status}`,
        engine: '',
        baseUrl,
      };
    }
    const data = await resp.json();
    return {
      reachable: true,
      status: String(data?.status || 'ok'),
      engine: String(data?.engine || 'VieNeu-TTS / CIT Voice'),
      sampleRate: Number(data?.sample_rate || 24000),
      baseUrl,
    };
  } catch {
    return {
      reachable: false,
      status: 'offline',
      engine: '',
      baseUrl,
    };
  } finally {
    clearTimeout(timer);
  }
}

function readLocalPresetVoicesFromCitVoice() {
  const voices = [];
  const seen = new Set();

  const tryAddFile = (filePath, isCloned) => {
    if (!fileExists(filePath)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const presets = raw?.presets;
      if (!presets || typeof presets !== 'object') return;
      for (const [name, info] of Object.entries(presets)) {
        if (seen.has(name)) continue;
        seen.add(name);
        const item = info && typeof info === 'object' ? info : {};
        voices.push({
          id: name,
          name,
          gender: item.gender || 'neutral',
          region: item.region || null,
          description: item.description || (isCloned ? 'Giọng nhân bản CIT Voice' : 'Giọng preset VieNeu-TTS'),
          featured: item.featured != null,
          isCloned: Boolean(isCloned || item.is_custom),
        });
      }
    } catch {
      // ignore malformed preset json
    }
  };

  tryAddFile(path.join(CIT_VOICE_DIR, 'models', 'custom_voices_v3_turbo.json'), true);
  tryAddFile(path.join(CIT_VOICE_DIR, 'src', 'vieneu', 'assets', 'voices_v3_turbo.json'), false);

  return voices;
}

function startManagedCitVoiceBackend() {
  const env = detectCitVoiceEnvironment();
  if (!env.dirExists) {
    return { ok: false, error: `Không tìm thấy thư mục CIT Voice: ${CIT_VOICE_DIR}` };
  }
  if (!env.webStreamModule) {
    return { ok: false, error: `Không tìm thấy apps/web_stream.py trong ${CIT_VOICE_DIR}` };
  }
  const pythonCmd = env.pythonPath || 'python';

  if (managedBackendProc && !managedBackendProc.killed && managedBackendProc.exitCode === null) {
    return {
      ok: true,
      status: 'already-starting',
      pid: managedBackendProc.pid,
    };
  }

  managedBackendProc = spawn(pythonCmd, ['-m', 'apps.web_stream'], {
    cwd: CIT_VOICE_DIR,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  managedBackendProc.stdout?.on('data', (chunk) => {
    const line = chunk.toString('utf8').trim();
    if (line) console.log(`[cit-voice] ${line}`);
  });
  managedBackendProc.stderr?.on('data', (chunk) => {
    const line = chunk.toString('utf8').trim();
    if (line) console.error(`[cit-voice:err] ${line}`);
  });
  managedBackendProc.on('exit', (code) => {
    console.log(`[cit-voice] Backend exited with code ${code}`);
    managedBackendProc = null;
  });

  return {
    ok: true,
    status: 'starting',
    pid: managedBackendProc.pid,
    command: `"${pythonCmd}" -m apps.web_stream`,
  };
}

function synthesizeViaCliEntry(entryPath, text, voiceId, speed) {
  return new Promise((resolve, reject) => {
    const tempOut = path.join(
      os.tmpdir(),
      `cit-voice-${Date.now()}-${Math.random().toString(16).slice(2)}.wav`,
    );
    const ext = path.extname(entryPath).toLowerCase();
    const env = detectCitVoiceEnvironment();

    let cmd = entryPath;
    let args = ['--text', text, '--out', tempOut];
    if (voiceId) args.push('--voice', voiceId);
    if (speed) args.push('--speed', String(speed));

    if (ext === '.py') {
      cmd = env.pythonPath || 'python';
      args = [entryPath, ...args];
    } else if (ext === '.ps1') {
      cmd = 'powershell.exe';
      args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', entryPath, ...args];
    } else if (ext === '.bat' || ext === '.cmd') {
      cmd = 'cmd.exe';
      args = ['/c', entryPath, ...args];
    }

    execFile(
      cmd,
      args,
      { cwd: CIT_VOICE_DIR, timeout: 30000, windowsHide: true },
      (err, _stdout, stderr) => {
        if (err) {
          fs.rm(tempOut, { force: true }, () => {});
          reject(new Error(stderr || err.message));
          return;
        }
        fs.readFile(tempOut, (readErr, buf) => {
          fs.rm(tempOut, { force: true }, () => {});
          if (readErr || !buf || buf.length === 0) {
            reject(new Error('CLI không xuất ra dữ liệu âm thanh WAV hợp lệ.'));
            return;
          }
          resolve({ buffer: buf, contentType: 'audio/wav' });
        });
      },
    );
  });
}

async function handleTtsPost(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
    return;
  }

  const text = String(body?.text || '').trim();
  if (!text) {
    sendJson(res, 400, { ok: false, error: 'Trường text không được để trống.' });
    return;
  }

  const requestedVoiceId = body?.voiceId || body?.voice_id || null;
  const speed = Math.min(1.6, Math.max(0.6, Number(body?.speed) || 1.0));
  const format = body?.format === 'mp3' ? 'mp3' : 'wav';

  const env = detectCitVoiceEnvironment();
  const health = await probeUpstreamHealth();

  if (EXPLICIT_UPSTREAM_URL || (health.reachable && health.status === 'ok')) {
    const endpoint = resolveUpstreamTtsEndpoint();
    const callUpstream = async (voiceId) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        return await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voice_id: voiceId,
            speed,
            format,
            use_pronunciation_dict: false,
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      let usedDefaultFallback = false;
      let upstreamRes = await callUpstream(requestedVoiceId);

      if (upstreamRes.status === 400 && requestedVoiceId) {
        usedDefaultFallback = true;
        upstreamRes = await callUpstream(null);
      }

      if (!upstreamRes.ok) {
        const errText = await upstreamRes.text().catch(() => '');
        sendJson(res, upstreamRes.status, {
          ok: false,
          code: 'CIT_VOICE_UPSTREAM_ERROR',
          error: errText || `CIT Voice backend trả về HTTP ${upstreamRes.status}`,
        });
        return;
      }

      const audioBuf = Buffer.from(await upstreamRes.arrayBuffer());
      const contentType = upstreamRes.headers.get('content-type') || 'audio/wav';
      setCorsHeaders(res);
      const headers = {
        'Content-Type': contentType,
        'Content-Length': String(audioBuf.length),
        'X-CIT-Voice-Engine': health.engine || 'VieNeu-TTS / CIT Voice',
      };
      if (usedDefaultFallback) {
        headers['X-CIT-Voice-Fallback'] = 'default';
      }
      const dur = upstreamRes.headers.get('x-duration-seconds');
      if (dur) headers['X-Duration-Seconds'] = dur;
      const sr = upstreamRes.headers.get('x-sample-rate');
      if (sr) headers['X-Sample-Rate'] = sr;

      res.writeHead(200, headers);
      res.end(audioBuf);
      return;
    } catch (err) {
      sendJson(res, 502, {
        ok: false,
        code: 'CIT_VOICE_UPSTREAM_FETCH_FAILED',
        error: err instanceof Error ? err.message : 'Không kết nối được CIT Voice backend',
      });
      return;
    }
  }

  if (health.reachable && health.status === 'loading') {
    sendJson(res, 503, {
      ok: false,
      code: 'CIT_VOICE_LOADING',
      error: 'Mô hình CIT Voice đang khởi tạo, vui lòng thử lại sau vài giây.',
      citVoiceDir: CIT_VOICE_DIR,
    });
    return;
  }

  if (env.cliEntry) {
    try {
      const cliAudio = await synthesizeViaCliEntry(env.cliEntry, text, requestedVoiceId, speed);
      setCorsHeaders(res);
      res.writeHead(200, {
        'Content-Type': cliAudio.contentType,
        'Content-Length': String(cliAudio.buffer.length),
        'X-CIT-Voice-Engine': `CLI (${path.basename(env.cliEntry)})`,
      });
      res.end(cliAudio.buffer);
      return;
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        code: 'CIT_VOICE_CLI_FAILED',
        error: err instanceof Error ? err.message : 'Lỗi chạy CLI CIT Voice',
      });
      return;
    }
  }

  sendJson(res, 503, {
    ok: false,
    code: 'CIT_VOICE_UNAVAILABLE',
    error: 'Chưa kết nối được dịch vụ TTS tại E:\\New\\SOFT\\cit voice (port 8001 đang offline).',
    hint: 'Chạy "E:\\New\\SOFT\\cit voice\\run_stream.bat" hoặc bấm "Khởi động Backend CIT Voice" trong phần Cài đặt.',
    citVoiceDir: CIT_VOICE_DIR,
    detectedMode: env.detectedMode,
    detectedEntries: env.detectedEntries,
  });
}

function sanitizeExportSlug(raw) {
  const cleaned = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || `pb3d-project-${Date.now()}`;
}

function resolveSafeChildPath(baseDir, relPath) {
  const normalized = String(relPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!normalized || /^[a-zA-Z]:/.test(normalized)) {
    return null;
  }
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0 || parts.some((p) => p === '.' || p === '..')) {
    return null;
  }

  const baseResolved = path.resolve(baseDir);
  const targetResolved = path.resolve(baseResolved, ...parts);
  const baseCheck =
    process.platform === 'win32' ? baseResolved.toLowerCase() : baseResolved;
  const targetCheck =
    process.platform === 'win32' ? targetResolved.toLowerCase() : targetResolved;
  const prefix = baseCheck.endsWith(path.sep) ? baseCheck : `${baseCheck}${path.sep}`;

  if (!targetCheck.startsWith(prefix)) {
    return null;
  }
  return {
    relPosix: parts.join('/'),
    absPath: targetResolved,
  };
}

async function handleAntigravityExport(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, {
      ok: false,
      error: err instanceof Error ? err.message : 'Bad request',
    });
    return;
  }

  const handoffMarkdown = String(body?.handoffMarkdown || '').trim();
  const promptText = String(body?.promptText || handoffMarkdown).trim();
  if (!handoffMarkdown) {
    sendJson(res, 400, {
      ok: false,
      error: 'Thiếu nội dung handoffMarkdown để xuất cho Antigravity.',
    });
    return;
  }

  const requestedBase = String(body?.exportBaseDir || '').trim();
  const exportRoot = requestedBase ? path.resolve(requestedBase) : DEFAULT_EXPORT_DIR;
  const projectSlug = sanitizeExportSlug(
    body?.projectSlug || body?.title || body?.taskId,
  );
  const projectDir = path.join(exportRoot, projectSlug);

  try {
    fs.mkdirSync(projectDir, { recursive: true });

    const filesWritten = [];
    const handoffFile = path.join(projectDir, 'ANTIGRAVITY_HANDOFF.md');
    fs.writeFileSync(handoffFile, `${handoffMarkdown}\n`, 'utf8');
    filesWritten.push('ANTIGRAVITY_HANDOFF.md');

    const promptFile = path.join(projectDir, 'PROMPT_CHO_ANTIGRAVITY.txt');
    fs.writeFileSync(promptFile, `${promptText}\n`, 'utf8');
    filesWritten.push('PROMPT_CHO_ANTIGRAVITY.txt');

    const fixRequestFile = path.join(projectDir, 'ANTIGRAVITY_FIX_REQUEST.md');
    const fixRequestMarkdown = String(body?.fixRequestMarkdown || '').trim();
    if (fixRequestMarkdown) {
      fs.writeFileSync(fixRequestFile, `${fixRequestMarkdown}\n`, 'utf8');
      filesWritten.push('ANTIGRAVITY_FIX_REQUEST.md');
    } else if (fileExists(fixRequestFile)) {
      try {
        fs.unlinkSync(fixRequestFile);
      } catch {
        // ignore cleanup error
      }
    }

    const incomingFiles = Array.isArray(body?.files) ? body.files : [];
    const preserveExistingCode = body?.preserveExistingCode !== false;
    for (const item of incomingFiles) {
      const safe = resolveSafeChildPath(projectDir, item?.relativePath);
      if (!safe) continue;
      if (
        preserveExistingCode &&
        safe.relPosix !== 'antigravity.plan.json' &&
        fileExists(safe.absPath)
      ) {
        continue;
      }
      fs.mkdirSync(path.dirname(safe.absPath), { recursive: true });
      fs.writeFileSync(safe.absPath, String(item?.content ?? ''), 'utf8');
      filesWritten.push(safe.relPosix);
    }

    const exportedAt = Date.now();
    const manifest = {
      projectSlug,
      taskId: String(body?.taskId || ''),
      title: String(body?.title || projectSlug),
      targetPlatform: String(body?.targetPlatform || 'both'),
      exportedAt,
      projectDir,
      handoffFile,
      filesWritten,
    };
    const manifestFile = path.join(projectDir, 'handoff-manifest.json');
    fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    filesWritten.push('handoff-manifest.json');

    sendJson(res, 200, {
      ok: true,
      projectDir,
      handoffFile,
      filesWritten,
      exportedAt,
      message: `Đã xuất ${filesWritten.length} tệp dự án vào ${projectDir}`,
    });
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Lỗi ghi thư mục dự án Antigravity.',
    });
  }
}

async function handleAntigravityOpen(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, {
      ok: false,
      error: err instanceof Error ? err.message : 'Bad request',
    });
    return;
  }

  const rawDir = String(body?.projectDir || '').trim();
  const mode =
    body?.mode === 'antigravity' || body?.mode === 'both'
      ? body.mode
      : 'explorer';
  if (!rawDir) {
    sendJson(res, 400, { ok: false, error: 'Thiếu đường dẫn projectDir.' });
    return;
  }

  const targetDir = path.resolve(rawDir);
  if (!fileExists(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    sendJson(res, 400, {
      ok: false,
      error: `Không tìm thấy thư mục dự án: ${targetDir}`,
    });
    return;
  }

  try {
    if (process.platform === 'win32') {
      let launchedIde = false;
      let launchedExplorer = false;

      if (mode === 'antigravity' || mode === 'both') {
        const idePath = detectAntigravityIde();
        if (idePath) {
          const isCmd = idePath.toLowerCase().endsWith('.cmd');
          const proc = spawn(
            isCmd ? 'cmd.exe' : idePath,
            isCmd ? ['/c', idePath, targetDir] : [targetDir],
            { detached: true, stdio: 'ignore', windowsHide: true },
          );
          proc.unref();
          launchedIde = true;
        }
      }

      if (mode === 'explorer' || mode === 'both' || !launchedIde) {
        const exp = spawn('explorer.exe', [targetDir], {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        });
        exp.unref();
        launchedExplorer = true;
      }

      const launched =
        launchedIde && launchedExplorer
          ? 'both'
          : launchedIde
            ? 'antigravity'
            : 'explorer';
      const message =
        launched === 'both'
          ? `Đã mở thư mục ${targetDir} bằng Antigravity IDE và Explorer.`
          : launched === 'antigravity'
            ? `Đã mở thư mục ${targetDir} trong Antigravity IDE.`
            : mode === 'antigravity' || mode === 'both'
              ? `Đã mở thư mục ${targetDir} bằng Explorer (chọn File -> Open Folder trong Antigravity IDE).`
              : `Đã mở thư mục dự án: ${targetDir}`;

      sendJson(res, 200, {
        ok: true,
        launched,
        message,
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      launched: 'none',
      message: `Thư mục dự án sẵn sàng tại: ${targetDir}`,
    });
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Không thể mở thư mục dự án.',
    });
  }
}

function isRegularFile(targetPath) {
  try {
    return Boolean(targetPath) && fs.existsSync(targetPath) && fs.statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function detectAgyCli(customPath = '') {
  const localApp = process.env.LOCALAPPDATA || '';
  const home = os.homedir();
  const candidates = [
    String(customPath || '').trim(),
    EXPLICIT_AGY_PATH,
    path.join(home, '.gemini', 'bin', 'agy.exe'),
    path.join(home, '.gemini', 'bin', 'agy'),
    path.join(localApp, 'Programs', 'Antigravity IDE', 'bin', 'agy.exe'),
    path.join(localApp, 'Programs', 'Antigravity', 'bin', 'agy.exe'),
  ];
  return candidates.find((c) => isRegularFile(c)) || null;
}

function detectAntigravityIde() {
  const localApp = process.env.LOCALAPPDATA || '';
  const candidates = [
    path.join(localApp, 'Programs', 'Antigravity IDE', 'Antigravity IDE.exe'),
    path.join(localApp, 'Programs', 'Antigravity IDE', 'bin', 'antigravity-ide.cmd'),
    path.join(localApp, 'Programs', 'antigravity', 'Antigravity.exe'),
    path.join(localApp, 'Programs', 'Antigravity', 'Antigravity.exe'),
    path.join(localApp, 'Programs', 'Antigravity', 'bin', 'antigravity.cmd'),
  ];
  return candidates.find((c) => isRegularFile(c)) || null;
}

const IGNORED_SCAN_DIRS = new Set(['.git', 'node_modules', 'dist', '.venv', 'build', '.gradle']);

function listWorkspaceFilesWithStats(rootDir, maxFiles = 400) {
  const results = new Map();
  function walk(currentDir, prefix) {
    if (results.size >= maxFiles) return;
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.size >= maxFiles) break;
      if (entry.isDirectory()) {
        if (IGNORED_SCAN_DIRS.has(entry.name)) continue;
        walk(path.join(currentDir, entry.name), prefix ? `${prefix}/${entry.name}` : entry.name);
      } else if (entry.isFile()) {
        const full = path.join(currentDir, entry.name);
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        try {
          const st = fs.statSync(full);
          results.set(rel, st.mtimeMs);
        } catch {
          results.set(rel, 0);
        }
      }
    }
  }
  walk(rootDir, '');
  return results;
}

function appendTail(existing, chunk, maxChars) {
  const combined = existing + chunk;
  if (combined.length <= maxChars) return combined;
  return combined.slice(combined.length - maxChars);
}

function killChildTree(proc) {
  if (!proc || proc.killed || proc.exitCode !== null || !proc.pid) return;
  if (process.platform === 'win32') {
    execFile('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true }, () => {
      try {
        proc.kill('SIGTERM');
      } catch {
        // ignore
      }
    });
    return;
  }
  try {
    proc.kill('SIGTERM');
  } catch {
    // ignore
  }
}

function execFileAsync(cmd, args, opts = {}) {
  const isWinBatch =
    process.platform === 'win32' && /\.(cmd|bat)$/i.test(String(cmd));
  const mergedEnv = {
    ...process.env,
    CI: 'true',
    ...(opts.env || {}),
  };

  return new Promise((resolve) => {
    try {
      execFile(
        cmd,
        args,
        {
          windowsHide: true,
          timeout: 30000,
          maxBuffer: 2 * 1024 * 1024,
          shell: isWinBatch,
          ...opts,
          env: mergedEnv,
        },
        (err, stdout, stderr) => {
          const code = err && typeof err.code === 'number' ? err.code : err ? 1 : 0;
          resolve({
            ok: !err,
            code,
            stdout: String(stdout || ''),
            stderr: String(stderr || ''),
            error: err ? err.message : '',
          });
        },
      );
    } catch (syncErr) {
      resolve({
        ok: false,
        code: 1,
        stdout: '',
        stderr: '',
        error: syncErr instanceof Error ? syncErr.message : String(syncErr),
      });
    }
  });
}

async function handleAgyTestCli(req, res) {
  let body = {};
  try {
    body = await readJsonBody(req);
  } catch {
    // empty body ok
  }
  const agyExe = detectAgyCli(body?.agyPath);
  if (!agyExe) {
    sendJson(res, 404, {
      ok: false,
      agyPath: '',
      message: 'Không tìm thấy agy.exe trên máy (~\\.gemini\\bin\\agy.exe hoặc AGY_CLI_PATH).',
    });
    return;
  }

  const startedAt = Date.now();
  const result = await execFileAsync(
    agyExe,
    ['--print', 'Tra loi dung 1 tu: OK', '--mode', 'plan', '--print-timeout', '25s'],
    { cwd: process.cwd(), timeout: 32000 },
  );
  const latencyMs = Math.max(1, Date.now() - startedAt);
  const outText = (result.stdout || result.stderr || '').trim();

  if (!result.ok || !outText) {
    sendJson(res, 200, {
      ok: false,
      latencyMs,
      agyPath: agyExe,
      output: outText.slice(0, 400),
      message: outText || result.error || `agy.exe thoát mã ${result.code}`,
    });
    return;
  }

  sendJson(res, 200, {
    ok: true,
    latencyMs,
    agyPath: agyExe,
    output: outText.slice(0, 400),
    message: `agy.exe sẵn sàng (${latencyMs}ms): ${outText.slice(0, 80)}`,
  });
}

function parseFallbacksParam(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || '').trim()).filter(Boolean);
  }
  return String(raw)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

async function refreshAgyModelsCatalog(agyPathHint, force = false) {
  const now = Date.now();
  if (!force && agyModelsLastFetchedAt > 0 && now - agyModelsLastFetchedAt < 60000) {
    return {
      ok: true,
      agyPath: detectAgyCli(agyPathHint) || '',
      cached: true,
    };
  }
  const agyExe = detectAgyCli(agyPathHint);
  if (!agyExe) {
    return {
      ok: false,
      agyPath: '',
      cached: false,
      error: 'Không tìm thấy agy.exe trên máy (~\\.gemini\\bin\\agy.exe hoặc AGY_CLI_PATH).',
    };
  }
  const res = await execFileAsync(agyExe, ['models'], {
    cwd: process.cwd(),
    timeout: 15000,
  });
  const combined = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
  const parsed = parseAgyModelsOutput(combined);
  if (parsed.length > 0) {
    agyQuotaTracker.setDiscoveredModels(parsed);
    agyModelsLastFetchedAt = Date.now();
  }
  return {
    ok: res.ok && parsed.length > 0,
    agyPath: agyExe,
    cached: false,
    count: parsed.length,
    error: res.ok ? '' : combined || res.error || 'Không đọc được danh sách model từ agy.exe.',
  };
}

async function handleAgyRunCode(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
    return;
  }

  const rawDir = String(body?.projectDir || '').trim();
  if (!rawDir) {
    sendJson(res, 400, { ok: false, error: 'Thiếu đường dẫn projectDir để ra lệnh cho Antigravity.' });
    return;
  }
  const targetDir = path.resolve(rawDir);
  if (!fileExists(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    sendJson(res, 400, { ok: false, error: `Thư mục dự án không tồn tại: ${targetDir}` });
    return;
  }

  const agyExe = detectAgyCli(body?.agyPath);
  if (!agyExe) {
    sendJson(res, 404, {
      ok: false,
      code: 'AGY_CLI_MISSING',
      error: 'Không tìm thấy agy.exe trên máy (~\\.gemini\\bin\\agy.exe).',
    });
    return;
  }

  const modeRaw = String(body?.mode || 'auto').trim();
  const safeMode =
    modeRaw === 'accept-edits' || modeRaw === 'plan' || modeRaw === 'auto'
      ? modeRaw
      : 'auto';
  const targetPlatform = String(body?.targetPlatform || 'both').trim();
  const safeTimeout = Math.min(900, Math.max(30, Number(body?.timeoutSec) || 600));
  const requestedModel = String(body?.model || '').trim();
  const autoSwitchModel = body?.autoSwitchModel !== false;
  const fallbackModels = parseFallbacksParam(body?.fallbackModels);
  const quotaCooldownSec = Math.max(60, Number(body?.quotaCooldownSec) || 900);
  const quotaWarnThreshold = Math.max(1, Number(body?.quotaWarnThreshold) || 1);

  if (agyModelsLastFetchedAt === 0) {
    await refreshAgyModelsCatalog(agyExe, false);
  }

  const candidateChain = agyQuotaTracker.buildCandidateChain(requestedModel, fallbackModels);
  const initialSwitches = [];
  let startModel = requestedModel;

  if (autoSwitchModel && candidateChain.length > 0) {
    const picked = agyQuotaTracker.pickNextAvailableModel(candidateChain);
    if (picked === null) {
      const overview = agyQuotaTracker.getOverview({
        configuredFallbacks: fallbackModels,
        warnThreshold: quotaWarnThreshold,
      });
      sendJson(res, 429, {
        ok: false,
        code: 'AGY_QUOTA_EXHAUSTED',
        error:
          overview.warningMessage ||
          'Tất cả model Antigravity trong danh sách đều đã hết hạn mức.',
        quotaOverview: overview,
      });
      return;
    }
    if (requestedModel && picked !== requestedModel) {
      const preReason = 'Model ưu tiên đang hết hạn mức — chuyển trước khi chạy';
      agyQuotaTracker.recordModelSwitch(requestedModel, picked, preReason);
      initialSwitches.push({
        fromModel: requestedModel,
        toModel: picked,
        reason: preReason,
        timestamp: Date.now(),
      });
    }
    startModel = picked;
  }

  const rawTitle = String(body?.title || path.basename(targetDir)).replace(/[\r\n]+/g, ' ').trim();
  const rawCustomDirective = String(body?.prompt || '').trim();
  let customDirective = rawCustomDirective.replace(/[\r\n]+/g, ' ').trim();
  if (customDirective.length > 1400) {
    try {
      fs.writeFileSync(
        path.join(targetDir, 'ANTIGRAVITY_FIX_REQUEST.md'),
        `${rawCustomDirective}\n`,
        'utf8',
      );
      customDirective = `Hay doc ky file ANTIGRAVITY_FIX_REQUEST.md va ANTIGRAVITY_HANDOFF.md trong thu muc du an "${rawTitle}" (nen tang: ${targetPlatform}). KHONG viet lai toan bo neu da co ma nguon; hay sua triet de moi loi duoc neu (TypeScript, entrypoint index.html -> src/main.tsx, giao dien, unit test va build dist/index.html voi Vite base './'), roi chay npm install && npx tsc --noEmit && npm test && npm run build cho toi khi tat ca PASS.`;
    } catch {
      customDirective = customDirective.slice(0, 1400);
    }
  }
  const directive =
    customDirective ||
    `Hay doc file ANTIGRAVITY_HANDOFF.md trong thu muc du an "${rawTitle}" (uu tien Yeu Cau Goc Tu Nguoi Dung o Muc 2, nen tang: ${targetPlatform}) va cac SKILL.md duoc liet ke trong muc Ky Nang Chuyen Mon. BAT BUOC tao theo thu tu Vertical Slice de khong bi thieu giao dien neu qua gio: (1) package.json co scripts typecheck/test/build + vite.config.ts base:'./'; (2) index.html, src/main.tsx va src/App.tsx chay thuc te day du tinh nang (khong stub/placeholder); (3) logic nghiep vu trong src/core/ va it nhat 1 file unit test chay duoc trong tests/*.test.ts. Sau do chay npm install, npx tsc --noEmit, npm test va npm run build de xuat dist/index.html, sua loi toi khi tat ca PASS, roi tom tat ngan gon bang tieng Viet.`;

  const beforeFiles = listWorkspaceFilesWithStats(targetDir);
  const startedAt = Date.now();
  const jobId = `agy-${startedAt}-${Math.random().toString(36).slice(2, 7)}`;

  const job = {
    id: jobId,
    status: 'running',
    projectDir: targetDir,
    agyPath: agyExe,
    startedAt,
    completedAt: null,
    exitCode: null,
    stdoutTail: '',
    stderrTail:
      initialSwitches.length > 0
        ? `[Bridge] ${initialSwitches[0].fromModel} đang tạm hết hạn mức → tự động chọn ${initialSwitches[0].toModel}.\n`
        : '',
    filesChanged: [],
    beforeFiles,
    lastLiveScanAt: startedAt,
    liveStage: startModel
      ? `Đang khởi động agy.exe (${startModel})...`
      : 'Đang khởi động agy.exe...',
    requestedModel: requestedModel || startModel || '',
    activeModel: startModel || '',
    attemptedModels: [],
    modelSwitches: initialSwitches,
    quotaError: false,
    quotaWarning: null,
    autoSwitchModel,
    fallbackModels,
    quotaCooldownSec,
    quotaWarnThreshold,
    proc: null,
    killWatchdog: null,
  };
  antigravityJobs.set(jobId, job);

  // Giữ lịch sử tối đa 25 job đã chạy.
  if (antigravityJobs.size > 25) {
    for (const [oldId, oldJob] of antigravityJobs.entries()) {
      if (oldJob.status !== 'running' && antigravityJobs.size > 25) {
        antigravityJobs.delete(oldId);
      }
    }
  }

  function finalizeFilesChanged() {
    const afterFiles = listWorkspaceFilesWithStats(targetDir);
    const changed = [];
    for (const [rel, mtime] of afterFiles.entries()) {
      const prevMtime = beforeFiles.get(rel);
      if (prevMtime === undefined || mtime > Math.max(prevMtime, startedAt - 200)) {
        changed.push(rel);
      }
    }
    job.filesChanged = changed.slice(0, 120);
  }

  function buildQuotaWarningSnapshot(forceExhausted = false) {
    const overview = agyQuotaTracker.getOverview({
      configuredFallbacks: fallbackModels,
      warnThreshold: quotaWarnThreshold,
    });
    if (forceExhausted || overview.warningLevel === 'exhausted') {
      return {
        level: 'exhausted',
        message:
          overview.warningMessage ||
          'Tất cả model Antigravity đều đã hết hạn mức. Vui lòng chờ hồi phục hoặc Reset hạn mức.',
        earliestResetAt: overview.earliestResetAt,
        exhaustedCount: overview.exhaustedCount,
        availableCount: overview.availableCount,
      };
    }
    if (overview.warningLevel === 'low') {
      return {
        level: 'low',
        message: overview.warningMessage,
        earliestResetAt: overview.earliestResetAt,
        exhaustedCount: overview.exhaustedCount,
        availableCount: overview.availableCount,
      };
    }
    return null;
  }

  function launchAttempt(currentModel, attemptIndex) {
    if (job.status === 'cancelled') return;

    const modelLabel = currentModel || 'default';
    job.activeModel = currentModel || '';
    if (!job.attemptedModels.includes(modelLabel)) {
      job.attemptedModels.push(modelLabel);
    }

    const args = [
      '--print',
      directive,
      '--mode',
      safeMode,
      ...(safeMode !== 'plan' ? ['--dangerously-skip-permissions'] : []),
      '--output-format',
      'text',
      '--print-timeout',
      `${safeTimeout}s`,
      '--add-dir',
      targetDir,
    ];
    if (currentModel) {
      args.push('--model', currentModel);
    }

    let proc;
    try {
      proc = spawn(agyExe, args, {
        cwd: targetDir,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      job.stderrTail = appendTail(
        job.stderrTail,
        `\n${err instanceof Error ? err.message : 'Không khởi chạy được tiến trình agy.exe.'}`,
        16384,
      );
      job.status = 'failed';
      job.completedAt = Date.now();
      job.proc = null;
      return;
    }

    job.proc = proc;
    let attemptStdout = '';
    let attemptStderr = '';

    const killWatchdog = setTimeout(() => {
      if (job.status === 'running' && job.proc === proc) {
        job.stderrTail = appendTail(
          job.stderrTail,
          `\n[Bridge] Đã vượt quá thời gian chờ ${safeTimeout + 15}s (${modelLabel}).`,
          16384,
        );
        killChildTree(proc);
      }
    }, (safeTimeout + 15) * 1000);
    job.killWatchdog = killWatchdog;

    proc.stdout?.on('data', (chunk) => {
      const txt = chunk.toString('utf8');
      attemptStdout = appendTail(attemptStdout, txt, 65536);
      job.stdoutTail = appendTail(job.stdoutTail, txt, 65536);
    });
    proc.stderr?.on('data', (chunk) => {
      const txt = chunk.toString('utf8');
      attemptStderr = appendTail(attemptStderr, txt, 16384);
      job.stderrTail = appendTail(job.stderrTail, txt, 16384);
    });

    proc.on('close', (code) => {
      clearTimeout(killWatchdog);
      if (job.killWatchdog === killWatchdog) {
        job.killWatchdog = null;
      }

      if (job.status === 'cancelled') {
        finalizeFilesChanged();
        job.exitCode = typeof code === 'number' ? code : null;
        job.completedAt = Date.now();
        job.proc = null;
        return;
      }

      if (code === 0) {
        if (currentModel) {
          agyQuotaTracker.markModelSuccess(currentModel);
        }
        finalizeFilesChanged();
        job.exitCode = 0;
        job.completedAt = Date.now();
        job.status = 'completed';
        job.quotaWarning = buildQuotaWarningSnapshot(false);
        job.proc = null;
        console.log(
          `[agy] Job ${jobId} finished (completed, model=${modelLabel}, filesChanged=${job.filesChanged.length})`,
        );
        return;
      }

      const attemptCombined = `${attemptStderr}\n${attemptStdout}`.trim();
      const qCheck = classifyAgyQuotaError(attemptCombined, code);

      if (qCheck.isQuotaError) {
        const appliedCooldown = Math.max(quotaCooldownSec, qCheck.suggestedCooldownSec);
        agyQuotaTracker.markModelQuotaHit(modelLabel, qCheck.reason, appliedCooldown);

        if (autoSwitchModel && attemptIndex < 4) {
          const excludeSet = new Set(job.attemptedModels);
          const nextModel = agyQuotaTracker.pickNextAvailableModel(candidateChain, excludeSet);
          if (nextModel) {
            agyQuotaTracker.recordModelSwitch(modelLabel, nextModel, qCheck.reason);
            job.modelSwitches.push({
              fromModel: modelLabel,
              toModel: nextModel,
              reason: qCheck.reason,
              timestamp: Date.now(),
            });
            job.activeModel = nextModel;
            job.liveStage = `Hết hạn mức ${modelLabel} → tự động chuyển sang ${nextModel}...`;
            job.stderrTail = appendTail(
              job.stderrTail,
              `\n[Bridge] Hết hạn mức ${modelLabel} → tự động chuyển sang ${nextModel} (${qCheck.reason}).\n`,
              16384,
            );
            console.warn(
              `[agy] Job ${jobId} quota hit on ${modelLabel}, failing over to ${nextModel}`,
            );
            launchAttempt(nextModel, attemptIndex + 1);
            return;
          }
        }

        finalizeFilesChanged();
        job.exitCode = typeof code === 'number' ? code : null;
        job.completedAt = Date.now();
        job.status = 'failed';
        job.quotaError = true;
        job.quotaWarning = buildQuotaWarningSnapshot(true);
        job.proc = null;
        console.warn(`[agy] Job ${jobId} stopped: quota exhausted on ${modelLabel}`);
        return;
      }

      finalizeFilesChanged();
      job.exitCode = typeof code === 'number' ? code : null;
      job.completedAt = Date.now();
      job.status = 'failed';
      if (code === 3 && job.filesChanged.length > 0) {
        job.stderrTail = appendTail(
          job.stderrTail,
          `\n[Bridge] agy.exe hết thời gian chờ (exit 3) nhưng đã tạo/cập nhật ${job.filesChanged.length} tệp — Bước 7 QA sẽ kiểm tra trực tiếp các tệp này.`,
          16384,
        );
      }
      job.proc = null;
      console.log(
        `[agy] Job ${jobId} finished (${job.status}, code=${code}, model=${modelLabel}, filesChanged=${job.filesChanged.length})`,
      );
    });

    proc.on('error', (err) => {
      clearTimeout(killWatchdog);
      if (job.killWatchdog === killWatchdog) {
        job.killWatchdog = null;
      }
      job.stderrTail = appendTail(job.stderrTail, `\n${err.message}`, 16384);
      if (job.status !== 'cancelled') {
        job.status = 'failed';
      }
      job.completedAt = Date.now();
      job.proc = null;
    });
  }

  console.log(
    `[agy] Started job ${jobId} (${safeMode}, model=${startModel || 'default'}) in ${targetDir}`,
  );
  launchAttempt(startModel, 0);

  sendJson(res, 202, {
    ok: true,
    jobId,
    status: 'running',
    agyPath: agyExe,
    projectDir: targetDir,
    requestedModel: job.requestedModel,
    activeModel: job.activeModel,
    modelSwitches: job.modelSwitches,
  });
}

function handleAgyJobStatus(_req, res, jobId) {
  const job = antigravityJobs.get(jobId);
  if (!job) {
    sendJson(res, 404, { ok: false, error: `Không tìm thấy job Antigravity: ${jobId}` });
    return;
  }

  const now = Date.now();
  if (job.status === 'running' && now - (job.lastLiveScanAt || 0) >= 2000) {
    job.lastLiveScanAt = now;
    try {
      const currentFiles = listWorkspaceFilesWithStats(job.projectDir);
      const changed = [];
      for (const [rel, mtime] of currentFiles.entries()) {
        const prevMtime = job.beforeFiles?.get(rel);
        if (prevMtime === undefined || mtime > Math.max(prevMtime, job.startedAt - 200)) {
          changed.push(rel);
        }
      }
      job.filesChanged = changed.slice(0, 120);

      const hasDist =
        fileExists(path.join(job.projectDir, 'dist', 'index.html')) ||
        fileExists(path.join(job.projectDir, 'dist', 'renderer', 'index.html')) ||
        fileExists(path.join(job.projectDir, 'build', 'index.html'));
      const hasNodeModules = fileExists(path.join(job.projectDir, 'node_modules'));
      const hasPkg = fileExists(path.join(job.projectDir, 'package.json'));
      const modelSuffix = job.activeModel ? ` [${job.activeModel}]` : '';

      if (hasDist) {
        job.liveStage = `Đã build dist/index.html${modelSuffix} (${changed.length} tệp cập nhật)...`;
      } else if (hasNodeModules) {
        job.liveStage = `Đã cài dependencies, đang code & test${modelSuffix} (${changed.length} tệp)...`;
      } else if (hasPkg) {
        job.liveStage = `Đang tạo mã nguồn & cài gói${modelSuffix} (${changed.length} tệp)...`;
      } else if (changed.length > 0) {
        job.liveStage = `Đang khởi tạo mã nguồn${modelSuffix} (${changed.length} tệp)...`;
      } else {
        job.liveStage = `Đang đọc đặc tả ANTIGRAVITY_HANDOFF.md${modelSuffix}...`;
      }
    } catch {
      // ignore transient filesystem scan errors
    }
  }

  const combinedOutput = (job.stdoutTail || job.stderrTail || '').trim();
  const elapsedMs = Math.max(0, (job.completedAt || now) - job.startedAt);
  const quotaOverview = agyQuotaTracker.getOverview({
    configuredFallbacks: job.fallbackModels || [],
    warnThreshold: job.quotaWarnThreshold || 1,
  });

  sendJson(res, 200, {
    ok: true,
    jobId: job.id,
    status: job.status,
    projectDir: job.projectDir,
    agyPath: job.agyPath,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    elapsedMs,
    liveStage: job.liveStage || '',
    exitCode: job.exitCode,
    output: combinedOutput,
    filesChanged: job.filesChanged,
    requestedModel: job.requestedModel || '',
    activeModel: job.activeModel || '',
    attemptedModels: job.attemptedModels || [],
    modelSwitches: job.modelSwitches || [],
    quotaError: Boolean(job.quotaError),
    quotaWarning: job.quotaWarning || null,
    quotaOverview,
  });
}

function handleAgyJobCancel(_req, res, jobId) {
  const job = antigravityJobs.get(jobId);
  if (!job) {
    sendJson(res, 404, { ok: false, error: `Không tìm thấy job Antigravity: ${jobId}` });
    return;
  }
  if (job.status === 'running') {
    job.status = 'cancelled';
    job.completedAt = Date.now();
    if (job.killWatchdog) {
      clearTimeout(job.killWatchdog);
      job.killWatchdog = null;
    }
    killChildTree(job.proc);
  }
  sendJson(res, 200, {
    ok: true,
    jobId: job.id,
    status: job.status,
    message: 'Đã dừng tiến trình Antigravity CLI.',
  });
}

const DEFAULT_GITIGNORE_CONTENT = [
  'node_modules/',
  '.env',
  '.env.*',
  'dist/',
  'build/',
  '.gradle/',
  '*.keystore',
  '*.jks',
  '*.apk',
  '*.aab',
  'bin/',
  'obj/',
  '.DS_Store',
  '',
].join('\n');

async function handleAntigravityGitCommit(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
    return;
  }

  const rawDir = String(body?.projectDir || '').trim();
  if (!rawDir) {
    sendJson(res, 400, { ok: false, error: 'Thiếu đường dẫn projectDir để git commit.' });
    return;
  }
  const targetDir = path.resolve(rawDir);
  if (!fileExists(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    sendJson(res, 400, { ok: false, error: `Không tìm thấy thư mục dự án: ${targetDir}` });
    return;
  }

  const slug = sanitizeExportSlug(body?.projectSlug || path.basename(targetDir));
  const rawBranch = String(body?.branch || `feat/${slug}`).trim();
  const safeBranch =
    rawBranch.replace(/[^a-zA-Z0-9/_-]/g, '-').replace(/^-+|-+$/g, '') || `feat/${slug}`;
  const commitMsg =
    String(body?.commitMessage || `feat(${slug}): implement & verify via antigravity 8-agent pipeline`)
      .replace(/[\r\n]+/g, ' ')
      .trim() || `feat(${slug}): initial antigravity handoff commit`;

  try {
    const gitignorePath = path.join(targetDir, '.gitignore');
    if (!fileExists(gitignorePath)) {
      fs.writeFileSync(gitignorePath, DEFAULT_GITIGNORE_CONTENT, 'utf8');
    }

    if (!fileExists(path.join(targetDir, '.git'))) {
      const initRes = await execFileAsync('git', ['init'], { cwd: targetDir });
      if (!initRes.ok) {
        sendJson(res, 500, {
          ok: false,
          error: `git init thất bại: ${initRes.stderr || initRes.error}`,
        });
        return;
      }
    }

    const nameCheck = await execFileAsync('git', ['config', 'user.name'], { cwd: targetDir });
    if (!nameCheck.ok || !nameCheck.stdout.trim()) {
      await execFileAsync('git', ['config', 'user.name', 'PB3D Antigravity Pipeline'], {
        cwd: targetDir,
      });
    }
    const emailCheck = await execFileAsync('git', ['config', 'user.email'], { cwd: targetDir });
    if (!emailCheck.ok || !emailCheck.stdout.trim()) {
      await execFileAsync('git', ['config', 'user.email', 'pb3d-pipeline@local'], {
        cwd: targetDir,
      });
    }

    await execFileAsync('git', ['checkout', '-B', safeBranch], { cwd: targetDir });
    const addRes = await execFileAsync('git', ['add', '-A'], { cwd: targetDir });
    if (!addRes.ok) {
      sendJson(res, 500, {
        ok: false,
        error: `git add thất bại: ${addRes.stderr || addRes.error}`,
      });
      return;
    }

    const statusRes = await execFileAsync('git', ['status', '--porcelain'], { cwd: targetDir });
    const hasChanges = Boolean(statusRes.stdout.trim());
    let committed = false;

    if (hasChanges) {
      const commitRes = await execFileAsync('git', ['commit', '-m', commitMsg], {
        cwd: targetDir,
      });
      if (!commitRes.ok) {
        sendJson(res, 500, {
          ok: false,
          error: `git commit thất bại: ${commitRes.stderr || commitRes.stdout || commitRes.error}`,
        });
        return;
      }
      committed = true;
    }

    const revRes = await execFileAsync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: targetDir,
    });
    const commitHash = revRes.ok ? revRes.stdout.trim() : '';

    const filesRes = await execFileAsync('git', ['ls-files'], { cwd: targetDir });
    const fileCount = filesRes.ok
      ? filesRes.stdout.split(/\r?\n/).filter(Boolean).length
      : 0;

    sendJson(res, 200, {
      ok: true,
      committed,
      commitHash,
      branch: safeBranch,
      fileCount,
      message: committed
        ? `Git commit ${commitHash} thành công trên nhánh ${safeBranch} (${fileCount} tệp trong ${targetDir}).`
        : `Workspace đã đồng bộ sạch trên nhánh ${safeBranch} (${commitHash || 'HEAD'}, ${fileCount} tệp).`,
    });
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Lỗi thực thi git cục bộ.',
    });
  }
}

const QA_CODE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.kt',
  '.kts',
  '.java',
  '.cs',
  '.xaml',
  '.py',
  '.go',
  '.rs',
  '.cpp',
  '.c',
  '.h',
  '.css',
  '.scss',
  '.html',
  '.xml',
  '.sql',
]);

const QA_BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.wav',
  '.mp3',
  '.ogg',
  '.woff',
  '.woff2',
  '.ttf',
  '.exe',
  '.dll',
  '.so',
  '.apk',
  '.zip',
]);

const QA_SECRET_PATTERNS = [
  { name: 'Google API Key', regex: /AIza[0-9A-Za-z_-]{20,}/ },
  { name: 'Gemini API Token', regex: /\bAQ\.[0-9A-Za-z._-]{20,}/ },
  { name: 'GitHub PAT', regex: /\bgh[pousr]_[0-9A-Za-z]{20,}/ },
  { name: 'GitHub Fine-Grained Token', regex: /\bgithub_pat_[0-9A-Za-z_]{20,}/ },
  { name: 'Secret API Key', regex: /\bsk-(?:proj-|live-|test-)?[0-9A-Za-z_-]{20,}/ },
];

function isScaffoldOnlyFile(targetDir, rel) {
  const norm = String(rel || '').replace(/\\/g, '/');
  if (norm.startsWith('snippets/')) return true;
  if (norm === 'src/core/bootstrap.ts') {
    try {
      const text = fs.readFileSync(path.join(targetDir, rel), 'utf8');
      return text.includes("pipelineStage: 'antigravity-autocode'");
    } catch {
      return false;
    }
  }
  return false;
}

function hasBuiltRunnableOutput(targetDir) {
  const htmlEntries = [
    path.join(targetDir, 'dist', 'index.html'),
    path.join(targetDir, 'dist', 'renderer', 'index.html'),
    path.join(targetDir, 'build', 'index.html'),
    path.join(targetDir, 'out', 'index.html'),
  ];
  if (htmlEntries.some((p) => fileExists(p))) return true;
  const binDirs = [
    path.join(targetDir, 'src-tauri', 'target', 'release'),
    path.join(targetDir, 'dist-electron'),
    path.join(targetDir, 'release'),
    path.join(targetDir, 'build', 'outputs', 'apk'),
    path.join(targetDir, 'android', 'app', 'build', 'outputs', 'apk'),
  ];
  return binDirs.some((d) => fileExists(d));
}

async function handleAntigravityQaCheck(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
    return;
  }

  const rawDir = String(body?.projectDir || '').trim();
  const targetPlatform = String(body?.targetPlatform || 'both').trim();
  if (!rawDir) {
    sendJson(res, 400, { ok: false, error: 'Thiếu đường dẫn projectDir để kiểm thử QA.' });
    return;
  }

  const targetDir = path.resolve(rawDir);
  if (!fileExists(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    sendJson(res, 400, { ok: false, error: `Không tìm thấy thư mục dự án: ${targetDir}` });
    return;
  }

  try {
    const filesMap = listWorkspaceFilesWithStats(targetDir, 500);
    const checks = [];
    const issues = [];
    const errorDetails = [];
    let score = 100;

    // 1. Tài liệu bàn giao ANTIGRAVITY_HANDOFF.md
    const handoffPath = path.join(targetDir, 'ANTIGRAVITY_HANDOFF.md');
    let handoffOk = false;
    let handoffDetail = 'Chưa tìm thấy ANTIGRAVITY_HANDOFF.md.';
    if (fileExists(handoffPath)) {
      const handoffSize = fs.statSync(handoffPath).size;
      if (handoffSize > 50) {
        handoffOk = true;
        handoffDetail = `Có ANTIGRAVITY_HANDOFF.md (${handoffSize} bytes).`;
      } else {
        handoffDetail = `ANTIGRAVITY_HANDOFF.md quá ngắn (${handoffSize} bytes).`;
      }
    }
    if (!handoffOk) {
      score -= 35;
      issues.push(handoffDetail);
      errorDetails.push({
        id: 'qa-handoff-missing',
        code: 'QA-DOC-101',
        category: 'structure',
        severity: 'error',
        title: 'Thiếu hoặc rỗng tài liệu ANTIGRAVITY_HANDOFF.md',
        file: 'ANTIGRAVITY_HANDOFF.md',
        message: handoffDetail,
        suggestedFix: 'Xuất lại ANTIGRAVITY_HANDOFF.md đầy đủ đặc tả từ Bước 6 Antigravity.',
      });
    }
    checks.push({
      id: 'handoff_doc',
      label: 'Tài liệu bàn giao & đặc tả',
      passed: handoffOk,
      severity: handoffOk ? undefined : 'error',
      file: 'ANTIGRAVITY_HANDOFF.md',
      detail: handoffDetail,
    });

    // 2. Kế hoạch antigravity.plan.json hoặc PROMPT_CHO_ANTIGRAVITY.txt
    const planPath = path.join(targetDir, 'antigravity.plan.json');
    const promptTxtPath = path.join(targetDir, 'PROMPT_CHO_ANTIGRAVITY.txt');
    let planOk = false;
    let planDetail = '';
    if (fileExists(planPath)) {
      try {
        JSON.parse(fs.readFileSync(planPath, 'utf8'));
        planOk = true;
        planDetail = 'antigravity.plan.json hợp lệ (JSON sạch).';
      } catch (err) {
        planDetail = `antigravity.plan.json sai cú pháp JSON: ${err instanceof Error ? err.message : 'parse error'}`;
      }
    } else if (fileExists(promptTxtPath) && fs.statSync(promptTxtPath).size > 20) {
      planOk = true;
      planDetail = 'Đã có PROMPT_CHO_ANTIGRAVITY.txt hướng dẫn triển khai.';
    } else {
      planDetail = 'Thiếu cả antigravity.plan.json lẫn PROMPT_CHO_ANTIGRAVITY.txt.';
    }
    if (!planOk) {
      score -= 20;
      issues.push(planDetail);
      errorDetails.push({
        id: 'qa-plan-invalid',
        code: 'QA-JSON-102',
        category: 'structure',
        severity: 'error',
        title: 'Lỗi tệp kế hoạch thực thi antigravity.plan.json',
        file: 'antigravity.plan.json',
        message: planDetail,
        suggestedFix: 'Khởi tạo lại antigravity.plan.json chuẩn JSON hợp lệ trong workspace.',
      });
    }
    checks.push({
      id: 'plan_json',
      label: 'Cấu hình kế hoạch thực thi',
      passed: planOk,
      severity: planOk ? undefined : 'error',
      file: 'antigravity.plan.json',
      detail: planDetail,
    });

    // 3. Mã nguồn thực tế được tạo trong workspace
    const codeFiles = [];
    for (const rel of filesMap.keys()) {
      const ext = path.extname(rel).toLowerCase();
      if (!QA_CODE_EXTENSIONS.has(ext)) continue;
      try {
        const st = fs.statSync(path.join(targetDir, rel));
        if (st.size > 0) {
          codeFiles.push(rel);
        }
      } catch {
        // ignore vanished file
      }
    }
    const pkgPath = path.join(targetDir, 'package.json');
    const realCodeFiles = codeFiles.filter((rel) => !isScaffoldOnlyFile(targetDir, rel));
    const hasPkgJson = fileExists(pkgPath);
    const codeOk = realCodeFiles.length >= 1 || hasPkgJson;
    const codeDetail = codeOk
      ? realCodeFiles.length >= 1
        ? `Phát hiện ${realCodeFiles.length} tệp mã nguồn thực tế (${realCodeFiles.slice(0, 3).join(', ')}${realCodeFiles.length > 3 ? '...' : ''}).`
        : 'Đã có package.json khởi tạo dự án.'
      : codeFiles.length > 0
        ? 'Workspace chỉ có tệp khung mẫu, chưa có mã nguồn ứng dụng thực tế từ Antigravity Auto-Code.'
        : 'Chưa có tệp mã nguồn thực tế (> 0 byte) trong workspace.';
    if (!codeOk) {
      score -= 35;
      issues.push(codeDetail);
      errorDetails.push({
        id: 'qa-missing-sources',
        code: 'QA-SRC-103',
        category: 'structure',
        severity: 'critical',
        title: 'Chưa có mã nguồn thực tế sau Bước 6 Antigravity',
        file: 'src/',
        message: codeDetail,
        suggestedFix: 'Bấm đưa về Bước 6 Antigravity Auto-Code để sinh mã nguồn dự án hoàn chỉnh.',
      });
    }
    checks.push({
      id: 'source_files',
      label: 'Tệp mã nguồn sau Bước 6',
      passed: codeOk,
      severity: codeOk ? undefined : 'critical',
      detail: codeDetail,
    });

    // 4. Quét rò rỉ API key / token chưa che
    const secretHits = [];
    let scannedCount = 0;
    for (const rel of filesMap.keys()) {
      if (scannedCount >= 150) break;
      const ext = path.extname(rel).toLowerCase();
      if (QA_BINARY_EXTENSIONS.has(ext)) continue;
      const isTestFile =
        /(?:^|\/)(?:tests?|__tests__|spec)\//i.test(rel) ||
        /\.(?:test|spec)\.[jt]sx?$/i.test(rel);
      const fullPath = path.join(targetDir, rel);
      try {
        const st = fs.statSync(fullPath);
        if (st.size === 0 || st.size > 256 * 1024) continue;
        scannedCount += 1;
        const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
        for (let li = 0; li < lines.length; li += 1) {
          const cleanLine = lines[li].replace(/\[REDACTED_[A-Z0-9_]+\]/g, '');
          if (
            isTestFile &&
            /(?:1234567890|abcdef|000000|xxxxxx|dummy|fake|placeholder|example)/i.test(cleanLine)
          ) {
            continue;
          }
          for (const pat of QA_SECRET_PATTERNS) {
            if (pat.regex.test(cleanLine)) {
              secretHits.push({ rel, line: li + 1, name: pat.name });
              break;
            }
          }
        }
      } catch {
        // skip unreadable file
      }
    }
    const secretOk = secretHits.length === 0;
    const secretDetail = secretOk
      ? `Đã quét ${scannedCount} tệp: an toàn, không rò rỉ khóa bí mật.`
      : `Phát hiện chuỗi bí mật nghi rò rỉ trong: ${secretHits
          .slice(0, 3)
          .map((h) => `${h.rel}:${h.line} (${h.name})`)
          .join(', ')}.`;
    if (!secretOk) {
      score -= 40;
      issues.push(secretDetail);
      secretHits.slice(0, 5).forEach((hit, idx) => {
        errorDetails.push({
          id: `qa-secret-${idx}`,
          code: 'QA-SEC-001',
          category: 'security',
          severity: 'critical',
          title: `Rò rỉ ${hit.name} trong mã nguồn`,
          file: hit.rel,
          line: hit.line,
          message: `Phát hiện ${hit.name} chưa được che chắn tại ${hit.rel}:${hit.line}.`,
          suggestedFix: 'Di chuyển secret sang biến môi trường .env và kiểm tra .gitignore trước khi commit.',
        });
      });
    }
    checks.push({
      id: 'secret_scan',
      label: 'Quét bảo mật Secret / API Key',
      passed: secretOk,
      severity: secretOk ? undefined : 'critical',
      file: secretHits[0]?.rel,
      detail: secretDetail,
    });

    function stripAnsi(text) {
      return String(text || '').replace(/\u001b\[[0-9;]*m/g, '');
    }

    // 4b. Kiểm tra file entrypoint trong index.html (ví dụ <script type="module" src="/src/main.tsx">)
    const indexHtmlPath = path.join(targetDir, 'index.html');
    if (fileExists(indexHtmlPath)) {
      try {
        const htmlRaw = fs.readFileSync(indexHtmlPath, 'utf8');
        const scriptMatches = [...htmlRaw.matchAll(/<script[^>]+src=["']([^"']+)["'][^>]*>/gi)];
        const missingEntries = [];
        for (const m of scriptMatches) {
          const rawSrc = String(m[1] || '').trim();
          if (!rawSrc || /^(https?:)?\/\//i.test(rawSrc) || rawSrc.startsWith('data:')) {
            continue;
          }
          const cleanRel = rawSrc.replace(/^\.?\//, '').split('?')[0];
          if (cleanRel && !fileExists(path.join(targetDir, cleanRel))) {
            missingEntries.push(cleanRel);
          }
        }
        if (missingEntries.length > 0) {
          score -= 25;
          const entryMsg = `index.html tham chiếu tệp entrypoint chưa tồn tại: ${missingEntries.join(', ')}`;
          issues.push(entryMsg);
          errorDetails.push({
            id: 'qa-entry-missing',
            code: 'QA-ENTRY-MISSING',
            category: 'build',
            severity: 'critical',
            title: `Thiếu tệp khởi chạy UI (${missingEntries[0]})`,
            file: missingEntries[0],
            message: entryMsg,
            suggestedFix: `Tạo ngay ${missingEntries.join(', ')} cùng thành phần App chính (src/App.tsx) rồi chạy npm run build.`,
          });
          checks.push({
            id: 'html_entrypoint',
            label: 'Tệp entrypoint của index.html',
            passed: false,
            severity: 'critical',
            file: missingEntries[0],
            detail: entryMsg,
          });
        }
      } catch {
        // ignore unreadable index.html
      }
    }

    // 5. Chạy npm install (nếu thiếu node_modules), tsc --noEmit, npm test và npm run build (không short-circuit!)
    const tsconfigPath = path.join(targetDir, 'tsconfig.json');
    const nodeModulesPath = path.join(targetDir, 'node_modules');
    let npmOk = true;
    let npmInstalled = fileExists(nodeModulesPath);
    let npmDetail = 'Không có package.json trong workspace — bỏ qua kiểm tra npm runtime.';
    let npmRawTail = '';
    let npmScriptRan = '';
    let hasBuildScript = false;

    if (hasPkgJson) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        const scripts = pkg && typeof pkg.scripts === 'object' ? pkg.scripts : {};
        hasBuildScript = typeof scripts.build === 'string' && Boolean(scripts.build.trim());
        const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
        const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
        const ranList = [];

        if (!npmInstalled) {
          ranList.push('npm install');
          const installRes = await execFileAsync(
            npmCmd,
            ['install', '--no-audit', '--no-fund'],
            { cwd: targetDir, timeout: 150000 },
          );
          if (installRes.ok && fileExists(nodeModulesPath)) {
            npmInstalled = true;
          } else {
            npmOk = false;
            const errTail = stripAnsi(appendTail(installRes.stderr || '', installRes.stdout || '', 1200)).trim();
            npmRawTail = appendTail(npmRawTail, `\n[npm install]\n${errTail}`, 1600);
            const msg = `npm install thất bại: ${errTail.slice(0, 260) || `exit code ${installRes.code}`}`;
            issues.push(msg);
            errorDetails.push({
              id: 'qa-npm-install-fail',
              code: 'QA-NPM-INSTALL',
              category: 'build',
              severity: 'critical',
              title: 'Cài đặt phụ thuộc thất bại (npm install)',
              file: 'package.json',
              message: msg,
              suggestedFix: 'Kiểm tra tên gói/phiên bản trong package.json và chạy lại npm install.',
              rawLog: errTail.slice(0, 800),
            });
          }
        }

        if (npmInstalled && fileExists(tsconfigPath)) {
          ranList.push('tsc --noEmit');
          const tscRes = await execFileAsync(npxCmd, ['tsc', '--noEmit'], { cwd: targetDir, timeout: 120000 });
          if (!tscRes.ok) {
            npmOk = false;
            const errTail = stripAnsi(appendTail(tscRes.stdout || '', tscRes.stderr || '', 1200)).trim();
            npmRawTail = appendTail(npmRawTail, `\n[tsc]\n${errTail}`, 1600);
            const tsMatches = [...errTail.matchAll(/([^\r\n(]+)\((\d+),(\d+)\):\s*error\s+(TS\d+):\s*([^\r\n]+)/g)];
            if (tsMatches.length > 0) {
              tsMatches.slice(0, 5).forEach((m, idx) => {
                const msgLine = `${m[1].trim()}:${m[2]} ${m[4]} — ${m[5].trim()}`;
                issues.push(msgLine);
                errorDetails.push({
                  id: `qa-tsc-${idx}`,
                  code: m[4],
                  category: 'typecheck',
                  severity: 'error',
                  title: `Lỗi TypeScript ${m[4]}`,
                  file: m[1].trim(),
                  line: Number(m[2]),
                  message: m[5].trim(),
                  suggestedFix: `Mở ${m[1].trim()} dòng ${m[2]} và sửa lỗi kiểu dữ liệu ${m[4]}.`,
                  rawLog: errTail.slice(0, 600),
                });
              });
            } else {
              const fallbackMsg = `tsc --noEmit thất bại: ${errTail.slice(0, 260) || `exit code ${tscRes.code}`}`;
              issues.push(fallbackMsg);
              errorDetails.push({
                id: 'qa-tsc-fail',
                code: 'QA-TS-ERR',
                category: 'typecheck',
                severity: 'error',
                title: 'Kiểm tra TypeScript thất bại',
                message: fallbackMsg,
                suggestedFix: 'Chạy npx tsc --noEmit tại workspace để xử lý lỗi kiểu trước khi build.',
                rawLog: errTail.slice(0, 800),
              });
            }
          }
        }

        if (
          npmInstalled &&
          typeof scripts.test === 'string' &&
          scripts.test.trim() &&
          !scripts.test.includes('no test specified')
        ) {
          ranList.push('npm test');
          const testRes = await execFileAsync(npmCmd, ['test'], { cwd: targetDir, timeout: 120000 });
          if (!testRes.ok) {
            npmOk = false;
            const errTail = stripAnsi(appendTail(testRes.stderr || '', testRes.stdout || '', 1200)).trim();
            npmRawTail = appendTail(npmRawTail, `\n[npm test]\n${errTail}`, 1600);
            const msg = `npm test thất bại: ${errTail.slice(0, 260) || `exit code ${testRes.code}`}`;
            issues.push(msg);
            errorDetails.push({
              id: 'qa-npm-test-fail',
              code: 'QA-TEST-FAIL',
              category: 'test',
              severity: 'error',
              title: 'Unit / Integration Test thất bại (npm test)',
              message: msg,
              suggestedFix: 'Bổ sung file *.test.ts/*.test.tsx vào thư mục tests/ (hoặc sửa case test lỗi) và chạy lại npm test.',
              rawLog: errTail.slice(0, 800),
            });
          }
        }

        if (npmInstalled && hasBuildScript) {
          ranList.push('npm run build');
          const buildRes = await execFileAsync(npmCmd, ['run', 'build'], { cwd: targetDir, timeout: 120000 });
          if (!buildRes.ok) {
            npmOk = false;
            const errTail = stripAnsi(appendTail(buildRes.stderr || '', buildRes.stdout || '', 1200)).trim();
            npmRawTail = appendTail(npmRawTail, `\n[npm run build]\n${errTail}`, 1600);
            const msg = `npm run build thất bại: ${errTail.slice(0, 260) || `exit code ${buildRes.code}`}`;
            issues.push(msg);
            errorDetails.push({
              id: 'qa-npm-build-fail',
              code: 'QA-BUILD-FAIL',
              category: 'build',
              severity: 'critical',
              title: 'Đóng gói sản phẩm thất bại (npm run build)',
              message: msg,
              suggestedFix: 'Kiểm tra entrypoint index.html / src/main.tsx và lỗi bundler khi chạy npm run build.',
              rawLog: errTail.slice(0, 800),
            });
          }
        }

        npmScriptRan = ranList.join(' + ');
        if (ranList.length === 0) {
          npmDetail = 'Đã có package.json nhưng chưa khai báo script test/build.';
        } else if (npmOk) {
          npmDetail = `Đã chạy thành công: ${npmScriptRan}.`;
        } else {
          npmDetail = `Kiểm tra lệnh (${npmScriptRan}) gặp lỗi.`;
        }
      } catch (err) {
        npmOk = false;
        npmDetail = `Lỗi đọc package.json / chạy npm: ${err instanceof Error ? err.message : 'unknown'}`;
        issues.push(npmDetail);
        errorDetails.push({
          id: 'qa-npm-exception',
          code: 'QA-NPM-EX',
          category: 'build',
          severity: 'error',
          title: 'Lỗi thực thi kiểm chứng npm',
          file: 'package.json',
          message: npmDetail,
          suggestedFix: 'Kiểm tra cấu trúc package.json và node_modules trong thư mục dự án.',
        });
      }
    }
    if (!npmOk) {
      score -= 35;
    }
    checks.push({
      id: 'npm_verify',
      label: 'Kiểm chứng TypeScript / test / build',
      passed: npmOk,
      severity: npmOk ? undefined : 'error',
      detail: npmDetail,
      ...(npmRawTail ? { rawOutput: npmRawTail.trim() } : {}),
    });

    if (
      hasPkgJson &&
      hasBuildScript &&
      targetPlatform !== 'cli' &&
      !hasBuiltRunnableOutput(targetDir)
    ) {
      const distWarnMsg =
        'Chưa có dist/index.html hoặc gói chạy đầu ra sau khi build.';
      score -= 15;
      issues.push(distWarnMsg);
      errorDetails.push({
        id: 'qa-missing-dist-output',
        code: 'QA-DIST-104',
        category: 'build',
        severity: 'warning',
        title: 'Chưa có đầu ra giao diện/gói chạy sau khi build',
        file: 'dist/index.html',
        message: distWarnMsg,
        suggestedFix:
          'Bổ sung bước build UI (ví dụ Vite build với base: "./" -> dist/index.html) để đóng gói .exe/.apk/Web không rơi về Web Shell dự phòng.',
      });
      checks.push({
        id: 'build_output',
        label: 'Đầu ra bản build (dist/index.html / binary)',
        passed: false,
        severity: 'warning',
        file: 'dist/index.html',
        detail: distWarnMsg,
      });
    }

    const clampedScore = Math.max(0, Math.min(100, score));
    const passed = checks.every((c) => c.passed) && issues.length === 0 && errorDetails.length === 0;
    const summary = passed
      ? `QA Đạt (${clampedScore}/100): ${filesMap.size} tệp workspace (${codeFiles.length} tệp mã nguồn), sẵn sàng sang Tổng Duyệt.`
      : `QA Chưa Đạt (${clampedScore}/100): Phát hiện ${errorDetails.length || issues.length} lỗi — ${issues[0] || 'Cần kiểm tra chi tiết.'}`;

    sendJson(res, 200, {
      ok: true,
      passed,
      score: clampedScore,
      summary,
      checkedAt: Date.now(),
      checks,
      issues,
      errorDetails,
      source: 'bridge',
      workspaceFileCount: filesMap.size,
      codeFileCount: codeFiles.length,
      ...(npmScriptRan ? { npmScriptRan } : {}),
    });
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Lỗi kiểm thử QA workspace.',
    });
  }
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  if (req.method === 'GET' && (pathname === '/api/health' || pathname === '/health')) {
    const env = detectCitVoiceEnvironment();
    const health = await probeUpstreamHealth();
    const agyCliPath = detectAgyCli();
    const idePath = detectAntigravityIde();
    sendJson(res, 200, {
      ok: true,
      bridge: 'cit-voice-bridge',
      port: PORT,
      citVoiceDir: CIT_VOICE_DIR,
      dirExists: env.dirExists,
      detectedMode: env.detectedMode,
      detectedEntries: env.detectedEntries,
      upstreamUrl: health.baseUrl,
      upstreamReachable: health.reachable,
      upstreamStatus: health.status,
      engine: health.engine || (env.dirExists ? 'CIT Voice (Standby)' : 'Offline'),
      agyCli: {
        available: Boolean(agyCliPath),
        path: agyCliPath || '',
      },
      antigravityIde: {
        available: Boolean(idePath),
        path: idePath || '',
      },
    });
    return;
  }

  if (req.method === 'GET' && (pathname === '/api/voices' || pathname === '/voices')) {
    const health = await probeUpstreamHealth();
    if (health.reachable && health.status === 'ok') {
      try {
        const resp = await fetch(`${health.baseUrl}/voices`);
        if (resp.ok) {
          const data = await resp.json();
          sendJson(res, 200, { ok: true, source: 'upstream', voices: data });
          return;
        }
      } catch {
        // fallback to local presets file
      }
    }

    const localVoices = readLocalPresetVoicesFromCitVoice();
    sendJson(res, 200, {
      ok: true,
      source: localVoices.length > 0 ? 'local-presets' : 'empty',
      voices: localVoices,
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/start-backend') {
    const health = await probeUpstreamHealth();
    if (health.reachable) {
      sendJson(res, 200, {
        ok: true,
        status: health.status,
        message: 'CIT Voice Backend đang chạy sẵn.',
      });
      return;
    }
    const startResult = startManagedCitVoiceBackend();
    sendJson(res, startResult.ok ? 202 : 500, startResult);
    return;
  }

  if (req.method === 'POST' && (pathname === '/api/tts' || pathname === '/tts')) {
    await handleTtsPost(req, res);
    return;
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/export') {
    await handleAntigravityExport(req, res);
    return;
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/open') {
    await handleAntigravityOpen(req, res);
    return;
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/test-cli') {
    await handleAgyTestCli(req, res);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/antigravity/models') {
    const agyHint = reqUrl.searchParams.get('agyPath') || '';
    const force = reqUrl.searchParams.get('refresh') === '1';
    const configuredFallbacks = parseFallbacksParam(reqUrl.searchParams.get('fallbacks'));
    const warnThreshold = Math.max(1, Number(reqUrl.searchParams.get('warnThreshold')) || 1);
    const catalogRes = await refreshAgyModelsCatalog(agyHint, force);
    const overview = agyQuotaTracker.getOverview({
      configuredFallbacks,
      warnThreshold,
    });
    sendJson(res, 200, {
      ok: true,
      agyPath: catalogRes.agyPath || detectAgyCli(agyHint) || '',
      cached: Boolean(catalogRes.cached),
      ...overview,
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/antigravity/model-quota') {
    const agyHint = reqUrl.searchParams.get('agyPath') || '';
    const configuredFallbacks = parseFallbacksParam(reqUrl.searchParams.get('fallbacks'));
    const warnThreshold = Math.max(1, Number(reqUrl.searchParams.get('warnThreshold')) || 1);
    if (agyModelsLastFetchedAt === 0) {
      await refreshAgyModelsCatalog(agyHint, false);
    }
    const overview = agyQuotaTracker.getOverview({
      configuredFallbacks,
      warnThreshold,
    });
    sendJson(res, 200, {
      ok: true,
      agyPath: detectAgyCli(agyHint) || '',
      ...overview,
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/model-quota/reset') {
    let body = {};
    try {
      body = await readJsonBody(req);
    } catch {
      // empty body ok
    }
    const modelId = String(body?.modelId || '').trim();
    const configuredFallbacks = parseFallbacksParam(body?.fallbacks);
    const warnThreshold = Math.max(1, Number(body?.warnThreshold) || 1);
    agyQuotaTracker.resetQuota(modelId || undefined);
    const overview = agyQuotaTracker.getOverview({
      configuredFallbacks,
      warnThreshold,
    });
    sendJson(res, 200, {
      ok: true,
      message: modelId
        ? `Đã đặt lại hạn mức cho model ${modelId}.`
        : 'Đã đặt lại toàn bộ hạn mức model Antigravity.',
      ...overview,
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/run-code') {
    await handleAgyRunCode(req, res);
    return;
  }

  if (req.method === 'GET' && pathname.startsWith('/api/antigravity/job/')) {
    const jobId = decodeURIComponent(pathname.slice('/api/antigravity/job/'.length));
    handleAgyJobStatus(req, res, jobId);
    return;
  }

  if (req.method === 'POST' && pathname.startsWith('/api/antigravity/job/') && pathname.endsWith('/cancel')) {
    const jobId = decodeURIComponent(
      pathname.slice('/api/antigravity/job/'.length, -'/cancel'.length),
    );
    handleAgyJobCancel(req, res, jobId);
    return;
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/git-commit') {
    await handleAntigravityGitCommit(req, res);
    return;
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/qa-check') {
    await handleAntigravityQaCheck(req, res);
    return;
  }

  const DEFAULT_RELEASES_DIR = path.resolve(process.cwd(), 'releases');
  async function handleAntigravityPackageRelease(req, res) {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
      return;
    }

    const rawDir = String(body?.projectDir || '').trim();
    if (!rawDir) {
      sendJson(res, 400, { ok: false, error: 'Thiếu đường dẫn projectDir để đóng gói.' });
      return;
    }

    const targetDir = path.resolve(rawDir);
    if (!fileExists(targetDir) || !fs.statSync(targetDir).isDirectory()) {
      sendJson(res, 400, { ok: false, error: `Không tìm thấy thư mục dự án: ${targetDir}` });
      return;
    }

    try {
      const result = await packageProjectRelease({
        projectDir: targetDir,
        outputDir: String(body?.outputDir || DEFAULT_RELEASES_DIR).trim(),
        title: String(body?.title || path.basename(targetDir)).trim(),
        targetPlatform: String(body?.targetPlatform || 'both').trim(),
        deliveryMode: String(body?.deliveryMode || 'disk').trim(),
        execFileAsync,
      });
      console.log(`[release] Packaged ${result.artifacts.length} artifacts -> ${result.outputDir}`);
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        deliveryMode: String(body?.deliveryMode || 'disk'),
        targetPlatform: String(body?.targetPlatform || 'both'),
        outputDir: '',
        packagedAt: Date.now(),
        summary: 'Đóng gói phát hành thất bại.',
        artifacts: [],
        error: err instanceof Error ? err.message : 'Lỗi đóng gói dự án.',
      });
    }
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/package-release') {
    await handleAntigravityPackageRelease(req, res);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/antigravity/skills') {
    try {
      const { skills, rootsScanned } = scanInstalledSkills();
      sendJson(res, 200, {
        ok: true,
        count: skills.length,
        rootsScanned,
        skills,
      });
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : 'Lỗi quét thư mục skills.',
      });
    }
    return;
  }

  if (req.method === 'GET' && pathname === '/api/antigravity/test-env') {
    try {
      const environment = await detectTestEnvironment(execFileAsync, {
        apkStartPath: reqUrl.searchParams.get('apkStartPath') || '',
        apkStartDevice: reqUrl.searchParams.get('apkStartDevice') || '',
      });
      sendJson(res, 200, { ok: true, environment });
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : 'Lỗi kiểm tra môi trường test.',
      });
    }
    return;
  }

function isSafeDeletableProjectDir(targetDir, allowedRoots) {
  if (!targetDir) return false;
  const resolved = path.resolve(targetDir);
  if (!resolved) return false;
  const parsed = path.parse(resolved);
  if (resolved === parsed.root || resolved === path.resolve(process.cwd())) {
    return false;
  }
  return allowedRoots.some((root) => {
    if (!root) return false;
    const resolvedRoot = path.resolve(root);
    if (resolvedRoot === path.parse(resolvedRoot).root || resolvedRoot === path.resolve(process.cwd())) {
      return false;
    }
    const rel = path.relative(resolvedRoot, resolved);
    return Boolean(rel) && rel !== '.' && !rel.startsWith('..') && !path.isAbsolute(rel);
  });
}

  if (req.method === 'POST' && pathname === '/api/antigravity/delete-project') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
      return;
    }

    const rawProjectDir = String(body?.projectDir || '').trim();
    const rawReleaseDir = String(body?.releaseDir || '').trim();
    const rawReportDir = String(body?.reportDir || '').trim();
    const allowedRoots = [
      DEFAULT_EXPORT_DIR,
      DEFAULT_RELEASES_DIR,
      DEFAULT_TEST_REPORTS_DIR,
      ...(String(body?.exportBaseDir || '').trim() ? [String(body.exportBaseDir).trim()] : []),
      ...(String(body?.releaseOutputDir || '').trim() ? [String(body.releaseOutputDir).trim()] : []),
    ];

    // Cancel any running agy jobs targeting this project directory first
    if (rawProjectDir) {
      const targetResolved = path.resolve(rawProjectDir).toLowerCase();
      for (const job of antigravityJobs.values()) {
        if (
          job.status === 'running' &&
          job.projectDir &&
          path.resolve(job.projectDir).toLowerCase() === targetResolved
        ) {
          job.status = 'cancelled';
          job.completedAt = Date.now();
          if (job.killWatchdog) {
            clearTimeout(job.killWatchdog);
            job.killWatchdog = null;
          }
          killChildTree(job.proc);
        }
      }
    }

    const removedPaths = [];
    const skippedPaths = [];
    for (const candidate of [rawProjectDir, rawReleaseDir, rawReportDir]) {
      if (!candidate) continue;
      const resolved = path.resolve(candidate);
      if (!fileExists(resolved)) continue;
      if (!isSafeDeletableProjectDir(resolved, allowedRoots)) {
        skippedPaths.push(resolved);
        continue;
      }
      try {
        fs.rmSync(resolved, { recursive: true, force: true });
        removedPaths.push(resolved);
      } catch (err) {
        skippedPaths.push(`${resolved} (${err instanceof Error ? err.message : 'rm failed'})`);
      }
    }

    sendJson(res, 200, {
      ok: true,
      removedPaths,
      skippedPaths,
      message:
        removedPaths.length > 0
          ? `Đã xóa ${removedPaths.length} thư mục dự án trên ổ đĩa.`
          : skippedPaths.length > 0
            ? 'Không thể xóa thư mục ngoài phạm vi cho phép hoặc đang khóa tệp.'
            : 'Không có thư mục dự án nào trên đĩa cần xóa.',
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/apkstart/action') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
      return;
    }
    try {
      const result = await manageApkStart({
        action: String(body?.action || 'status').trim(),
        apkStartPath: String(body?.apkStartPath || '').trim(),
        device: String(body?.device || '').trim(),
        apkPath: String(body?.apkPath || '').trim(),
        packageName: String(body?.packageName || '').trim(),
        projectDir: String(body?.projectDir || '').trim(),
        releaseDir: String(body?.releaseDir || '').trim(),
        title: String(body?.title || '').trim(),
        execFileAsync,
      });
      sendJson(res, result.ok ? 200 : 400, result);
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : 'Lỗi thao tác ApkStart.',
      });
    }
    return;
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/emulator/action') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
      return;
    }
    try {
      const result = await manageAndroidEmulator({
        action: String(body?.action || 'list').trim(),
        profile: String(body?.profile || 'medium_phone').trim(),
        device: String(body?.device || '').trim(),
        serial: String(body?.serial || '').trim(),
        headless: body?.headless !== false,
        execFileAsync,
      });
      sendJson(res, result.ok ? 200 : 400, result);
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : 'Lỗi thao tác máy ảo Android.',
      });
    }
    return;
  }

  if (req.method === 'POST' && pathname === '/api/antigravity/run-device-tests') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
      return;
    }
    const rawDir = String(body?.projectDir || '').trim();
    if (!rawDir) {
      sendJson(res, 400, { ok: false, error: 'Thiếu projectDir để chạy kiểm thử đa môi trường.' });
      return;
    }
    const targetDir = path.resolve(rawDir);
    if (!fileExists(targetDir) || !fs.statSync(targetDir).isDirectory()) {
      sendJson(res, 400, { ok: false, error: `Thư mục dự án không tồn tại: ${targetDir}` });
      return;
    }

    const startedAt = Date.now();
    const jobId = `rt-${startedAt}-${Math.random().toString(36).slice(2, 7)}`;
    const controller = new AbortController();
    const modes = Array.isArray(body?.modes) && body.modes.length > 0
      ? body.modes
      : ['local', 'apk', 'emulator'];
    const job = {
      id: jobId,
      status: 'running',
      startedAt,
      completedAt: null,
      liveStage: 'Đang chuẩn bị môi trường kiểm thử...',
      modes,
      suites: [],
      report: null,
      error: '',
      controller,
    };
    runtimeTestJobs.set(jobId, job);

    if (runtimeTestJobs.size > 20) {
      for (const [oldId, oldJob] of runtimeTestJobs.entries()) {
        if (oldJob.status !== 'running' && runtimeTestJobs.size > 20) {
          runtimeTestJobs.delete(oldId);
        }
      }
    }

    void runProjectRuntimeTests({
      projectDir: targetDir,
      releaseDir: body?.releaseDir ? String(body.releaseDir).trim() : undefined,
      title: String(body?.title || path.basename(targetDir)).trim(),
      modes,
      headless: body?.headless !== false,
      autoCreateAvd: body?.autoCreateAvd !== false,
      keepEmulator: Boolean(body?.keepEmulator),
      skipBuild: Boolean(body?.skipBuild),
      apkStartPath: String(body?.apkStartPath || '').trim(),
      apkStartDevice: String(body?.apkStartDevice || '').trim(),
      preferApkStart: body?.preferApkStart !== false,
      execFileAsync,
      signal: controller.signal,
      onProgress: (prog) => {
        if (prog?.liveStage) job.liveStage = prog.liveStage;
        if (Array.isArray(prog?.suites)) job.suites = prog.suites;
      },
    })
      .then((report) => {
        job.report = report;
        job.suites = report.suites;
        job.completedAt = Date.now();
        job.liveStage = report.summary;
        if (job.status !== 'cancelled') {
          job.status = 'completed';
        }
      })
      .catch((err) => {
        job.completedAt = Date.now();
        job.error = err instanceof Error ? err.message : String(err);
        if (job.status !== 'cancelled') {
          job.status = 'failed';
        }
      });

    sendJson(res, 202, {
      ok: true,
      jobId,
      status: 'running',
    });
    return;
  }

  if (req.method === 'GET' && pathname.startsWith('/api/antigravity/test-job/')) {
    const jobId = decodeURIComponent(pathname.slice('/api/antigravity/test-job/'.length));
    const job = runtimeTestJobs.get(jobId);
    if (!job) {
      sendJson(res, 404, { ok: false, error: `Không tìm thấy test job: ${jobId}` });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      jobId: job.id,
      status: job.status,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      elapsedMs: Math.max(0, (job.completedAt || Date.now()) - job.startedAt),
      liveStage: job.liveStage,
      suites: job.suites,
      report: job.report,
      error: job.error,
    });
    return;
  }

  if (req.method === 'POST' && pathname.startsWith('/api/antigravity/test-job/') && pathname.endsWith('/cancel')) {
    const jobId = decodeURIComponent(
      pathname.slice('/api/antigravity/test-job/'.length, -'/cancel'.length),
    );
    const job = runtimeTestJobs.get(jobId);
    if (!job) {
      sendJson(res, 404, { ok: false, error: `Không tìm thấy test job: ${jobId}` });
      return;
    }
    if (job.status === 'running') {
      job.status = 'cancelled';
      job.completedAt = Date.now();
      job.controller.abort();
    }
    sendJson(res, 200, {
      ok: true,
      jobId: job.id,
      status: job.status,
      message: 'Đã dừng tiến trình kiểm thử đa môi trường.',
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/antigravity/test-artifact') {
    const rawArtifactPath = reqUrl.searchParams.get('path') || '';
    if (!rawArtifactPath.trim()) {
      sendJson(res, 400, { ok: false, error: 'Thiếu tham số path.' });
      return;
    }
    const resolved = path.isAbsolute(rawArtifactPath)
      ? path.resolve(rawArtifactPath)
      : path.resolve(DEFAULT_TEST_REPORTS_DIR, rawArtifactPath);
    const baseLower =
      process.platform === 'win32'
        ? DEFAULT_TEST_REPORTS_DIR.toLowerCase()
        : DEFAULT_TEST_REPORTS_DIR;
    const targetLower =
      process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    const prefix = baseLower.endsWith(path.sep) ? baseLower : `${baseLower}${path.sep}`;
    if (!targetLower.startsWith(prefix) || !fileExists(resolved) || !fs.statSync(resolved).isFile()) {
      sendJson(res, 404, { ok: false, error: 'Không tìm thấy tệp artifact kiểm thử.' });
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.json'
          ? 'application/json; charset=utf-8'
          : ext === '.md'
            ? 'text/markdown; charset=utf-8'
            : 'application/octet-stream';
    const data = fs.readFileSync(resolved);
    setCorsHeaders(res);
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': String(data.length),
      'Cache-Control': 'no-store',
    });
    res.end(data);
    return;
  }

  // ---------------------------------------------------------------------------
  // LIVE 3D LOCAL SESSION API: /api/agents, /hook/agent-event, /api/simulate, SSE
  // ---------------------------------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/agents') {
    sendJson(res, 200, liveAgentHub.getSnapshot());
    return;
  }

  if (req.method === 'POST' && pathname === '/hook/agent-event') {
    try {
      const body = await readJsonBody(req);
      const result = liveAgentHub.applyAgentEvent({
        agentId: body.agentId,
        status: body.status,
        task: body.task,
        source: body.source || 'cli-hook',
      });
      if (!result.ok) {
        sendJson(res, 400, result);
        return;
      }
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 400, {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (req.method === 'POST' && pathname === '/api/simulate') {
    try {
      const body = await readJsonBody(req);
      const result = liveAgentHub.setSimulating(
        typeof body.enabled === 'boolean' ? body.enabled : undefined,
      );
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 400, {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (req.method === 'GET' && pathname === '/api/live-session/stream') {
    setCorsHeaders(res);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write(`event: snapshot\ndata: ${JSON.stringify(liveAgentHub.getSnapshot())}\n\n`);
    liveAgentHub.addSseClient(res);
    const keepAliveTimer = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAliveTimer);
        liveAgentHub.removeSseClient(res);
      }
    }, 15000);
    req.on('close', () => {
      clearInterval(keepAliveTimer);
      liveAgentHub.removeSseClient(res);
    });
    return;
  }

  sendJson(res, 404, { ok: false, error: `Endpoint không tồn tại: ${req.method} ${pathname}` });
});

function cleanup() {
  liveAgentHub.dispose();
  for (const job of antigravityJobs.values()) {
    if (job.proc) {
      killChildTree(job.proc);
    }
  }
  if (managedBackendProc && !managedBackendProc.killed && managedBackendProc.exitCode === null) {
    try {
      managedBackendProc.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

server.listen(PORT, HOST, () => {
  const env = detectCitVoiceEnvironment();
  console.log('==============================================================');
  console.log(` CIT Voice Bridge running at http://${HOST}:${PORT}`);
  console.log(` Target directory : ${CIT_VOICE_DIR} (${env.dirExists ? 'FOUND' : 'MISSING'})`);
  console.log(` Detected mode    : ${env.detectedMode}`);
  console.log(` TTS endpoint     : POST http://localhost:${PORT}/api/tts`);
  console.log('==============================================================');
  if (AUTO_START) {
    const result = startManagedCitVoiceBackend();
    console.log('[auto-start]', result);
  }
});
