export type AgentId =
  | 'IdeaAgent'
  | 'EditorAgent'
  | 'CoderAgent'
  | 'UiAgent'
  | 'IntegratorAgent'
  | 'AntigravityAgent'
  | 'QaAgent'
  | 'ReviewAgent'
  | 'GitHubAgent';

export const AGENT_PIPELINE_ORDER: readonly AgentId[] = [
  'IdeaAgent',
  'EditorAgent',
  'CoderAgent',
  'UiAgent',
  'IntegratorAgent',
  'AntigravityAgent',
  'QaAgent',
  'ReviewAgent',
  'GitHubAgent',
] as const;

export type AgentState =
  | 'idle'
  | 'thinking'
  | 'working'
  | 'handoff'
  | 'done'
  | 'speaking'
  | 'error';

export type TargetPlatform = 'both' | 'android' | 'windows' | 'web';

export type ReleaseDeliveryMode = 'disk' | 'github' | 'both';

export type ReleaseArtifactKind =
  | 'windows_exe'
  | 'windows_zip'
  | 'android_apk'
  | 'android_zip'
  | 'web_dist'
  | 'web_zip';

export interface ReleaseArtifactItem {
  kind: ReleaseArtifactKind;
  platform: 'windows' | 'android' | 'web';
  label: string;
  fileName: string;
  filePath: string;
  sizeBytes: number;
  format: string;
  verified: boolean;
  note?: string;
}

export interface ReleasePackageResult {
  ok: boolean;
  deliveryMode: ReleaseDeliveryMode;
  targetPlatform: TargetPlatform;
  buildMode?: 'built-app' | 'prebuilt-binary' | 'static-html' | 'fallback-shell';
  outputDir: string;
  packagedAt: number;
  summary: string;
  artifacts: ReleaseArtifactItem[];
  warnings?: string[];
  error?: string;
}

export type CameraPresetId =
  | 'topdown'
  | 'building'
  | 'satellite'
  | 'overview'
  | 'isometric'
  | 'floor1'
  | 'floor2'
  | 'floor3'
  | 'floor4'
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
  currentActivity: string;
  activityStartedAt: number | null;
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
  liveActivity?: string;
  inputSummary?: string;
  inputDetail?: string;
  content: string;
  qualityScore?: number;
  error?: string;
}

export type TaskStatus =
  | 'queued'
  | 'running'
  | 'awaiting_qa_decision'
  | 'awaiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled';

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
  agyLiveStage?: string;
  agyRequestedModel?: string;
  agyActiveModel?: string;
  agyModelSwitches?: AgyModelSwitchRecord[];
  agyQuotaError?: boolean;
  agyQuotaWarning?: AgyQuotaWarningSummary | null;
  autoOpenedAt?: number;
  autoOpenMessage?: string;
}

export type AgyModelStatusKind = 'available' | 'cooldown' | 'exhausted';
export type AgyQuotaWarningLevel = 'ok' | 'low' | 'exhausted';

export interface AgyModelQuotaItem {
  id: string;
  label: string;
  family: string;
  tier: string;
  status: AgyModelStatusKind;
  cooldownUntil?: number;
  lastError?: string;
  failureCount: number;
  successCount: number;
}

export interface AgyModelSwitchRecord {
  fromModel: string;
  toModel: string;
  reason: string;
  timestamp: number;
}

export interface AgyQuotaEvent {
  id: string;
  timestamp: number;
  type: 'quota_hit' | 'switched' | 'recovered';
  modelId?: string;
  fromModel?: string;
  toModel?: string;
  message: string;
}

export interface AgyQuotaWarningSummary {
  level: AgyQuotaWarningLevel;
  message: string;
  earliestResetAt: number | null;
  exhaustedCount: number;
  availableCount: number;
}

