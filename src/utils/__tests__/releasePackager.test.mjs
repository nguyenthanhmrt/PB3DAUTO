import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import {
  packageProjectRelease,
  slugifyReleaseName,
} from '../../../scripts/release-packager.js';

function testExecFileAsync(cmd, args, opts = {}) {
  const isWinBatch = process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd);
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      {
        windowsHide: true,
        timeout: 60000,
        maxBuffer: 2 * 1024 * 1024,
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

describe('release-packager', () => {
  it('slugifies Vietnamese project titles into clean ASCII release filenames', () => {
    expect(slugifyReleaseName('Ứng Dụng Quản Lý Vivo ADB')).toBe(
      'ung-dung-quan-ly-vivo-adb',
    );
    expect(slugifyReleaseName('')).toBe('pb3d-app');
  });

  it('packages Windows (.exe + .zip) and Web (dist + .zip) deliverables onto disk', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pb3d-pkg-test-'));
    tempRoots.push(tmpRoot);

    const projectDir = path.join(tmpRoot, 'proj');
    const releaseDir = path.join(tmpRoot, 'out');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(
      path.join(projectDir, 'index.html'),
      '<!doctype html><html><body><h1>Demo App</h1></body></html>',
      'utf8',
    );

    const winRes = await packageProjectRelease({
      projectDir,
      outputDir: releaseDir,
      title: 'App Test Win Web',
      targetPlatform: 'windows',
      deliveryMode: 'disk',
      execFileAsync: testExecFileAsync,
    });

    expect(winRes.ok).toBe(true);
    expect(winRes.buildMode).toBe('static-html');
    expect(fs.existsSync(path.join(winRes.outputDir, 'RELEASE_MANIFEST.json'))).toBe(
      true,
    );
    if (process.platform === 'win32') {
      expect(winRes.artifacts.some((a) => a.kind === 'windows_exe')).toBe(true);
      expect(winRes.artifacts.some((a) => a.kind === 'windows_zip')).toBe(true);
    }

    const webRes = await packageProjectRelease({
      projectDir,
      outputDir: releaseDir,
      title: 'App Test Web Only',
      targetPlatform: 'web',
      deliveryMode: 'disk',
      execFileAsync: testExecFileAsync,
    });
    expect(webRes.ok).toBe(true);
    expect(webRes.buildMode).toBe('static-html');
    expect(webRes.artifacts.some((a) => a.kind === 'web_dist')).toBe(true);
    expect(webRes.artifacts.some((a) => a.kind === 'web_zip')).toBe(true);
  }, 60000);

  it('detects uncompiled Vite index.html as fallback-shell and prefers built dist/index.html when present', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pb3d-pkg-buildmode-'));
    tempRoots.push(tmpRoot);

    const unbuiltDir = path.join(tmpRoot, 'unbuilt');
    const releaseDir = path.join(tmpRoot, 'out');
    fs.mkdirSync(path.join(unbuiltDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(unbuiltDir, 'index.html'),
      '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
      'utf8',
    );
    fs.writeFileSync(path.join(unbuiltDir, 'src', 'main.tsx'), 'console.log("hi");', 'utf8');

    const fallbackRes = await packageProjectRelease({
      projectDir: unbuiltDir,
      outputDir: releaseDir,
      title: 'Unbuilt Vite App',
      targetPlatform: 'web',
      deliveryMode: 'disk',
      execFileAsync: testExecFileAsync,
    });
    expect(fallbackRes.ok).toBe(true);
    expect(fallbackRes.buildMode).toBe('fallback-shell');
    expect(fallbackRes.warnings.length).toBeGreaterThan(0);

    // Now add a fresh dist/index.html
    fs.mkdirSync(path.join(unbuiltDir, 'dist'), { recursive: true });
    fs.writeFileSync(
      path.join(unbuiltDir, 'dist', 'index.html'),
      '<!doctype html><html><body><div id="root">Built App</div><script type="module" src="./assets/index.js"></script></body></html>',
      'utf8',
    );

    const builtRes = await packageProjectRelease({
      projectDir: unbuiltDir,
      outputDir: releaseDir,
      title: 'Built Vite App',
      targetPlatform: 'web',
      deliveryMode: 'disk',
      execFileAsync: testExecFileAsync,
    });
    expect(builtRes.ok).toBe(true);
    expect(builtRes.buildMode).toBe('built-app');
    const packagedHtml = fs.readFileSync(
      path.join(builtRes.outputDir, 'web', 'dist', 'index.html'),
      'utf8',
    );
    expect(packagedHtml).toContain('Built App');
  }, 60000);
});
