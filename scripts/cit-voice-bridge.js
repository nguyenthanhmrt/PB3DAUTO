import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFile } from 'node:child_process';

const PORT = Number(process.env.CIT_VOICE_BRIDGE_PORT || process.env.PORT || 5050);
const HOST = process.env.CIT_VOICE_BRIDGE_HOST || '127.0.0.1';
const CIT_VOICE_DIR = process.env.CIT_VOICE_DIR || 'E:\\New\\SOFT\\cit voice';
const DEFAULT_UPSTREAM_ORIGIN = 'http://127.0.0.1:8001';
const EXPLICIT_UPSTREAM_URL = (process.env.CIT_VOICE_UPSTREAM_URL || '').trim();
const EXPLICIT_ENTRY = (process.env.CIT_VOICE_ENTRY || '').trim();
const AUTO_START = process.env.CIT_VOICE_AUTO_START === '1';

const DEFAULT_EXPORT_DIR = path.resolve(process.cwd(), 'exports');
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

    const incomingFiles = Array.isArray(body?.files) ? body.files : [];
    for (const item of incomingFiles) {
      const safe = resolveSafeChildPath(projectDir, item?.relativePath);
      if (!safe) continue;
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
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      { windowsHide: true, timeout: 30000, maxBuffer: 2 * 1024 * 1024, ...opts },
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
  const safeTimeout = Math.min(900, Math.max(30, Number(body?.timeoutSec) || 300));
  const model = String(body?.model || '').trim();
  const rawTitle = String(body?.title || path.basename(targetDir)).replace(/[\r\n]+/g, ' ').trim();
  const customDirective = String(body?.prompt || '').replace(/[\r\n]+/g, ' ').trim();
  const directive =
    customDirective ||
    `Hay doc file ANTIGRAVITY_HANDOFF.md trong thu muc du an "${rawTitle}", tao va hoan thien ma nguon + unit test day du theo dac ta, chay kiem tra compile/test/build va tom tat ngan gon bang tieng Viet nhung gi da hoan thanh.`;

  const beforeFiles = listWorkspaceFilesWithStats(targetDir);
  const startedAt = Date.now();
  const jobId = `agy-${startedAt}-${Math.random().toString(36).slice(2, 7)}`;

  const args = [
    '--print',
    directive,
    '--mode',
    safeMode,
    '--output-format',
    'text',
    '--print-timeout',
    `${safeTimeout}s`,
    '--add-dir',
    targetDir,
  ];
  if (model) {
    args.push('--model', model);
  }

  let proc;
  try {
    proc = spawn(agyExe, args, {
      cwd: targetDir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Không khởi chạy được tiến trình agy.exe.',
    });
    return;
  }

  const job = {
    id: jobId,
    status: 'running',
    projectDir: targetDir,
    agyPath: agyExe,
    startedAt,
    completedAt: null,
    exitCode: null,
    stdoutTail: '',
    stderrTail: '',
    filesChanged: [],
    proc,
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

  const killWatchdog = setTimeout(() => {
    if (job.status === 'running') {
      job.stderrTail = appendTail(
        job.stderrTail,
        `\n[Bridge] Đã vượt quá thời gian chờ ${safeTimeout + 15}s.`,
        16384,
      );
      killChildTree(proc);
    }
  }, (safeTimeout + 15) * 1000);

  proc.stdout?.on('data', (chunk) => {
    job.stdoutTail = appendTail(job.stdoutTail, chunk.toString('utf8'), 65536);
  });
  proc.stderr?.on('data', (chunk) => {
    job.stderrTail = appendTail(job.stderrTail, chunk.toString('utf8'), 16384);
  });

  proc.on('close', (code) => {
    clearTimeout(killWatchdog);
    const afterFiles = listWorkspaceFilesWithStats(targetDir);
    const changed = [];
    for (const [rel, mtime] of afterFiles.entries()) {
      const prevMtime = beforeFiles.get(rel);
      if (prevMtime === undefined || mtime > Math.max(prevMtime, startedAt - 200)) {
        changed.push(rel);
      }
    }
    job.filesChanged = changed.slice(0, 120);
    job.exitCode = typeof code === 'number' ? code : null;
    job.completedAt = Date.now();
    if (job.status !== 'cancelled') {
      job.status = code === 0 ? 'completed' : 'failed';
    }
    job.proc = null;
    console.log(
      `[agy] Job ${jobId} finished (${job.status}, code=${code}, filesChanged=${job.filesChanged.length})`,
    );
  });

  proc.on('error', (err) => {
    clearTimeout(killWatchdog);
    job.stderrTail = appendTail(job.stderrTail, `\n${err.message}`, 16384);
    if (job.status !== 'cancelled') {
      job.status = 'failed';
    }
    job.completedAt = Date.now();
    job.proc = null;
  });

  console.log(`[agy] Started job ${jobId} (${safeMode}) in ${targetDir}`);
  sendJson(res, 202, {
    ok: true,
    jobId,
    status: 'running',
    agyPath: agyExe,
    projectDir: targetDir,
  });
}

function handleAgyJobStatus(_req, res, jobId) {
  const job = antigravityJobs.get(jobId);
  if (!job) {
    sendJson(res, 404, { ok: false, error: `Không tìm thấy job Antigravity: ${jobId}` });
    return;
  }
  const combinedOutput = (job.stdoutTail || job.stderrTail || '').trim();
  sendJson(res, 200, {
    ok: true,
    jobId: job.id,
    status: job.status,
    projectDir: job.projectDir,
    agyPath: job.agyPath,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    exitCode: job.exitCode,
    output: combinedOutput,
    filesChanged: job.filesChanged,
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

async function handleAntigravityQaCheck(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
    return;
  }

  const rawDir = String(body?.projectDir || '').trim();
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
    }
    checks.push({
      id: 'handoff_doc',
      label: 'Tài liệu bàn giao & đặc tả',
      passed: handoffOk,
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
    }
    checks.push({
      id: 'plan_json',
      label: 'Cấu hình kế hoạch thực thi',
      passed: planOk,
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
    const codeOk = codeFiles.length >= 1;
    const codeDetail = codeOk
      ? `Phát hiện ${codeFiles.length} tệp mã nguồn (${codeFiles.slice(0, 3).join(', ')}${codeFiles.length > 3 ? '...' : ''}).`
      : 'Chưa có tệp mã nguồn thực tế (> 0 byte) trong workspace.';
    if (!codeOk) {
      score -= 35;
      issues.push(codeDetail);
    }
    checks.push({
      id: 'source_files',
      label: 'Tệp mã nguồn sau Bước 6',
      passed: codeOk,
      detail: codeDetail,
    });

    // 4. Quét rò rỉ API key / token chưa che
    const secretHits = [];
    let scannedCount = 0;
    for (const rel of filesMap.keys()) {
      if (scannedCount >= 150) break;
      const ext = path.extname(rel).toLowerCase();
      if (QA_BINARY_EXTENSIONS.has(ext)) continue;
      const fullPath = path.join(targetDir, rel);
      try {
        const st = fs.statSync(fullPath);
        if (st.size === 0 || st.size > 256 * 1024) continue;
        scannedCount += 1;
        const rawText = fs.readFileSync(fullPath, 'utf8').replace(/\[REDACTED_[A-Z0-9_]+\]/g, '');
        for (const pat of QA_SECRET_PATTERNS) {
          if (pat.regex.test(rawText)) {
            secretHits.push(`${rel} (${pat.name})`);
            break;
          }
        }
      } catch {
        // skip unreadable file
      }
    }
    const secretOk = secretHits.length === 0;
    const secretDetail = secretOk
      ? `Đã quét ${scannedCount} tệp: an toàn, không rò rỉ khóa bí mật.`
      : `Phát hiện chuỗi bí mật nghi rò rỉ trong: ${secretHits.slice(0, 3).join(', ')}.`;
    if (!secretOk) {
      score -= 40;
      issues.push(secretDetail);
    }
    checks.push({
      id: 'secret_scan',
      label: 'Quét bảo mật Secret / API Key',
      passed: secretOk,
      detail: secretDetail,
    });

    // 5. Chạy npm test / build nếu dự án có package.json + node_modules
    const pkgPath = path.join(targetDir, 'package.json');
    const nodeModulesPath = path.join(targetDir, 'node_modules');
    let npmOk = true;
    let npmDetail = 'Không có package.json + node_modules trong workspace — bỏ qua kiểm tra npm runtime.';
    let npmScriptRan = '';

    if (fileExists(pkgPath) && fileExists(nodeModulesPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        const scripts = pkg && typeof pkg.scripts === 'object' ? pkg.scripts : {};
        const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
        const ranList = [];

        if (
          typeof scripts.test === 'string' &&
          scripts.test.trim() &&
          !scripts.test.includes('no test specified')
        ) {
          ranList.push('npm test');
          const testRes = await execFileAsync(npmCmd, ['test'], { cwd: targetDir, timeout: 60000 });
          if (!testRes.ok) {
            npmOk = false;
            const errTail = appendTail(testRes.stderr || '', testRes.stdout || '', 600).trim();
            issues.push(`npm test thất bại: ${errTail || `exit code ${testRes.code}`}`);
          }
        }

        if (npmOk && typeof scripts.build === 'string' && scripts.build.trim()) {
          ranList.push('npm run build');
          const buildRes = await execFileAsync(npmCmd, ['run', 'build'], { cwd: targetDir, timeout: 60000 });
          if (!buildRes.ok) {
            npmOk = false;
            const errTail = appendTail(buildRes.stderr || '', buildRes.stdout || '', 600).trim();
            issues.push(`npm run build thất bại: ${errTail || `exit code ${buildRes.code}`}`);
          }
        }

        npmScriptRan = ranList.join(' + ');
        if (ranList.length === 0) {
          npmDetail = 'Đã có package.json + node_modules nhưng chưa khai báo script test/build.';
        } else if (npmOk) {
          npmDetail = `Đã chạy thành công: ${npmScriptRan}.`;
        } else {
          npmDetail = `Kiểm tra lệnh (${npmScriptRan}) gặp lỗi.`;
        }
      } catch (err) {
        npmOk = false;
        npmDetail = `Lỗi đọc package.json / chạy npm: ${err instanceof Error ? err.message : 'unknown'}`;
        issues.push(npmDetail);
      }
    }
    if (!npmOk) {
      score -= 35;
    }
    checks.push({
      id: 'npm_verify',
      label: 'Kiểm chứng npm test / build',
      passed: npmOk,
      detail: npmDetail,
    });

    const clampedScore = Math.max(0, Math.min(100, score));
    const passed = checks.every((c) => c.passed) && issues.length === 0;
    const summary = passed
      ? `QA Đạt (${clampedScore}/100): ${filesMap.size} tệp workspace (${codeFiles.length} tệp mã nguồn), sẵn sàng phát hành GitHub.`
      : `QA Chưa Đạt (${clampedScore}/100): ${issues.join(' | ')}`;

    sendJson(res, 200, {
      ok: true,
      passed,
      score: clampedScore,
      summary,
      checkedAt: Date.now(),
      checks,
      issues,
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

  sendJson(res, 404, { ok: false, error: `Endpoint không tồn tại: ${req.method} ${pathname}` });
});

function cleanup() {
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
