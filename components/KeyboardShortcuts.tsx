"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// `g` then key navigation jumps.
const GO_TO: Record<string, string> = {
  d: "/dashboard",
  w: "/workstation",
  c: "/crypto-dashboard",
  a: "/ai-analyst",
  b: "/blogs",
};

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["⌘", "K"], label: "Open search" },
  { keys: ["?"], label: "Show this help" },
  { keys: ["G", "D"], label: "Go to Dashboard" },
  { keys: ["G", "W"], label: "Go to Workstation" },
  { keys: ["G", "C"], label: "Go to Crypto Dashboard" },
  { keys: ["G", "A"], label: "Go to Schema AI" },
  { keys: ["G", "B"], label: "Go to Blogs" },
];

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable
  );
}

export default function KeyboardShortcuts() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const gPending = useRef(false);
  const gTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      // Help dialog: "?" (Shift + /)
      if (e.key === "?") {
        e.preventDefault();
        setOpen((v) => !v);
        return;
      }

      // "g" then a destination key
      if (gPending.current) {
        const dest = GO_TO[e.key.toLowerCase()];
        gPending.current = false;
        if (gTimer.current) clearTimeout(gTimer.current);
        if (dest) {
          e.preventDefault();
          router.push(dest);
        }
        return;
      }

      if (e.key.toLowerCase() === "g") {
        gPending.current = true;
        if (gTimer.current) clearTimeout(gTimer.current);
        gTimer.current = setTimeout(() => {
          gPending.current = false;
        }, 1000);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (gTimer.current) clearTimeout(gTimer.current);
    };
  }, [router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md bg-zinc-900 border-line">
        <DialogHeader>
          <DialogTitle className="text-gray-100">Keyboard shortcuts</DialogTitle>
          <DialogDescription className="text-zinc-400">
            Speed up navigation around the app.
          </DialogDescription>
        </DialogHeader>
        <ul className="mt-2 space-y-2">
          {SHORTCUTS.map((s) => (
            <li
              key={s.label}
              className="flex items-center justify-between gap-4 rounded-lg bg-zinc-800/40 border border-zinc-700/40 px-3 py-2"
            >
              <span className="text-sm text-zinc-300">{s.label}</span>
              <span className="flex items-center gap-1">
                {s.keys.map((k, i) => (
                  <kbd
                    key={i}
                    className="min-w-6 rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-center text-xs font-semibold text-zinc-200"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
