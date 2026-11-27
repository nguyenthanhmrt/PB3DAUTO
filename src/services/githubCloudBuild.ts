import {
  CloudBuildAssetItem,
  CloudBuildRunInfo,
  GitHubReleaseConfig,
  PipelineTask,
  TargetPlatform,
} from '../types/agent';

export const PB3D_CLOUD_BUILD_WORKFLOW_YAML = `name: PB3D Cloud Build & GitHub Releases

on:
  workflow_dispatch:
    inputs:
      project_slug:
        description: 'Slug dinh danh du an'
        required: true
        type: string
      project_title:
        description: 'Ten du an hien thi'
        required: true
        type: string
      platform:
        description: 'Nen tang muc tieu'
        required: true
        default: 'both'
        type: choice
        options:
          - both
          - android
          - windows
          - web
      release_tag:
        description: 'Tag phat hanh GitHub Releases'
        required: true
        type: string
      source_path:
        description: 'Thu muc ma nguon trong repo'
        required: false
        default: 'projects'
        type: string

permissions:
  contents: write

jobs:
  build-web:
    if: \${{ inputs.platform == 'web' || inputs.platform == 'both' }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - shell: bash
        run: |
          mkdir -p out
          SRC_DIR="\${{ inputs.source_path }}/\${{ inputs.project_slug }}"
          if [ ! -d "$SRC_DIR" ]; then SRC_DIR="\${{ inputs.source_path }}"; fi
          if [ -f "$SRC_DIR/package.json" ]; then
            (cd "$SRC_DIR" && (npm ci || npm install) && (npm run build || true))
          fi
          if [ -d "$SRC_DIR/dist" ]; then
            zip -r "out/\${{ inputs.project_slug }}-web-dist.zip" "$SRC_DIR/dist"
          elif [ -d "$SRC_DIR" ]; then
            zip -r "out/\${{ inputs.project_slug }}-web-dist.zip" "$SRC_DIR"
          else
            echo "<h1>\${{ inputs.project_title }}</h1>" > out/index.html
            zip -j "out/\${{ inputs.project_slug }}-web-dist.zip" out/index.html
          fi
      - uses: actions/upload-artifact@v4
        with:
          name: web-deliverable
          path: out/*.zip
          if-no-files-found: warn

  build-android:
    if: \${{ inputs.platform == 'android' || inputs.platform == 'both' }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'
      - uses: android-actions/setup-android@v3
      - shell: bash
        run: |
          mkdir -p out
          SRC_DIR="\${{ inputs.source_path }}/\${{ inputs.project_slug }}"
          if [ ! -d "$SRC_DIR" ]; then SRC_DIR="\${{ inputs.source_path }}"; fi
          ANDROID_DIR="$SRC_DIR"
          if [ -d "$SRC_DIR/android" ]; then ANDROID_DIR="$SRC_DIR/android"; fi
          if [ -f "$ANDROID_DIR/gradlew" ]; then
            chmod +x "$ANDROID_DIR/gradlew"
            (cd "$ANDROID_DIR" && ./gradlew assembleDebug --no-daemon) || true
            find "$ANDROID_DIR" -name "*.apk" -exec cp {} out/ \\; || true
          fi
          if [ -z "$(ls -A out 2>/dev/null)" ]; then
            if [ -d "$SRC_DIR" ]; then
              zip -r "out/\${{ inputs.project_slug }}-android-source.zip" "$SRC_DIR"
            else
              echo "Android build for \${{ inputs.project_title }}" > out/README.txt
              zip -j "out/\${{ inputs.project_slug }}-android-source.zip" out/README.txt
            fi
          fi
      - uses: actions/upload-artifact@v4
        with:
          name: android-deliverable
          path: |
            out/*.apk
            out/*.zip
          if-no-files-found: warn

  build-windows:
    if: \${{ inputs.platform == 'windows' || inputs.platform == 'both' }}
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - shell: pwsh
        run: |
          New-Item -ItemType Directory -Force -Path out | Out-Null
          $srcDir = "\${{ inputs.source_path }}/\${{ inputs.project_slug }}"
          if (-not (Test-Path $srcDir)) { $srcDir = "\${{ inputs.source_path }}" }
          if (Test-Path "$srcDir\\package.json") {
            Push-Location $srcDir
            npm ci 2>$null; if ($LASTEXITCODE -ne 0) { npm install }
            npm run build 2>$null
            Pop-Location
          }
          if (Test-Path $srcDir) {
            Compress-Archive -Path "$srcDir\\*" -DestinationPath "out\\\${{ inputs.project_slug }}-windows-bundle.zip" -Force
          } else {
            "Windows build for \${{ inputs.project_title }}" | Out-File "out\\README.txt" -Encoding utf8
            Compress-Archive -Path "out\\README.txt" -DestinationPath "out\\\${{ inputs.project_slug }}-windows-bundle.zip" -Force
          }
      - uses: actions/upload-artifact@v4
        with:
          name: windows-deliverable
          path: |
            out/*.exe
            out/*.zip
          if-no-files-found: warn

  publish-release:
    needs: [build-web, build-android, build-windows]
    if: always()
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/download-artifact@v4
        with:
          path: release-assets
      - env:
          GH_TOKEN: \${{ github.token }}
        shell: bash
        run: |
          shopt -s globstar nullglob
          FILES=(release-assets/**/*.{apk,exe,zip})
          TAG="\${{ inputs.release_tag }}"
          TITLE="\${{ inputs.project_title }} ($TAG)"
          if [ \${#FILES[@]} -eq 0 ]; then
            gh release create "$TAG" --title "$TITLE" --notes "PB3DAUTO Cloud Build ($TAG)" || true
          else
            gh release upload "$TAG" "\${FILES[@]}" --clobber 2>/dev/null || gh release create "$TAG" "\${FILES[@]}" --title "$TITLE" --notes "PB3DAUTO Cloud Build ($TAG)"
          fi
`;

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function slugifyProjectName(title: string, fallback = 'pb3d-app'): string {
  const normalized = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return normalized || fallback;
}

