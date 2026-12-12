import { useState } from "react";
import { CalendarPlus, CheckCircle2, ListTodo, Loader2, X } from "lucide-react";
import type { PendingWorkspaceAction } from "../types";

interface WorkspaceConfirmModalProps {
  action: PendingWorkspaceAction | null;
  onConfirm: (action: PendingWorkspaceAction) => Promise<void>;
  onCancel: () => void;
}

export default function WorkspaceConfirmModal({
  action,
  onConfirm,
  onCancel,
}: WorkspaceConfirmModalProps) {
  const [submitting, setSubmitting] = useState(false);

  if (!action) return null;

  const isEvent = action.operation === "create_event";

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm(action);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirm Google Workspace Action"
        className="w-full max-w-md rounded-2xl bg-[#0a0f16] border border-cyan-400/35 p-5 shadow-2xl space-y-4 text-white"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {isEvent ? (
              <CalendarPlus size={20} className="text-cyan-300 shrink-0" />
            ) : (
              <ListTodo size={20} className="text-violet-300 shrink-0" />
            )}
            <div>
              <h3 className="text-base font-semibold">
                {isEvent ? "Confirm Calendar Event" : "Confirm Google Task"}
              </h3>
              <p className="text-xs text-white/55">
                Review before adding to your Google account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="p-1.5 rounded-lg text-white/55 hover:text-white hover:bg-white/10"
            aria-label="Cancel action"
          >
            <X size={16} />
          </button>
        </div>

        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5 space-y-2 text-xs">
          <div>
            <span className="text-white/45 block">Title</span>
            <p className="text-sm font-medium text-white">{action.title}</p>
          </div>
          {action.startIso && (
            <div>
              <span className="text-white/45 block">Start Time</span>
              <p className="font-mono text-cyan-200">
                {new Date(action.startIso).toLocaleString()}
              </p>
            </div>
          )}
          {action.dueIso && (
            <div>
              <span className="text-white/45 block">Due Date</span>
              <p className="font-mono text-violet-200">
                {new Date(action.dueIso).toLocaleDateString()}
              </p>
            </div>
          )}
          {action.location && (
            <div>
              <span className="text-white/45 block">Location</span>
              <p className="text-white/85">{action.location}</p>
            </div>
          )}
          {action.description && (
            <div>
              <span className="text-white/45 block">Notes</span>
              <p className="text-white/80 whitespace-pre-wrap">{action.description}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white/80"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/50 text-xs font-medium text-cyan-100 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={14} />
                <span>Confirm & Create</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
