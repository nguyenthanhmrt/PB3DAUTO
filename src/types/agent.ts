export type AgentId =
  | 'IdeaAgent'
  | 'EditorAgent'
  | 'CoderAgent'
  | 'UiAgent'
  | 'IntegratorAgent'
  | 'QaAgent'
  | 'GitHubAgent'
  | 'AntigravityAgent';

export const AGENT_PIPELINE_ORDER: readonly AgentId[] = [
  'IdeaAgent',
  'EditorAgent',
  'CoderAgent',
  'UiAgent',
  'IntegratorAgent',
  'AntigravityAgent',
  'QaAgent',
  'GitHubAgent',
] as const;

export type AgentState =
  | 'idle'
  | 'thinking'
  | 'working'
  | 'handoff'
  | 'done'
  | 'speaking';

export type TargetPlatform = 'both' | 'android' | 'windows';

export type CameraPresetId =
  | 'topdown'
  | 'building'
  | 'satellite'
  | 'overview'
  | 'hub'
  | 'manager'
  | AgentId;

export type BuildingViewMode = 'cutaway' | 'building';

export interface ManagerSummonRequest {
  agentId: AgentId;
  nonce: number;
}

export interface ManagerRuntimeStatus {
  mode: 'patrolling' | 'monitoring' | 'inspecting' | 'break';
  targetAgentId: AgentId | null;
  locationLabel: string;
  statusText: string;
  isWalking: boolean;
}

export type OfficeZone = 'left' | 'north' | 'right' | 'south';

export interface AgentVoiceProfile {
  voiceId: string;
  speed: number;
  prefix: string;
  usePrefix: boolean;
  pitch: number;
}

export interface AgentConfig {
  id: AgentId;
  stepNumber: number;
  nameVi: string;
  shortName: string;
  roleSubtitle: string;
  position: [number, number, number];
  rotationY: number;
  color: string;
  zone: OfficeZone;
  systemPrompt: string;
  defaultVoice: AgentVoiceProfile;
  simDurationMs: number;
}

export interface AgentRuntimeStatus {
  agentId: AgentId;
  state: AgentState;
  isSpeaking: boolean;
  queueCount: number;
  queuedTaskIds: string[];
  activeTaskId: string | null;
  activeTaskTitle: string | null;
  lastOutputPreview: string;
  lastCompletedAt: number | null;
  tasksCompletedCount: number;
}

export interface HandoffPacket {
  id: string;
  taskId: string;
  taskTitle: string;
  fromAgent: AgentId;
  toAgent: AgentId;
  color: string;
  startedAt: number;
  durationMs: number;
  payloadSummary: string;
}

export interface AgentStepResult {
  agentId: AgentId;
  agentNameVi: string;
  stepNumber: number;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  providerUsed: LlmProviderKind;
  modelUsed: string;
  usedFallback: boolean;
  startedAt: number;
  completedAt: number;
  durationMs: number;
  summary: string;
  content: string;
  qualityScore?: number;
  error?: string;
}

export type TaskStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export type AntigravityAutoOpenMode = 'antigravity' | 'explorer' | 'both';

export interface AntigravityExportInfo {
  exported: boolean;
  projectDir?: string;
  handoffFile?: string;
  filesWritten?: string[];
  exportedAt?: number;
  message: string;
  agyJobId?: string;
  agyStatus?: 'idle' | 'running' | 'completed' | 'failed' | 'cancelled' | 'unavailable';
  agyOutput?: string;
  agyExitCode?: number | null;
  agyStartedAt?: number;
  agyCompletedAt?: number;
  agyFilesChanged?: string[];
  autoOpenedAt?: number;
  autoOpenMessage?: string;
}

export interface QaWorkspaceCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface QaWorkspaceCheckResult {
  passed: boolean;
  score: number;
  summary: string;
  checkedAt: number;
  checks: QaWorkspaceCheckItem[];
  issues: string[];
  workspaceFileCount: number;
  codeFileCount: number;
  npmScriptRan?: string;
}

export interface AntigravityConfig {
  autoExportOnComplete: boolean;
  autoInvokeAgy: boolean;
  autoFixOnQaFail: boolean;
  autoOpenOnComplete: boolean;
  autoOpenMode: AntigravityAutoOpenMode;
  agyPath: string;
  agyMode: 'auto' | 'accept-edits' | 'plan';
  agyModel: string;
  agyTimeoutSec: number;
  exportBaseDir: string;
}

