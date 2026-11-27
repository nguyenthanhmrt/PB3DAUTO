import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

function fileExists(targetPath) {
  try {
    return fs.existsSync(targetPath);
  } catch {
    return false;
  }
}

export function slugifyReleaseName(input) {
  return (
    String(input || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'pb3d-app'
  );
}

function escapeXml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeCSharpString(text) {
  return String(text || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function escapePsSingleQuoted(text) {
  return String(text || '').replace(/'/g, "''");
}

function copyDirRecursive(srcDir, destDir, skipNames = new Set()) {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (skipNames.has(entry.name)) continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, skipNames);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function listFilesRecursive(rootDir, extFilter = null) {
  const out = [];
  if (!fileExists(rootDir)) return out;
  function walk(cur) {
    const entries = fs.readdirSync(cur, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '_apk_build') {
          continue;
        }
        walk(full);
      } else if (entry.isFile()) {
        if (!extFilter || entry.name.toLowerCase().endsWith(extFilter)) {
          out.push(full);
        }
      }
    }
  }
  walk(rootDir);
  return out;
}

function findPrebuiltExecutable(projectDir, ext, excludeSubstrings = []) {
  const candidateDirs = [
    path.join(projectDir, 'src-tauri', 'target', 'release'),
    path.join(projectDir, 'dist-electron'),
    path.join(projectDir, 'release'),
    path.join(projectDir, 'bin', 'Release'),
    path.join(projectDir, 'build', 'outputs', 'apk'),
    path.join(projectDir, 'android', 'app', 'build', 'outputs', 'apk'),
    path.join(projectDir, 'dist'),
  ];
  for (const dir of candidateDirs) {
    if (!fileExists(dir)) continue;
    const files = listFilesRecursive(dir, ext);
    for (const f of files) {
      const lowerName = path.basename(f).toLowerCase();
      if (excludeSubstrings.some((ex) => lowerName.includes(ex))) continue;
      return f;
    }
  }
  return null;
}

function detectDotNetCsc() {
  const winDir = process.env.SystemRoot || 'C:\\Windows';
  const roots = [
    path.join(winDir, 'Microsoft.NET', 'Framework64'),
    path.join(winDir, 'Microsoft.NET', 'Framework'),
  ];
  for (const root of roots) {
    if (!fileExists(root)) continue;
    const dirs = fs
      .readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith('v4'))
      .map((d) => d.name)
      .sort()
      .reverse();
    for (const ver of dirs) {
      const candidate = path.join(root, ver, 'csc.exe');
      if (fileExists(candidate)) return candidate;
    }
  }
  return null;
}

function detectAndroidToolchain() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Android', 'Sdk'),
  ].filter(Boolean);

  for (const sdkDir of candidates) {
    if (!fileExists(sdkDir)) continue;
    const btRoot = path.join(sdkDir, 'build-tools');
    const platRoot = path.join(sdkDir, 'platforms');
    if (!fileExists(btRoot) || !fileExists(platRoot)) continue;

    const btVersions = fs
      .readdirSync(btRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
      .reverse();

    let chosenBt = null;
    for (const ver of btVersions) {
      const btDir = path.join(btRoot, ver);
      const aapt2 = path.join(btDir, 'aapt2.exe');
      const d8 = path.join(btDir, 'd8.bat');
      const zipalign = path.join(btDir, 'zipalign.exe');
      const apksigner = path.join(btDir, 'apksigner.bat');
      if (fileExists(aapt2) && fileExists(d8) && fileExists(zipalign) && fileExists(apksigner)) {
        chosenBt = { ver, aapt2, d8, zipalign, apksigner };
        break;
      }
    }
    if (!chosenBt) continue;

    const platVersions = fs
      .readdirSync(platRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith('android-'))
      .map((d) => d.name)
      .sort()
      .reverse();

    let androidJar = null;
    for (const pv of platVersions) {
      const jar = path.join(platRoot, pv, 'android.jar');
      if (fileExists(jar)) {
        androidJar = jar;
        break;
      }
    }
    if (!androidJar) continue;

    return { sdkDir, ...chosenBt, androidJar };
  }
  return null;
}

function findJavaTool(toolName) {
  const candidates = [
    toolName,
    process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', toolName) : '',
  ].filter(Boolean);

  const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
  for (const vendor of ['Java', 'Eclipse Adoptium', 'Microsoft', 'Zulu']) {
    const base = path.join(progFiles, vendor);
    if (!fileExists(base)) continue;
    for (const sub of fs.readdirSync(base, { withFileTypes: true })) {
      if (!sub.isDirectory()) continue;
      candidates.push(path.join(base, sub.name, 'bin', toolName));
    }
  }
  for (const c of candidates) {
    if (c === toolName) continue;
    if (fileExists(c)) return c;
  }
  return toolName;
}

async function compressArchive(execFileAsync, sourcePaths, destZipPath) {
  fs.mkdirSync(path.dirname(destZipPath), { recursive: true });
  if (fileExists(destZipPath)) {
    fs.unlinkSync(destZipPath);
  }
  const literalList = sourcePaths
    .map((p) => `'${escapePsSingleQuoted(p)}'`)
    .join(', ');
  const psCmd = `Compress-Archive -LiteralPath @(${literalList}) -DestinationPath '${escapePsSingleQuoted(destZipPath)}' -Force`;
  return execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCmd],
    { timeout: 60000 },
  );
}

function getNewestMtimeMs(rootDir, skipDirs = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'dist-electron', 'exports', 'releases', '_apk_build'])) {
  let maxMtime = 0;
  const targets = [
    path.join(rootDir, 'src'),
    path.join(rootDir, 'index.html'),
    path.join(rootDir, 'package.json'),
  ];
  try {
    for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
      if (entry.isFile() && /^vite\.config\./i.test(entry.name)) {
        targets.push(path.join(rootDir, entry.name));
      }
    }
  } catch {
    // ignore
  }

  function walk(target) {
    if (!fileExists(target)) return;
    let stat;
    try {
      stat = fs.statSync(target);
    } catch {
      return;
    }
    if (stat.isFile()) {
      if (stat.mtimeMs > maxMtime) maxMtime = stat.mtimeMs;
      return;
    }
    if (stat.isDirectory()) {
      const name = path.basename(target);
      if (skipDirs.has(name)) return;
      let entries;
      try {
        entries = fs.readdirSync(target, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (skipDirs.has(e.name)) continue;
        walk(path.join(target, e.name));
      }
    }
  }

  for (const t of targets) {
    walk(t);
  }
  return maxMtime;
}

