import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { packageProjectRelease, slugifyReleaseName } from './release-packager.js';

function fileExists(targetPath) {
  try {
    return Boolean(targetPath) && fs.existsSync(targetPath);
  } catch {
    return false;
  }
}

function defaultExecFileAsync(cmd, args, opts = {}) {
  const isWinBatch = process.platform === 'win32' && /\.(cmd|bat)$/i.test(String(cmd));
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
          timeout: 60000,
          maxBuffer: 4 * 1024 * 1024,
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

function execFileBufferAsync(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    try {
      execFile(
        cmd,
        args,
        {
          windowsHide: true,
          timeout: 30000,
          encoding: 'buffer',
          maxBuffer: 25 * 1024 * 1024,
          ...opts,
        },
        (err, stdout, stderr) => {
          resolve({
            ok: !err,
            buffer: Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout || ''),
            stderr: Buffer.isBuffer(stderr) ? stderr.toString('utf8') : String(stderr || ''),
            error: err ? err.message : '',
          });
        },
      );
    } catch (syncErr) {
      resolve({
        ok: false,
        buffer: Buffer.alloc(0),
        stderr: '',
        error: syncErr instanceof Error ? syncErr.message : String(syncErr),
      });
    }
  });
}

function escapePsSingleQuoted(text) {
  return String(text || '').replace(/'/g, "''");
}

function findInPath(exeName) {
  const pathEnv = process.env.PATH || '';
  for (const dir of pathEnv.split(path.delimiter)) {
    const clean = dir.trim();
    if (!clean) continue;
    const candidate = path.join(clean, exeName);
    if (fileExists(candidate)) return candidate;
  }
  return null;
}

export function parseAdbDevices(stdout) {
  const devices = [];
  const lines = String(stdout || '').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('List of devices') || line.startsWith('*')) continue;
    const m = line.match(/^(\S+)\s+(\S+)(?:\s+(.*))?$/);
    if (!m) continue;
    const serial = m[1];
    const state = m[2];
    const rest = m[3] || '';
    const modelMatch = rest.match(/\bmodel:([^\s]+)/);
    const productMatch = rest.match(/\bproduct:([^\s]+)/);
    const isLoopback = /^127\.0\.0\.1:\d+$/i.test(serial) || /^localhost:\d+$/i.test(serial);
    devices.push({
      serial,
      state,
      kind: serial.startsWith('emulator-') || isLoopback ? 'emulator' : 'physical',
      model: modelMatch ? modelMatch[1].replace(/_/g, ' ') : isLoopback ? 'ApkStart / Local Emulator' : '',
      product: productMatch ? productMatch[1] : '',
    });
  }
  return devices;
}

export function parseAaptBadging(stdout) {
  const text = String(stdout || '');
  const pkgMatch = text.match(
    /package:\s+name='([^']+)'(?:[^\r\n]*versionCode='([^']*)')?(?:[^\r\n]*versionName='([^']*)')?/,
  );
  const actMatch = text.match(/launchable-activity:\s+name='([^']+)'/);
  const labelMatch =
    text.match(/application-label:'([^']*)'/) ||
    text.match(/application-label-[^:]+:'([^']*)'/);
  const sdkMatch = text.match(/sdkVersion:'([^']+)'/);
  const targetSdkMatch = text.match(/targetSdkVersion:'([^']+)'/);

  return {
    packageName: pkgMatch?.[1] || '',
    versionCode: pkgMatch?.[2] || '',
    versionName: pkgMatch?.[3] || '',
    launchableActivity: actMatch?.[1] || '',
    applicationLabel: labelMatch?.[1] || '',
    sdkVersion: sdkMatch?.[1] || '',
    targetSdkVersion: targetSdkMatch?.[1] || '',
  };
}

export function detectHeadlessBrowser() {
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pfx86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pfx86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pfx86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    findInPath('chrome.exe'),
    findInPath('msedge.exe'),
  ].filter(Boolean);

  return candidates.find((p) => fileExists(p)) || null;
}

