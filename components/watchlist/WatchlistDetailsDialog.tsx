"use client";

import React, { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateWatchlistItem } from "@/lib/actions/watchlist.actions";
import {
  DEFAULT_LIST_NAME,
  LIST_NAME_MAX_LENGTH,
  WATCH_NOTE_MAX_LENGTH,
  parseTargetPrice,
  targetProgress,
} from "@/lib/watchlist/format";
import type { StockWithData } from "@/types/watchlist.types";

/**
 * Edits a watchlist row's target price, note and list in one dialog.
 *
 * One form and one save, because the three answer the same question — "why is
 * this on my list and what am I waiting for" — and splitting them into separate
 * inline editors would mean three round trips to record one decision.
 */
export default function WatchlistDetailsDialog({
  stock,
  lists,
  open,
  onOpenChange,
  onSaved,
}: {
  stock: StockWithData | null;
  /** Existing list names, offered as a datalist so they stay consistent. */
  lists: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [target, setTarget] = useState("");
  const [note, setNote] = useState("");
  const [listName, setListName] = useState(DEFAULT_LIST_NAME);
  const [pending, startTransition] = useTransition();

  // Reseeded whenever the dialog opens on a different row, so editing AAPL
  // after MSFT does not present MSFT's note.
  useEffect(() => {
    if (!open || !stock) return;
    setTarget(stock.targetPrice != null ? String(stock.targetPrice) : "");
    setNote(stock.note ?? "");
    setListName(stock.listName || DEFAULT_LIST_NAME);
  }, [open, stock]);

  const parsed = parseTargetPrice(target);
  const targetError = "error" in parsed ? parsed.error : null;
  const preview =
    !targetError && "value" in parsed ? targetProgress(stock?.currentPrice, parsed.value) : null;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stock) return;
    if (targetError) {
      toast.error(targetError);
      return;
    }

    startTransition(async () => {
      const result = await updateWatchlistItem(stock.symbol, {
        targetPrice: target,
        note,
        listName,
      });

      if (result.success) {
        toast.success(`Saved ${stock.symbol}`);
        onOpenChange(false);
        onSaved();
      } else {
        toast.error(result.error ?? "Could not save those details");
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-hairline bg-surface-1 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-gray-100">{stock?.symbol} details</DialogTitle>
          <DialogDescription className="text-gray-400">
            {stock?.company}
            {stock?.priceFormatted && stock.priceFormatted !== "N/A" && ` · ${stock.priceFormatted}`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="wl-target" className="text-xs font-medium text-gray-400">
              Target price <span className="text-gray-500">(optional)</span>
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
                $
              </span>
              <input
                id="wl-target"
                type="text"
                inputMode="decimal"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="Leave blank for none"
                autoComplete="off"
                className="h-9 w-full rounded-lg border border-hairline bg-surface-2 pl-6 pr-3 font-mono text-xs text-gray-100 outline-none placeholder:text-gray-500 focus:border-hairline-strong"
              />
            </div>
            {targetError && target.trim() !== "" && <p className="text-xs text-red-400">{targetError}</p>}
            {preview && (
              <p className="text-[11px] text-gray-400">
                {preview.direction === "at"
                  ? "Trading at your target right now."
                  : `${Math.abs(preview.percent).toFixed(2)}% ${preview.direction === "above" ? "above" : "below"} current price.`}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="wl-note" className="text-xs font-medium text-gray-400">
                Why are you watching it? <span className="text-gray-500">(optional)</span>
              </Label>
              {note.length > WATCH_NOTE_MAX_LENGTH - 60 && (
                <span className="text-[10px] tabular-nums text-gray-500">
                  {WATCH_NOTE_MAX_LENGTH - note.length} left
                </span>
              )}
            </div>
            <Textarea
              id="wl-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={WATCH_NOTE_MAX_LENGTH}
              rows={2}
              placeholder="e.g. Waiting for next earnings report..."
              className="min-h-[3.75rem] resize-none border-hairline bg-surface-2 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wl-list" className="text-xs font-medium text-gray-400">
              List group
            </Label>
            {/* A free-text field with suggestions rather than a fixed select:
                lists are created by naming them, and a dropdown of lists you
                cannot add to would be a dead end on an empty watchlist. */}
            <input
              id="wl-list"
              list="wl-list-options"
              value={listName}
              onChange={(e) => setListName(e.target.value)}
              maxLength={LIST_NAME_MAX_LENGTH}
              placeholder={DEFAULT_LIST_NAME}
              autoComplete="off"
              className="h-9 w-full rounded-lg border border-hairline bg-surface-2 px-3 text-xs text-gray-100 outline-none placeholder:text-gray-500 focus:border-hairline-strong"
            />
            <datalist id="wl-list-options">
              {lists.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-8.5 px-3.5 text-xs text-gray-400 hover:bg-tint-strong hover:text-gray-100"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending || !!targetError}
              className="h-8.5 bg-yellow-500 px-4 text-xs font-bold text-ink hover:bg-yellow-400"
            >
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
