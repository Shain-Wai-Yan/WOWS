"use client";

import React, { useEffect, useRef, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { TRADE_NOTE_MAX_LENGTH } from "@/lib/paper-trading/engine";
import { Loader2 } from "lucide-react";

/**
 * Inline editor for a trade's journal note.
 *
 * Shared by the mobile cards and the desktop table so the two can't drift on
 * what a note is allowed to be. Mounting it *is* entering edit mode — the
 * parent decides when it exists, which keeps "which row am I editing" a single
 * piece of state rather than one per row.
 */
export default function TradeNote({
  initial,
  onSave,
  onCancel,
}: {
  initial?: string;
  onSave: (note: string) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial ?? "");
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  // Focus on mount with the caret at the end, not selecting the existing text —
  // this is usually an edit, and landing with everything selected means one
  // stray keystroke destroys the note.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  const save = async () => {
    setSaving(true);
    const ok = await onSave(value);
    setSaving(false);
    if (ok) onCancel();
  };

  return (
    <div className="space-y-2">
      <Textarea
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={TRADE_NOTE_MAX_LENGTH}
        rows={3}
        placeholder="What was the idea? What would you do differently?"
        aria-label="Trade note"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          }
          // ⌘/Ctrl+Enter saves. Plain Enter stays a newline: these are
          // paragraphs, not chat messages.
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void save();
          }
        }}
        className="min-h-[5rem] resize-none bg-surface-2 text-sm"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={save}
          disabled={saving}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-yellow-500 px-3 text-xs font-bold text-ink hover:bg-yellow-400 disabled:opacity-50"
        >
          {saving && <Loader2 className="h-3 w-3 animate-spin" />}
          Save
        </button>
        <button
          onClick={onCancel}
          disabled={saving}
          className="h-8 rounded-lg px-3 text-xs font-semibold text-zinc-400 hover:text-gray-100 disabled:opacity-50"
        >
          Cancel
        </button>
        <span className="ml-auto text-xs tabular-nums text-zinc-600">
          {TRADE_NOTE_MAX_LENGTH - value.length}
        </span>
      </div>
    </div>
  );
}