export function detectAndroidTestTools() {
  const home = os.homedir();
  const localApp = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const sdkCandidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(localApp, 'Android', 'Sdk'),
  ].filter(Boolean);

  const sdkDir = sdkCandidates.find((d) => fileExists(d)) || null;
  const adbPath =
    (sdkDir && fileExists(path.join(sdkDir, 'platform-tools', 'adb.exe'))
      ? path.join(sdkDir, 'platform-tools', 'adb.exe')
      : null) || findInPath('adb.exe');
  const emulatorPath =
    (sdkDir && fileExists(path.join(sdkDir, 'emulator', 'emulator.exe'))
      ? path.join(sdkDir, 'emulator', 'emulator.exe')
      : null) || findInPath('emulator.exe');

  const androidCliCandidates = [
    findInPath('android.exe'),
    path.join(home, 'AppData', 'AndroidCLI', 'android.exe'),
    path.join(localApp, 'AndroidCLI', 'android.exe'),
  ].filter(Boolean);
  const androidCliPath = androidCliCandidates.find((p) => fileExists(p)) || null;

  let buildTools = null;
  if (sdkDir && fileExists(path.join(sdkDir, 'build-tools'))) {
    const versions = fs
      .readdirSync(path.join(sdkDir, 'build-tools'), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
      .reverse();
    for (const ver of versions) {
      const btDir = path.join(sdkDir, 'build-tools', ver);
      const aapt2 = path.join(btDir, 'aapt2.exe');
      const zipalign = path.join(btDir, 'zipalign.exe');
      const apksigner = path.join(btDir, 'apksigner.bat');
      if (fileExists(aapt2) && fileExists(zipalign) && fileExists(apksigner)) {
        buildTools = { version: ver, aapt2, zipalign, apksigner };
        break;
      }
    }
  }

  const systemImages = [];
  if (sdkDir && fileExists(path.join(sdkDir, 'system-images'))) {
    try {
      for (const apiDir of fs.readdirSync(path.join(sdkDir, 'system-images'), { withFileTypes: true })) {
        if (!apiDir.isDirectory()) continue;
        const apiPath = path.join(sdkDir, 'system-images', apiDir.name);
        for (const tagDir of fs.readdirSync(apiPath, { withFileTypes: true })) {
          if (!tagDir.isDirectory()) continue;
          const tagPath = path.join(apiPath, tagDir.name);
          for (const abiDir of fs.readdirSync(tagPath, { withFileTypes: true })) {
            if (abiDir.isDirectory()) {
              systemImages.push(`${apiDir.name}/${tagDir.name}/${abiDir.name}`);
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    sdkDir,
    adbPath,
    emulatorPath,
    androidCliPath,
    buildTools,
    systemImages,
  };
}

async function listAvdsInternal(tools, execFileAsync) {
  const seen = new Set();
  if (tools.emulatorPath) {
    const res = await execFileAsync(tools.emulatorPath, ['-list-avds'], { timeout: 10000 });
    if (res.ok && res.stdout.trim()) {
      for (const raw of res.stdout.split(/\r?\n/)) {
        const line = raw.trim();
        if (line && !line.startsWith('INFO') && !line.startsWith('WARNING')) {
          seen.add(line);
        }
      }
    }
  }
  if (seen.size === 0 && tools.androidCliPath) {
    const res = await execFileAsync(tools.androidCliPath, ['emulator', 'list'], { timeout: 15000 });
    if (res.ok && res.stdout.trim()) {
      for (const raw of res.stdout.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || /^no\s+/i.test(line) || /^available/i.test(line) || line.startsWith('-')) continue;
        const token = line.split(/\s+/)[0].replace(/[:*]+$/, '');
        if (token) seen.add(token);
      }
    }
  }
  return Array.from(seen);
}

export function detectApkStartInstallation({
  customExePath = '',
  customDevice = '',
  appDataDir = '',
} = {}) {
  const probeHostPaths = !appDataDir;
  const home = os.homedir();
  const roamingApp = appDataDir || process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const localApp = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pfx86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

  const dataDir = path.join(roamingApp, 'apkstart');
  const settingsPath = path.join(dataDir, 'settings.json');
  const settingsExists = fileExists(settingsPath);

  let settingsDevice = '';
  let runtimeDir = '';
  let sharedDir = '';
  let adbPath = '';
  if (settingsExists) {
    try {
      const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      settingsDevice = typeof parsed?.device === 'string' ? parsed.device.trim() : '';
      runtimeDir = typeof parsed?.runtime?.dir === 'string' ? parsed.runtime.dir.trim() : '';
      sharedDir = typeof parsed?.sharedDir === 'string' ? parsed.sharedDir.trim() : '';
      adbPath = typeof parsed?.adbPath === 'string' ? parsed.adbPath.trim() : '';
    } catch {
      // ignore malformed settings.json
    }
  }

  const avdPresent =
    fileExists(path.join(dataDir, 'avd', 'apkstart.ini')) ||
    fileExists(path.join(dataDir, 'avd', 'apkstart.avd', 'config.ini'));

  const exeCandidates = [];
  const pushCandidate = (p) => {
    const clean = String(p || '').trim();
    if (clean && !exeCandidates.includes(clean)) exeCandidates.push(clean);
  };

  pushCandidate(customExePath);
  pushCandidate(process.env.APKSTART_EXE_PATH);
  if (runtimeDir) {
    pushCandidate(path.resolve(runtimeDir, '..', '..', 'ApkStart.exe'));
  }
  if (probeHostPaths) {
    pushCandidate(path.join(localApp, 'Programs', 'ApkStart', 'ApkStart.exe'));
    pushCandidate(path.join(localApp, 'ApkStart', 'ApkStart.exe'));
    pushCandidate(path.join(pf, 'ApkStart', 'ApkStart.exe'));
    pushCandidate(path.join(pfx86, 'ApkStart', 'ApkStart.exe'));
    pushCandidate('E:\\ApkStart\\ApkStart.exe');
    pushCandidate('E:\\New\\SOFT\\ApkStart\\ApkStart.exe');

    for (const parent of [path.join(home, 'Downloads'), path.join(home, 'Desktop')]) {
      if (!fileExists(parent)) continue;
      try {
        for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
          if (entry.isDirectory() && /apkstart/i.test(entry.name)) {
            pushCandidate(path.join(parent, entry.name, 'ApkStart.exe'));
          }
        }
      } catch {
        // ignore directory permission issues
      }
    }
  }

  const exePath = exeCandidates.find((p) => fileExists(p)) || '';
  const device = String(customDevice || settingsDevice || '127.0.0.1:5555').trim() || '127.0.0.1:5555';

  return {
    detected: Boolean(exePath || settingsExists),
    exeAvailable: Boolean(exePath),
    exePath,
    dataDir,
    settingsPath: settingsExists ? settingsPath : '',
    device,
    runtimeDir,
    sharedDir,
    adbPath,
    avdPresent,
    adbConnected: false,
    status: exePath ? 'ready' : settingsExists ? 'config-only' : 'not-found',
  };
}

export async function detectTestEnvironment(execFileAsync = defaultExecFileAsync, options = {}) {
  const browserPath = detectHeadlessBrowser();
  const tools = detectAndroidTestTools();
  const apkStart = detectApkStartInstallation({
    customExePath: options?.apkStartPath || '',
    customDevice: options?.apkStartDevice || '',
  });
  const effectiveAdb = tools.adbPath || (fileExists(apkStart.adbPath) ? apkStart.adbPath : null);

  const [avds, adbRes, hyperRes] = await Promise.all([
    listAvdsInternal(tools, execFileAsync),
    effectiveAdb
      ? execFileAsync(effectiveAdb, ['devices', '-l'], { timeout: 10000 })
      : Promise.resolve({ ok: false, stdout: '' }),
    process.platform === 'win32'
      ? execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            '(Get-CimInstance Win32_ComputerSystem).HypervisorPresent',
          ],
          { timeout: 6000 },
        )
      : Promise.resolve({ ok: false, stdout: '' }),
  ]);

  const devices = adbRes.ok ? parseAdbDevices(adbRes.stdout) : [];
  const hypervisorPresent = /true/i.test(hyperRes.stdout || '');
  apkStart.adbConnected = devices.some(
    (d) => d.state === 'device' && d.serial === apkStart.device,
  );

  return {
    checkedAt: Date.now(),
    nodeVersion: process.version,
    browserAvailable: Boolean(browserPath),
    browserPath: browserPath || '',
    androidSdkAvailable: Boolean(tools.sdkDir && tools.buildTools),
    androidCliAvailable: Boolean(tools.androidCliPath),
    adbAvailable: Boolean(effectiveAdb),
    emulatorAvailable: Boolean(tools.emulatorPath),
    hypervisorPresent,
    systemImages: tools.systemImages,
    avds,
    devices,
    apkStart,
  };
}

export async function manageApkStart({
  action = 'status',
  apkStartPath = '',
  device = '',
  apkPath = '',
  packageName = '',
  projectDir = '',
  releaseDir = '',
  title = '',
  execFileAsync = defaultExecFileAsync,
} = {}) {
  const safeAction = String(action || 'status').trim().toLowerCase();
  const tools = detectAndroidTestTools();
  const apkStart = detectApkStartInstallation({
    customExePath: apkStartPath,
    customDevice: device,
  });
  const targetDevice = apkStart.device || '127.0.0.1:5555';
  const adbExe = tools.adbPath || (fileExists(apkStart.adbPath) ? apkStart.adbPath : null);

  const spawnApkStartDetached = (exePath, args = []) => {
    const cleanEnv = { ...process.env };
    delete cleanEnv.ELECTRON_RUN_AS_NODE;
    const child = spawn(exePath, args, {
      cwd: path.dirname(exePath),
      env: cleanEnv,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    return child;
  };

  const readApkStartApps = () => {
    if (!apkStart.dataDir) return [];
    const apps = readJsonSafe(path.join(apkStart.dataDir, 'apps.json'))?.apps;
    return Array.isArray(apps) ? apps : [];
  };

  const scheduleAutoLaunchAfterInstall = (
    exePath,
    pkgName,
    previousUpdatedAt = 0,
    timeoutMs = 120000,
  ) => {
    if (!exePath || !pkgName || !apkStart.dataDir) return false;
    const startedAt = Date.now();
    const threshold = Math.max(previousUpdatedAt, startedAt - 2000);
    const timer = setInterval(() => {
      try {
        const hit = readApkStartApps().find(
          (a) =>
            a &&
            a.package === pkgName &&
            Number(a.updatedAt || a.installedAt || 0) > threshold,
        );
        if (hit) {
          clearInterval(timer);
          spawnApkStartDetached(exePath, ['--launch', pkgName]);
          return;
        }
      } catch {
        // ignore transient apps.json write race
      }
      if (Date.now() - startedAt >= timeoutMs) {
        clearInterval(timer);
      }
    }, 2500);
    timer.unref?.();
    return true;
  };

  const resolveApkMeta = async (targetApk) => {
    if (!targetApk || !fileExists(targetApk) || !tools.buildTools?.aapt2) return {};
    const badgRes = await execFileAsync(tools.buildTools.aapt2, ['dump', 'badging', targetApk], {
      timeout: 15000,
    });
    return badgRes.ok ? parseAaptBadging(badgRes.stdout) : {};
  };

  const checkConnected = async () => {
    if (!adbExe) return { connected: false, devices: [], adbPort: null, serial: targetDevice };
    // ApkStart v0.6+ runs an isolated ADB server on port 5044 (emulator-5554).
    const res5044 = await execFileAsync(adbExe, ['-P', '5044', 'devices', '-l'], { timeout: 6000 });
    const dev5044 = res5044.ok ? parseAdbDevices(res5044.stdout) : [];
    const online5044 = dev5044.filter((d) => d.state === 'device');
    if (online5044.length > 0) {
      const preferred =
        online5044.find((d) => d.serial === targetDevice) ||
        online5044.find((d) => /^emulator-/i.test(d.serial)) ||
        online5044[0];
      apkStart.adbConnected = true;
      return { connected: true, devices: dev5044, adbPort: 5044, serial: preferred.serial };
    }

    const devRes = await execFileAsync(adbExe, ['devices', '-l'], { timeout: 8000 });
    const devices = devRes.ok ? parseAdbDevices(devRes.stdout) : [];
    const connected = devices.some((d) => d.state === 'device' && d.serial === targetDevice);
    apkStart.adbConnected = connected;
    return { connected, devices, adbPort: null, serial: targetDevice };
  };

  if (safeAction === 'status') {
    const { connected, devices, serial } = await checkConnected();
    const activeEndpoint = serial || targetDevice;
    return {
      ok: true,
      action: 'status',
      device: targetDevice,
      apkStart,
      devices,
      message: connected
        ? `ApkStart đã kết nối ADB (${activeEndpoint}).`
        : apkStart.exeAvailable
          ? `Tìm thấy ApkStart tại ${apkStart.exePath} (${targetDevice}).`
          : apkStart.settingsPath
            ? `Đã thấy cấu hình ApkStart (${apkStart.settingsPath}) nhưng chưa thấy ApkStart.exe — hãy mở ApkStart hoặc chỉ định đường dẫn trong Cài đặt.`
            : 'Chưa phát hiện ApkStart trên máy.',
    };
  }

  if (safeAction === 'connect') {
    if (!adbExe) {
      return {
        ok: false,
        action: 'connect',
        device: targetDevice,
        apkStart,
        message: 'Không tìm thấy adb.exe trong Android SDK để kết nối ApkStart.',
      };
    }
    const initial = await checkConnected();
    if (initial.connected) {
      return {
        ok: true,
        action: 'connect',
        device: targetDevice,
        apkStart,
        devices: initial.devices,
        output: `${initial.serial} online`,
        message: `Đã kết nối ADB tới ApkStart (${initial.serial}).`,
      };
    }
    const connRes = await execFileAsync(adbExe, ['connect', targetDevice], { timeout: 10000 });
    const { connected, devices, serial } = await checkConnected();
    return {
      ok: connected,
      action: 'connect',
      device: targetDevice,
      apkStart,
      devices,
      output: (connRes.stdout || connRes.stderr || connRes.error).trim(),
      message: connected
        ? `Đã kết nối ADB tới ApkStart (${serial || targetDevice}).`
        : `Chưa kết nối được ApkStart (${targetDevice}): ${(connRes.stdout || connRes.stderr || 'Hãy mở ApkStart trước rồi thử lại').trim().slice(0, 200)}`,
    };
  }

  if (safeAction === 'start') {
    const initial = await checkConnected();
    if (initial.connected) {
      return {
        ok: true,
        action: 'start',
        device: targetDevice,
        apkStart,
        devices: initial.devices,
        message: `ApkStart đang chạy và kết nối sẵn ADB (${initial.serial || targetDevice}).`,
      };
    }

    if (apkStart.exeAvailable) {
      try {
        spawnApkStartDetached(apkStart.exePath, []);
      } catch (err) {
        return {
          ok: false,
          action: 'start',
          device: targetDevice,
          apkStart,
          message: `Không mở được ApkStart.exe: ${err instanceof Error ? err.message : String(err)}`,
        };
      }

      const deadline = Date.now() + 15000;
      let latest = { connected: false, devices: [], serial: targetDevice };
      while (Date.now() < deadline && adbExe) {
        latest = await checkConnected();
        if (latest.connected) break;
        await execFileAsync(adbExe, ['connect', targetDevice], { timeout: 5000 });
        latest = await checkConnected();
        if (latest.connected) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
      return {
        ok: true,
        action: 'start',
        device: targetDevice,
        apkStart,
        devices: latest.devices,
        message: latest.connected
          ? `Đã mở ApkStart và kết nối ADB (${latest.serial || targetDevice}).`
          : `Đã khởi chạy ApkStart (${apkStart.exePath}). Đang chờ hoàn tất khởi động ADB tại ${targetDevice}...`,
      };
    }

    if (adbExe) {
      await execFileAsync(adbExe, ['connect', targetDevice], { timeout: 8000 });
      const retry = await checkConnected();
      if (retry.connected) {
        return {
          ok: true,
          action: 'start',
          device: targetDevice,
          apkStart,
          devices: retry.devices,
          message: `Đã kết nối ApkStart đang chạy sẵn (${retry.serial || targetDevice}).`,
        };
      }
    }

    return {
      ok: false,
      action: 'start',
      device: targetDevice,
      apkStart,
      message: apkStart.settingsPath
        ? `Đã liên kết cấu hình ApkStart tại ${apkStart.dataDir}, nhưng chưa tìm thấy ApkStart.exe ở đường dẫn cũ (${apkStart.runtimeDir || 'Downloads'}). Hãy mở ApkStart thủ công hoặc nhập đường dẫn ApkStart.exe trong Cài đặt.`
        : 'Chưa tìm thấy ApkStart.exe. Hãy nhập đường dẫn ApkStart.exe trong Cài đặt.',
    };
  }

  if (safeAction === 'launch-apk') {
    let resolvedPkg = String(packageName || '').trim();
    const resolvedProjectDir = projectDir ? path.resolve(projectDir) : '';
    const resolvedTitle = String(title || (resolvedProjectDir ? path.basename(resolvedProjectDir) : '')).trim();
    const slug = resolvedTitle ? slugifyReleaseName(resolvedTitle) : '';
    const resolvedReleaseDir = releaseDir
      ? path.resolve(releaseDir)
      : slug
        ? path.resolve(process.cwd(), 'releases', slug)
        : '';

    const candidateApk = apkPath
      ? path.resolve(apkPath)
      : resolvedProjectDir || resolvedReleaseDir
        ? findApkArtifact(resolvedProjectDir, resolvedReleaseDir, slug || 'app')
        : '';

    if (!resolvedPkg && candidateApk && fileExists(candidateApk)) {
      const meta = await resolveApkMeta(candidateApk);
      resolvedPkg = String(meta.packageName || '').trim();
    }

    if (!resolvedPkg) {
      const apps = readApkStartApps();
      if (slug) {
        const cleanSlug = slug.replace(/[^a-z0-9]/gi, '').toLowerCase();
        const hit = apps.find(
          (a) =>
            String(a?.package || '').toLowerCase().includes(cleanSlug) ||
            slugifyReleaseName(a?.label || '') === slug,
        );
        if (hit?.package) resolvedPkg = String(hit.package).trim();
      } else if (apps.length === 1 && apps[0]?.package) {
        resolvedPkg = String(apps[0].package).trim();
      }
    }

    if (!resolvedPkg) {
      return {
        ok: false,
        action: 'launch-apk',
        device: targetDevice,
        apkStart,
        message: 'Chưa xác định được packageName của APK để mở giao diện trong ApkStart.',
      };
    }

    if (!apkStart.exeAvailable) {
      return {
        ok: false,
        action: 'launch-apk',
        packageName: resolvedPkg,
        device: targetDevice,
        apkStart,
        message: 'Chưa tìm thấy ApkStart.exe trên đĩa để mở giao diện ứng dụng.',
      };
    }

    try {
      spawnApkStartDetached(apkStart.exePath, ['--launch', resolvedPkg]);
      return {
        ok: true,
        action: 'launch-apk',
        packageName: resolvedPkg,
        device: targetDevice,
        apkStart,
        message: `Đã gửi lệnh mở giao diện ${resolvedPkg} bằng ApkStart (--launch).`,
      };
    } catch (err) {
      return {
        ok: false,
        action: 'launch-apk',
        packageName: resolvedPkg,
        device: targetDevice,
        apkStart,
        message: `Không mở được ${resolvedPkg} qua ApkStart: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (safeAction === 'install-apk') {
    const resolvedProjectDir = projectDir ? path.resolve(projectDir) : '';
    const resolvedTitle = String(title || (resolvedProjectDir ? path.basename(resolvedProjectDir) : 'app')).trim();
    const slug = slugifyReleaseName(resolvedTitle);
    const resolvedReleaseDir = releaseDir
      ? path.resolve(releaseDir)
      : path.resolve(process.cwd(), 'releases', slug);

    let targetApk = apkPath ? path.resolve(apkPath) : findApkArtifact(resolvedProjectDir, resolvedReleaseDir, slug);
    if ((!targetApk || !fileExists(targetApk)) && resolvedProjectDir && fileExists(resolvedProjectDir)) {
      await packageProjectRelease({
        projectDir: resolvedProjectDir,
        outputDir: path.dirname(resolvedReleaseDir),
        title: resolvedTitle,
        targetPlatform: 'android',
        deliveryMode: 'disk',
        execFileAsync,
      });
      targetApk = findApkArtifact(resolvedProjectDir, resolvedReleaseDir, slug);
    }

    if (!targetApk || !fileExists(targetApk)) {
      return {
        ok: false,
        action: 'install-apk',
        device: targetDevice,
        apkStart,
        message: 'Chưa tìm thấy tệp .apk để nạp sang ApkStart (hãy đóng gói Android trước).',
      };
    }

    if (apkStart.sharedDir && fileExists(apkStart.sharedDir)) {
      try {
        fs.copyFileSync(targetApk, path.join(apkStart.sharedDir, path.basename(targetApk)));
      } catch {
        // best-effort copy into ApkStartShared
      }
    }

    const meta = await resolveApkMeta(targetApk);

    if (adbExe) {
      let devCheck = await checkConnected();
      if (!devCheck.connected) {
        await execFileAsync(adbExe, ['connect', targetDevice], { timeout: 6000 });
        devCheck = await checkConnected();
      }
      if (devCheck.connected) {
        const portArgs = devCheck.adbPort ? ['-P', String(devCheck.adbPort)] : [];
        const targetSerial = devCheck.serial || targetDevice;
        const instRes = await execFileAsync(adbExe, [...portArgs, '-s', targetSerial, 'install', '-r', targetApk], {
          timeout: 90000,
        });
        let launchInfo = '';
        if (instRes.ok) {
          if (apkStart.exeAvailable && meta.packageName) {
            const apps = readApkStartApps();
            const isRegistered = apps.some((a) => a && a.package === meta.packageName);
            if (isRegistered) {
              spawnApkStartDetached(apkStart.exePath, ['--launch', meta.packageName]);
              launchInfo = ` & đã mở cửa sổ ${meta.packageName} qua ApkStart`;
            } else {
              spawnApkStartDetached(apkStart.exePath, [targetApk]);
              scheduleAutoLaunchAfterInstall(apkStart.exePath, meta.packageName, 0);
              if (meta.launchableActivity) {
                await execFileAsync(
                  adbExe,
                  [...portArgs, '-s', targetSerial, 'shell', 'am', 'start', '-W', '-n', `${meta.packageName}/${meta.launchableActivity}`],
                  { timeout: 25000 },
                );
              }
              launchInfo = ` & đã nạp ${meta.packageName} và hẹn tự mở giao diện trên ApkStart`;
            }
          } else if (meta.packageName && meta.launchableActivity) {
            await execFileAsync(
              adbExe,
              [...portArgs, '-s', targetSerial, 'shell', 'am', 'start', '-W', '-n', `${meta.packageName}/${meta.launchableActivity}`],
              { timeout: 25000 },
            );
            launchInfo = ` & đã mở ${meta.packageName}`;
          }
        }
        return {
          ok: instRes.ok,
          action: 'install-apk',
          device: targetSerial,
          apkPath: targetApk,
          packageName: meta.packageName || undefined,
          apkStart,
          devices: devCheck.devices,
          message: instRes.ok
            ? `Đã cài ${path.basename(targetApk)} lên ApkStart (${targetSerial})${launchInfo}.`
            : `Cài APK lên ApkStart thất bại: ${(instRes.stderr || instRes.stdout || instRes.error).slice(0, 200)}`,
        };
      }
    }

    if (apkStart.exeAvailable) {
      try {
        const prevApp = meta.packageName
          ? readApkStartApps().find((a) => a && a.package === meta.packageName)
          : null;
        const prevUpdatedAt = Number(prevApp?.updatedAt || prevApp?.installedAt || 0);
        spawnApkStartDetached(apkStart.exePath, [targetApk]);
        const scheduled = meta.packageName
          ? scheduleAutoLaunchAfterInstall(apkStart.exePath, meta.packageName, prevUpdatedAt)
          : false;
        return {
          ok: true,
          action: 'install-apk',
          device: targetDevice,
          apkPath: targetApk,
          packageName: meta.packageName || undefined,
          apkStart,
          message: scheduled
            ? `Đã gửi ${path.basename(targetApk)} vào ApkStart và hẹn tự động mở giao diện ${meta.packageName} ngay khi cài xong.`
            : `Đã gửi ${path.basename(targetApk)} mở trực tiếp bằng ApkStart (${apkStart.exePath}).`,
        };
      } catch (err) {
        return {
          ok: false,
          action: 'install-apk',
          device: targetDevice,
          apkStart,
          message: `Không mở được APK qua ApkStart.exe: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    return {
      ok: false,
      action: 'install-apk',
      device: targetDevice,
      apkPath: targetApk,
      apkStart,
      message: `Chưa kết nối được ApkStart tại ${targetDevice} và chưa có ApkStart.exe trên đĩa. Hãy mở ApkStart rồi bấm Kết nối ADB hoặc chọn đường dẫn ApkStart.exe trong Cài đặt.`,
    };
  }

  return { ok: false, action: safeAction, device: targetDevice, apkStart, message: `Hành động ApkStart không hợp lệ: ${safeAction}` };
}

export async function manageAndroidEmulator({
  action,
  profile = 'medium_phone',
  device = '',
  serial = '',
  headless = true,
  execFileAsync = defaultExecFileAsync,
}) {
  const tools = detectAndroidTestTools();
  const safeAction = String(action || 'list').trim().toLowerCase();

  if (safeAction === 'list') {
    const avds = await listAvdsInternal(tools, execFileAsync);
    const adbRes = tools.adbPath
      ? await execFileAsync(tools.adbPath, ['devices', '-l'], { timeout: 10000 })
      : { ok: false, stdout: '' };
    return {
      ok: true,
      action: 'list',
      avds,
      devices: adbRes.ok ? parseAdbDevices(adbRes.stdout) : [],
      message: avds.length > 0 ? `Tìm thấy ${avds.length} AVD: ${avds.join(', ')}` : 'Chưa có AVD nào trên máy.',
    };
  }

  if (safeAction === 'create') {
    if (!tools.androidCliPath) {
      return { ok: false, action: 'create', avds: [], message: 'Không tìm thấy android.exe để tạo AVD tự động.' };
    }
    const chosenProfile = String(profile || 'medium_phone').trim() || 'medium_phone';
    const res = await execFileAsync(
      tools.androidCliPath,
      ['emulator', 'create', chosenProfile],
      { timeout: 180000 },
    );
    const avds = await listAvdsInternal(tools, execFileAsync);
    const ok = res.ok && avds.length > 0;
    return {
      ok,
      action: 'create',
      avds,
      createdDevice: avds[avds.length - 1] || '',
      output: (res.stdout || res.stderr || '').trim().slice(-600),
      message: ok
        ? `Đã tạo thành công thiết bị ảo (${avds[avds.length - 1] || chosenProfile}).`
        : `Tạo AVD (${chosenProfile}) thất bại: ${(res.stderr || res.stdout || res.error).trim().slice(0, 240)}`,
    };
  }

  if (safeAction === 'start') {
    if (!tools.androidCliPath && !tools.emulatorPath) {
      return { ok: false, action: 'start', message: 'Không tìm thấy android.exe hoặc emulator.exe.' };
    }
    const avds = await listAvdsInternal(tools, execFileAsync);
    const targetAvd = String(device || avds[0] || '').trim();
    if (!targetAvd) {
      return { ok: false, action: 'start', message: 'Chưa có AVD để khởi động. Hãy tạo AVD trước.' };
    }

    if (tools.emulatorPath) {
      const emuArgs = [
        '-avd',
        targetAvd,
        '-no-snapshot-load',
        '-no-boot-anim',
        ...(headless ? ['-no-window'] : []),
      ];
      const proc = spawn(tools.emulatorPath, emuArgs, {
        detached: true,
        stdio: 'ignore',
        windowsHide: Boolean(headless),
      });
      proc.unref();
    } else if (tools.androidCliPath) {
      const args = ['emulator', 'start', ...(headless ? ['--headless'] : []), targetAvd];
      const startRes = await execFileAsync(tools.androidCliPath, args, { timeout: 240000 });
      if (!startRes.ok) {
        return {
          ok: false,
          action: 'start',
          device: targetAvd,
          output: (startRes.stderr || startRes.stdout || startRes.error).trim().slice(-600),
          message: `Không thể khởi động máy ảo ${targetAvd}: ${(startRes.stderr || startRes.stdout || startRes.error).trim().slice(0, 240)}`,
        };
      }
    }

    let resolvedSerial = '';
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline && tools.adbPath) {
      const devRes = await execFileAsync(tools.adbPath, ['devices', '-l'], { timeout: 8000 });
      const onlineEmu = parseAdbDevices(devRes.stdout).find(
        (d) => d.kind === 'emulator' && d.state === 'device',
      );
      if (onlineEmu) {
        const bootRes = await execFileAsync(
          tools.adbPath,
          ['-s', onlineEmu.serial, 'shell', 'getprop', 'sys.boot_completed'],
          { timeout: 6000 },
        );
        if (bootRes.ok && bootRes.stdout.trim() === '1') {
          resolvedSerial = onlineEmu.serial;
          break;
        }
      }
      await new Promise((r) => setTimeout(r, 1500));
    }

    return {
      ok: Boolean(resolvedSerial),
      action: 'start',
      device: targetAvd,
      serial: resolvedSerial,
      message: resolvedSerial
        ? `Máy ảo ${targetAvd} (${resolvedSerial}) đã khởi động hoàn tất.`
        : `Máy ảo ${targetAvd} chưa sẵn sàng ADB trong thời gian chờ.`,
    };
  }

  if (safeAction === 'stop') {
    const targetAvd = String(device || '').trim();
    if (tools.androidCliPath && targetAvd) {
      await execFileAsync(tools.androidCliPath, ['emulator', 'stop', targetAvd], { timeout: 30000 });
    }
    if (tools.adbPath && serial) {
      await execFileAsync(tools.adbPath, ['-s', serial, 'emu', 'kill'], { timeout: 15000 });
    } else if (tools.adbPath) {
      const devRes = await execFileAsync(tools.adbPath, ['devices', '-l'], { timeout: 8000 });
      for (const d of parseAdbDevices(devRes.stdout)) {
        if (d.kind === 'emulator') {
          await execFileAsync(tools.adbPath, ['-s', d.serial, 'emu', 'kill'], { timeout: 15000 });
        }
      }
    }
    return {
      ok: true,
      action: 'stop',
      device: targetAvd,
      message: `Đã tắt máy ảo Android${targetAvd ? ` (${targetAvd})` : ''}.`,
    };
  }

  return { ok: false, action: safeAction, message: `Hành động không hợp lệ: ${safeAction}` };
}

function getFreeTcpPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function detectBuiltWebDir(projectDir) {
  const candidates = [
    path.join(projectDir, 'dist'),
    path.join(projectDir, 'dist', 'renderer'),
    path.join(projectDir, 'build'),
    path.join(projectDir, 'out'),
  ];
  return candidates.find((d) => fileExists(path.join(d, 'index.html'))) || null;
}

function detectProjectNodeServer(projectDir) {
  const pkgPath = path.join(projectDir, 'package.json');
  if (fileExists(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const serverScript = pkg?.scripts?.server;
      if (typeof serverScript === 'string') {
        const m = serverScript.match(/node\s+([^\s&|;]+)/i);
        if (m?.[1]) {
          const rel = m[1].replace(/^["']|["']$/g, '');
          const abs = path.resolve(projectDir, rel);
          if (fileExists(abs)) return abs;
        }
      }
    } catch {
      // ignore
    }
  }
  for (const rel of ['dist-electron/server/apiServer.js', 'dist/server.js']) {
    const abs = path.join(projectDir, rel);
    if (fileExists(abs)) return abs;
  }
  return null;
}

function startStaticHttpServer(rootDir, port) {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.ico': 'image/x-icon',
    '.wasm': 'application/wasm',
  };
  const rootFull = path.resolve(rootDir);
  const srv = http.createServer((req, res) => {
    const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    let filePath = path.resolve(rootFull, rel);
    if (!filePath.startsWith(rootFull) || !fileExists(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(rootFull, 'index.html');
    }
    if (!fileExists(filePath)) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve, reject) => {
    srv.on('error', reject);
    srv.listen(port, '127.0.0.1', () => resolve(srv));
  });
}

async function waitForHttpReady(url, maxWaitMs = 8000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    try {
      const resp = await fetch(url);
      if (resp.ok) return resp;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
}

export async function runLocalMachineSuite({
  projectDir,
  releaseDir,
  slug,
  title,
  reportDir,
  execFileAsync = defaultExecFileAsync,
  onProgress,
  skipBuild = false,
}) {
  const startedAt = Date.now();
  const checks = [];
  const screenshots = [];
  const pkgPath = path.join(projectDir, 'package.json');
  const tsconfigPath = path.join(projectDir, 'tsconfig.json');
  const nodeModulesPath = path.join(projectDir, 'node_modules');
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';

  fs.mkdirSync(reportDir, { recursive: true });

  let pkg = null;
  if (fileExists(pkgPath)) {
    try {
      pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    } catch {
      pkg = null;
    }
  }

  // 1. TypeScript typecheck
  if (fileExists(pkgPath) && fileExists(tsconfigPath)) {
    onProgress?.('Trên máy: Đang kiểm tra TypeScript (tsc --noEmit)...');
    if (!fileExists(nodeModulesPath)) {
      await execFileAsync(npmCmd, ['install', '--no-audit', '--no-fund'], {
        cwd: projectDir,
        timeout: 150000,
      });
    }
    const t0 = Date.now();
    const tscRes = await execFileAsync(npxCmd, ['tsc', '--noEmit'], {
      cwd: projectDir,
      timeout: 120000,
    });
    checks.push({
      id: 'local_typecheck',
      label: 'Kiểm tra kiểu TypeScript (tsc --noEmit)',
      passed: tscRes.ok,
      durationMs: Date.now() - t0,
      severity: tscRes.ok ? undefined : 'error',
      detail: tscRes.ok
        ? 'Biên dịch kiểu TypeScript sạch, 0 lỗi.'
        : `tsc --noEmit thất bại: ${(tscRes.stdout || tscRes.stderr || tscRes.error).trim().slice(0, 260)}`,
      rawOutput: tscRes.ok ? undefined : (tscRes.stdout || tscRes.stderr).slice(0, 1000),
    });
  }

  // 2. Unit tests
  const testScript = pkg?.scripts?.test;
  if (
    fileExists(pkgPath) &&
    typeof testScript === 'string' &&
    testScript.trim() &&
    !testScript.includes('no test specified') &&
    fileExists(nodeModulesPath)
  ) {
    onProgress?.('Trên máy: Đang chạy Unit Test (npm test)...');
    const t0 = Date.now();
    const testRes = await execFileAsync(npmCmd, ['test'], {
      cwd: projectDir,
      timeout: 120000,
    });
    checks.push({
      id: 'local_unit_tests',
      label: 'Chạy bộ Unit Test trên máy (npm test)',
      passed: testRes.ok,
      durationMs: Date.now() - t0,
      severity: testRes.ok ? undefined : 'error',
      detail: testRes.ok
        ? 'Toàn bộ unit/integration tests trên máy đều PASS.'
        : `npm test thất bại: ${(testRes.stderr || testRes.stdout || testRes.error).trim().slice(0, 260)}`,
      rawOutput: testRes.ok ? undefined : (testRes.stdout || testRes.stderr).slice(-1000),
    });
  }

  // 3. Build check
  if (
    fileExists(pkgPath) &&
    typeof pkg?.scripts?.build === 'string' &&
    pkg.scripts.build.trim() &&
    !skipBuild &&
    fileExists(nodeModulesPath)
  ) {
    onProgress?.('Trên máy: Đang chạy build sản phẩm (npm run build)...');
    const t0 = Date.now();
    const buildRes = await execFileAsync(npmCmd, ['run', 'build'], {
      cwd: projectDir,
      timeout: 180000,
    });
    checks.push({
      id: 'local_build',
      label: 'Build mã nguồn sản phẩm (npm run build)',
      passed: buildRes.ok,
      durationMs: Date.now() - t0,
      severity: buildRes.ok ? undefined : 'critical',
      detail: buildRes.ok
        ? 'Build thành công đầu ra thực thi.'
        : `npm run build thất bại: ${(buildRes.stderr || buildRes.stdout || buildRes.error).trim().slice(0, 260)}`,
      rawOutput: buildRes.ok ? undefined : (buildRes.stderr || buildRes.stdout).slice(-1000),
    });
  }

  // 4. Windows .exe verification
  if (process.platform === 'win32') {
    onProgress?.('Trên máy: Đang kiểm chứng tệp thực thi Windows (.exe)...');
    const t0 = Date.now();
    let exePath = path.join(releaseDir, 'windows', `${slug}.exe`);
    if (!fileExists(exePath)) {
      await packageProjectRelease({
        projectDir,
        outputDir: path.dirname(releaseDir),
        title,
        targetPlatform: 'windows',
        deliveryMode: 'disk',
        execFileAsync,
      });
    }
    let exeOk = false;
    let exeDetail = `Không tìm thấy tệp thực thi Windows tại ${exePath}`;
    if (fileExists(exePath)) {
      const st = fs.statSync(exePath);
      const fd = fs.openSync(exePath, 'r');
      const header = Buffer.alloc(2);
      fs.readSync(fd, header, 0, 2, 0);
      fs.closeSync(fd);
      const isPe = header[0] === 0x4d && header[1] === 0x5a; // 'MZ'
      exeOk = st.size > 4096 && isPe;
      exeDetail = exeOk
        ? `Xác thực PE/MZ hợp lệ: ${path.basename(exePath)} (${Math.round(st.size / 1024)} KB).`
        : `Tệp ${path.basename(exePath)} không hợp lệ (size=${st.size}, PE=${isPe}).`;
    }
    checks.push({
      id: 'local_windows_exe',
      label: 'Kiểm chứng tệp thực thi Windows (.exe)',
      passed: exeOk,
      durationMs: Date.now() - t0,
      severity: exeOk ? undefined : 'error',
      detail: exeDetail,
    });
  }

  // 5. Local runtime HTTP / Node API + Headless Browser verification
  let serverProc = null;
  let staticServer = null;
  let tempBrowserProfile = null;
  try {
    const port = await getFreeTcpPort();
    const baseUrl = `http://127.0.0.1:${port}/`;
    const nodeServerEntry = detectProjectNodeServer(projectDir);
    const builtWebDir = detectBuiltWebDir(projectDir);
    const rootHtml = fileExists(path.join(projectDir, 'index.html')) ? projectDir : null;
    let serveRoot = builtWebDir;

    if (!serveRoot && fileExists(path.join(releaseDir, 'windows', 'app', 'index.html'))) {
      serveRoot = path.join(releaseDir, 'windows', 'app');
    } else if (!serveRoot && rootHtml) {
      serveRoot = rootHtml;
    }

    let runtimeStarted = false;
    let runtimeModeLabel = '';

    onProgress?.('Trên máy: Đang khởi chạy server cục bộ kiểm tra HTTP & API...');
    const tHttp = Date.now();
    if (nodeServerEntry) {
      serverProc = spawn(process.execPath, [nodeServerEntry], {
        cwd: projectDir,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          PORT: String(port),
          VIVO_API_PORT: String(port),
          APP_PORT: String(port),
        },
      });
      const resp = await waitForHttpReady(baseUrl, 8000);
      if (resp) {
        runtimeStarted = true;
        runtimeModeLabel = `Node Server (${path.relative(projectDir, nodeServerEntry)})`;
        const healthResp = await fetch(`http://127.0.0.1:${port}/api/health`).catch(() => null);
        if (healthResp?.ok) {
          runtimeModeLabel += ' + /api/health OK';
        }
      } else {
        try {
          serverProc.kill();
        } catch {
          // ignore
        }
        serverProc = null;
      }
    }

    if (!runtimeStarted && serveRoot) {
      staticServer = await startStaticHttpServer(serveRoot, port);
      const resp = await waitForHttpReady(baseUrl, 4000);
      if (resp) {
        runtimeStarted = true;
        runtimeModeLabel = `Static Bundle (${path.basename(serveRoot)})`;
      }
    }

    checks.push({
      id: 'local_runtime_http',
      label: 'Chạy thử Runtime Server & kiểm tra HTTP 200',
      passed: runtimeStarted,
      durationMs: Date.now() - tHttp,
      severity: runtimeStarted ? undefined : 'error',
      detail: runtimeStarted
        ? `Server phản hồi HTTP 200 tại ${baseUrl} (${runtimeModeLabel}).`
        : 'Không khởi chạy được runtime HTTP server hoặc không có giao diện web.',
    });

    // 6. Headless Chrome / Edge DOM + Screenshot
    const browserPath = detectHeadlessBrowser();
    if (runtimeStarted && browserPath) {
      onProgress?.('Trên máy: Đang mở trình duyệt Headless kiểm tra render & chụp ảnh...');
      const tBr = Date.now();
      tempBrowserProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'pb3d-headless-'));
      const domRes = await execFileAsync(
        browserPath,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-first-run',
          '--disable-extensions',
          '--virtual-time-budget=6000',
          `--user-data-dir=${tempBrowserProfile}`,
          '--dump-dom',
          baseUrl,
        ],
        { timeout: 30000 },
      );

      const domText = domRes.stdout || '';
      const isFallbackShell = domText.includes('Web Shell Dự Phòng');
      const strippedText = domText
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const domHealthy = domRes.ok && strippedText.length > 20 && !isFallbackShell;

      const shotPath = path.join(reportDir, 'local-web-screenshot.png');
      if (fileExists(shotPath)) {
        try {
          fs.unlinkSync(shotPath);
        } catch {
          // ignore
        }
      }
      await execFileAsync(
        browserPath,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-first-run',
          '--disable-extensions',
          '--window-size=1280,800',
          '--virtual-time-budget=6000',
          `--user-data-dir=${tempBrowserProfile}`,
          `--screenshot=${shotPath}`,
          baseUrl,
        ],
        { timeout: 30000 },
      );

      let shotOk = false;
      if (fileExists(shotPath)) {
        const st = fs.statSync(shotPath);
        shotOk = st.size > 2048;
        if (shotOk) {
          screenshots.push({
            mode: 'local',
            label: 'Giao diện ứng dụng trên máy (Headless Browser)',
            fileName: path.basename(shotPath),
            filePath: shotPath,
          });
        }
      }

      const browserPass = domHealthy && shotOk;
      checks.push({
        id: 'local_headless_browser',
        label: 'Kiểm thử Render DOM & Chụp màn hình (Headless Browser)',
        passed: browserPass,
        durationMs: Date.now() - tBr,
        severity: browserPass ? undefined : isFallbackShell ? 'error' : 'warning',
        detail: browserPass
          ? `Render giao diện thật thành công (${strippedText.length} ký tự DOM hiển thị), đã chụp ${path.basename(shotPath)}.`
          : isFallbackShell
            ? 'Giao diện đang rơi về Web Shell Dự Phòng thay vì ứng dụng build thật.'
            : `Render hoặc chụp ảnh thất bại (DOM=${strippedText.length} chars, screenshot=${shotOk}).`,
      });
    } else if (runtimeStarted) {
      checks.push({
        id: 'local_headless_browser',
        label: 'Kiểm thử Render DOM (Headless Browser)',
        passed: true,
        skipped: true,
        detail: 'Không tìm thấy Chrome/Edge trên máy — bỏ qua kiểm tra Headless DOM.',
      });
    }
  } finally {
    if (serverProc && !serverProc.killed) {
      try {
        serverProc.kill();
      } catch {
        // ignore
      }
    }
    if (staticServer) {
      try {
        staticServer.close();
      } catch {
        // ignore
      }
    }
    if (tempBrowserProfile && fileExists(tempBrowserProfile)) {
      try {
        fs.rmSync(tempBrowserProfile, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  }

  const passed = checks.length > 0 && checks.every((c) => c.passed);
  const failedCount = checks.filter((c) => !c.passed).length;
  return {
    mode: 'local',
    label: 'Test Trên Máy (Windows · Build · Runtime)',
    passed,
    durationMs: Date.now() - startedAt,
    summary: passed
      ? `Đạt ${checks.length}/${checks.length} hạng mục kiểm thử trên máy.`
      : `Phát hiện ${failedCount} lỗi khi kiểm thử trên máy.`,
    checks,
    screenshots,
  };
}

function findApkArtifact(projectDir, releaseDir, slug) {
  const candidates = [
    path.join(releaseDir, 'android', `${slug}-android-debug.apk`),
    path.join(projectDir, 'build', 'outputs', 'apk'),
    path.join(projectDir, 'android', 'app', 'build', 'outputs', 'apk'),
  ];
  for (const c of candidates) {
    if (!fileExists(c)) continue;
    const st = fs.statSync(c);
    if (st.isFile() && c.toLowerCase().endsWith('.apk')) return c;
    if (st.isDirectory()) {
      const stack = [c];
      while (stack.length > 0) {
        const cur = stack.pop();
        for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
          const full = path.join(cur, entry.name);
          if (entry.isDirectory()) stack.push(full);
          else if (entry.isFile() && entry.name.toLowerCase().endsWith('.apk') && !entry.name.includes('unsigned')) {
            return full;
          }
        }
      }
    }
  }
  return null;
}

export async function runApkSuite({
  projectDir,
  releaseDir,
  slug,
  title,
  reportDir,
  execFileAsync = defaultExecFileAsync,
  onProgress,
}) {
  const startedAt = Date.now();
  const checks = [];
  const screenshots = [];
  const tools = detectAndroidTestTools();
  fs.mkdirSync(reportDir, { recursive: true });

  onProgress?.('APK: Đang tìm hoặc biên dịch tệp .apk...');
  const tArt = Date.now();
  let apkPath = findApkArtifact(projectDir, releaseDir, slug);
  if (!apkPath) {
    await packageProjectRelease({
      projectDir,
      outputDir: path.dirname(releaseDir),
      title,
      targetPlatform: 'android',
      deliveryMode: 'disk',
      execFileAsync,
    });
    apkPath = findApkArtifact(projectDir, releaseDir, slug);
  }

  const apkExists = Boolean(apkPath && fileExists(apkPath) && fs.statSync(apkPath).size > 2048);
  checks.push({
    id: 'apk_artifact',
    label: 'Tạo & kiểm tra tồn tại tệp .apk',
    passed: apkExists,
    durationMs: Date.now() - tArt,
    severity: apkExists ? undefined : 'critical',
    detail: apkExists
      ? `Sẵn sàng tệp APK: ${path.basename(apkPath)} (${Math.round(fs.statSync(apkPath).size / 1024)} KB).`
      : 'Không tìm thấy hoặc không biên dịch được tệp .apk.',
  });

  let apkMeta = { packageName: '', launchableActivity: '' };
  if (apkExists && tools.buildTools) {
    // 2. aapt2 dump badging
    onProgress?.('APK: Đang phân tích manifest & badging bằng aapt2...');
    const tBadg = Date.now();
    const badgRes = await execFileAsync(tools.buildTools.aapt2, ['dump', 'badging', apkPath], {
      timeout: 20000,
    });
    apkMeta = parseAaptBadging(badgRes.stdout);
    const badgOk = badgRes.ok && Boolean(apkMeta.packageName) && Boolean(apkMeta.launchableActivity);
    checks.push({
      id: 'apk_badging',
      label: 'Kiểm tra AndroidManifest & Launcher Activity (aapt2)',
      passed: badgOk,
      durationMs: Date.now() - tBadg,
      severity: badgOk ? undefined : 'error',
      detail: badgOk
        ? `Package: ${apkMeta.packageName} · Activity: ${apkMeta.launchableActivity} · Target SDK: ${apkMeta.targetSdkVersion || '?'}`
        : `aapt2 dump badging không hợp lệ: ${(badgRes.stderr || badgRes.error).slice(0, 220)}`,
    });

    // 3. apksigner verify
    onProgress?.('APK: Đang xác thực chữ ký số (apksigner verify)...');
    const tSig = Date.now();
    const sigRes = await execFileAsync(tools.buildTools.apksigner, ['verify', '--verbose', apkPath], {
      timeout: 25000,
    });
    checks.push({
      id: 'apk_signature',
      label: 'Xác thực chữ ký số APK (apksigner verify)',
      passed: sigRes.ok,
      durationMs: Date.now() - tSig,
      severity: sigRes.ok ? undefined : 'error',
      detail: sigRes.ok
        ? 'Chữ ký số v1/v2/v3 hợp lệ, cài được lên Android thật & máy ảo.'
        : `apksigner verify thất bại: ${(sigRes.stderr || sigRes.stdout || sigRes.error).slice(0, 220)}`,
    });

    // 4. zipalign check
    onProgress?.('APK: Đang kiểm tra căn chỉnh bộ nhớ zipalign...');
    const tZip = Date.now();
    const zipRes = await execFileAsync(tools.buildTools.zipalign, ['-c', '-p', '4', apkPath], {
      timeout: 20000,
    });
    checks.push({
      id: 'apk_zipalign',
      label: 'Kiểm tra tối ưu trang nhớ APK (zipalign -c -p 4)',
      passed: zipRes.ok,
      durationMs: Date.now() - tZip,
      severity: zipRes.ok ? undefined : 'warning',
      detail: zipRes.ok
        ? 'Cấu trúc zipalign 4-byte chuẩn Android.'
        : `zipalign kiểm tra không đạt: ${(zipRes.stderr || zipRes.error).slice(0, 200)}`,
    });
  } else if (apkExists) {
    checks.push({
      id: 'apk_toolchain',
      label: 'Công cụ kiểm định Android SDK (aapt2/apksigner/zipalign)',
      passed: false,
      severity: 'error',
      detail: 'Không tìm thấy Android SDK build-tools để xác thực APK.',
    });
  }

  // 5. Inspect APK contents (classes.dex, AndroidManifest.xml, assets/www/index.html)
  if (apkExists) {
    onProgress?.('APK: Đang kiểm tra nội dung bên trong gói APK...');
    const tContent = Date.now();
    const psScript = `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [System.IO.Compression.ZipFile]::OpenRead('${escapePsSingleQuoted(apkPath)}'); $names = @($z.Entries | ForEach-Object { $_.FullName }); $hasBackslash = [bool]($names | Where-Object { $_ -like '*\\*' }); $hasAnyAssets = [bool]($names | Where-Object { $_ -like 'assets/*' }); $wwwEntry = $z.GetEntry('assets/www/index.html'); $html = ''; if ($wwwEntry) { $sr = New-Object System.IO.StreamReader($wwwEntry.Open()); $html = $sr.ReadToEnd(); $sr.Close() }; $z.Dispose(); [PSCustomObject]@{ hasDex = ($names -contains 'classes.dex'); hasManifest = ($names -contains 'AndroidManifest.xml'); hasWww = [bool]$wwwEntry; hasAnyAssets = $hasAnyAssets; hasBackslash = $hasBackslash; isFallback = ($html -match 'Web Shell D|ANTIGRAVITY HANDOFF PROMPT'); isUnbuiltVite = ($html -match 'src/main\\.(tsx|ts|jsx)') } | ConvertTo-Json -Compress`;
    const inspectRes = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { timeout: 20000 },
    );
    let assetsOk = false;
    let assetsDetail = 'Không đọc được cấu trúc nội dung APK.';
    if (inspectRes.ok && inspectRes.stdout.trim()) {
      try {
        const info = JSON.parse(inspectRes.stdout.trim());
        assetsOk = Boolean(
          info.hasDex &&
            info.hasManifest &&
            !info.hasBackslash &&
            (!info.hasAnyAssets || info.hasWww) &&
            !info.isFallback &&
            !info.isUnbuiltVite,
        );
        if (assetsOk) {
          assetsDetail = `APK có đủ classes.dex + AndroidManifest.xml${info.hasWww ? ' + assets/www/index.html bản build thật' : ''}.`;
        } else if (info.hasBackslash) {
          assetsDetail = 'APK chứa đường dẫn dấu gạch chéo ngược (\\) khiến Android AssetManager không đọc được WebView.';
        } else if (info.hasAnyAssets && !info.hasWww) {
          assetsDetail = 'APK thiếu entry chuẩn assets/www/index.html để nạp giao diện WebView.';
        } else if (info.isFallback || info.isUnbuiltVite) {
          assetsDetail = 'assets/www/index.html trong APK đang là Web Shell dự phòng hoặc mã nguồn chưa biên dịch.';
        } else {
          assetsDetail = `Thiếu thành phần lõi trong APK (dex=${info.hasDex}, manifest=${info.hasManifest}).`;
        }
      } catch {
        // fallback below
      }
    }
    checks.push({
      id: 'apk_assets',
      label: 'Kiểm tra classes.dex & tài nguyên WebView trong APK',
      passed: assetsOk,
      durationMs: Date.now() - tContent,
      severity: assetsOk ? undefined : 'error',
      detail: assetsDetail,
    });
  }

  // 6. Physical Android device test (if connected via ADB)
  if (apkExists && tools.adbPath && apkMeta.packageName) {
    const devRes = await execFileAsync(tools.adbPath, ['devices', '-l'], { timeout: 8000 });
    const physical = devRes.ok
      ? parseAdbDevices(devRes.stdout).find((d) => d.kind === 'physical' && d.state === 'device')
      : null;
    if (physical) {
      onProgress?.(`APK: Đang cài & chạy thử trên điện thoại thật (${physical.serial})...`);
      const tDev = Date.now();
      await execFileAsync(tools.adbPath, ['-s', physical.serial, 'logcat', '-c'], { timeout: 8000 });
      const instRes = await execFileAsync(tools.adbPath, ['-s', physical.serial, 'install', '-r', apkPath], {
        timeout: 90000,
      });
      let devOk = false;
      let devDetail = '';
      if (instRes.ok) {
        const comp = `${apkMeta.packageName}/${apkMeta.launchableActivity}`;
        await execFileAsync(tools.adbPath, ['-s', physical.serial, 'shell', 'am', 'start', '-W', '-n', comp], {
          timeout: 25000,
        });
        await new Promise((r) => setTimeout(r, 4000));
        const pidRes = await execFileAsync(
          tools.adbPath,
          ['-s', physical.serial, 'shell', 'pidof', apkMeta.packageName],
          { timeout: 8000 },
        );
        const logRes = await execFileAsync(
          tools.adbPath,
          ['-s', physical.serial, 'logcat', '-d', '-t', '200'],
          { timeout: 10000 },
        );
        const hasCrash = /FATAL EXCEPTION/i.test(logRes.stdout) && logRes.stdout.includes(apkMeta.packageName);
        const pid = (pidRes.stdout || '').trim();
        devOk = /^\d+/.test(pid) && !hasCrash;

        const capRes = await execFileBufferAsync(tools.adbPath, [
          '-s',
          physical.serial,
          'exec-out',
          'screencap',
          '-p',
        ]);
        if (capRes.ok && capRes.buffer.length > 4096) {
          const shotPath = path.join(reportDir, 'android-device-screenshot.png');
          fs.writeFileSync(shotPath, capRes.buffer);
          screenshots.push({
            mode: 'apk',
            label: `Thiết bị thật (${physical.model || physical.serial})`,
            fileName: path.basename(shotPath),
            filePath: shotPath,
          });
        }
        devDetail = devOk
          ? `Đã cài & chạy mượt trên ${physical.model || physical.serial} (PID=${pid}, 0 crash).`
          : `Lỗi chạy trên ${physical.serial} (PID=${pid || 'none'}, crash=${hasCrash}).`;
      } else {
        devDetail = `Cài APK lên thiết bị ${physical.serial} thất bại: ${(instRes.stderr || instRes.stdout).slice(0, 180)}`;
      }
      checks.push({
        id: 'apk_physical_device',
        label: `Cài & chạy trên thiết bị Android thật (${physical.model || physical.serial})`,
        passed: devOk,
        durationMs: Date.now() - tDev,
        severity: devOk ? undefined : 'error',
        detail: devDetail,
      });
    } else {
      checks.push({
        id: 'apk_physical_device',
        label: 'Chạy thử trên điện thoại Android kết nối ADB',
        passed: true,
        skipped: true,
        detail: 'Chưa cắm thiết bị Android thật qua USB/Wi-Fi ADB — đã kiểm tra tĩnh & chữ ký APK hoàn tất.',
      });
    }
  }

  const passed = checks.length > 0 && checks.every((c) => c.passed);
  const failedCount = checks.filter((c) => !c.passed).length;
  return {
    mode: 'apk',
    label: 'Test APK (Chữ Ký · Cấu Trúc · Thiết Bị ADB)',
    passed,
    durationMs: Date.now() - startedAt,
    summary: passed
      ? `APK hợp lệ & đạt ${checks.length}/${checks.length} bước kiểm định.`
      : `Phát hiện ${failedCount} lỗi trong kiểm định APK.`,
    checks,
    screenshots,
    apkPath,
    apkMeta,
  };
}

export async function runVirtualizationSuite({
  projectDir,
  releaseDir,
  slug,
  title,
  reportDir,
  apkPath: preLocatedApk,
  apkMeta: preParsedMeta,
  headless = true,
  autoCreateAvd = true,
  keepEmulator = false,
  apkStartPath = '',
  apkStartDevice = '',
  preferApkStart = true,
  execFileAsync = defaultExecFileAsync,
  onProgress,
}) {
  const startedAt = Date.now();
  const checks = [];
  const screenshots = [];
  const tools = detectAndroidTestTools();
  const apkStart = detectApkStartInstallation({
    customExePath: apkStartPath,
    customDevice: apkStartDevice,
  });
  const effectiveAdb = tools.adbPath || (fileExists(apkStart.adbPath) ? apkStart.adbPath : null);
  fs.mkdirSync(reportDir, { recursive: true });

  // 1. Toolchain check
  const hasAvdToolchain = Boolean(effectiveAdb && tools.emulatorPath && tools.systemImages.length > 0);
  const hasApkStartToolchain = Boolean(effectiveAdb && preferApkStart && apkStart.detected);
  const toolchainOk = hasAvdToolchain || hasApkStartToolchain;
  checks.push({
    id: 'virt_toolchain',
    label: 'Kiểm tra công cụ Ảo Hóa (ApkStart · Emulator · ADB)',
    passed: toolchainOk,
    severity: toolchainOk ? undefined : 'critical',
    detail: toolchainOk
      ? hasApkStartToolchain
        ? `Sẵn sàng ADB + ${apkStart.exeAvailable ? `ApkStart (${apkStart.device})` : `ApkStart (${apkStart.device}) / AVD fallback`}.`
        : `Sẵn sàng Emulator + ADB + System Image (${tools.systemImages[0]}).`
      : 'Thiếu ApkStart, Android Emulator, ADB hoặc System Image x86_64 để chạy ảo hóa.',
  });
  if (!toolchainOk) {
    return {
      mode: 'emulator',
      label: 'Test Ảo Hóa (Android Emulator / ApkStart)',
      passed: false,
      durationMs: Date.now() - startedAt,
      summary: 'Môi trường ảo hóa Android chưa đủ thành phần.',
      checks,
      screenshots,
    };
  }

  let serial = '';
  let adbPortArgs = [];
  let avdName = '';
  let startedByUs = false;

  const waitForPackageManagerReady = async (adbBin, portArgs, devSerial, timeoutMs = 90000) => {
    const pmDeadline = Date.now() + timeoutMs;
    while (Date.now() < pmDeadline) {
      const probeRes = await execFileAsync(
        adbBin,
        [...portArgs, '-s', devSerial, 'shell', 'getprop sys.boot_completed; pm path android'],
        { timeout: 8000 },
      );
      if (probeRes.ok) {
        const lines = String(probeRes.stdout || '')
          .split(/\r?\n/)
          .map((l) => l.trim());
        const bootDone = lines.some((l) => l === '1');
        const pmReady = lines.some((l) => /^package:/i.test(l));
        if (bootDone && pmReady) return true;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    return false;
  };

  try {
    // 2. Locate or boot ApkStart / AVD
    onProgress?.('Ảo hóa: Đang kiểm tra ApkStart hoặc máy ảo Android (AVD)...');
    const tBoot = Date.now();
    if (preferApkStart && apkStart.detected && effectiveAdb) {
      const pre5044 = await execFileAsync(effectiveAdb, ['-P', '5044', 'devices', '-l'], { timeout: 5000 });
      const online5044 = pre5044.ok
        ? parseAdbDevices(pre5044.stdout).filter((d) => d.state === 'device')
        : [];
      const match5044 =
        online5044.find((d) => d.serial === apkStart.device) ||
        online5044.find((d) => /^emulator-/i.test(d.serial)) ||
        online5044[0];
      if (match5044) {
        serial = match5044.serial;
        adbPortArgs = ['-P', '5044'];
        avdName = 'ApkStart';
      } else {
        const pre5037 = await execFileAsync(effectiveAdb, ['devices', '-l'], { timeout: 5000 });
        const staleOffline = pre5037.ok
          ? parseAdbDevices(pre5037.stdout).some((d) => d.serial === apkStart.device && d.state !== 'device')
          : false;
        if (staleOffline) {
          await execFileAsync(effectiveAdb, ['disconnect', apkStart.device], { timeout: 4000 });
        }
        await execFileAsync(effectiveAdb, ['connect', apkStart.device], { timeout: 5000 });
      }
    }

    const devRes = !serial
      ? await execFileAsync(effectiveAdb, ['devices', '-l'], { timeout: 10000 })
      : { ok: false, stdout: '' };
    const existingEmu = !serial && devRes.ok
      ? parseAdbDevices(devRes.stdout).find((d) => d.kind === 'emulator' && d.state === 'device')
      : null;

    if (serial || existingEmu) {
      if (!serial && existingEmu) {
        serial = existingEmu.serial;
      }
      checks.push({
        id: 'virt_avd_boot',
        label: 'Khởi động máy ảo Android (ApkStart / AVD)',
        passed: true,
        durationMs: Date.now() - tBoot,
        detail: `Đang dùng máy ảo chạy sẵn (${serial}${adbPortArgs.length ? ' · ADB 5044' : ''}).`,
      });
    } else {
      if (preferApkStart && apkStart.exeAvailable && effectiveAdb) {
        onProgress?.(`Ảo hóa: Đang khởi động ApkStart (${apkStart.device})...`);
        const apkStartRes = await manageApkStart({
          action: 'start',
          apkStartPath,
          device: apkStartDevice,
          execFileAsync,
        });
        if (apkStartRes.ok) {
          const apkDeadline = Date.now() + 65000;
          while (Date.now() < apkDeadline) {
            const d5044Res = await execFileAsync(effectiveAdb, ['-P', '5044', 'devices', '-l'], { timeout: 5000 });
            const online5044 = d5044Res.ok
              ? parseAdbDevices(d5044Res.stdout).filter(
                  (d) => d.state === 'device' && (d.serial === apkStart.device || /^emulator-/i.test(d.serial) || d.kind === 'emulator'),
                )
              : [];
            if (online5044.length > 0) {
              serial = online5044[0].serial;
              adbPortArgs = ['-P', '5044'];
              avdName = 'ApkStart';
              break;
            }

            await execFileAsync(effectiveAdb, ['connect', apkStart.device], { timeout: 5000 });
            const dRes = await execFileAsync(effectiveAdb, ['devices', '-l'], { timeout: 6000 });
            const onlineApkStart = dRes.ok
              ? parseAdbDevices(dRes.stdout).find(
                  (d) => d.state === 'device' && (d.serial === apkStart.device || d.kind === 'emulator'),
                )
              : null;
            if (onlineApkStart) {
              serial = onlineApkStart.serial;
              adbPortArgs = [];
              avdName = 'ApkStart';
              break;
            }
            await new Promise((r) => setTimeout(r, 2000));
          }
        }
      }

      if (!serial && hasAvdToolchain) {
        let avds = await listAvdsInternal(tools, execFileAsync);
        if (avds.length === 0 && autoCreateAvd) {
          onProgress?.('Ảo hóa: Chưa có AVD, đang tự động tạo máy ảo medium_phone...');
          const createRes = await manageAndroidEmulator({
            action: 'create',
            profile: 'medium_phone',
            execFileAsync,
          });
          avds = createRes.avds || [];
        }
        avdName = avds[0] || '';
        if (avdName) {
          onProgress?.(`Ảo hóa: Đang khởi động máy ảo ${avdName}${headless ? ' (headless)' : ''}...`);
          const startRes = await manageAndroidEmulator({
            action: 'start',
            device: avdName,
            headless,
            execFileAsync,
          });
          if (startRes.ok && startRes.serial) {
            serial = startRes.serial;
            adbPortArgs = [];
            startedByUs = true;
          }
        }
      }
      checks.push({
        id: 'virt_avd_boot',
        label: 'Khởi tạo & khởi động máy ảo Android (ApkStart / AVD)',
        passed: Boolean(serial),
        durationMs: Date.now() - tBoot,
        severity: serial ? undefined : 'critical',
        detail: serial
          ? `Đã kết nối & khởi động ${avdName || 'máy ảo'} (${serial}${adbPortArgs.length ? ' · ADB 5044' : ''}) hoàn tất.`
          : `Không kết nối/khởi động được ApkStart (${apkStart.device}) hoặc AVD (${avdName || 'chưa có AVD'}).`,
      });
    }

    if (!serial) {
      return {
        mode: 'emulator',
        label: 'Test Ảo Hóa (Android Emulator AVD)',
        passed: false,
        durationMs: Date.now() - startedAt,
        summary: 'Không khởi động được máy ảo Android Emulator.',
        checks,
        screenshots,
      };
    }

    // 3. Ensure APK & metadata
    let apkPath = preLocatedApk || findApkArtifact(projectDir, releaseDir, slug);
    if (!apkPath) {
      await packageProjectRelease({
        projectDir,
        outputDir: path.dirname(releaseDir),
        title,
        targetPlatform: 'android',
        deliveryMode: 'disk',
        execFileAsync,
      });
      apkPath = findApkArtifact(projectDir, releaseDir, slug);
    }

    let apkMeta = preParsedMeta || { packageName: '', launchableActivity: '' };
    if (apkPath && (!apkMeta.packageName || !apkMeta.launchableActivity) && tools.buildTools) {
      const badgRes = await execFileAsync(tools.buildTools.aapt2, ['dump', 'badging', apkPath], {
        timeout: 20000,
      });
      apkMeta = parseAaptBadging(badgRes.stdout);
    }

    onProgress?.(`Ảo hóa: Đang chờ dịch vụ PackageManager sẵn sàng trên ${serial}...`);
    await waitForPackageManagerReady(effectiveAdb, adbPortArgs, serial, 90000);

    onProgress?.(`Ảo hóa: Đang cài đặt APK lên máy ảo ${serial}...`);
    const tInst = Date.now();
    const instRes =
      apkPath && fileExists(apkPath)
        ? await execFileAsync(effectiveAdb, [...adbPortArgs, '-s', serial, 'install', '-r', apkPath], {
            timeout: 90000,
          })
        : { ok: false, stderr: 'Thiếu tệp APK' };
    checks.push({
      id: 'virt_apk_install',
      label: 'Cài đặt APK vào máy ảo Android (adb install -r)',
      passed: instRes.ok,
      durationMs: Date.now() - tInst,
      severity: instRes.ok ? undefined : 'critical',
      detail: instRes.ok
        ? `Cài đặt thành công ${path.basename(apkPath)} lên ${serial}.`
        : `adb install thất bại: ${(instRes.stderr || instRes.stdout || instRes.error).slice(0, 220)}`,
    });

    if (instRes.ok && apkMeta.packageName && apkMeta.launchableActivity) {
      // 4. Launch app & check PID
      onProgress?.(`Ảo hóa: Đang mở ứng dụng ${apkMeta.packageName} trên máy ảo...`);
      const tLaunch = Date.now();
      await execFileAsync(effectiveAdb, [...adbPortArgs, '-s', serial, 'logcat', '-c'], { timeout: 8000 });
      const component = `${apkMeta.packageName}/${apkMeta.launchableActivity}`;
      const startActRes = await execFileAsync(
        effectiveAdb,
        [...adbPortArgs, '-s', serial, 'shell', 'am', 'start', '-W', '-n', component],
        { timeout: 30000 },
      );
      await new Promise((r) => setTimeout(r, 4500));
      const pidRes = await execFileAsync(
        effectiveAdb,
        [...adbPortArgs, '-s', serial, 'shell', 'pidof', apkMeta.packageName],
        { timeout: 10000 },
      );
      const pid = (pidRes.stdout || '').trim();
      const runningOk = startActRes.ok && /^\d+/.test(pid);
      checks.push({
        id: 'virt_app_launch',
        label: 'Khởi chạy MainActivity & xác nhận tiến trình sống (pidof)',
        passed: runningOk,
        durationMs: Date.now() - tLaunch,
        severity: runningOk ? undefined : 'critical',
        detail: runningOk
          ? `Ứng dụng chạy ổn định trên máy ảo (PID=${pid}).`
          : `Ứng dụng không giữ được tiến trình sau khi mở (${(startActRes.stderr || startActRes.stdout).slice(0, 180)}).`,
      });

      // 5. Logcat fatal crash scan
      onProgress?.('Ảo hóa: Đang quét Logcat kiểm tra crash runtime...');
      const tLog = Date.now();
      const logRes = await execFileAsync(
        effectiveAdb,
        [...adbPortArgs, '-s', serial, 'logcat', '-d', '-t', '250'],
        { timeout: 12000 },
      );
      const logText = logRes.stdout || '';
      const crashLines = logText
        .split(/\r?\n/)
        .filter(
          (l) =>
            (/FATAL EXCEPTION/i.test(l) ||
              /AndroidRuntime/i.test(l) ||
              /has died/i.test(l)) &&
            logText.includes(apkMeta.packageName),
        );
      const crashFree = logRes.ok && crashLines.length === 0;
      checks.push({
        id: 'virt_crash_scan',
        label: 'Quét Logcat kiểm tra lỗi FATAL / Crash trên máy ảo',
        passed: crashFree,
        durationMs: Date.now() - tLog,
        severity: crashFree ? undefined : 'critical',
        detail: crashFree
          ? 'Logcat sạch: 0 FATAL EXCEPTION hoặc crash tiến trình.'
          : `Phát hiện dấu hiệu crash trong logcat: ${crashLines.slice(0, 2).join(' | ').slice(0, 220)}`,
        rawOutput: crashFree ? undefined : crashLines.slice(0, 8).join('\n'),
      });

      // 6. Screencap & layout check
      onProgress?.('Ảo hóa: Đang chụp màn hình máy ảo & đọc cây UI...');
      const tCap = Date.now();
      const capRes = await execFileBufferAsync(effectiveAdb, [
        ...adbPortArgs,
        '-s',
        serial,
        'exec-out',
        'screencap',
        '-p',
      ]);
      const isPng =
        capRes.ok &&
        capRes.buffer.length > 4096 &&
        capRes.buffer[0] === 0x89 &&
        capRes.buffer[1] === 0x50 &&
        capRes.buffer[2] === 0x4e &&
        capRes.buffer[3] === 0x47;
      let shotPath = '';
      if (isPng) {
        shotPath = path.join(reportDir, 'android-emulator-screenshot.png');
        fs.writeFileSync(shotPath, capRes.buffer);
        screenshots.push({
          mode: 'emulator',
          label: `Màn hình Android Emulator (${avdName || serial})`,
          fileName: path.basename(shotPath),
          filePath: shotPath,
        });
      }

      let layoutNote = '';
      let webViewErrorText = '';
      if (tools.androidCliPath && adbPortArgs.length === 0) {
        const layRes = await execFileAsync(
          tools.androidCliPath,
          ['layout', '--device', serial, '--flat'],
          { timeout: 20000 },
        );
        const layText = layRes.stdout || '';
        const errMatch = layText.match(
          /(?:ERR_NAME_NOT_RESOLVED|ERR_FILE_NOT_FOUND|ERR_CONNECTION_REFUSED|Webpage not available|could not be loaded)[^\r\n]*/i,
        );
        if (errMatch) {
          webViewErrorText = errMatch[0].trim();
        } else if (layRes.ok && layText.trim()) {
          layoutNote = ' · android layout tree OK';
        }
      }

      const uiCaptureOk = isPng && !webViewErrorText;
      checks.push({
        id: 'virt_ui_capture',
        label: 'Chụp ảnh màn hình máy ảo & xác minh hiển thị UI',
        passed: uiCaptureOk,
        durationMs: Date.now() - tCap,
        severity: uiCaptureOk ? undefined : 'critical',
        detail: !isPng
          ? `Chụp màn hình máy ảo thất bại (${capRes.error || capRes.stderr || 'empty buffer'}).`
          : webViewErrorText
            ? `WebView hiển thị trang lỗi trên máy ảo: ${webViewErrorText}`
            : `Đã chụp PNG thực tế từ máy ảo (${Math.round(capRes.buffer.length / 1024)} KB)${layoutNote}.`,
      });
    }
  } finally {
    if (startedByUs && !keepEmulator) {
      onProgress?.(`Ảo hóa: Đang tắt máy ảo ${avdName || serial}...`);
      await manageAndroidEmulator({
        action: 'stop',
        device: avdName,
        serial,
        execFileAsync,
      });
    }
  }

  const passed = checks.length > 0 && checks.every((c) => c.passed);
  const failedCount = checks.filter((c) => !c.passed).length;
  return {
    mode: 'emulator',
    label: 'Test Ảo Hóa (Android Emulator AVD)',
    passed,
    durationMs: Date.now() - startedAt,
    summary: passed
      ? `Chạy ảo hóa thành công (${checks.length}/${checks.length} bước kiểm chứng đạt).`
      : `Kiểm thử ảo hóa phát hiện ${failedCount} lỗi.`,
    checks,
    screenshots,
  };
}

export async function runProjectRuntimeTests({
  projectDir,
  releaseDir: explicitReleaseDir,
  reportDir: explicitReportDir,
  title,
  modes = ['local', 'apk', 'emulator'],
  headless = true,
  autoCreateAvd = true,
  keepEmulator = false,
  skipBuild = false,
  apkStartPath = '',
  apkStartDevice = '',
  preferApkStart = true,
  execFileAsync = defaultExecFileAsync,
  signal,
  onProgress,
}) {
  const startedAt = Date.now();
  const resolvedProjectDir = path.resolve(projectDir);
  const resolvedTitle = String(title || path.basename(resolvedProjectDir)).trim();
  const slug = slugifyReleaseName(resolvedTitle);
  const releaseDir = explicitReleaseDir
    ? path.resolve(explicitReleaseDir)
    : path.resolve(process.cwd(), 'releases', slug);
  const reportDir = explicitReportDir
    ? path.resolve(explicitReportDir)
    : path.resolve(process.cwd(), 'test-reports', slug);

  fs.mkdirSync(reportDir, { recursive: true });

  const requestedModes = Array.from(
    new Set(
      (Array.isArray(modes) ? modes : ['local', 'apk', 'emulator']).filter(
        (m) => m === 'local' || m === 'apk' || m === 'emulator',
      ),
    ),
  );
  if (requestedModes.length === 0) {
    requestedModes.push('local');
  }

  const environment = await detectTestEnvironment(execFileAsync, {
    apkStartPath,
    apkStartDevice,
  });
  const suites = [];
  let cachedApkPath = null;
  let cachedApkMeta = null;

  for (const mode of requestedModes) {
    if (signal?.aborted) break;

    if (mode === 'local') {
      const suite = await runLocalMachineSuite({
        projectDir: resolvedProjectDir,
        releaseDir,
        slug,
        title: resolvedTitle,
        reportDir,
        execFileAsync,
        skipBuild,
        onProgress: (stage) => onProgress?.({ liveStage: stage, suites: [...suites] }),
      });
      suites.push(suite);
    } else if (mode === 'apk') {
      const suite = await runApkSuite({
        projectDir: resolvedProjectDir,
        releaseDir,
        slug,
        title: resolvedTitle,
        reportDir,
        execFileAsync,
        onProgress: (stage) => onProgress?.({ liveStage: stage, suites: [...suites] }),
      });
      cachedApkPath = suite.apkPath || null;
      cachedApkMeta = suite.apkMeta || null;
      suites.push({
        mode: suite.mode,
        label: suite.label,
        passed: suite.passed,
        durationMs: suite.durationMs,
        summary: suite.summary,
        checks: suite.checks,
        screenshots: suite.screenshots,
      });
    } else if (mode === 'emulator') {
      const suite = await runVirtualizationSuite({
        projectDir: resolvedProjectDir,
        releaseDir,
        slug,
        title: resolvedTitle,
        reportDir,
        apkPath: cachedApkPath,
        apkMeta: cachedApkMeta,
        headless,
        autoCreateAvd,
        keepEmulator,
        apkStartPath,
        apkStartDevice,
        preferApkStart,
        execFileAsync,
        onProgress: (stage) => onProgress?.({ liveStage: stage, suites: [...suites] }),
      });
      suites.push(suite);
    }
  }

  const allChecks = suites.flatMap((s) => s.checks);
  const totalChecks = allChecks.length;
  const passedChecks = allChecks.filter((c) => c.passed).length;
  const score = totalChecks > 0 ? Math.round((passedChecks / totalChecks) * 100) : 0;
  const passed = !signal?.aborted && suites.length > 0 && suites.every((s) => s.passed);
  const screenshots = suites.flatMap((s) => s.screenshots || []);
  const completedAt = Date.now();
  const durationMs = completedAt - startedAt;

  const summary = signal?.aborted
    ? 'Đã hủy tiến trình kiểm thử 3 môi trường.'
    : passed
      ? `Kiểm thử ĐẠT (${score}/100 · ${passedChecks}/${totalChecks} hạng mục trên ${suites.length} môi trường trong ${Math.max(1, Math.round(durationMs / 1000))}s).`
      : `Kiểm thử CHƯA ĐẠT (${score}/100 · ${passedChecks}/${totalChecks} hạng mục đạt).`;

  const report = {
    ok: passed,
    passed,
    score,
    slug,
    title: resolvedTitle,
    projectDir: resolvedProjectDir,
    reportDir,
    startedAt,
    completedAt,
    durationMs,
    modes: requestedModes,
    summary,
    suites,
    screenshots,
    environment,
  };

  fs.writeFileSync(path.join(reportDir, 'TEST_REPORT.json'), JSON.stringify(report, null, 2), 'utf8');
  const mdLines = [
    `# Báo Cáo Kiểm Thử Đa Môi Trường — ${resolvedTitle}`,
    '',
    `- **Kết quả:** ${passed ? 'ĐẠT' : 'CHƯA ĐẠT'} (${score}/100)`,
    `- **Môi trường đã chạy:** ${requestedModes.join(', ')}`,
    `- **Thời gian chạy:** ${Math.max(1, Math.round(durationMs / 1000))}s`,
    `- **Thư mục dự án:** \`${resolvedProjectDir}\``,
    '',
    ...suites.flatMap((s) => [
      `## ${s.label} — ${s.passed ? 'ĐẠT' : 'LỖI'}`,
      s.summary,
      '',
      ...s.checks.map((c) => `- ${c.passed ? (c.skipped ? '[BỎ QUA]' : '[ĐẠT]') : '[LỖI]'} **${c.label}:** ${c.detail}`),
      '',
    ]),
  ];
  fs.writeFileSync(path.join(reportDir, 'TEST_REPORT.md'), mdLines.join('\n'), 'utf8');

  return report;
}

async function runCli() {
  const argv = process.argv.slice(2);
  const getArg = (flag, fallback = '') => {
    const idx = argv.indexOf(flag);
    return idx >= 0 && idx + 1 < argv.length ? argv[idx + 1] : fallback;
  };
  const hasFlag = (flag) => argv.includes(flag);

  if (hasFlag('--env-only')) {
    const env = await detectTestEnvironment();
    console.log(JSON.stringify(env, null, 2));
    process.exit(0);
  }

  const projectDir = getArg('--project', process.cwd());
  const releaseDir = getArg('--release-dir', '');
  const title = getArg('--title', path.basename(path.resolve(projectDir)));
  const rawModes = hasFlag('--all')
    ? 'local,apk,emulator'
    : getArg('--modes', 'local,apk,emulator');
  const modes = rawModes
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean);

  const report = await runProjectRuntimeTests({
    projectDir,
    releaseDir: releaseDir || undefined,
    title,
    modes,
    headless: !hasFlag('--windowed'),
    autoCreateAvd: !hasFlag('--no-create-avd'),
    keepEmulator: hasFlag('--keep-emulator'),
    preferApkStart: !hasFlag('--no-apkstart'),
    skipBuild: hasFlag('--skip-build'),
    onProgress: ({ liveStage }) => {
      if (liveStage) console.log(`[test-runner] ${liveStage}`);
    },
  });

  console.log('\n==============================================================');
  console.log(` ${report.summary}`);
  console.log(` Report: ${path.join(report.reportDir, 'TEST_REPORT.md')}`);
  for (const s of report.suites) {
    console.log(`\n[${s.passed ? 'PASS' : 'FAIL'}] ${s.label} (${Math.round(s.durationMs / 1000)}s)`);
    for (const c of s.checks) {
      const tag = c.passed ? (c.skipped ? 'SKIP' : 'OK  ') : 'ERR ';
      console.log(`  [${tag}] ${c.label}: ${c.detail}`);
    }
  }
  console.log('==============================================================\n');
  process.exit(report.passed ? 0 : 1);
}

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  runCli().catch((err) => {
    console.error('[test-runner:fatal]', err);
    process.exit(1);
  });
}
