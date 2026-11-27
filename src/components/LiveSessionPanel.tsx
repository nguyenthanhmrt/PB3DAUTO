import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Pause,
  Play,
  Radio,
  Terminal,
  Zap,
} from 'lucide-react';
import { AGENT_CLI_ALIAS, AGENTS_BY_ID, AGENTS_LIST } from '../agents/departmentConfig';
import { departmentStore } from '../store/departmentStore';
import {
  AgentId,
  AgentRuntimeStatus,
  AgentState,
  LiveSessionState,
} from '../types/agent';

interface LiveSessionPanelProps {
  agentStatuses: Record<AgentId, AgentRuntimeStatus>;
  selectedAgentId: AgentId | null;
  liveSession: LiveSessionState;
}

const DOT_STYLE: Record<AgentState, string> = {
  idle: 'bg-slate-500',
  thinking: 'bg-amber-400 animate-pulse shadow-[0_0_8px_#FBBF24]',
  working: 'bg-emerald-400 shadow-[0_0_10px_#10B981]',
  handoff: 'bg-purple-400 shadow-[0_0_8px_#A855F7]',
  done: 'bg-sky-400 shadow-[0_0_8px_#38BDF8]',
  speaking: 'bg-cyan-300 animate-pulse shadow-[0_0_8px_#22D3EE]',
  error: 'bg-rose-500 animate-ping',
};

const STATUS_LABEL_VI: Record<AgentState, string> = {
  idle: 'Nghỉ',
  thinking: 'Suy nghĩ',
  working: 'Làm việc',
  handoff: 'Bàn giao',
  done: 'Hoàn tất',
  speaking: 'Báo cáo',
  error: 'Lỗi',
};

const QUICK_CLI_COMMANDS: ReadonlyArray<{
  status: AgentState;
  label: string;
  task: string;
  cls: string;
}> = [
  {
    status: 'working',
    label: 'Working',
    task: 'Đang tối ưu API & render 3D theo thời gian thực...',
    cls: 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/50 text-emerald-200',
  },
  {
    status: 'thinking',
    label: 'Thinking',
    task: 'Đang phân tích log hệ thống & kiến trúc...',
    cls: 'bg-amber-500/20 hover:bg-amber-500/35 border-amber-400/50 text-amber-200',
  },
  {
    status: 'error',
    label: 'Error',
    task: 'Cảnh báo ngoại lệ: timeout khi đồng bộ dữ liệu!',
    cls: 'bg-rose-500/20 hover:bg-rose-500/35 border-rose-400/50 text-rose-200',
  },
  {
    status: 'idle',
    label: 'Idle',
    task: 'Hoàn tất phiên CLI — chuyển về trạng thái nghỉ.',
    cls: 'bg-slate-600/30 hover:bg-slate-600/45 border-slate-400/40 text-slate-200',
  },
];

