"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  INSIGNIA_CATALOG,
  THEME_COLOR_MAP,
  TraderInsigniaIcon,
} from "./TraderInsignias";
import type { TraderInsigniaId, TraderThemeColor } from "@/lib/paper-trading/types";
import { updateTraderProfile } from "@/lib/actions/profile.actions";
import { Sparkles, Check, Loader2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { telemetryAudio } from "@/components/trade/leaderboard/telemetryAudio";

const THEME_OPTIONS: { id: TraderThemeColor; name: string; hex: string }[] = [
  { id: "amber", name: "Cyber Gold", hex: "#f59e0b" },
  { id: "emerald", name: "Neon Emerald", hex: "#10b981" },
  { id: "cyan", name: "Cyan Plasma", hex: "#06b6d4" },
  { id: "rose", name: "Crimson Blaze", hex: "#f43f5e" },
  { id: "purple", name: "Void Amethyst", hex: "#a855f7" },
  { id: "blue", name: "Cobalt Core", hex: "#3b82f6" },
  { id: "orange", name: "Solar Flare", hex: "#f97316" },
  { id: "pink", name: "Neon Sakura", hex: "#ec4899" },
  { id: "teal", name: "Quantum Teal", hex: "#14b8a6" },
  { id: "slate", name: "Shadow Carbon", hex: "#64748b" },
];

export interface TraderCustomizationFormProps {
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
  onCancel?: () => void;
}

export default function TraderCustomizationForm({
  currentInsignia = "golden-crown",
  currentBio = "",
  currentTheme = "amber",
  traderName,
  traderPublicId,
  rank,
  currentIsPublic = true,
  onCustomizationSaved,
  onCancel,
}: TraderCustomizationFormProps) {
  const [selectedInsignia, setSelectedInsignia] = useState<TraderInsigniaId>(currentInsignia);
  const [selectedTheme, setSelectedTheme] = useState<TraderThemeColor>(currentTheme);
  const [bio, setBio] = useState<string>(currentBio);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPublic, setIsPublic] = useState(currentIsPublic);

  // Sync props to state if they change externally
  useEffect(() => {
    setSelectedInsignia(currentInsignia);
    setSelectedTheme(currentTheme);
    setBio(currentBio);
    setErrorMsg(null);
    setIsPublic(currentIsPublic);
  }, [currentBio, currentInsignia, currentIsPublic, currentTheme]);

  const activeThemeMeta = THEME_COLOR_MAP[selectedTheme];
  const activeInsigniaMeta = INSIGNIA_CATALOG.find((item) => item.id === selectedInsignia) || INSIGNIA_CATALOG[0];

  const handleSave = async () => {
    setIsSaving(true);
    setErrorMsg(null);

    const previousInsignia = currentInsignia;
    const previousTheme = currentTheme;
    const previousBio = currentBio;

    // Optimistic trigger
    if (onCustomizationSaved) {
      onCustomizationSaved({
        customInsignia: selectedInsignia,
        customBio: bio.trim(),
        customThemeColor: selectedTheme,
      });
    }

    try {
      const res = await updateTraderProfile({
        insignia: selectedInsignia,
        bio: bio.trim(),
        theme: selectedTheme,
        isPublic,
      });

      if (res.success) {
        onCustomizationSaved?.({
          customInsignia: res.data.insignia,
          customBio: res.data.bio,
          customThemeColor: res.data.theme,
        });
        toast.success("Trader profile & insignia updated!");
        try {
          telemetryAudio.playChime();
        } catch {
          /* audio */
        }
      } else {
        throw new Error(res.error || "Server failed to save customizations");
      }
    } catch (err: unknown) {
      // Rollback
      if (onCustomizationSaved) {
        onCustomizationSaved({
          customInsignia: previousInsignia,
          customBio: previousBio,
          customThemeColor: previousTheme,
        });
      }
      setErrorMsg(err instanceof Error ? err.message : "Failed to save profile customization.");
      toast.error("Failed to update customization. Changes reverted.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col" data-trader-id={traderPublicId}>
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2 mb-4">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Live Preview Card */}
      <div className="p-4 rounded-xl bg-surface-2 border border-hairline relative overflow-hidden">
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-2 font-semibold">
          Live Identity Profile
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          {/* Medallion */}
          <div
            className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-zinc-950 border flex items-center justify-center shrink-0 shadow-lg transition-all"
            style={{
              borderColor: activeThemeMeta.color,
              boxShadow: `0 0 16px ${activeThemeMeta.glow}`,
            }}
          >
            <TraderInsigniaIcon
              id={selectedInsignia}
              size={36}
              aura={selectedTheme}
            />
            <span className="absolute -bottom-2 px-1.5 py-0.2 rounded-full bg-zinc-900 border border-hairline text-[9px] font-mono font-bold text-zinc-300">
              #{rank}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-bold text-foreground text-sm sm:text-base truncate">
                {traderName}
              </span>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold uppercase bg-surface-3 text-zinc-400">
                {activeInsigniaMeta.name}
              </span>
            </div>

            <p className="text-xs text-zinc-500 dark:text-zinc-400 italic mt-1 line-clamp-2">
              &ldquo;{bio.trim() || activeInsigniaMeta.tagline}&rdquo;
            </p>

            <div className="mt-2 flex items-center gap-2 text-[10px] font-mono text-zinc-500">
              <span className="flex items-center gap-1">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: activeThemeMeta.color }}
                />
                {THEME_OPTIONS.find((t) => t.id === selectedTheme)?.name}
              </span>
              <span>•</span>
              <span>Category: {activeInsigniaMeta.category}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Step 1: Pick Insignia */}
      <div className="space-y-2 mt-6">
        <label className="text-xs font-mono uppercase tracking-wider text-zinc-500 font-bold block flex justify-between items-center">
          <span>1. Select Character Avatar ({INSIGNIA_CATALOG.length} Available)</span>
          <span className="text-[10px] text-zinc-400 font-normal">Scroll for more</span>
        </label>

        <div className="grid grid-cols-3 min-[400px]:grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-2 sm:gap-3 max-h-[260px] overflow-y-auto p-1 pr-2 custom-scrollbar">
          {INSIGNIA_CATALOG.map((insignia) => {
            const isSelected = selectedInsignia === insignia.id;
            return (
              <button
                key={insignia.id}
                type="button"
                onClick={() => {
                  setSelectedInsignia(insignia.id);
                  try {
                    telemetryAudio.playBlip(1100);
                  } catch {}
                }}
                className={`p-2 rounded-2xl border text-center flex flex-col items-center justify-center transition-all cursor-pointer ${
                  isSelected
                    ? "bg-surface-2 border-amber-500/60 ring-2 ring-amber-500/30 shadow-[0_4px_20px_rgba(245,158,11,0.15)]"
                    : "bg-surface-2/40 border-transparent hover:bg-surface-2 hover:border-hairline-strong hover:scale-[1.05]"
                }`}
              >
                <div className="relative">
                  <TraderInsigniaIcon
                    id={insignia.id}
                    size={48}
                    aura={isSelected ? selectedTheme : insignia.defaultAura}
                  />
                  {isSelected && (
                    <div className="absolute -bottom-1 -right-1 bg-amber-500 text-zinc-950 rounded-full p-0.5 border-2 border-zinc-950 z-10">
                      <Check className="h-2.5 w-2.5" />
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Pick Aura Theme */}
      <div className="space-y-2 mt-6">
        <label className="text-xs font-mono uppercase tracking-wider text-zinc-500 font-bold block">
          2. Tactical Aura
        </label>

        <div className="flex flex-wrap gap-2">
          {THEME_OPTIONS.map((theme) => {
            const isSelected = selectedTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => {
                  setSelectedTheme(theme.id);
                  try {
                    telemetryAudio.playBlip(1300);
                  } catch {}
                }}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-medium transition-all cursor-pointer ${
                  isSelected
                    ? "bg-surface-2 border-amber-500/60 ring-2 ring-amber-500/20 text-foreground"
                    : "bg-surface-2/40 border-hairline text-zinc-400 hover:text-foreground"
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full shrink-0 shadow-sm"
                  style={{ backgroundColor: theme.hex }}
                />
                <span>{theme.name}</span>
                {isSelected && <Check className="h-3 w-3 text-amber-500 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 3: Trader Motto / Bio */}
      <div className="space-y-2 mt-6">
        <div className="flex items-center justify-between">
          <label className="text-xs font-mono uppercase tracking-wider text-zinc-500 font-bold block">
            3. Trader Manifesto / Motto
          </label>
          <span className="text-[10px] font-mono text-zinc-500">
            {bio.length} / 160
          </span>
        </div>

        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value.slice(0, 160))}
          placeholder="e.g. Risk defined. Execution precise. Let winners run into the stratosphere."
          rows={2}
          className="w-full rounded-xl bg-surface-2 border border-hairline p-2.5 text-xs text-foreground placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/50 resize-none font-mono"
        />
      </div>

      {/* Footer Actions */}
      <label className="flex items-start gap-2 rounded-xl border border-hairline bg-surface-2 p-3 text-xs text-zinc-400 mt-6">
        <input type="checkbox" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} className="mt-0.5" />
        <span><strong className="block text-foreground">Public aggregate profile</strong>Turning this off anonymizes your leaderboard identity and makes this profile URL unavailable.</span>
      </label>
      
      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-4 mt-4 border-t border-hairline/70">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSaving}
            className="w-full sm:w-auto h-10 sm:h-9 px-4 text-xs font-mono rounded-xl border-hairline"
          >
            Cancel
          </Button>
        )}

        <Button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="w-full sm:w-auto h-10 sm:h-9 px-4 text-xs font-mono font-bold bg-amber-500 hover:bg-amber-400 text-zinc-950 gap-1.5 rounded-xl shadow-xs cursor-pointer"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Saving Profile...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              <span>Save Profile Customization</span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