export function buildCloudReleaseTag(slug: string, now = Date.now()): string {
  const d = new Date(now);
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const hm = `${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return `v1.0-${slug}-${ymd}-${hm}`;
}

function buildGithubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

async function upsertGithubFile(params: {
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  contentText: string;
  commitMessage: string;
  token: string;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; htmlUrl?: string; error?: string }> {
  const { owner, repo, branch, filePath, contentText, commitMessage, token, signal } =
    params;
  const headers = buildGithubHeaders(token);
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath}`;

  let existingSha: string | undefined;
  const headRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
    headers,
    signal,
  });
  if (headRes.ok) {
    const headJson = (await headRes.json()) as { sha?: string };
    existingSha = headJson.sha;
  }

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    signal,
    body: JSON.stringify({
      message: commitMessage,
      content: encodeUtf8Base64(contentText),
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });

  if (!putRes.ok) {
    const errJson = (await putRes.json().catch(() => null)) as {
      message?: string;
    } | null;
    return {
      ok: false,
      error: `HTTP ${putRes.status}: ${errJson?.message || 'Không thể ghi file lên GitHub.'}`,
    };
  }

  const putJson = (await putRes.json()) as { content?: { html_url?: string } };
  return { ok: true, htmlUrl: putJson.content?.html_url };
}

export async function ensureCloudBuildWorkflowOnRepo(
  github: GitHubReleaseConfig,
  signal?: AbortSignal,
): Promise<{ ok: boolean; message: string; url?: string }> {
  if (!github.token.trim() || !github.owner.trim() || !github.repo.trim()) {
    return {
      ok: false,
      message: 'Thiếu GitHub Token, Owner hoặc Repository.',
    };
  }
  const owner = github.owner.trim();
  const repo = github.repo.trim();
  const branch = github.branch.trim() || 'main';
  const workflowFile = (github.workflowFile || 'pb3d-cloud-build.yml').trim();
  const filePath = `.github/workflows/${workflowFile}`;

  try {
    const res = await upsertGithubFile({
      owner,
      repo,
      branch,
      filePath,
      contentText: PB3D_CLOUD_BUILD_WORKFLOW_YAML,
      commitMessage: `ci(pb3dauto): install ${workflowFile} for GitHub Actions Cloud Build`,
      token: github.token,
      signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        message: `Cài workflow thất bại (${res.error}). Lưu ý token cần quyền "workflow" hoặc bạn có thể push trực tiếp từ repo PB3DAUTO.`,
      };
    }
    return {
      ok: true,
      message: `Đã cài đặt workflow build online tại ${owner}/${repo}:${filePath}.`,
      url: res.htmlUrl,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Lỗi kết nối GitHub API.',
    };
  }
}

