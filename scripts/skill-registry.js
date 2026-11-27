import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function fileExists(targetPath) {
  try {
    return Boolean(targetPath) && fs.existsSync(targetPath);
  } catch {
    return false;
  }
}

export function parseSkillFrontmatter(rawMarkdown) {
  const text = String(rawMarkdown || '');
  let name = '';
  let description = '';
  let body = text;

  const fmMatch = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (fmMatch) {
    const yamlBlock = fmMatch[1];
    body = fmMatch[2] || '';

    const nameMatch = yamlBlock.match(/^name:\s*["']?([^\r\n"']+)["']?\s*$/m);
    if (nameMatch?.[1]) {
      name = nameMatch[1].trim();
    }

    const lines = yamlBlock.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const m = lines[i].match(/^description:\s*(.*)$/);
      if (!m) continue;
      const firstVal = m[1].trim();
      if (firstVal === '>' || firstVal === '>-' || firstVal === '|' || firstVal === '|-') {
        const folded = [];
        for (let j = i + 1; j < lines.length; j += 1) {
          if (/^[a-zA-Z0-9_-]+:\s*/.test(lines[j])) break;
          folded.push(lines[j].trim());
        }
        description = folded.filter(Boolean).join(' ').trim();
      } else {
        const extra = [firstVal.replace(/^["']|["']$/g, '')];
        for (let j = i + 1; j < lines.length; j += 1) {
          if (/^[a-zA-Z0-9_-]+:\s*/.test(lines[j])) break;
          if (/^\s+/.test(lines[j])) {
            extra.push(lines[j].trim());
          } else {
            break;
          }
        }
        description = extra.filter(Boolean).join(' ').replace(/^["']|["']$/g, '').trim();
      }
      break;
    }
  }

  const bodyLines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('```') && !l.startsWith('---'));

  const highlights = bodyLines
    .filter((l) => l.startsWith('#') || l.startsWith('-') || l.startsWith('*') || l.length > 24)
    .slice(0, 8)
    .join(' · ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 480);

  return {
    name,
    description,
    excerpt: highlights,
  };
}

const SKILL_ROUTING_MAP = {
  'mobile-app-ui-design': {
    category: 'ui_ux',
    assignedAgents: ['IdeaAgent', 'UiAgent', 'AntigravityAgent', 'ReviewAgent'],
    keywords: ['ui', 'ux', 'design', 'screen', 'mockup', 'mobile', 'giao dien', 'man hinh', 'onboarding', 'theme', 'layout'],
  },
  'lucian-uxui': {
    category: 'ui_ux',
    assignedAgents: ['IdeaAgent', 'UiAgent', 'AntigravityAgent', 'ReviewAgent'],
    keywords: ['lucian', 'lucian-uxui', 'ui', 'ux', 'design', 'landing', 'dashboard', 'kanban', 'component', 'animation', 'theme', 'giao dien', 'web'],
  },
  adaptive: {
    category: 'ui_ux',
    assignedAgents: ['UiAgent', 'IntegratorAgent', 'AntigravityAgent'],
    keywords: ['adaptive', 'tablet', 'foldable', 'desktop', 'responsive', 'da man hinh', 'window', 'compose'],
  },
  'edge-to-edge': {
    category: 'ui_ux',
    assignedAgents: ['UiAgent', 'AntigravityAgent', 'QaAgent'],
    keywords: ['edge-to-edge', 'insets', 'status bar', 'navigation bar', 'ime', 'keyboard', 'compose'],
  },
  'jetpack-compose-performance': {
    category: 'ui_ux',
    assignedAgents: ['UiAgent', 'QaAgent', 'ReviewAgent', 'AntigravityAgent'],
    keywords: ['performance', 'recomposition', 'jank', 'lag', 'frame', 'hieu nang', 'compose', 'muot'],
  },
  'migrate-xml-views-to-jetpack-compose': {
    category: 'ui_ux',
    assignedAgents: ['UiAgent', 'AntigravityAgent', 'IntegratorAgent'],
    keywords: ['xml', 'compose', 'migrate', 'view', 'chuyen doi', 'giao dien'],
  },
  'navigation-3': {
    category: 'ui_ux',
    assignedAgents: ['UiAgent', 'IntegratorAgent', 'AntigravityAgent'],
    keywords: ['navigation', 'nav3', 'backstack', 'deep link', 'scene', 'two-pane', 'bottom sheet', 'dieu huong'],
  },
  'navigation-event': {
    category: 'ui_ux',
    assignedAgents: ['UiAgent', 'AntigravityAgent'],
    keywords: ['predictive back', 'back gesture', 'navigationevent', 'backhandler'],
  },
  'ink-app-builder': {
    category: 'ui_ux',
    assignedAgents: ['UiAgent', 'CoderAgent', 'AntigravityAgent'],
    keywords: ['ink', 'draw', 'stylus', 'pen', 've', 'but', 'canvas'],
  },
  'ink-custom-brush-builder': {
    category: 'ui_ux',
    assignedAgents: ['UiAgent', 'AntigravityAgent'],
    keywords: ['brush', 'ink', 'stylus', 'drawing', 'co ve'],
  },
  'antigravity-custom-theme': {
    category: 'ui_ux',
    assignedAgents: ['UiAgent', 'AntigravityAgent'],
    keywords: ['theme', 'palette', 'wallpaper', 'antigravity', 'giao dien', 'dark', 'light'],
  },
  'agp-9-upgrade': {
    category: 'android_core',
    assignedAgents: ['CoderAgent', 'IntegratorAgent', 'AntigravityAgent'],
    keywords: ['gradle', 'agp', 'build', 'android', 'migrate', 'apk'],
  },
  'android-cli': {
    category: 'android_core',
    assignedAgents: ['AntigravityAgent', 'QaAgent', 'GitHubAgent'],
    keywords: ['android cli', 'apk', 'emulator', 'avd', 'adb', 'install', 'layout', 'screen'],
  },
  'ios-to-android': {
    category: 'android_core',
    assignedAgents: ['IdeaAgent', 'EditorAgent', 'CoderAgent', 'UiAgent', 'AntigravityAgent'],
    keywords: ['ios', 'swift', 'swiftui', 'port', 'migrate', 'ble', 'healthkit', 'coredata', 'room'],
  },
  'database-schema-validator': {
    category: 'android_core',
    assignedAgents: ['EditorAgent', 'CoderAgent', 'QaAgent'],
    keywords: ['sql', 'schema', 'database', 'room', 'sqlite', 'csdl', 'du lieu'],
  },
  'json-to-pydantic': {
    category: 'android_core',
    assignedAgents: ['CoderAgent', 'IntegratorAgent'],
    keywords: ['json', 'pydantic', 'model', 'schema', 'python', 'dto'],
  },
  'r8-analyzer': {
    category: 'android_core',
    assignedAgents: ['CoderAgent', 'QaAgent', 'ReviewAgent'],
    keywords: ['r8', 'proguard', 'shrink', 'apk size', 'keep rules', 'toi uu', 'build'],
  },
  appfunctions: {
    category: 'ai_media',
    assignedAgents: ['IdeaAgent', 'CoderAgent', 'IntegratorAgent', 'AntigravityAgent'],
    keywords: ['appfunctions', 'agent', 'shortcut', 'voice', 'ai', 'automation'],
  },
  camerax: {
    category: 'ai_media',
    assignedAgents: ['CoderAgent', 'UiAgent', 'AntigravityAgent'],
    keywords: ['camera', 'camerax', 'photo', 'video', 'qr', 'chup anh', 'scan'],
  },
  'litert-lm': {
    category: 'ai_media',
    assignedAgents: ['IdeaAgent', 'CoderAgent', 'AntigravityAgent'],
    keywords: ['llm', 'litert', 'gemma', 'qwen', 'chat', 'ai offline', 'tom tat', 'on-device'],
  },
  'litert-runtime': {
    category: 'ai_media',
    assignedAgents: ['CoderAgent', 'IntegratorAgent', 'AntigravityAgent'],
    keywords: ['tflite', 'litert', 'ml', 'vision', 'inference', 'ai', 'embedding'],
  },
  'media3-cast-integration': {
    category: 'ai_media',
    assignedAgents: ['CoderAgent', 'UiAgent', 'AntigravityAgent'],
    keywords: ['media3', 'cast', 'video', 'audio', 'player', 'streaming'],
  },
  'ml-kit-genai-prompt-api': {
    category: 'ai_media',
    assignedAgents: ['CoderAgent', 'AntigravityAgent'],
    keywords: ['ml kit', 'gemini nano', 'prompt api', 'genai', 'ai'],
  },
  'mlkit-agent-api': {
    category: 'ai_media',
    assignedAgents: ['IdeaAgent', 'CoderAgent', 'IntegratorAgent', 'AntigravityAgent'],
    keywords: ['ml kit', 'agent', 'gemini nano', 'aicore', 'chat', 'tool calling'],
  },
  'android-intent-security': {
    category: 'security_qa',
    assignedAgents: ['EditorAgent', 'CoderAgent', 'QaAgent', 'ReviewAgent'],
    keywords: ['intent', 'security', 'manifest', 'bao mat', 'exported', 'audit', 'android'],
  },
  'android-jni-security': {
    category: 'security_qa',
    assignedAgents: ['CoderAgent', 'QaAgent', 'ReviewAgent'],
    keywords: ['jni', 'c++', 'native', 'ndk', 'security', 'so', 'bao mat'],
  },
  'android-permissions-security': {
    category: 'security_qa',
    assignedAgents: ['EditorAgent', 'CoderAgent', 'QaAgent', 'ReviewAgent'],
    keywords: ['permission', 'quyen', 'ipc', 'binder', 'service', 'bao mat', 'manifest'],
  },
  'android-profiler': {
    category: 'security_qa',
    assignedAgents: ['QaAgent', 'ReviewAgent'],
    keywords: ['profiler', 'perfetto', 'cpu', 'memory', 'ram', 'battery', 'jank', 'anr', 'hieu nang'],
  },
  'anr-audit-and-fix': {
    category: 'security_qa',
    assignedAgents: ['CoderAgent', 'QaAgent', 'ReviewAgent'],
    keywords: ['anr', 'freeze', 'hang', 'treo', 'main thread', 'audit'],
  },
  'credential-holder': {
    category: 'security_qa',
    assignedAgents: ['CoderAgent', 'AntigravityAgent'],
    keywords: ['wallet', 'credential', 'mdoc', 'sd-jwt', 'identity'],
  },
  'credential-issuer': {
    category: 'security_qa',
    assignedAgents: ['CoderAgent', 'AntigravityAgent'],
    keywords: ['issuer', 'credential', 'openid4vci', 'keystore'],
  },
  'credential-verifier': {
    category: 'security_qa',
    assignedAgents: ['CoderAgent', 'QaAgent', 'AntigravityAgent'],
    keywords: ['verifier', 'credential', 'openid4vp', 'dcql'],
  },
  'phone-number-verification': {
    category: 'security_qa',
    assignedAgents: ['EditorAgent', 'CoderAgent', 'AntigravityAgent'],
    keywords: ['phone', 'sms', 'otp', 'so dien thoai', 'verify', 'xac minh'],
  },
  'play-policy-insights': {
    category: 'security_qa',
    assignedAgents: ['EditorAgent', 'QaAgent', 'ReviewAgent'],
    keywords: ['play policy', 'privacy', 'google play', 'compliance', 'bao mat', 'data safety'],
  },
  'restore-credentials': {
    category: 'security_qa',
    assignedAgents: ['CoderAgent', 'AntigravityAgent'],
    keywords: ['restore', 'credentials', 'sign in', 'dang nhap', 'backup'],
  },
  'testing-setup': {
    category: 'security_qa',
    assignedAgents: ['AntigravityAgent', 'QaAgent', 'ReviewAgent'],
    keywords: ['test', 'unit', 'ui test', 'screenshot', 'e2e', 'kiem thu', 'qa'],
  },
  'verified-email': {
    category: 'security_qa',
    assignedAgents: ['CoderAgent', 'AntigravityAgent'],
    keywords: ['email', 'verify', 'otp', 'sign up', 'dang ky'],
  },
  'reverse-engineer-anything': {
    category: 'security_qa',
    assignedAgents: ['QaAgent', 'ReviewAgent'],
    keywords: ['reverse', 'decompile', 'apk', 'binary', 'phan tich'],
  },
  'android-for-cars-parked-apps': {
    category: 'multi_device',
    assignedAgents: ['IdeaAgent', 'UiAgent', 'CoderAgent', 'AntigravityAgent'],
    keywords: ['car', 'auto', 'automotive', 'xe hoi', 'video', 'browser'],
  },
  'display-glasses-with-jetpack-compose-glimmer': {
    category: 'multi_device',
    assignedAgents: ['IdeaAgent', 'UiAgent', 'AntigravityAgent'],
    keywords: ['xr', 'glasses', 'glimmer', 'kinh thong minh', 'ar'],
  },
  'glance-appwidget-updates-and-memory': {
    category: 'multi_device',
    assignedAgents: ['CoderAgent', 'UiAgent', 'QaAgent'],
    keywords: ['widget', 'glance', 'appwidget', 'remoteviews', 'bitmap', 'memory'],
  },
  'glance-canonical-layouts': {
    category: 'multi_device',
    assignedAgents: ['UiAgent', 'AntigravityAgent'],
    keywords: ['widget', 'glance', 'layout', 'home screen'],
  },
  'leanback-to-compose-tv-migration': {
    category: 'multi_device',
    assignedAgents: ['UiAgent', 'CoderAgent', 'AntigravityAgent'],
    keywords: ['tv', 'android tv', 'leanback', 'carousel', 'd-pad'],
  },
  'projected-hardware': {
    category: 'multi_device',
    assignedAgents: ['CoderAgent', 'AntigravityAgent'],
    keywords: ['xr', 'glasses', 'hardware', 'camera', 'mic', 'eyewear'],
  },
  'wear-compose-m3': {
    category: 'multi_device',
    assignedAgents: ['IdeaAgent', 'UiAgent', 'AntigravityAgent'],
    keywords: ['wear', 'watch', 'dong ho', 'wearable'],
  },
  'wear-widgets': {
    category: 'multi_device',
    assignedAgents: ['UiAgent', 'CoderAgent', 'AntigravityAgent'],
    keywords: ['wear', 'widget', 'tile', 'watch', 'dong ho'],
  },
  'always-verify-gcp': {
    category: 'devops_git',
    assignedAgents: ['CoderAgent', 'AntigravityAgent', 'GitHubAgent'],
    keywords: ['gcp', 'gcloud', 'cloud', 'gsutil', 'bq'],
  },
  'engage-sdk-integration': {
    category: 'devops_git',
    assignedAgents: ['IdeaAgent', 'CoderAgent', 'AntigravityAgent'],
    keywords: ['engage', 'play engage', 'recommendation', 'google play'],
  },
  'git-commit-formatter': {
    category: 'devops_git',
    assignedAgents: ['GitHubAgent', 'ReviewAgent'],
    keywords: ['git', 'commit', 'conventional', 'github', 'pr', 'release'],
  },
  'license-header-adder': {
    category: 'devops_git',
    assignedAgents: ['AntigravityAgent', 'ReviewAgent', 'GitHubAgent'],
    keywords: ['license', 'copyright', 'header', 'ban quyen', 'source'],
  },
  'play-billing-library-version-upgrade': {
    category: 'devops_git',
    assignedAgents: ['EditorAgent', 'CoderAgent', 'AntigravityAgent'],
    keywords: ['billing', 'in-app purchase', 'subscription', 'thanh toan', 'play'],
  },
};

export function classifySkill(id, description = '') {
  if (SKILL_ROUTING_MAP[id]) {
    return SKILL_ROUTING_MAP[id];
  }
  const text = `${id} ${description}`.toLowerCase();
  if (/ui|ux|design|compose|theme|layout|navigation/.test(text)) {
    return {
      category: 'ui_ux',
      assignedAgents: ['UiAgent', 'AntigravityAgent'],
      keywords: [id, 'ui', 'design'],
    };
  }
  if (/security|audit|test|qa|profiler|anr|permission/.test(text)) {
    return {
      category: 'security_qa',
      assignedAgents: ['CoderAgent', 'QaAgent', 'ReviewAgent'],
      keywords: [id, 'security', 'test'],
    };
  }
  if (/git|commit|license|deploy|billing|play/.test(text)) {
    return {
      category: 'devops_git',
      assignedAgents: ['ReviewAgent', 'GitHubAgent'],
      keywords: [id, 'git', 'release'],
    };
  }
  return {
    category: 'android_core',
    assignedAgents: ['CoderAgent', 'AntigravityAgent'],
    keywords: [id],
  };
}

export function scanInstalledSkills(options = {}) {
  const globalRoot =
    options.globalRoot || path.join(os.homedir(), '.gemini', 'config', 'skills');
  const workspaceRoot =
    options.workspaceRoot || path.resolve(process.cwd(), '.agents', 'skills');

  const roots = [globalRoot, workspaceRoot];
  const rootsScanned = [];
  const byId = new Map();

  for (const root of roots) {
    if (!fileExists(root)) continue;
    rootsScanned.push(root);
    let entries = [];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const skillDir = path.join(root, entry.name);
      const skillMdPath = path.join(skillDir, 'SKILL.md');
      if (!fileExists(skillMdPath)) continue;

      try {
        const raw = fs.readFileSync(skillMdPath, 'utf8');
        const parsed = parseSkillFrontmatter(raw);
        const id = entry.name;
        const name = parsed.name || id;
        const description =
          parsed.description || `Kỹ năng chuyên môn ${name} từ thư viện đã cài đặt.`;
        const meta = classifySkill(id, description);

        byId.set(id, {
          id,
          name,
          description,
          category: meta.category,
          assignedAgents: meta.assignedAgents,
          keywords: meta.keywords,
          skillFilePath: skillMdPath,
          excerpt: parsed.excerpt,
          source: 'disk',
        });
      } catch {
        // skip unreadable SKILL.md
      }
    }
  }

  const skills = Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
  return { skills, rootsScanned };
}
