"use client";

import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { TraderInsigniaId, TraderThemeColor } from "@/lib/paper-trading/types";
import { Palette } from "lucide-react";
import TraderCustomizationForm from "./TraderCustomizationForm";

interface TraderCustomizationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentInsignia?: TraderInsigniaId;
  currentBio?: string;
  currentTheme?: TraderThemeColor;
  traderName: string;
  traderPublicId: string;
  rank: number;
  currentIsPublic?: boolean;
  onCustomizationSaved?: (updated: {
    customInsignia: TraderInsigniaId;
    customBio: string;
    customThemeColor: TraderThemeColor;
  }) => void;
}

export default function TraderCustomizationModal({
  open,
  onOpenChange,
  currentInsignia,
  currentBio,
  currentTheme,
  traderName,
  traderPublicId,
  rank,
  currentIsPublic,
  onCustomizationSaved,
}: TraderCustomizationModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[calc(100vw-1.5rem)] sm:w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 bg-surface-1/95 backdrop-blur-2xl border border-hairline/80 shadow-2xl rounded-3xl">
        <DialogHeader className="border-b border-hairline/70 pb-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-mono font-bold uppercase tracking-wider">
              Profile Customization
            </span>
            <span className="text-zinc-500 font-mono text-[11px]">{traderPublicId}</span>
          </div>
          <DialogTitle className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2 mt-1">
            <Palette className="h-5 w-5 text-amber-500 dark:text-amber-400" />
            <span>Customize Trader Identity</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
            Select your unique character avatar, tactical aura, and personal trading manifesto.
          </DialogDescription>
        </DialogHeader>

        <TraderCustomizationForm 
          currentInsignia={currentInsignia}
          currentBio={currentBio}
          currentTheme={currentTheme}
          traderName={traderName}
          traderPublicId={traderPublicId}
          rank={rank}
          currentIsPublic={currentIsPublic}
          onCustomizationSaved={(updated) => {
            onCustomizationSaved?.(updated);
            onOpenChange(false);
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
