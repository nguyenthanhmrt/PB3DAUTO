import React, { useState } from 'react';
import {
  Check,
  Edit3,
  FileJson,
  FileText,
  FolderPlus,
  History,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { departmentStore } from '../store/departmentStore';
import { DepartmentProviderConfig, DepartmentSession } from '../types/agent';
import {
  exportSessionAsJson,
  exportSessionAsMarkdown,
  exportTaskAsJson,
  exportTaskAsMarkdown,
  printSessionReport,
  printTaskReport,
} from '../utils/reportExporter';

interface SessionHistoryDrawerProps {
  open: boolean;
  sessions: DepartmentSession[];
  activeSessionId: string;
  config: DepartmentProviderConfig;
  onClose: () => void;
}

export const SessionHistoryDrawer: React.FC<SessionHistoryDrawerProps> = ({
  open,
  sessions,
  activeSessionId,
  config,
  onClose,
}) => {
  const [newSessionName, setNewSessionName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  if (!open) return null;

  const handleCreateSession = (e: React.FormEvent) => {
    e.preventDefault();
    departmentStore.createSession(newSessionName);
    setNewSessionName('');
  };

  const startRename = (sess: DepartmentSession) => {
    setEditingId(sess.id);
    setEditingText(sess.name);
  };

  const commitRename = (id: string) => {
    if (editingText.trim()) {
      departmentStore.renameSession(id, editingText);
    }
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="ui-themed-surface w-full max-w-lg h-full tactical-glass-modal border-l flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                Lịch Sử Phiên Làm Việc ({sessions.length})
              </h2>
              <p className="text-[11px] text-slate-400">
                Lưu tự động trong bộ nhớ trình duyệt (ai_factory_7agents_v1)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tạo phiên mới */}
        <form
          onSubmit={handleCreateSession}
          className="p-3 border-b border-slate-800 flex gap-2"
        >
          <input
            type="text"
            value={newSessionName}
            onChange={(e) => setNewSessionName(e.target.value)}
            placeholder="Tên phiên mới (tùy chọn)..."
            className="flex-1 rounded-lg bg-slate-950/80 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1.5"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Tạo phiên</span>
          </button>
        </form>

        {/* Danh sách các phiên */}
        <div className="flex-1 overflow-y-auto tactical-scroll p-3 space-y-3">
          {sessions.map((sess) => {
            const isActive = sess.id === activeSessionId;
            const completedCount = sess.tasks.filter(
              (t) => t.status === 'completed',
            ).length;

            return (
              <div
                key={sess.id}
                className={`rounded-xl border p-3 space-y-2.5 transition ${
                  isActive
                    ? 'bg-slate-800/75 border-cyan-400/60'
                    : 'bg-slate-950/65 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {editingId === sess.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(sess.id);
                          }}
                          autoFocus
                          className="flex-1 rounded bg-slate-950 border border-cyan-400 px-2 py-0.5 text-xs text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(sess.id)}
                          className="p-1 rounded bg-cyan-500 text-slate-950"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-100 truncate">
                          {sess.name}
                        </span>
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[10px] font-semibold">
                            Đang mở
                          </span>
                        )}
                      </div>
                    )}
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {new Date(sess.updatedAt).toLocaleString('vi-VN')} ·{' '}
                      {sess.tasks.length} tác vụ ({completedCount} hoàn thành)
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => departmentStore.switchSession(sess.id)}
                        className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-[10px] font-semibold"
                      >
                        Mở phiên
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startRename(sess)}
                      className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-400 hover:text-slate-100"
                      title="Đổi tên phiên"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => departmentStore.deleteSession(sess.id)}
                      className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-400 hover:text-rose-400"
                      title="Xóa phiên"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Xuất báo cáo toàn phiên */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => exportSessionAsMarkdown(sess)}
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-cyan-200 flex items-center gap-1"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Xuất Phiên (.md)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSessionAsJson(sess, config)}
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-emerald-200 flex items-center gap-1"
                  >
                    <FileJson className="w-3 h-3" />
                    <span>JSON An Toàn</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => printSessionReport(sess)}
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-amber-200 flex items-center gap-1"
                  >
                    <Printer className="w-3 h-3" />
                    <span>In / PDF Phiên</span>
                  </button>
                </div>

                {/* Danh sách tác vụ bên trong phiên */}
                {sess.tasks.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {sess.tasks.slice(0, 6).map((task) => (
                      <div
                        key={task.id}
                        className="px-2 py-1.5 rounded bg-slate-900/80 border border-slate-800/80 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (!isActive) departmentStore.switchSession(sess.id);
                            departmentStore.selectTask(task.id);
                            onClose();
                          }}
                          className="text-left text-slate-200 hover:text-cyan-300 truncate flex-1"
                        >
                          {task.title}
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => exportTaskAsMarkdown(task, sess.name)}
                            className="p-1 text-slate-400 hover:text-cyan-300"
                            title="Xuất .md"
                          >
                            <FileText className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportTaskAsJson(task, sess.name, config)}
                            className="p-1 text-slate-400 hover:text-emerald-300"
                            title="Xuất .json an toàn"
                          >
                            <FileJson className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => printTaskReport(task, sess.name)}
                            className="p-1 text-slate-400 hover:text-amber-300"
                            title="In PDF"
                          >
                            <Printer className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