export const LiveSessionPanel: React.FC<LiveSessionPanelProps> = ({
  agentStatuses,
  selectedAgentId,
  liveSession,
}) => {
  const [copiedCmd, setCopiedCmd] = useState(false);
  const logContainerRef = useRef<HTMLDivElement>(null);

  const activeAgentId: AgentId = selectedAgentId || 'CoderAgent';
  const activeAlias = AGENT_CLI_ALIAS[activeAgentId] || 'coder';
  const psCommand = `.\\scripts\\notify-agent.ps1 -AgentId "${activeAlias}" -Status "working" -Task "Đang build tính năng mới"`;

  const activeCount = useMemo(
    () =>
      AGENTS_LIST.filter(
        (ag) => (agentStatuses[ag.id]?.state || 'idle') !== 'idle',
      ).length,
    [agentStatuses],
  );

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = 0;
    }
  }, [liveSession.activityLogs.length]);

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(psCommand);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="h-full flex flex-col gap-2 text-[11px] text-slate-100">
      {/* HEADER TRẠNG THÁI LIVE LOCAL SESSION */}
      <div className="p-2 rounded-xl glass-subcard flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold flex items-center gap-1.5 ${
              liveSession.connected
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                : 'bg-amber-500/15 border-amber-400/50 text-amber-200'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                liveSession.connected
                  ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#10B981]'
                  : 'bg-amber-400'
              }`}
            />
            <span>
              {liveSession.connected
                ? 'LIVE 3D LOCAL (SSE)'
                : 'LOCAL SESSION FALLBACK'}
            </span>
          </span>
          <span className="text-[10px] font-mono text-slate-300">
            {activeCount}/{AGENTS_LIST.length} active
          </span>
        </div>

        <button
          type="button"
          onClick={() => void departmentStore.toggleLiveDemoMode()}
          className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold flex items-center gap-1 transition ${
            liveSession.simulating
              ? 'bg-emerald-400 text-slate-950 border-emerald-300 shadow'
              : 'glass-pill text-slate-100 hover:border-emerald-400/60'
          }`}
        >
          {liveSession.simulating ? (
            <Pause className="w-3 h-3" />
          ) : (
            <Play className="w-3 h-3" />
          )}
          <span>{liveSession.simulating ? 'Tắt Demo Mode' : 'Demo Mode'}</span>
        </button>
      </div>

      {/* PHẦN TRÊN: AGENT ROSTER (CLICK ĐỂ FOCUS BÀN 3D) */}
      <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center justify-between px-0.5 shrink-0">
          <span>Agent Roster · Bấm để Focus 3D</span>
          <span className="font-mono text-cyan-300">{liveSession.bridgeOrigin}</span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll space-y-1 pr-1">
          {AGENTS_LIST.map((ag) => {
            const st = agentStatuses[ag.id];
            const state = st?.state || 'idle';
            const isSelected = selectedAgentId === ag.id;
            const alias = AGENT_CLI_ALIAS[ag.id];
            const taskLabel =
              st?.currentActivity ||
              st?.activeTaskTitle ||
              'Đang chờ lệnh tại bàn làm việc...';

            return (
              <button
                key={ag.id}
                type="button"
                onClick={() => {
                  departmentStore.selectAgent(ag.id);
                  departmentStore.setCameraPreset(ag.id);
                }}
                className={`w-full text-left p-2 rounded-xl border transition flex items-center gap-2.5 ${
                  isSelected
                    ? 'bg-cyan-500/20 border-cyan-400/70'
                    : 'glass-subcard border-white/10 hover:border-white/30'
                }`}
              >
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black text-slate-950 shrink-0 shadow"
                  style={{ backgroundColor: ag.color }}
                >
                  B{ag.stepNumber}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold text-slate-100 truncate">
                        {ag.nameVi}
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-black/35 border border-white/15 font-mono text-[9px] text-cyan-300 shrink-0">
                        {alias}
                      </span>
                    </div>
                    <span className="flex items-center gap-1 text-[9.5px] text-slate-300 shrink-0">
                      <span
                        className={`w-2 h-2 rounded-full inline-block ${
                          DOT_STYLE[state] || DOT_STYLE.idle
                        }`}
                      />
                      <span>{STATUS_LABEL_VI[state]}</span>
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-300/85 truncate mt-0.5">
                    {taskLabel}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* QUICK CLI HOOK BAR */}
      <div className="p-2 rounded-xl glass-subcard border border-white/10 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span className="font-semibold text-cyan-200 flex items-center gap-1">
            <Zap className="w-3 h-3 text-cyan-300" />
            <span>
              Test Hook nhanh ({AGENTS_BY_ID[activeAgentId].shortName} ·{' '}
              <code>{activeAlias}</code>):
            </span>
          </span>
          <button
            type="button"
            onClick={() => void handleCopyCommand()}
            className="px-1.5 py-0.5 rounded bg-black/35 hover:bg-black/55 border border-white/15 text-[9.5px] text-slate-200 flex items-center gap-1"
            title="Copy lệnh PowerShell CLI Hook"
          >
            {copiedCmd ? (
              <Check className="w-3 h-3 text-emerald-300" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>{copiedCmd ? 'Đã copy' : 'Copy PS1'}</span>
          </button>
        </div>

        <div className="px-2 py-1 rounded bg-slate-950/85 border border-slate-700/70 font-mono text-[9.5px] text-emerald-300 truncate">
          {psCommand}
        </div>

        <div className="grid grid-cols-4 gap-1">
          {QUICK_CLI_COMMANDS.map((cmd) => (
            <button
              key={cmd.status}
              type="button"
              onClick={() =>
                void departmentStore.sendLiveHookEvent(
                  activeAgentId,
                  cmd.status,
                  cmd.task,
                )
              }
              className={`py-1 rounded-md border text-[9.5px] font-bold transition ${cmd.cls}`}
            >
              {cmd.label}
            </button>
          ))}
        </div>
      </div>

      {/* PHẦN DƯỚI: LIVE ACTIVITY LOG TERMINAL */}
      <div className="h-40 shrink-0 rounded-xl bg-[#090E1A] border border-slate-700/70 flex flex-col overflow-hidden">
        <div className="px-2.5 py-1.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-300 shrink-0">
          <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <Terminal className="w-3 h-3" />
            <span>Live Activity Log (CLI Hooks)</span>
          </span>
          <span className="text-slate-400">
            <Radio className="w-3 h-3 inline mr-1 text-emerald-400" />
            {liveSession.activityLogs.length}/50
          </span>
        </div>

        <div
          ref={logContainerRef}
          className="flex-1 min-h-0 overflow-y-auto tactical-scroll p-2 space-y-1 font-mono text-[10px]"
        >
          {liveSession.activityLogs.length === 0 ? (
            <div className="text-slate-500">
              Chưa có sự kiện CLI Hook nào. Bấm &ldquo;Demo Mode&rdquo; hoặc chạy{' '}
              <code>.\scripts\notify-agent.ps1</code>.
            </div>
          ) : (
            liveSession.activityLogs.map((log) => {
              const ts = new Date(log.timestamp).toLocaleTimeString('vi-VN', {
                hour12: false,
              });
              const statusColor =
                log.status === 'error'
                  ? 'text-rose-400'
                  : log.status === 'working'
                    ? 'text-emerald-400'
                    : log.status === 'thinking'
                      ? 'text-amber-300'
                      : 'text-cyan-300';
              return (
                <div key={log.id} className="leading-snug break-words">
                  <span className="text-slate-500">[{ts}]</span>{' '}
                  <span className={`font-bold ${statusColor}`}>
                    [{log.agentName} · {log.alias}]
                  </span>{' '}
                  <span className="text-slate-200">{log.task}</span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
