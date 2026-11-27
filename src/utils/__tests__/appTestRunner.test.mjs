import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import {
  detectApkStartInstallation,
  detectTestEnvironment,
  manageApkStart,
  parseAaptBadging,
  parseAdbDevices,
  runApkSuite,
  runLocalMachineSuite,
} from '../../../scripts/app-test-runner.js';

function testExecFileAsync(cmd, args, opts = {}) {
  const isWinBatch = process.platform === 'win32' && /\.(cmd|bat)$/i.test(String(cmd));
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      {
        windowsHide: true,
        timeout: 60000,
        maxBuffer: 4 * 1024 * 1024,
        shell: isWinBatch,
        ...opts,
      },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          code: err && typeof err.code === 'number' ? Number(err.code) : err ? 1 : 0,
          stdout: String(stdout || ''),
          stderr: String(stderr || ''),
          error: err ? err.message : '',
        });
      },
    );
  });
}

const tempRoots = [];

afterEach(() => {
  while (tempRoots.length > 0) {
    const dir = tempRoots.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('app-test-runner', () => {
  it('parses adb devices -l output into emulator and physical devices', () => {
    const sample = [
      'List of devices attached',
      'emulator-5554          device product:sdk_gphone64_x86_64 model:sdk_gphone64_x86_64 device:emu64xa transport_id:1',
      '127.0.0.1:5555         device product:apkstart model:ApkStart_VM device:apkstart transport_id:3',
      'V2318A998877           device product:PD2318 model:vivo_X100 device:PD2318 transport_id:2',
      '192.168.1.50:5555      offline',
      'ABC123456              unauthorized',
    ].join('\n');

    const parsed = parseAdbDevices(sample);
    expect(parsed).toHaveLength(5);
    expect(parsed[0]).toMatchObject({
      serial: 'emulator-5554',
      state: 'device',
      kind: 'emulator',
    });
    expect(parsed[1]).toMatchObject({
      serial: '127.0.0.1:5555',
      state: 'device',
      kind: 'emulator',
    });
    expect(parsed[2]).toMatchObject({
      serial: 'V2318A998877',
      state: 'device',
      kind: 'physical',
      model: 'vivo X100',
    });
    expect(parsed[3].state).toBe('offline');
    expect(parsed[4].state).toBe('unauthorized');
  });

  it('detects ApkStart installation from settings.json in config-only and ready modes', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pb3d-apkstart-'));
    tempRoots.push(tmpRoot);

    const apkStartRoaming = path.join(tmpRoot, 'apkstart');
    const avdDir = path.join(apkStartRoaming, 'avd');
    const fakeInstallRoot = path.join(tmpRoot, 'ApkStart-v0.5.2');
    const fakeRuntimeDir = path.join(fakeInstallRoot, 'resources', 'runtime');
    fs.mkdirSync(avdDir, { recursive: true });
    fs.mkdirSync(fakeRuntimeDir, { recursive: true });
    fs.writeFileSync(path.join(avdDir, 'apkstart.ini'), 'path=apkstart.avd\n', 'utf8');
    fs.writeFileSync(
      path.join(apkStartRoaming, 'settings.json'),
      JSON.stringify({
        device: '127.0.0.1:5555',
        sharedDir: path.join(tmpRoot, 'ApkStartShared'),
        runtime: { dir: fakeRuntimeDir },
      }),
      'utf8',
    );

    const cfgOnly = detectApkStartInstallation({ appDataDir: tmpRoot });
    expect(cfgOnly.detected).toBe(true);
    expect(cfgOnly.exeAvailable).toBe(false);
    expect(cfgOnly.status).toBe('config-only');
    expect(cfgOnly.device).toBe('127.0.0.1:5555');
    expect(cfgOnly.avdPresent).toBe(true);

    const fakeExe = path.join(fakeInstallRoot, 'ApkStart.exe');
    fs.writeFileSync(fakeExe, 'MZ', 'utf8');
    const ready = detectApkStartInstallation({ appDataDir: tmpRoot });
    expect(ready.detected).toBe(true);
    expect(ready.exeAvailable).toBe(true);
    expect(ready.status).toBe('ready');
    expect(ready.exePath).toBe(fakeExe);
  });

  it('parses aapt2 dump badging metadata', () => {
    const badging = [
      "package: name='com.pb3d.app_demo' versionCode='1' versionName='1.0.0' compileSdkVersion='35'",
      "sdkVersion:'24'",
      "targetSdkVersion:'35'",
      "application-label:'Demo App'",
      "launchable-activity: name='com.pb3d.app_demo.MainActivity'  label='' icon=''",
    ].join('\n');

    const meta = parseAaptBadging(badging);
    expect(meta.packageName).toBe('com.pb3d.app_demo');
    expect(meta.launchableActivity).toBe('com.pb3d.app_demo.MainActivity');
    expect(meta.applicationLabel).toBe('Demo App');
    expect(meta.sdkVersion).toBe('24');
    expect(meta.targetSdkVersion).toBe('35');
  });

  it('probes host test environment tools and runs local + APK suites on a web app', async () => {
    const env = await detectTestEnvironment(testExecFileAsync);
    expect(env.nodeVersion).toBe(process.version);
    expect(Array.isArray(env.avds)).toBe(true);
    expect(Array.isArray(env.devices)).toBe(true);

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pb3d-test-suite-'));
    tempRoots.push(tmpRoot);

    const projectDir = path.join(tmpRoot, 'proj');
    const releaseDir = path.join(tmpRoot, 'rel', 'demo-test-app');
    const reportDir = path.join(tmpRoot, 'rep');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(
      path.join(projectDir, 'index.html'),
      '<!doctype html><html lang="vi"><body><main><h1>PB3D Test App</h1><p>Giao diện hoạt động mượt mà trên Windows và Android.</p></main></body></html>',
      'utf8',
    );

    const localSuite = await runLocalMachineSuite({
      projectDir,
      releaseDir,
      slug: 'demo-test-app',
      title: 'Demo Test App',
      reportDir,
      execFileAsync: testExecFileAsync,
    });
    expect(localSuite.passed).toBe(true);
    expect(localSuite.checks.some((c) => c.id === 'local_runtime_http' && c.passed)).toBe(true);
    if (env.browserAvailable) {
      expect(localSuite.screenshots.length).toBeGreaterThanOrEqual(1);
      expect(fs.existsSync(localSuite.screenshots[0].filePath)).toBe(true);
    }

    if (env.androidSdkAvailable) {
      const apkSuite = await runApkSuite({
        projectDir,
        releaseDir,
        slug: 'demo-test-app',
        title: 'Demo Test App',
        reportDir,
        execFileAsync: testExecFileAsync,
      });
      expect(apkSuite.passed).toBe(true);
      expect(apkSuite.checks.some((c) => c.id === 'apk_signature' && c.passed)).toBe(true);
      expect(apkSuite.checks.some((c) => c.id === 'apk_zipalign' && c.passed)).toBe(true);
    }
  }, 120000);

  it('detects ApkStart isolated ADB port 5044 (emulator-5554) in manageApkStart status', async () => {
    const fakeExec = async (_exe, args) => {
      if (args?.[0] === '-P' && args?.[1] === '5044' && args?.[2] === 'devices') {
        return {
          ok: true,
          code: 0,
          stdout:
            'List of devices attached\n' +
            'emulator-5554          device product:sdk_gphone64_x86_64 model:sdk_gphone64_x86_64 device:emu64xa transport_id:2\n',
          stderr: '',
          error: '',
        };
      }
      return { ok: true, code: 0, stdout: 'List of devices attached\n', stderr: '', error: '' };
    };

    const res = await manageApkStart({ action: 'status', execFileAsync: fakeExec });
    expect(res.ok).toBe(true);
    expect(res.apkStart.adbConnected).toBe(true);
    expect(res.message).toContain('emulator-5554');
  });
});