export async function uploadProjectCloudSourceBundle(
  task: PipelineTask,
  markdownReport: string,
  github: GitHubReleaseConfig,
  signal?: AbortSignal,
): Promise<{ ok: boolean; sourcePath: string; error?: string }> {
  const owner = github.owner.trim();
  const repo = github.repo.trim();
  const branch = github.branch.trim() || 'main';
  const slug = slugifyProjectName(task.title, task.id);
  const sourceBase = `projects/${slug}`;

  const readmeRes = await upsertGithubFile({
    owner,
    repo,
    branch,
    filePath: `${sourceBase}/README.md`,
    contentText: markdownReport,
    commitMessage: `feat(${slug}): sync project specification & build bundle`,
    token: github.token,
    signal,
  });

  if (!readmeRes.ok) {
    return { ok: false, sourcePath: 'projects', error: readmeRes.error };
  }

  const starterHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${task.title} · PB3DAUTO Cloud Build</title>
</head>
<body style="font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;padding:32px;">
  <h1>${task.title}</h1>
  <p>Nền tảng: <strong>${task.targetPlatform}</strong> · Điểm QA: <strong>${task.qualityScore ?? '--'}/100</strong></p>
  <pre style="white-space:pre-wrap;background:#1e293b;padding:16px;border-radius:12px;">${task.prompt.replace(/</g, '&lt;')}</pre>
</body>
</html>`;

  await upsertGithubFile({
    owner,
    repo,
    branch,
    filePath: `${sourceBase}/index.html`,
    contentText: starterHtml,
    commitMessage: `feat(${slug}): add web build preview entry`,
    token: github.token,
    signal,
  });

  return { ok: true, sourcePath: 'projects' };
}

export async function triggerGitHubCloudBuild(params: {
  task: PipelineTask;
  markdownReport: string;
  github: GitHubReleaseConfig;
  platformOverride?: TargetPlatform;
  signal?: AbortSignal;
}): Promise<CloudBuildRunInfo> {
  const { task, markdownReport, github, platformOverride, signal } = params;
  const now = Date.now();
  const owner = github.owner.trim();
  const repo = github.repo.trim();
  const branch = github.branch.trim() || 'main';
  const workflowFile = (github.workflowFile || 'pb3d-cloud-build.yml').trim();
  const platform = platformOverride || task.targetPlatform;
  const projectSlug = slugifyProjectName(task.title, task.id);
  const releaseTag = buildCloudReleaseTag(projectSlug, now);

  if (!github.token.trim() || !owner || !repo) {
    return {
      status: 'failed',
      provider: 'github-actions',
      owner,
      repo,
      branch,
      workflowFile,
      platform,
      projectSlug,
      releaseTag,
      assets: [],
      message: 'Thiếu GitHub Token, Owner hoặc Repo trong Cài đặt GitHub.',
      triggeredAt: now,
      updatedAt: now,
    };
  }

  const headers = buildGithubHeaders(github.token);

  try {
    if (github.autoInstallWorkflow) {
      const wfCheckUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/.github/workflows/${encodeURIComponent(workflowFile)}?ref=${encodeURIComponent(branch)}`;
      const wfCheck = await fetch(wfCheckUrl, { headers, signal });
      if (wfCheck.status === 404) {
        await ensureCloudBuildWorkflowOnRepo(github, signal);
      }
    }

    const uploadRes = await uploadProjectCloudSourceBundle(
      task,
      markdownReport,
      github,
      signal,
    );
    const sourcePath = uploadRes.ok ? uploadRes.sourcePath : 'projects';

    const dispatchUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(workflowFile)}/dispatches`;
    const dispatchRes = await fetch(dispatchUrl, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        ref: branch,
        inputs: {
          project_slug: projectSlug,
          project_title: task.title.slice(0, 80),
          platform,
          release_tag: releaseTag,
          source_path: sourcePath,
        },
      }),
    });

    if (!dispatchRes.ok) {
      const errJson = (await dispatchRes.json().catch(() => null)) as {
        message?: string;
      } | null;
      return {
        status: 'failed',
        provider: 'github-actions',
        owner,
        repo,
        branch,
        workflowFile,
        platform,
        projectSlug,
        releaseTag,
        runUrl: `https://github.com/${owner}/${repo}/actions`,
        assets: [],
        message: `Không kích hoạt được GitHub Actions (HTTP ${dispatchRes.status}: ${errJson?.message || 'Kiểm tra workflow/token'}).`,
        triggeredAt: now,
        updatedAt: Date.now(),
      };
    }

    let runId: number | undefined;
    let runUrl = `https://github.com/${owner}/${repo}/actions/workflows/${workflowFile}`;
    const runsUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(workflowFile)}/runs?per_page=3`;
    const runsRes = await fetch(runsUrl, { headers, signal }).catch(() => null);
    if (runsRes && runsRes.ok) {
      const runsJson = (await runsRes.json()) as {
        workflow_runs?: Array<{ id: number; html_url?: string; created_at?: string }>;
      };
      const latest = runsJson.workflow_runs?.[0];
      if (latest) {
        runId = latest.id;
        runUrl = latest.html_url || runUrl;
      }
    }

    return {
      status: 'queued',
      conclusion: null,
      provider: 'github-actions',
      owner,
      repo,
      branch,
      workflowFile,
      platform,
      projectSlug,
      releaseTag,
      runId,
      runUrl,
      releaseUrl: `https://github.com/${owner}/${repo}/releases/tag/${releaseTag}`,
      assets: [],
      message: `Đã kích hoạt Build Online trên GitHub Actions (${owner}/${repo}) · Tag dự kiến: ${releaseTag}.`,
      triggeredAt: now,
      updatedAt: Date.now(),
    };
  } catch (err) {
    return {
      status: 'failed',
      provider: 'github-actions',
      owner,
      repo,
      branch,
      workflowFile,
      platform,
      projectSlug,
      releaseTag,
      assets: [],
      message: err instanceof Error ? err.message : 'Lỗi kết nối GitHub Actions.',
      triggeredAt: now,
      updatedAt: Date.now(),
    };
  }
}