export interface AgyQuotaOverview {
  checkedAt: number;
  agyPath?: string;
  activeModel: string;
  availableCount: number;
  exhaustedCount: number;
  totalCount: number;
  poolAvailableCount: number;
  poolTotalCount: number;
  warningLevel: AgyQuotaWarningLevel;
  warningMessage: string;
  earliestResetAt: number | null;
  models: AgyModelQuotaItem[];
  recentEvents: AgyQuotaEvent[];
}

export type QaErrorCategory =
  | 'typecheck'
  | 'test'
  | 'build'
  | 'security'
  | 'structure'
  | 'spec';

export interface QaErrorDetail {
  id: string;
  code: string;
  category: QaErrorCategory;
  severity: 'critical' | 'error' | 'warning';
  title: string;
  file?: string;
  line?: number;
  message: string;
  suggestedFix: string;
  rawLog?: string;
}

export interface ApprovalRevisionRecord {
  id: string;
  timestamp: number;
  action: 'request_changes' | 'approve' | 'qa_to_antigravity' | 'qa_escalate_review';
  prompt?: string;
  note?: string;
  fromStep: number;
  toStep: number;
}

export interface QaWorkspaceCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  severity?: 'critical' | 'error' | 'warning';
  file?: string;
  rawOutput?: string;
}

export interface QaWorkspaceCheckResult {
  passed: boolean;
  score: number;
  summary: string;
  checkedAt: number;
  checks: QaWorkspaceCheckItem[];
  issues: string[];
  errorDetails: QaErrorDetail[];
  source?: 'bridge' | 'static-analysis' | 'combined';
  workspaceFileCount: number;
  codeFileCount: number;
  npmScriptRan?: string;
}

export interface AntigravityConfig {
  autoExportOnComplete: boolean;
  autoInvokeAgy: boolean;
  autoFixOnQaFail: boolean;
  requireApprovalBeforeGithub: boolean;
  simulateQaErrorOnce: boolean;
  autoOpenOnComplete: boolean;
  autoOpenMode: AntigravityAutoOpenMode;
  agyPath: string;
  agyMode: 'auto' | 'accept-edits' | 'plan';
  agyModel: string;
  agyTimeoutSec: number;
  autoSwitchModel: boolean;
  agyFallbackModels: string[];
  quotaCooldownMin: number;
  quotaWarnThreshold: number;
  apkStartPath: string;
  apkStartDevice: string;
  preferApkStart: boolean;
  exportBaseDir: string;
  releaseOutputDir: string;
}

export interface ApkStartEnvironmentInfo {
  detected: boolean;
  exeAvailable: boolean;
  exePath: string;
  dataDir: string;
  settingsPath: string;
  device: string;
  runtimeDir: string;
  sharedDir: string;
  avdPresent: boolean;
  adbConnected: boolean;
  status: 'ready' | 'config-only' | 'not-found';
}

export type RuntimeTestMode = 'local' | 'apk' | 'emulator';

export interface RuntimeTestCheckItem {
  id: string;
  label: string;
  passed: boolean;
  skipped?: boolean;
  severity?: 'critical' | 'error' | 'warning';
  durationMs?: number;
  detail: string;
  rawOutput?: string;
}

export interface RuntimeTestScreenshot {
  mode: RuntimeTestMode;
  label: string;
  fileName: string;
  filePath: string;
}

export interface RuntimeTestSuiteResult {
  mode: RuntimeTestMode;
  label: string;
  passed: boolean;
  skipped?: boolean;
  durationMs: number;
  summary: string;
  checks: RuntimeTestCheckItem[];
  screenshots: RuntimeTestScreenshot[];
}

export interface RuntimeTestReport {
  ok: boolean;
  passed: boolean;
  score: number;
  slug: string;
  title: string;
  projectDir: string;
  reportDir: string;
  startedAt: number;
  completedAt: number;
  durationMs: number;
  modes: RuntimeTestMode[];
  summary: string;
  suites: RuntimeTestSuiteResult[];
  screenshots: RuntimeTestScreenshot[];
  status?: 'running' | 'completed' | 'failed' | 'cancelled';
  jobId?: string;
  liveStage?: string;
  error?: string;
}