export interface PipelineTask {
  id: string;
  title: string;
  prompt: string;
  targetPlatform: TargetPlatform;
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
  status: TaskStatus;
  currentStepIndex: number;
  currentAgentId: AgentId | null;
  steps: Partial<Record<AgentId, AgentStepResult>>;
  qualityScore: number | null;
  githubPushInfo?: {
    pushed: boolean;
    message: string;
    url?: string;
    localGitCommitted?: boolean;
    commitHash?: string;
    branch?: string;
  };
  antigravityExportInfo?: AntigravityExportInfo;
  qaVerification?: QaWorkspaceCheckResult;
  qaFixAttempts?: number;
  errorMessage?: string;
}

export interface DepartmentLogEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'success' | 'warning' | 'error';
  agentId?: AgentId;
  taskId?: string;
  message: string;
}

export type LlmProviderKind = 'simulation' | 'gemini' | 'ollama';

export interface GeminiProviderConfig {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  temperature: number;
  timeoutMs: number;
  availableModels: string[];
  agentModels: Partial<Record<AgentId, string>>;
}

export interface AgentApiTestResult {
  ok: boolean;
  provider: LlmProviderKind;
  agentId: AgentId;
  modelUsed: string;
  latencyMs: number;
  message: string;
  preview?: string;
  isCorsLikely?: boolean;
  testedAt: number;
}

export interface OllamaProviderConfig {
  baseUrl: string;
  defaultModel: string;
  keepAlive: string;
  numCtx: number;
  temperature: number;
  timeoutMs: number;
  availableModels: string[];
  agentModels: Partial<Record<AgentId, string>>;
}

export interface GitHubReleaseConfig {
  enabled: boolean;
  autoLocalGitCommit: boolean;
  token: string;
  owner: string;
  repo: string;
  branch: string;
  targetPath: string;
}

export interface VoiceProviderConfig {
  enabled: boolean;
  muted: boolean;
  bridgeUrl: string;
  citVoiceDir: string;
  useWebSpeechFallback: boolean;
  speakMode: 'summary' | 'full';
  agentProfiles: Record<AgentId, AgentVoiceProfile>;
}

export type UiAccentTheme = 'cyan' | 'emerald' | 'violet' | 'amber' | 'frost';

export type UiColorMode = 'dark' | 'light';

export interface UiCustomizationConfig {
  colorMode: UiColorMode;
  glassOpacity: number;
  glassBlur: number;
  accentTheme: UiAccentTheme;
  buildingViewMode: BuildingViewMode;
  showLeftPanel: boolean;
  showRightPanel: boolean;
  showCameraBar: boolean;
  showWorkflowBar: boolean;
  autoFollowWorkflow: boolean;
  show3DLabels: boolean;
  compactMode: boolean;
  leftPanelWidth: number;
  rightPanelWidth: number;
}

export interface VisualWorkflowSimState {
  active: boolean;
  stepIndex: number;
  phase: 'working' | 'handoff';
  speed: 0.5 | 1 | 2;
  label: string;
}

export interface DepartmentProviderConfig {
  activeProvider: LlmProviderKind;
  fallbackToSimulation: boolean;
  maxConcurrency: 1 | 2 | 3;
  gemini: GeminiProviderConfig;
  ollama: OllamaProviderConfig;
  github: GitHubReleaseConfig;
  antigravity: AntigravityConfig;
  voice: VoiceProviderConfig;
  ui: UiCustomizationConfig;
}

export interface DepartmentSession {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  tasks: PipelineTask[];
  logs: DepartmentLogEntry[];
}

export interface NowSpeakingState {
  isSpeaking: boolean;
  agentId: AgentId | null;
  agentNameVi: string | null;
  taskId: string | null;
  chunkIndex: number;
  totalChunks: number;
  currentChunkText: string;
  engine: 'cit-voice' | 'web-speech' | null;
  queueLength: number;
}

export interface VoiceOption {
  id: string;
  name: string;
  gender?: string;
  region?: string | null;
  description?: string;
  featured?: boolean;
  isCloned?: boolean;
}

export interface BridgeHealthInfo {
  checkedAt: number;
  bridgeReachable: boolean;
  citVoiceDir: string;
  dirExists: boolean;
  detectedMode: string;
  detectedEntries: string[];
  upstreamUrl: string;
  upstreamReachable: boolean;
  upstreamStatus: string;
  engine: string;
  agyCliAvailable?: boolean;
  agyCliPath?: string;
  antigravityIdePath?: string;
  error?: string;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  shortLabel: string;
  position: [number, number, number];
  target: [number, number, number];
  color?: string;
}

export interface ExportReportBundle {
  exportedAt: string;
  department: string;
  version: string;
  session: DepartmentSession;
  providerSummary: {
    activeProvider: LlmProviderKind;
    fallbackToSimulation: boolean;
    maxConcurrency: number;
    voiceBridgeUrl: string;
  };
}