function findBuiltWebDir(projectDir) {
  const candidates = [
    path.join(projectDir, 'dist'),
    path.join(projectDir, 'dist', 'renderer'),
    path.join(projectDir, 'build'),
    path.join(projectDir, 'out'),
  ];
  for (const dir of candidates) {
    if (fileExists(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

function isUncompiledSourceHtml(htmlPath) {
  if (!fileExists(htmlPath)) return false;
  try {
    const html = fs.readFileSync(htmlPath, 'utf8');
    return /src\s*=\s*["'](?:\.?\/)?src\/[^"']+\.(?:tsx|ts|jsx)["']/i.test(html);
  } catch {
    return false;
  }
}

function detectBundledNodeServer(projectDir) {
  const pkgPath = path.join(projectDir, 'package.json');
  if (fileExists(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const serverScript = pkg?.scripts?.server;
      if (typeof serverScript === 'string') {
        const m = serverScript.match(/node\s+([^\s&|;]+)/i);
        if (m?.[1]) {
          const rel = m[1].replace(/^["']|["']$/g, '').replace(/\\/g, '/');
          const abs = path.resolve(projectDir, rel);
          if (fileExists(abs)) {
            return rel;
          }
        }
      }
    } catch {
      // ignore malformed package.json
    }
  }
  const fallbacks = ['dist-electron/server/apiServer.js', 'dist/server.js'];
  for (const rel of fallbacks) {
    if (fileExists(path.join(projectDir, rel))) {
      return rel;
    }
  }
  return null;
}

function createFallbackHtmlShell(title, projectDir, targetPlatform, reason = '') {
  let handoffExcerpt = '';
  const handoffPath = path.join(projectDir, 'ANTIGRAVITY_HANDOFF.md');
  if (fileExists(handoffPath)) {
    try {
      handoffExcerpt = fs.readFileSync(handoffPath, 'utf8').slice(0, 2800);
    } catch {
      handoffExcerpt = '';
    }
  }

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeXml(title)}</title>
  <style>
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#0b1220; color:#e2e8f0; display:flex; min-height:100vh; align-items:center; justify-content:center; padding:24px; box-sizing:border-box; }
    .card { max-width:760px; width:100%; background:#111c32; border:1px solid rgba(251,191,36,.45); border-radius:16px; padding:24px; box-shadow:0 20px 50px rgba(0,0,0,.45); }
    h1 { margin:0 0 8px; font-size:22px; color:#fbbf24; }
    .meta { font-size:13px; color:#94a3b8; margin-bottom:12px; }
    .warn { font-size:12.5px; color:#fde68a; background:rgba(245,158,11,.12); border:1px solid rgba(251,191,36,.35); border-radius:10px; padding:10px 12px; margin-bottom:14px; }
    pre { white-space:pre-wrap; word-break:break-word; background:#070d19; border:1px solid rgba(148,163,184,.2); border-radius:10px; padding:14px; font-size:12px; line-height:1.5; max-height:55vh; overflow:auto; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeXml(title)}</h1>
    <div class="meta">Nền tảng đóng gói: ${escapeXml(targetPlatform)} · Web Shell Dự Phòng (PB3DAUTO Release Packager)</div>
    ${reason ? `<div class="warn">${escapeXml(reason)}</div>` : ''}
    <pre>${escapeXml(handoffExcerpt || 'Ứng dụng chưa có bản build giao diện hoàn chỉnh.')}</pre>
  </div>
</body>
</html>
`;
}

async function prepareWebAssets(projectDir, title, targetPlatform, tempWebRoot, execFileAsync, warnings) {
  const pkgPath = path.join(projectDir, 'package.json');
  const rootIndex = path.join(projectDir, 'index.html');
  const nodeModules = path.join(projectDir, 'node_modules');
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  let builtDir = findBuiltWebDir(projectDir);

  if (fileExists(pkgPath)) {
    let pkg = null;
    try {
      pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    } catch {
      pkg = null;
    }

    if (!fileExists(nodeModules)) {
      try {
        const installRes = await execFileAsync(
          npmCmd,
          ['install', '--no-audit', '--no-fund'],
          { cwd: projectDir, timeout: 150000 },
        );
        if (!installRes.ok) {
          const tail = (installRes.stderr || installRes.stdout || installRes.error || '').trim().slice(-240);
          warnings.push(`npm install chưa thành công (${tail || 'lỗi không xác định'}).`);
        }
      } catch (err) {
        warnings.push(`Không thể chạy npm install tự động: ${err instanceof Error ? err.message : 'unknown'}`);
      }
    }

    const newestSrcMtime = getNewestMtimeMs(projectDir);
    const builtIndexMtime = builtDir
      ? fs.statSync(path.join(builtDir, 'index.html')).mtimeMs
      : 0;
    const needsBuild = !builtDir || newestSrcMtime > builtIndexMtime + 500;

    if (pkg?.scripts?.build && fileExists(nodeModules) && needsBuild) {
      try {
        const buildRes = await execFileAsync(npmCmd, ['run', 'build'], {
          cwd: projectDir,
          timeout: 180000,
        });
        if (!buildRes.ok) {
          const tail = (buildRes.stderr || buildRes.stdout || buildRes.error || '').trim().slice(-280);
          warnings.push(`npm run build chưa hoàn tất (${tail || 'build failed'}), kiểm tra cấu hình build.`);
        }
      } catch (err) {
        warnings.push(`Không thể chạy build web tự động: ${err instanceof Error ? err.message : 'unknown'}`);
      }
      builtDir = findBuiltWebDir(projectDir);
    }
  }

  fs.mkdirSync(tempWebRoot, { recursive: true });

  if (builtDir && !isUncompiledSourceHtml(path.join(builtDir, 'index.html'))) {
    copyDirRecursive(builtDir, tempWebRoot);
    return { assetsDir: tempWebRoot, buildMode: 'built-app' };
  }

  if (fileExists(rootIndex) && !isUncompiledSourceHtml(rootIndex)) {
    copyDirRecursive(
      projectDir,
      tempWebRoot,
      new Set(['node_modules', '.git', 'dist', 'exports', 'releases', '_apk_build', 'tests', 'snippets']),
    );
    return { assetsDir: tempWebRoot, buildMode: 'static-html' };
  }

  const fallbackReason = isUncompiledSourceHtml(rootIndex)
    ? 'Phát hiện index.html nguồn chưa biên dịch (/src/main.*) và chưa tạo được dist/index.html sau npm run build — dùng Web Shell dự phòng.'
    : 'Workspace chưa có bản build dist/index.html hoặc index.html tĩnh hợp lệ — đã tạo bản Web Shell tổng hợp từ đặc tả.';
  fs.writeFileSync(
    path.join(tempWebRoot, 'index.html'),
    createFallbackHtmlShell(title, projectDir, targetPlatform, fallbackReason),
    'utf8',
  );
  warnings.push(fallbackReason);
  return { assetsDir: tempWebRoot, buildMode: 'fallback-shell' };
}

async function packageWebTarget({ webAssetsDir, releaseDir, slug, execFileAsync, artifacts, warnings }) {
  const webRoot = path.join(releaseDir, 'web');
  const webDist = path.join(webRoot, 'dist');
  copyDirRecursive(webAssetsDir, webDist);

  const serverScript = `import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

const root = path.resolve(process.cwd(), 'dist');
const mime = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.ico':'image/x-icon' };
const srv = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  let filePath = path.join(root, reqPath === '/' ? 'index.html' : reqPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(root, 'index.html');
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});
srv.listen(4173, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:4173/';
  console.log('Web App running at', url);
  execFile('cmd.exe', ['/c', 'start', '', url]);
});
`;
  fs.writeFileSync(path.join(webRoot, 'serve-web.mjs'), serverScript, 'utf8');
  fs.writeFileSync(
    path.join(webRoot, 'start-web-app.bat'),
    '@echo off\r\ncd /d "%~dp0"\r\nnode serve-web.mjs\r\n',
    'utf8',
  );

  const indexEntry = path.join(webDist, 'index.html');
  if (fileExists(indexEntry)) {
    const stat = fs.statSync(indexEntry);
    artifacts.push({
      kind: 'web_dist',
      platform: 'web',
      label: 'Web Bundle (dist/index.html)',
      fileName: 'web/dist/index.html',
      filePath: indexEntry,
      sizeBytes: stat.size,
      format: 'html-spa',
      verified: stat.size > 0,
    });
  }

  const zipPath = path.join(webRoot, `${slug}-web.zip`);
  const zipRes = await compressArchive(
    execFileAsync,
    [webDist, path.join(webRoot, 'serve-web.mjs'), path.join(webRoot, 'start-web-app.bat')],
    zipPath,
  );
  if (zipRes.ok && fileExists(zipPath)) {
    const stat = fs.statSync(zipPath);
    artifacts.push({
      kind: 'web_zip',
      platform: 'web',
      label: 'Gói Web hoàn chỉnh (.zip)',
      fileName: `${slug}-web.zip`,
      filePath: zipPath,
      sizeBytes: stat.size,
      format: 'zip',
      verified: stat.size > 0,
    });
  } else {
    warnings.push(`Không thể nén gói Web .zip: ${zipRes.error || zipRes.stderr}`);
  }
}

async function packageWindowsTarget({
  projectDir,
  webAssetsDir,
  buildMode,
  releaseDir,
  slug,
  title,
  execFileAsync,
  artifacts,
  warnings,
}) {
  const winRoot = path.join(releaseDir, 'windows');
  fs.mkdirSync(winRoot, { recursive: true });
  const exePath = path.join(winRoot, `${slug}.exe`);

  let usedPrebuilt = false;
  let bundledServerEntry = null;

  const prebuiltExe = findPrebuiltExecutable(projectDir, '.exe', ['unins', 'setup-helper']);
  if (prebuiltExe) {
    fs.copyFileSync(prebuiltExe, exePath);
    usedPrebuilt = true;
  } else {
    const cscPath = detectDotNetCsc();
    const appDir = path.join(winRoot, 'app');
    copyDirRecursive(webAssetsDir, appDir);

    if (buildMode === 'built-app') {
      const detectedServer = detectBundledNodeServer(projectDir);
      if (detectedServer) {
        bundledServerEntry = detectedServer.replace(/\//g, '\\');
        const distElectronSrc = path.join(projectDir, 'dist-electron');
        if (fileExists(distElectronSrc)) {
          copyDirRecursive(distElectronSrc, path.join(winRoot, 'dist-electron'));
        }
        const distWinDir = path.join(winRoot, 'dist');
        copyDirRecursive(webAssetsDir, distWinDir);
        const resourcesSrc = path.join(projectDir, 'resources');
        if (fileExists(resourcesSrc)) {
          copyDirRecursive(resourcesSrc, path.join(winRoot, 'resources'));
        }
        const projPkg = path.join(projectDir, 'package.json');
        if (fileExists(projPkg)) {
          fs.copyFileSync(projPkg, path.join(winRoot, 'package.json'));
        }
      }
    }

    if (cscPath) {
      const csPath = path.join(winRoot, '_Launcher.cs');
      const serverEntryLiteral = bundledServerEntry ? escapeCSharpString(bundledServerEntry) : '';
      const csSource = `using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Threading;

namespace Pb3dDesktopLauncher {
  internal static class Program {
    private static long lastRequestTicks = DateTime.UtcNow.Ticks;

    private static int GetFreePort() {
      TcpListener l = new TcpListener(IPAddress.Loopback, 0);
      l.Start();
      int port = ((IPEndPoint)l.LocalEndpoint).Port;
      l.Stop();
      return port;
    }

    private static string FindNodeExe() {
      string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
      string pfx86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
      List<string> candidates = new List<string>();
      if (!string.IsNullOrEmpty(pf)) candidates.Add(Path.Combine(pf, "nodejs\\\\node.exe"));
      if (!string.IsNullOrEmpty(pfx86)) candidates.Add(Path.Combine(pfx86, "nodejs\\\\node.exe"));
      string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
      foreach (string dir in pathEnv.Split(';')) {
        string d = dir.Trim();
        if (!string.IsNullOrEmpty(d)) candidates.Add(Path.Combine(d, "node.exe"));
      }
      foreach (string c in candidates) {
        try {
          if (File.Exists(c)) return c;
        } catch {}
      }
      return null;
    }

    private static bool WaitForPort(int port, int maxWaitMs) {
      int elapsed = 0;
      while (elapsed < maxWaitMs) {
        try {
          using (TcpClient client = new TcpClient()) {
            client.Connect("127.0.0.1", port);
            return true;
          }
        } catch {
          Thread.Sleep(100);
          elapsed += 100;
        }
      }
      return false;
    }

    private static string GetMime(string ext) {
      switch (ext.ToLowerInvariant()) {
        case ".html": return "text/html; charset=utf-8";
        case ".js":
        case ".mjs": return "application/javascript; charset=utf-8";
        case ".css": return "text/css; charset=utf-8";
        case ".json":
        case ".webmanifest": return "application/json; charset=utf-8";
        case ".svg": return "image/svg+xml";
        case ".png": return "image/png";
        case ".jpg":
        case ".jpeg": return "image/jpeg";
        case ".gif": return "image/gif";
        case ".webp": return "image/webp";
        case ".ico": return "image/x-icon";
        case ".woff": return "font/woff";
        case ".woff2": return "font/woff2";
        case ".ttf": return "font/ttf";
        case ".wasm": return "application/wasm";
        case ".mp3": return "audio/mpeg";
        case ".wav": return "audio/wav";
        default: return "application/octet-stream";
      }
    }

    private static void HandleContext(HttpListenerContext ctx, string appDirFull) {
      Interlocked.Exchange(ref lastRequestTicks, DateTime.UtcNow.Ticks);
      try {
        string rel = Uri.UnescapeDataString(ctx.Request.Url.AbsolutePath.TrimStart('/'));
        if (string.IsNullOrEmpty(rel)) rel = "index.html";
        string combined = Path.GetFullPath(Path.Combine(appDirFull, rel.Replace('/', Path.DirectorySeparatorChar)));
        string full = combined.StartsWith(appDirFull, StringComparison.OrdinalIgnoreCase)
          ? combined
          : Path.Combine(appDirFull, "index.html");
        if (!File.Exists(full)) full = Path.Combine(appDirFull, "index.html");
        if (File.Exists(full)) {
          byte[] bytes = File.ReadAllBytes(full);
          ctx.Response.StatusCode = 200;
          ctx.Response.ContentType = GetMime(Path.GetExtension(full));
          ctx.Response.Headers["Cache-Control"] = "no-store";
          ctx.Response.ContentLength64 = bytes.Length;
          ctx.Response.OutputStream.Write(bytes, 0, bytes.Length);
        } else {
          ctx.Response.StatusCode = 404;
        }
      } catch {
      } finally {
        try { ctx.Response.OutputStream.Close(); } catch {}
      }
    }

    [STAThread]
    private static void Main() {
      string baseDir = AppDomain.CurrentDomain.BaseDirectory;
      string appDir = Path.Combine(baseDir, "app");
      if (!Directory.Exists(appDir)) appDir = baseDir;
      string appDirFull = Path.GetFullPath(appDir);

      int port = GetFreePort();
      string prefix = "http://127.0.0.1:" + port + "/";
      Process nodeProc = null;
      bool nodeServing = false;

      string serverRel = "${serverEntryLiteral}";
      if (!string.IsNullOrEmpty(serverRel)) {
        string serverAbs = Path.Combine(baseDir, serverRel);
        string nodeExe = FindNodeExe();
        if (File.Exists(serverAbs) && !string.IsNullOrEmpty(nodeExe)) {
          try {
            ProcessStartInfo npsi = new ProcessStartInfo(nodeExe, "\\"" + serverAbs + "\\"") {
              WorkingDirectory = baseDir,
              UseShellExecute = false,
              CreateNoWindow = true
            };
            npsi.EnvironmentVariables["PORT"] = port.ToString();
            npsi.EnvironmentVariables["VIVO_API_PORT"] = port.ToString();
            npsi.EnvironmentVariables["APP_PORT"] = port.ToString();
            nodeProc = Process.Start(npsi);
            nodeServing = WaitForPort(port, 6000);
            if (!nodeServing && nodeProc != null && !nodeProc.HasExited) {
              try { nodeProc.Kill(); } catch {}
              nodeProc = null;
            }
          } catch {
            nodeServing = false;
          }
        }
      }

      HttpListener listener = null;
      bool running = true;
      if (!nodeServing) {
        listener = new HttpListener();
        listener.Prefixes.Add(prefix);
        listener.Start();

        Thread serverThread = new Thread(delegate() {
          while (running) {
            try {
              HttpListenerContext ctx = listener.GetContext();
              ThreadPool.QueueUserWorkItem(delegate(object state) {
                HandleContext((HttpListenerContext)state, appDirFull);
              }, ctx);
            } catch {
              if (!running) break;
            }
          }
        });
        serverThread.IsBackground = true;
        serverThread.Start();
      }

      string profileDir = Path.Combine(
        Path.GetTempPath(),
        "pb3d-win-${escapeCSharpString(slug)}-" + Process.GetCurrentProcess().Id.ToString()
      );

      Process browserProc = null;
      try {
        string[] browserCandidates = new[] {
          Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft\\\\Edge\\\\Application\\\\msedge.exe"),
          Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft\\\\Edge\\\\Application\\\\msedge.exe"),
          Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Google\\\\Chrome\\\\Application\\\\chrome.exe"),
          Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Google\\\\Chrome\\\\Application\\\\chrome.exe")
        };
        foreach (string candidate in browserCandidates) {
          if (File.Exists(candidate)) {
            ProcessStartInfo psi = new ProcessStartInfo(
              candidate,
              "--new-window --app=\\"" + prefix + "\\" --user-data-dir=\\"" + profileDir + "\\" --no-first-run"
            ) {
              UseShellExecute = false
            };
            browserProc = Process.Start(psi);
            break;
          }
        }

        DateTime launchStart = DateTime.UtcNow;
        if (browserProc != null) {
          browserProc.WaitForExit();
          double elapsedSec = (DateTime.UtcNow - launchStart).TotalSeconds;
          if (elapsedSec < 3.0) {
            if (nodeServing && nodeProc != null) {
              nodeProc.WaitForExit(900000);
            } else {
              long idleTimeoutTicks = TimeSpan.FromMinutes(10).Ticks;
              while (running && (DateTime.UtcNow.Ticks - Interlocked.Read(ref lastRequestTicks)) < idleTimeoutTicks) {
                Thread.Sleep(1000);
              }
            }
          }
        } else {
          Process.Start(new ProcessStartInfo(prefix) { UseShellExecute = true });
          if (nodeServing && nodeProc != null) {
            nodeProc.WaitForExit(900000);
          } else {
            long idleTimeoutTicks = TimeSpan.FromMinutes(10).Ticks;
            while (running && (DateTime.UtcNow.Ticks - Interlocked.Read(ref lastRequestTicks)) < idleTimeoutTicks) {
              Thread.Sleep(1000);
            }
          }
        }
      } catch {
        try { Process.Start(new ProcessStartInfo(prefix) { UseShellExecute = true }); } catch {}
        Thread.Sleep(60000);
      } finally {
        running = false;
        if (listener != null) {
          try { listener.Stop(); } catch {}
        }
        if (nodeProc != null) {
          try {
            if (!nodeProc.HasExited) nodeProc.Kill();
          } catch {}
        }
        try {
          if (Directory.Exists(profileDir)) Directory.Delete(profileDir, true);
        } catch {}
      }
    }
  }
}
`;
      fs.writeFileSync(csPath, csSource, 'utf8');
      const compileRes = await execFileAsync(
        cscPath,
        ['/nologo', '/target:winexe', '/optimize+', `/out:${exePath}`, '/r:System.dll', csPath],
        { cwd: winRoot, timeout: 45000 },
      );
      try {
        fs.unlinkSync(csPath);
      } catch {
        // ignore cleanup error
      }
      if (!compileRes.ok || !fileExists(exePath)) {
        warnings.push(`Biên dịch .exe thất bại (${compileRes.error || compileRes.stdout || compileRes.stderr})`);
      }
    } else {
      warnings.push('Không tìm thấy csc.exe (.NET Framework) để biên dịch .exe.');
    }
  }

  fs.writeFileSync(
    path.join(winRoot, 'README_WINDOWS.txt'),
    `${title}\r\nChạy trực tiếp ${slug}.exe để mở ứng dụng Windows Desktop.\r\n${bundledServerEntry ? `Đã tích hợp Node backend: ${bundledServerEntry}\r\n` : ''}`,
    'utf8',
  );
  const startBatPath = path.join(winRoot, 'start-windows-app.bat');
  fs.writeFileSync(
    startBatPath,
    `@echo off\r\ncd /d "%~dp0"\r\nstart "" "${slug}.exe"\r\n`,
    'utf8',
  );

  if (fileExists(exePath)) {
    const stat = fs.statSync(exePath);
    const exeNote = usedPrebuilt
      ? 'Biên dịch gốc từ dự án'
      : buildMode === 'fallback-shell'
        ? 'Cảnh báo: Fallback Web Shell (chưa có bản build)'
        : bundledServerEntry
          ? 'Desktop Launcher + Node API Backend + App Bundle'
          : 'Desktop Launcher + Web App Bundle';
    artifacts.push({
      kind: 'windows_exe',
      platform: 'windows',
      label: 'Tệp thực thi Windows (.exe)',
      fileName: `${slug}.exe`,
      filePath: exePath,
      sizeBytes: stat.size,
      format: 'exe',
      verified: stat.size > 0,
      note: exeNote,
    });
  }

  const zipItems = [
    ...(fileExists(exePath) ? [exePath] : []),
    ...(fileExists(path.join(winRoot, 'app')) ? [path.join(winRoot, 'app')] : []),
    ...(fileExists(path.join(winRoot, 'dist-electron')) ? [path.join(winRoot, 'dist-electron')] : []),
    ...(fileExists(path.join(winRoot, 'dist')) ? [path.join(winRoot, 'dist')] : []),
    ...(fileExists(path.join(winRoot, 'resources')) ? [path.join(winRoot, 'resources')] : []),
    ...(fileExists(path.join(winRoot, 'package.json')) ? [path.join(winRoot, 'package.json')] : []),
    startBatPath,
    path.join(winRoot, 'README_WINDOWS.txt'),
  ];
  const winZipPath = path.join(winRoot, `${slug}-windows-portable.zip`);
  if (zipItems.length > 0) {
    const zipRes = await compressArchive(execFileAsync, zipItems, winZipPath);
    if (zipRes.ok && fileExists(winZipPath)) {
      const stat = fs.statSync(winZipPath);
      artifacts.push({
        kind: 'windows_zip',
        platform: 'windows',
        label: 'Gói Windows Portable (.zip)',
        fileName: `${slug}-windows-portable.zip`,
        filePath: winZipPath,
        sizeBytes: stat.size,
        format: 'zip',
        verified: stat.size > 0,
      });
    }
  }
  return { usedPrebuilt };
}

async function packageAndroidTarget({
  projectDir,
  webAssetsDir,
  releaseDir,
  releaseBaseRoot,
  slug,
  title,
  execFileAsync,
  artifacts,
  warnings,
}) {
  const androidOutDir = path.join(releaseDir, 'android');
  fs.mkdirSync(androidOutDir, { recursive: true });
  const finalApkPath = path.join(androidOutDir, `${slug}-android-debug.apk`);

  let builtApkPath = null;
  let usedPrebuiltApk = false;
  const prebuiltApk = findPrebuiltExecutable(projectDir, '.apk', ['unsigned', 'aligned']);
  if (prebuiltApk) {
    fs.copyFileSync(prebuiltApk, finalApkPath);
    builtApkPath = finalApkPath;
    usedPrebuiltApk = true;
  } else {
    const gradlewPath = path.join(projectDir, 'android', 'gradlew.bat');
    if (fileExists(gradlewPath)) {
      const gradleRes = await execFileAsync(gradlewPath, ['assembleDebug'], {
        cwd: path.join(projectDir, 'android'),
        timeout: 180000,
      });
      if (gradleRes.ok) {
        const foundApk = findPrebuiltExecutable(projectDir, '.apk', ['unsigned', 'aligned']);
        if (foundApk) {
          fs.copyFileSync(foundApk, finalApkPath);
          builtApkPath = finalApkPath;
          usedPrebuiltApk = true;
        }
      } else {
        warnings.push(`Gradle assembleDebug chưa thành công — chuyển sang build Android WebView APK bằng Android SDK.`);
      }
    }
  }

  if (!builtApkPath) {
    const toolchain = detectAndroidToolchain();
    const javacCmd = findJavaTool('javac.exe');
    const keytoolCmd = findJavaTool('keytool.exe');

    if (toolchain) {
      const buildDir = path.join(androidOutDir, '_apk_build');
      try {
        if (fileExists(buildDir)) {
          fs.rmSync(buildDir, { recursive: true, force: true });
        }
        const pkgSuffix = slug.replace(/[^a-z0-9]/g, '').slice(0, 18) || 'app';
        const pkgName = `com.pb3d.app_${pkgSuffix}`;
        const pkgRelDir = pkgName.split('.').join(path.sep);

        const resDir = path.join(buildDir, 'res', 'values');
        const assetsWww = path.join(buildDir, 'assets', 'www');
        const srcPkgDir = path.join(buildDir, 'src', pkgRelDir);
        const genDir = path.join(buildDir, 'gen');
        const classesDir = path.join(buildDir, 'classes');
        const dexDir = path.join(buildDir, 'dex');

        fs.mkdirSync(resDir, { recursive: true });
        fs.mkdirSync(assetsWww, { recursive: true });
        fs.mkdirSync(srcPkgDir, { recursive: true });
        fs.mkdirSync(genDir, { recursive: true });
        fs.mkdirSync(classesDir, { recursive: true });
        fs.mkdirSync(dexDir, { recursive: true });

        copyDirRecursive(webAssetsDir, assetsWww);
        const wwwIndex = path.join(assetsWww, 'index.html');
        if (fileExists(wwwIndex)) {
          let html = fs.readFileSync(wwwIndex, 'utf8');
          html = html
            .replace(/\bsrc="\//g, 'src="./')
            .replace(/\bhref="\//g, 'href="./');
          fs.writeFileSync(wwwIndex, html, 'utf8');
        }

        const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="${pkgName}"
    android:versionCode="1"
    android:versionName="1.0.0">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="35" />
    <uses-permission android:name="android.permission.INTERNET" />
    <application
        android:allowBackup="true"
        android:label="@string/app_name"
        android:usesCleartextTraffic="true">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|keyboardHidden">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;
        fs.writeFileSync(path.join(buildDir, 'AndroidManifest.xml'), manifestXml, 'utf8');

        const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${escapeXml(title || slug)}</string>
</resources>
`;
        fs.writeFileSync(path.join(resDir, 'strings.xml'), stringsXml, 'utf8');

        const mainActivityJava = `package ${pkgName};

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;
import java.io.InputStream;

public class MainActivity extends Activity {
    private static final String APP_HOST = "appassets.androidplatform.net";
    private WebView webView;

    private static String guessMime(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".ttf")) return "font/ttf";
        if (lower.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }

    private static String guessEncoding(String mime) {
        if (mime.startsWith("text/") ||
            "application/javascript".equals(mime) ||
            "application/json".equals(mime) ||
            "image/svg+xml".equals(mime)) {
            return "UTF-8";
        }
        return null;
    }

    private WebResourceResponse serveLocalAsset(String rawPath) {
        String rel = rawPath == null ? "" : rawPath;
        while (rel.startsWith("/")) {
            rel = rel.substring(1);
        }
        if (rel.isEmpty()) {
            rel = "index.html";
        }
        if (rel.contains("..")) {
            return null;
        }
        try {
            InputStream stream = getAssets().open("www/" + rel);
            String mime = guessMime(rel);
            return new WebResourceResponse(mime, guessEncoding(mime), stream);
        } catch (IOException notFound) {
            if (!rel.contains(".")) {
                try {
                    InputStream fallback = getAssets().open("www/index.html");
                    return new WebResourceResponse("text/html", "UTF-8", fallback);
                } catch (IOException ignored) {
                    return null;
                }
            }
            return null;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && APP_HOST.equalsIgnoreCase(uri.getHost())) {
                    WebResourceResponse resp = serveLocalAsset(uri.getPath());
                    if (resp != null) {
                        return resp;
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }
        });

        webView.loadUrl("https://" + APP_HOST + "/index.html");
        setContentView(webView);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
`;
        fs.writeFileSync(path.join(srcPkgDir, 'MainActivity.java'), mainActivityJava, 'utf8');

        const compiledResZip = path.join(buildDir, 'compiled_res.zip');
        const unsignedApk = path.join(buildDir, 'unsigned.apk');
        const alignedApk = path.join(buildDir, 'aligned.apk');

        const r1 = await execFileAsync(toolchain.aapt2, ['compile', '--dir', path.join(buildDir, 'res'), '-o', compiledResZip], { cwd: buildDir, timeout: 30000 });
        if (!r1.ok) throw new Error(`aapt2 compile lỗi: ${r1.stderr || r1.error}`);

        const r2 = await execFileAsync(
          toolchain.aapt2,
          [
            'link',
            '-o',
            unsignedApk,
            '-I',
            toolchain.androidJar,
            '--manifest',
            path.join(buildDir, 'AndroidManifest.xml'),
            '--java',
            genDir,
            compiledResZip,
          ],
          { cwd: buildDir, timeout: 45000 },
        );
        if (!r2.ok) throw new Error(`aapt2 link lỗi: ${r2.stderr || r2.error}`);

        const javaFiles = [
          ...listFilesRecursive(genDir, '.java'),
          ...listFilesRecursive(path.join(buildDir, 'src'), '.java'),
        ];
        const r3 = await execFileAsync(
          javacCmd,
          ['-Xlint:-options', '-source', '8', '-target', '8', '-encoding', 'UTF-8', '-classpath', toolchain.androidJar, '-d', classesDir, ...javaFiles],
          { cwd: buildDir, timeout: 45000 },
        );
        if (!r3.ok) throw new Error(`javac lỗi: ${r3.stderr || r3.error}`);

        const classFiles = listFilesRecursive(classesDir, '.class');
        const r4 = await execFileAsync(
          toolchain.d8,
          ['--lib', toolchain.androidJar, '--min-api', '24', '--output', dexDir, ...classFiles],
          { cwd: buildDir, timeout: 45000 },
        );
        if (!r4.ok) throw new Error(`d8 lỗi: ${r4.stderr || r4.error}`);

        const dexFile = path.join(dexDir, 'classes.dex');
        if (!fileExists(dexFile)) throw new Error('d8 không tạo được classes.dex');

        const assetsDir = path.join(buildDir, 'assets');
        const injectDexPs = [
          `Add-Type -AssemblyName System.IO.Compression.FileSystem`,
          `$zip = [System.IO.Compression.ZipFile]::Open('${escapePsSingleQuoted(unsignedApk)}', 'Update')`,
          `$existingDex = $zip.GetEntry('classes.dex'); if ($existingDex) { $existingDex.Delete() }`,
          `[System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, '${escapePsSingleQuoted(dexFile)}', 'classes.dex') | Out-Null`,
          `$assetsRoot = '${escapePsSingleQuoted(assetsDir)}'`,
          `if (Test-Path -LiteralPath $assetsRoot) { Get-ChildItem -LiteralPath $assetsRoot -Recurse -File | ForEach-Object { $rel = 'assets/' + ($_.FullName.Substring($assetsRoot.Length).TrimStart('\\', '/').Replace('\\', '/')); $prev = $zip.GetEntry($rel); if ($prev) { $prev.Delete() }; [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel) | Out-Null } }`,
          `$zip.Dispose()`,
        ].join('; ');
        const r5 = await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', injectDexPs],
          { cwd: buildDir, timeout: 30000 },
        );
        if (!r5.ok) throw new Error(`Đóng gói classes.dex lỗi: ${r5.stderr || r5.error}`);

        const r6 = await execFileAsync(
          toolchain.zipalign,
          ['-f', '-p', '4', unsignedApk, alignedApk],
          { cwd: buildDir, timeout: 30000 },
        );
        if (!r6.ok) throw new Error(`zipalign lỗi: ${r6.stderr || r6.error}`);

        fs.mkdirSync(releaseBaseRoot, { recursive: true });
        const keystorePath = path.join(releaseBaseRoot, '.pb3d-debug.keystore');
        if (!fileExists(keystorePath)) {
          const rk = await execFileAsync(
            keytoolCmd,
            [
              '-genkeypair',
              '-noprompt',
              '-keystore',
              keystorePath,
              '-storepass',
              'android',
              '-alias',
              'androiddebugkey',
              '-keypass',
              'android',
              '-keyalg',
              'RSA',
              '-keysize',
              '2048',
              '-validity',
              '10000',
              '-dname',
              'CN=PB3DAUTO Debug,O=PB3DAUTO,C=VN',
            ],
            { cwd: releaseBaseRoot, timeout: 30000 },
          );
          if (!rk.ok || !fileExists(keystorePath)) {
            throw new Error(`keytool tạo keystore lỗi: ${rk.stderr || rk.error}`);
          }
        }

        const r7 = await execFileAsync(
          toolchain.apksigner,
          [
            'sign',
            '--ks',
            keystorePath,
            '--ks-pass',
            'pass:android',
            '--ks-key-alias',
            'androiddebugkey',
            '--key-pass',
            'pass:android',
            '--out',
            finalApkPath,
            alignedApk,
          ],
          { cwd: buildDir, timeout: 45000 },
        );
        if (!r7.ok || !fileExists(finalApkPath)) {
          throw new Error(`apksigner sign lỗi: ${r7.stderr || r7.error}`);
        }

        const r8 = await execFileAsync(
          toolchain.apksigner,
          ['verify', finalApkPath],
          { cwd: buildDir, timeout: 30000 },
        );
        if (!r8.ok) {
          warnings.push(`apksigner verify cảnh báo: ${r8.stderr || r8.error}`);
        }

        builtApkPath = finalApkPath;
      } catch (err) {
        warnings.push(`Không thể biên dịch APK tự động: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        try {
          if (fileExists(buildDir)) {
            fs.rmSync(buildDir, { recursive: true, force: true });
          }
        } catch {
          // ignore cleanup
        }
      }
    } else {
      warnings.push('Không tìm thấy Android SDK (build-tools + platforms) để biên dịch APK.');
    }
  }

  fs.writeFileSync(
    path.join(androidOutDir, 'INSTALL_APK.txt'),
    `${title}\r\nCài qua USB ADB:\r\n  adb install -r "${slug}-android-debug.apk"\r\nHoặc chép tệp .apk vào điện thoại Android để cài trực tiếp.\r\n`,
    'utf8',
  );

  if (builtApkPath && fileExists(builtApkPath)) {
    const stat = fs.statSync(builtApkPath);
    artifacts.push({
      kind: 'android_apk',
      platform: 'android',
      label: 'Tệp cài đặt Android đã ký (.apk)',
      fileName: `${slug}-android-debug.apk`,
      filePath: builtApkPath,
      sizeBytes: stat.size,
      format: 'apk',
      verified: stat.size > 0,
      note: 'Đã zipalign & ký số bằng apksigner',
    });
  }

  const androidZipPath = path.join(androidOutDir, `${slug}-android-package.zip`);
  const androidZipItems = [
    ...(builtApkPath && fileExists(builtApkPath) ? [builtApkPath] : []),
    path.join(androidOutDir, 'INSTALL_APK.txt'),
  ];
  const azip = await compressArchive(execFileAsync, androidZipItems, androidZipPath);
  if (azip.ok && fileExists(androidZipPath)) {
    const stat = fs.statSync(androidZipPath);
    artifacts.push({
      kind: 'android_zip',
      platform: 'android',
      label: 'Gói phát hành Android (.zip)',
      fileName: `${slug}-android-package.zip`,
      filePath: androidZipPath,
      sizeBytes: stat.size,
      format: 'zip',
      verified: stat.size > 0,
    });
  }
  return { usedPrebuilt: usedPrebuiltApk };
}

export async function packageProjectRelease({
  projectDir,
  outputDir,
  title,
  targetPlatform = 'both',
  deliveryMode = 'disk',
  execFileAsync,
}) {
  const safePlatform =
    targetPlatform === 'android' ||
    targetPlatform === 'windows' ||
    targetPlatform === 'web'
      ? targetPlatform
      : 'both';
  const slug = slugifyReleaseName(title || path.basename(projectDir));
  const resolvedBaseRoot = path.resolve(
    outputDir && String(outputDir).trim()
      ? String(outputDir).trim()
      : path.resolve(process.cwd(), 'releases'),
  );
  const releaseDir =
    path.basename(resolvedBaseRoot) === slug
      ? resolvedBaseRoot
      : path.join(resolvedBaseRoot, slug);

  fs.mkdirSync(releaseDir, { recursive: true });

  const warnings = [];
  const artifacts = [];
  const tempWebStage = path.join(releaseDir, '_web_stage');
  let webBuildMode = 'fallback-shell';
  let usedPrebuiltBinary = false;

  try {
    const webPrepared = await prepareWebAssets(
      projectDir,
      title || slug,
      safePlatform,
      tempWebStage,
      execFileAsync,
      warnings,
    );
    const webAssetsDir = webPrepared.assetsDir;
    webBuildMode = webPrepared.buildMode;

    if (safePlatform === 'web' || safePlatform === 'both') {
      await packageWebTarget({
        webAssetsDir,
        releaseDir,
        slug,
        execFileAsync,
        artifacts,
        warnings,
      });
    }

    if (safePlatform === 'windows' || safePlatform === 'both') {
      const winPkg = await packageWindowsTarget({
        projectDir,
        webAssetsDir,
        buildMode: webBuildMode,
        releaseDir,
        slug,
        title: title || slug,
        execFileAsync,
        artifacts,
        warnings,
      });
      if (winPkg?.usedPrebuilt) usedPrebuiltBinary = true;
    }

    if (safePlatform === 'android' || safePlatform === 'both') {
      const andPkg = await packageAndroidTarget({
        projectDir,
        webAssetsDir,
        releaseDir,
        releaseBaseRoot: resolvedBaseRoot,
        slug,
        title: title || slug,
        execFileAsync,
        artifacts,
        warnings,
      });
      if (andPkg?.usedPrebuilt) usedPrebuiltBinary = true;
    }
  } finally {
    try {
      if (fileExists(tempWebStage)) {
        fs.rmSync(tempWebStage, { recursive: true, force: true });
      }
    } catch {
      // ignore temp cleanup errors
    }
  }

  const effectiveBuildMode = usedPrebuiltBinary ? 'prebuilt-binary' : webBuildMode;
  const packagedAt = Date.now();
  const ok = artifacts.length > 0;
  const artifactNames = artifacts.map((a) => a.fileName).join(', ');
  const summary = ok
    ? effectiveBuildMode === 'fallback-shell'
      ? `Đã đóng gói ${artifacts.length} tệp phát hành (${artifactNames}) tại ${releaseDir} (Cảnh báo: dùng Web Shell dự phòng vì chưa có bản build hoàn chỉnh)`
      : `Đã đóng gói ${artifacts.length} tệp phát hành (${artifactNames}) tại ${releaseDir}`
    : 'Không tạo được gói phát hành nào.';

  const manifest = {
    title: title || slug,
    slug,
    targetPlatform: safePlatform,
    deliveryMode,
    buildMode: effectiveBuildMode,
    projectDir,
    outputDir: releaseDir,
    packagedAt,
    summary,
    artifacts,
    warnings,
  };
  fs.writeFileSync(
    path.join(releaseDir, 'RELEASE_MANIFEST.json'),
    JSON.stringify(manifest, null, 2),
    'utf8',
  );

  const readmeLines = [
    `# Release Package — ${title || slug}`,
    '',
    `- **Nền tảng mục tiêu:** ${safePlatform}`,
    `- **Chế độ build:** ${effectiveBuildMode}`,
    `- **Thư mục lưu:** ${releaseDir}`,
    `- **Thời gian đóng gói:** ${new Date(packagedAt).toLocaleString('vi-VN')}`,
    '',
    '## Tệp đã tạo',
    ...artifacts.map(
      (a) => `- **${a.label}**: \`${a.fileName}\` (${Math.max(1, Math.round(a.sizeBytes / 1024))} KB)`,
    ),
  ];
  fs.writeFileSync(path.join(releaseDir, 'README_RELEASE.md'), readmeLines.join('\n'), 'utf8');

  return {
    ok,
    deliveryMode,
    targetPlatform: safePlatform,
    buildMode: effectiveBuildMode,
    outputDir: releaseDir,
    packagedAt,
    summary,
    artifacts,
    warnings,
  };
}
