import React, { useState } from 'react';
import {
  Building2,
  FileText,
  Lightbulb,
  RefreshCw,
  UserCheck,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { AGENTS_BY_ID } from '../agents/departmentConfig';
import { resolveAgentModel, testAgentApiModel } from '../services/llmProvider';
import { departmentStore } from '../store/departmentStore';
import {
  AgentApiTestResult,
  AgentId,
  AgentRuntimeStatus,
  DepartmentProviderConfig,
  PipelineTask,
} from '../types/agent';

interface DepartmentRoomCardProps {
  agentId: AgentId;
  agentStatus: AgentRuntimeStatus;
  config: DepartmentProviderConfig;
  selectedTask: PipelineTask | null;
  lightOn: boolean;
  onOpenInspector: (agentId: AgentId) => void;
}

const STATE_LABEL_VI: Record<string, { text: string; cls: string }> = {
  idle: { text: 'Sẵn sàng', cls: 'bg-slate-800/50 text-slate-200 border-slate-400/30' },
  thinking: { text: 'Phân tích', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40' },
  working: { text: 'Đang xử lý', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/50' },
  handoff: { text: 'Bàn giao', cls: 'bg-purple-500/20 text-purple-200 border-purple-400/50' },
  done: { text: 'Hoàn tất', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50' },
  speaking: { text: 'Đang nói', cls: 'bg-cyan-500/25 text-cyan-100 border-cyan-400/60' },
};

export const DepartmentRoomCard: React.FC<DepartmentRoomCardProps> = ({
  agentId,
  agentStatus,
  config,
  selectedTask,
  lightOn,
  onOpenInspector,
}) => {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AgentApiTestResult | null>(null);

  const ag = AGENTS_BY_ID[agentId];
  const stepData = selectedTask?.steps[agentId];
  const modelUsed = resolveAgentModel(config, agentId, config.activeProvider);
  const qaErrCount =
    selectedTask?.qaVerification && !selectedTask.qaVerification.passed
      ? selectedTask.qaVerification.errorDetails?.length ||
        selectedTask.qaVerification.issues?.length ||
        0
      : 0;
  const displayState = agentStatus.isSpeaking ? 'speaking' : agentStatus.state;
  const badge = STATE_LABEL_VI[displayState] || STATE_LABEL_VI.idle;

  const handleTestApi = async () => {
    setTesting(true);
    try {
      const res = await testAgentApiModel({
        agent: ag,
        provider: config.activeProvider,
        config,
      });
      setTestResult(res);
    } finally {
      setTesting(false);
    }
  };

  const handleSpeak = () => {
    const text =
      stepData?.summary ||
      `Phòng 0${ag.stepNumber}, ${ag.nameVi}. Nhiệm vụ chính: ${ag.roleSubtitle}.`;
    departmentStore.speakTextForAgent(agentId, text, selectedTask?.id);
  };

  return (
    <div
      className="pointer-events-auto ui-themed-surface tactical-glass rounded-2xl p-3 w-full max-w-[510px] mx-auto shadow-2xl space-y-2 border"
      style={{ borderColor: `${ag.color}66` }}
    >
      {/* Dòng tiêu đề phòng ban */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{
              backgroundColor: ag.color,
              boxShadow: `0 0 12px ${ag.color}`,
            }}
          />
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-100 truncate">
              PHÒNG 0{ag.stepNumber} · {ag.nameVi}
            </div>
            <div className="text-[10px] text-slate-300/85 truncate">
              {ag.roleSubtitle}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => departmentStore.setCameraPreset('building')}
            className="px-2 py-1 rounded-lg glass-subcard hover:border-cyan-400/60 text-[10px] font-semibold text-cyan-200 flex items-center gap-1 transition"
            title="Thu phóng ra góc nhìn toàn Tòa Nhà"
          >
            <Building2 className="w-3 h-3" />
            <span>Toàn Tòa Nhà</span>
          </button>
          <button
            type="button"
            onClick={() => departmentStore.closeDepartmentRoomCard()}
            aria-label="Đóng thẻ phòng ban"
            className="p-1 rounded-lg glass-subcard hover:border-rose-400/60 text-slate-300 hover:text-rose-200 transition"
            title="Đóng thẻ phòng (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Trạng thái & Model AI hiện tại */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] px-2 py-1 rounded-lg glass-subcard">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`px-1.5 py-0.5 rounded border font-semibold ${badge.cls}`}>
            {badge.text}
          </span>
          <span className="font-mono text-cyan-200">
            {config.activeProvider} / {modelUsed || 'sim'}
          </span>
        </div>
        <div className="text-slate-300 flex items-center gap-2">
          <span>
            Chờ: <strong className="text-amber-300">{agentStatus.queueCount}</strong>
          </span>
          <span>·</span>
          <span>
            Xong: <strong className="text-emerald-300">{agentStatus.tasksCompletedCount}</strong>
          </span>
        </div>
      </div>

      {agentStatus.currentActivity && (
        <div className="text-[10.5px] text-sky-100 leading-snug px-2 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/35">
          <span className="font-semibold text-sky-200">Đang thực hiện: </span>
          {agentStatus.currentActivity}
        </div>
      )}

      {stepData?.summary && (
        <div className="text-[10.5px] text-slate-200 leading-snug px-2 py-1.5 rounded-lg glass-subcard line-clamp-2">
          <span className="font-semibold text-cyan-200">Kết quả gần nhất: </span>
          {stepData.summary}
        </div>
      )}

      {selectedTask &&
        ((agentId === 'QaAgent' && (selectedTask.status === 'awaiting_qa_decision' || qaErrCount > 0)) ||
          (agentId === 'ReviewAgent' && selectedTask.status === 'awaiting_approval')) && (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/45 text-[10px]">
            <span className="font-semibold text-amber-100 truncate">
              {agentId === 'QaAgent'
                ? `QA phát hiện ${qaErrCount} lỗi (${selectedTask.qaVerification?.score ?? '--'}/100)`
                : 'Đang chờ Tổng Duyệt (Prompt chỉnh sửa hoặc Duyệt GitHub)'}
            </span>
            <button
              type="button"
              onClick={() => onOpenInspector(agentId)}
              className="px-2 py-0.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold shrink-0 transition"
            >
              Xử Lý Ngay
            </button>
          </div>
        )}

      {testResult && testResult.agentId === agentId && (
        <div
          className={`text-[10px] px-2 py-1 rounded-lg border ${
            testResult.ok
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-100'
          }`}
        >
          {testResult.ok ? '✓' : '✕'} {testResult.message} ({testResult.latencyMs}ms)
        </div>
      )}

      {/* 5 Nút tương tác trực tiếp với phòng ban */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => departmentStore.summonManagerToAgent(agentId)}
          className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-100 text-[10.5px] font-semibold flex items-center gap-1 transition"
        >
          <UserCheck className="w-3 h-3" />
          <span>Gọi Quản Lý</span>
        </button>

        <button
          type="button"
          onClick={() => departmentStore.toggleRoomLight(agentId)}
          className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1 transition ${
            lightOn
              ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/45 text-emerald-100'
              : 'glass-subcard text-slate-300 hover:border-white/40'
          }`}
        >
          <Lightbulb className="w-3 h-3" />
          <span>Đèn: {lightOn ? 'Bật' : 'Tắt'}</span>
        </button>

        <button
          type="button"
          onClick={handleSpeak}
          className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 text-[10.5px] font-semibold flex items-center gap-1 transition"
        >
          <Volume2 className="w-3 h-3" />
          <span>Nghe Báo Cáo</span>
        </button>

        <button
          type="button"
          onClick={() => void handleTestApi()}
          disabled={testing}
          className="px-2.5 py-1 rounded-lg glass-subcard hover:border-sky-400/60 text-sky-200 text-[10.5px] font-semibold flex items-center gap-1 transition disabled:opacity-60"
        >
          {testing ? (
            <RefreshCw className="w-3 h-3 animate-spin" />
          ) : (
            <Zap className="w-3 h-3" />
          )}
          <span>Test API</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenInspector(agentId)}
          className="px-2.5 py-1 rounded-lg glass-subcard hover:border-cyan-400/60 text-slate-100 text-[10.5px] font-semibold flex items-center gap-1 transition ml-auto"
        >
          <FileText className="w-3 h-3 text-cyan-300" />
          <span>Xem Báo Cáo</span>
        </button>
      </div>
    </div>
  );
};