export interface TestEnvironmentInfo {
  checkedAt: number;
  nodeVersion: string;
  browserAvailable: boolean;
  browserPath: string;
  androidSdkAvailable: boolean;
  androidCliAvailable: boolean;
  adbAvailable: boolean;
  emulatorAvailable: boolean;
  hypervisorPresent: boolean;
  systemImages?: string[];
  avds: string[];
  apkStart?: ApkStartEnvironmentInfo;
  devices: Array<{
    serial: string;
    state: string;
    kind: 'emulator' | 'physical';
    model: string;
  }>;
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
  qaEscalatedToReview?: boolean;
  revisionCount?: number;
  latestRevisionPrompt?: string;
  revisionHistory?: ApprovalRevisionRecord[];
  releaseDeliveryMode?: ReleaseDeliveryMode;
  releaseOutputDir?: string;
  releasePackageInfo?: ReleasePackageResult;
  runtimeTestReport?: RuntimeTestReport;
  cloudBuildInfo?: CloudBuildRunInfo;
  errorMessage?: string;
}

export interface CloudBuildAssetItem {
  name: string;
  size: number;
  downloadUrl: string;
  contentType?: string;
}

export interface CloudBuildRunInfo {
  status: 'idle' | 'dispatching' | 'queued' | 'in_progress' | 'completed' | 'failed';
  conclusion?: 'success' | 'failure' | 'cancelled' | null;
  provider: 'github-actions';
  owner: string;
  repo: string;
  branch: string;
  workflowFile: string;
  platform: TargetPlatform;
  projectSlug: string;
  releaseTag: string;
  runId?: number;
  runUrl?: string;
  releaseUrl?: string;
  assets: CloudBuildAssetItem[];
  message: string;
  triggeredAt: number;
  updatedAt: number;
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
  enableCloudBuild: boolean;
  workflowFile: string;
  autoInstallWorkflow: boolean;
  autoCreateRelease: boolean;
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

export type CompanySkillCategory =
  | 'ui_ux'
  | 'android_core'
  | 'ai_media'
  | 'security_qa'
  | 'multi_device'
  | 'devops_git';

export interface CompanySkillItem {
  id: string;
  name: string;
  description: string;
  category: CompanySkillCategory;
  assignedAgents: AgentId[];
  keywords: string[];
  skillFilePath?: string;
  excerpt?: string;
  source: 'disk' | 'builtin';
}

export interface CompanySkillsConfig {
  enabled: boolean;
  autoMatchByTask: boolean;
  disabledSkillIds: string[];
}

export type UiColorMode = 'dark' | 'light';

export type HudWindowId =
  | 'dispatch'
  | 'taskMonitor'
  | 'inspector'
  | 'logs'
  | 'youtube'
  | 'reviewCouncil'
  | 'afterSales'
  | 'liveSession'
  | 'consultation';

export type ConsultationServiceType =
  | 'android_app'
  | 'windows_software'
  | 'website_portal'
  | 'multi_platform'
  | 'maintenance_service';

export type ConsultationBudgetTier = 'starter' | 'growth' | 'enterprise';

export type ConsultationStage =
  | 'intake'
  | 'discovery'
  | 'proposal'
  | 'approved'
  | 'handed_off';

export type ConsultationChecklistKey =
  | 'business_goal'
  | 'target_platform'
  | 'mvp_scope'
  | 'security_data'
  | 'integrations'
  | 'warranty_sla';

export interface ConsultationProposalSummary {
  recommendedStack: string;
  buildingFloorLabel: string;
  estimatedWeeks: number;
  estimatedBudgetRange: string;
  suggestedWarrantyTier: WarrantyPlanTier;
  deliverables: string[];
  risksAndNotes: string[];
  generatedAt: number;
}

export interface ConsultationRecord {
  id: string;
  code: string;
  customerName: string;
  contactInfo: string;
  projectTitle: string;
  serviceType: ConsultationServiceType;
  targetPlatform: TargetPlatform;
  problemStatement: string;
  targetUsers: string;
  budgetTier: ConsultationBudgetTier;
  desiredWeeks: number;
  stage: ConsultationStage;
  checklist: Partial<Record<ConsultationChecklistKey, boolean>>;
  consultantNotes: string;
  proposal: ConsultationProposalSummary | null;
  linkedTaskId?: string;
  linkedWarrantyId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface LiveActivityLogItem {
  id: string;
  timestamp: number;
  agentId: AgentId;
  alias: string;
  agentName: string;
  status: AgentState;
  task: string;
  source?: string;
}

export interface LiveSessionState {
  connected: boolean;
  simulating: boolean;
  bridgeOrigin: string;
  activityLogs: LiveActivityLogItem[];
  lastEventAt: number | null;
}

export type ReviewCouncilMemberId =
  | 'architect'
  | 'qa_security'
  | 'product_ux'
  | 'release_ops';

export type ReviewCouncilVoteDecision = 'pending' | 'approved' | 'revision';

export interface ReviewCouncilMemberVote {
  memberId: ReviewCouncilMemberId;
  decision: ReviewCouncilVoteDecision;
  score: number;
  comment: string;
  updatedAt: number;
}

export interface ReviewCouncilRecord {
  taskId: string;
  status: 'pending' | 'in_review' | 'approved' | 'changes_requested';
  votes: Record<ReviewCouncilMemberId, ReviewCouncilMemberVote>;
  executiveSummary: string;
  finalizedAt: number | null;
  updatedAt: number;
}

export type WarrantyPlanTier = 'standard' | 'business' | 'vip';

export type WarrantyCheckId =
  | 'backup'
  | 'crash_logcat'
  | 'security_deps'
  | 'perf_audit';

export interface WarrantyRecord {
  id: string;
  sourceTaskId?: string;
  projectTitle: string;
  platform: TargetPlatform;
  releaseVersion: string;
  customerName: string;
  contactInfo?: string;
  planTier: WarrantyPlanTier;
  durationMonths: number;
  startDate: number;
  endDate: number;
  notes?: string;
  checksCompleted: Partial<Record<WarrantyCheckId, number>>;
  lastMaintenanceAt: number | null;
  createdAt: number;
}

export type MaintenanceTicketCategory =
  | 'bugfix'
  | 'security'
  | 'upgrade'
  | 'support';

export type MaintenanceTicketPriority = 'P0' | 'P1' | 'P2' | 'P3';

export type MaintenanceTicketStatus =
  | 'open'
  | 'in_progress'
  | 'patched'
  | 'closed';

export interface MaintenanceTicket {
  id: string;
  warrantyId: string | null;
  projectTitle: string;
  platform: TargetPlatform;
  title: string;
  description: string;
  category: MaintenanceTicketCategory;
  priority: MaintenanceTicketPriority;
  status: MaintenanceTicketStatus;
  reporterName: string;
  resolutionNote?: string;
  linkedHotfixTaskId?: string;
  createdAt: number;
  updatedAt: number;
  resolvedAt?: number | null;
}

export interface AfterSalesState {
  warranties: WarrantyRecord[];
  tickets: MaintenanceTicket[];
}

export interface HudWindowState {
  id: HudWindowId;
  visible: boolean;
  minimized: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

export type HudWindowSizePreset = 'sm' | 'md' | 'lg';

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
  workflowBarCollapsed: boolean;
  showWorkflowDiagram: boolean;
  showWorkflowSimControls: boolean;
  show3DWorkflowNetwork: boolean;
  showNotifications: boolean;
  showDynamicIsland: boolean;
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
  skills: CompanySkillsConfig;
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
