import { afterEach, describe, expect, it, vi } from 'vitest';
import { GitHubReleaseConfig, PipelineTask } from '../../types/agent';
import {
  buildCloudReleaseTag,
  fetchGitHubCloudBuildStatus,
  PB3D_CLOUD_BUILD_WORKFLOW_YAML,
  slugifyProjectName,
  triggerGitHubCloudBuild,
} from '../githubCloudBuild';

const mockGithubConfig: GitHubReleaseConfig = {
  enabled: true,
  autoLocalGitCommit: true,
  token: 'ghp_test_token',
  owner: 'nguyenthanhmrt',
  repo: 'PB3DAUTO',
  branch: 'main',
  targetPath: 'reports',
  enableCloudBuild: true,
  workflowFile: 'pb3d-cloud-build.yml',
  autoInstallWorkflow: true,
  autoCreateRelease: true,
};

const mockTask: PipelineTask = {
  id: 'task-gh-1',
  title: 'Ứng Dụng Bán Hàng Android',
  prompt: 'Tạo app bán hàng offline hỗ trợ in bill',
  targetPlatform: 'android',
  createdAt: 1_760_000_000_000,
  startedAt: 1_760_000_000_000,
  completedAt: 1_760_000_050_000,
  status: 'completed',
  currentStepIndex: 8,
  currentAgentId: 'GitHubAgent',
  steps: {},
  qualityScore: 94,
};

describe('githubCloudBuild service', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds clean ASCII slugs, tags, and valid workflow template', () => {
    expect(slugifyProjectName('Ứng Dụng Bán Hàng Đẹp 2026')).toBe(
      'ung-dung-ban-hang-dep-2026',
    );
    const tag = buildCloudReleaseTag('ung-dung', Date.UTC(2026, 10, 27, 14, 30));
    expect(tag).toBe('v1.0-ung-dung-20261127-1430');
    expect(PB3D_CLOUD_BUILD_WORKFLOW_YAML).toContain('workflow_dispatch');
    expect(PB3D_CLOUD_BUILD_WORKFLOW_YAML).toContain('gh release create');
  });

  it('triggers GitHub Actions workflow_dispatch and parses run/release assets', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/contents/.github/workflows/') && (!init || !init.method)) {
        return new Response(JSON.stringify({ sha: 'wf-sha' }), { status: 200 });
      }
      if (url.includes('/contents/projects/')) {
        if (init?.method === 'PUT') {
          return new Response(
            JSON.stringify({ content: { html_url: 'https://github.com/nguyenthanhmrt/PB3DAUTO' } }),
            { status: 201 },
          );
        }
        return new Response('not found', { status: 404 });
      }
      if (url.includes('/dispatches')) {
        return new Response(null, { status: 204 });
      }
      if (url.includes('/actions/workflows/') && url.includes('/runs')) {
        return new Response(
          JSON.stringify({
            workflow_runs: [
              {
                id: 987654,
                html_url: 'https://github.com/nguyenthanhmrt/PB3DAUTO/actions/runs/987654',
                status: 'queued',
                conclusion: null,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/actions/runs/987654')) {
        return new Response(
          JSON.stringify({
            id: 987654,
            html_url: 'https://github.com/nguyenthanhmrt/PB3DAUTO/actions/runs/987654',
            status: 'completed',
            conclusion: 'success',
          }),
          { status: 200 },
        );
      }
      if (url.includes('/releases/tags/')) {
        return new Response(
          JSON.stringify({
            html_url: 'https://github.com/nguyenthanhmrt/PB3DAUTO/releases/tag/v1.0-test',
            assets: [
              {
                name: 'ung-dung-ban-hang-android.apk',
                size: 4_120_000,
                browser_download_url:
                  'https://github.com/nguyenthanhmrt/PB3DAUTO/releases/download/v1.0-test/ung-dung-ban-hang-android.apk',
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const runInfo = await triggerGitHubCloudBuild({
      task: mockTask,
      markdownReport: '# Spec',
      github: mockGithubConfig,
    });

    expect(runInfo.status).toBe('queued');
    expect(runInfo.runId).toBe(987654);
    expect(runInfo.projectSlug).toBe('ung-dung-ban-hang-android');

    const refreshed = await fetchGitHubCloudBuildStatus({
      github: mockGithubConfig,
      currentInfo: runInfo,
    });

    expect(refreshed.status).toBe('completed');
    expect(refreshed.conclusion).toBe('success');
    expect(refreshed.assets.length).toBe(1);
    expect(refreshed.assets[0].name).toBe('ung-dung-ban-hang-android.apk');
  });
});