export async function fetchGitHubCloudBuildStatus(params: {
  github: GitHubReleaseConfig;
  currentInfo: CloudBuildRunInfo;
  signal?: AbortSignal;
}): Promise<CloudBuildRunInfo> {
  const { github, currentInfo, signal } = params;
  if (!github.token.trim() || !currentInfo.owner || !currentInfo.repo) {
    return currentInfo;
  }

  const headers = buildGithubHeaders(github.token);
  const owner = currentInfo.owner;
  const repo = currentInfo.repo;
  let nextStatus = currentInfo.status;
  let conclusion = currentInfo.conclusion ?? null;
  let runId = currentInfo.runId;
  let runUrl = currentInfo.runUrl;

  try {
    const runEndpoint = runId
      ? `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${runId}`
      : `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(currentInfo.workflowFile)}/runs?per_page=1`;

    const runRes = await fetch(runEndpoint, { headers, signal });
    if (runRes.ok) {
      const rawJson = (await runRes.json()) as {
        id?: number;
        html_url?: string;
        status?: string;
        conclusion?: string | null;
        workflow_runs?: Array<{
          id: number;
          html_url?: string;
          status?: string;
          conclusion?: string | null;
        }>;
      };
      const targetRun = rawJson.workflow_runs ? rawJson.workflow_runs[0] : rawJson;
      if (targetRun) {
        runId = targetRun.id || runId;
        runUrl = targetRun.html_url || runUrl;
        conclusion =
          (targetRun.conclusion as CloudBuildRunInfo['conclusion']) ?? null;
        if (targetRun.status === 'completed') {
          nextStatus = conclusion === 'success' ? 'completed' : 'failed';
        } else if (targetRun.status === 'in_progress') {
          nextStatus = 'in_progress';
        } else {
          nextStatus = 'queued';
        }
      }
    }

    let releaseUrl = currentInfo.releaseUrl;
    let assets: CloudBuildAssetItem[] = currentInfo.assets;
    const relUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/tags/${encodeURIComponent(currentInfo.releaseTag)}`;
    const relRes = await fetch(relUrl, { headers, signal }).catch(() => null);
    if (relRes && relRes.ok) {
      const relJson = (await relRes.json()) as {
        html_url?: string;
        assets?: Array<{
          name: string;
          size: number;
          browser_download_url: string;
          content_type?: string;
        }>;
      };
      releaseUrl = relJson.html_url || releaseUrl;
      assets = (relJson.assets || []).map((a) => ({
        name: a.name,
        size: a.size,
        downloadUrl: a.browser_download_url,
        contentType: a.content_type,
      }));
    }

    const message =
      nextStatus === 'completed'
        ? `Build Online thành công! Đã có ${assets.length} tệp phát hành trên GitHub Release ${currentInfo.releaseTag}.`
        : nextStatus === 'failed'
          ? `GitHub Actions kết thúc với trạng thái "${conclusion || 'failed'}". Bấm Xem Actions để kiểm tra log.`
          : `GitHub Actions đang chạy (${nextStatus}) · Tag ${currentInfo.releaseTag}.`;

    return {
      ...currentInfo,
      status: nextStatus,
      conclusion,
      runId,
      runUrl,
      releaseUrl,
      assets,
      message,
      updatedAt: Date.now(),
    };
  } catch (err) {
    return {
      ...currentInfo,
      message:
        err instanceof Error
          ? `Không cập nhật được trạng thái GitHub Actions: ${err.message}`
          : currentInfo.message,
      updatedAt: Date.now(),
    };
  }
}
