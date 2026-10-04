"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, CloudCheck, CloudUpload, Copy, HardDrive, Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/better-auth/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { createChartWorkspace, deleteChartWorkspace, listChartWorkspaces, renameChartWorkspace, saveChartWorkspace } from "@/lib/actions/chartWorkspace.actions";
import type { ChartWorkspace, ChartWorkspaceState } from "@/lib/chart-workspaces";

const LOCAL_KEY = "wows:chart-workspaces:v1";
const SELECTED_KEY = "wows:selected-chart-workspace:v1";
type Location = "cloud" | "local";
type EditorMode = "create" | "rename" | "duplicate" | "cloud-copy";
interface Item extends ChartWorkspace { location: Location }

function validState(value: unknown): value is ChartWorkspaceState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<ChartWorkspaceState>;
  return typeof state.layoutId === "string" && Number.isInteger(state.activePane) && typeof state.chartStyle === "number" && typeof state.syncRanges === "boolean" && Array.isArray(state.panes) && state.panes.length > 0 && state.panes.length <= 8;
}

function readLocal(): Item[] {
  try {
    const value = JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]") as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((entry): entry is Item => {
      const item = entry as Partial<Item>;
      return Boolean(item && typeof item.id === "string" && item.id.startsWith("local:") && typeof item.name === "string" && validState(item.state));
    }).map((item) => ({ ...item, location: "local" }));
  } catch { return []; }
}

function writeLocal(items: Item[]) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(items.filter((item) => item.location === "local").slice(0, 30))); }
  catch { toast.error("This browser could not store the workspace locally."); }
}

function age(value: string) {
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60_000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1_440) return `${Math.floor(mins / 60)}h ago`;
  if (mins < 43_200) return `${Math.floor(mins / 1_440)}d ago`;
  return new Date(value).toLocaleDateString();
}

function WorkspaceGlyph({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const dimensions = size === "sm" ? "h-3.5 w-3.5 gap-[1px] rounded-[3px] p-[1px]" : size === "lg" ? "h-5 w-5 gap-[2px] rounded-md p-[2px]" : "h-4 w-4 gap-[1.5px] rounded-[4px] p-[1.5px]";
  return <span className={`grid grid-cols-2 border border-current/35 bg-current/10 ${dimensions}`} aria-hidden="true">
    <span className="rounded-[1px] bg-current" />
    <span className="rounded-[1px] bg-current/45" />
    <span className="rounded-[1px] bg-current/45" />
    <span className="rounded-[1px] bg-current" />
  </span>;
}

export default function WorkspaceMenu({ capture, apply, isSaveSuspended, changeVersion, mobile = false }: {
  capture: () => Promise<ChartWorkspaceState>;
  apply: (state: ChartWorkspaceState) => Promise<void>;
  isSaveSuspended: () => boolean;
  changeVersion: number;
  mobile?: boolean;
}) {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const signedIn = Boolean(session?.user);
  const [cloud, setCloud] = useState<Item[]>([]);
  const [local, setLocal] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [dirty, setDirty] = useState(false);
  const [conflict, setConflict] = useState<ChartWorkspace | null>(null);
  const [editor, setEditor] = useState<EditorMode | null>(null);
  const [name, setName] = useState("");
  const [location, setLocation] = useState<Location>("cloud");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pendingLoad, setPendingLoad] = useState<Item | null>(null);
  const initialized = useRef(false);
  const ignoreChangesUntil = useRef(0);

  const allItems = useMemo(() => [...cloud, ...local].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)), [cloud, local]);
  const items = useMemo(() => mobile ? allItems.filter((item) => item.state.panes.length === 1) : allItems, [allItems, mobile]);
  const selected = items.find((item) => item.id === selectedId);
  const reload = useCallback(async () => {
    if (!signedIn) return setCloud([]);
    setCloud((await listChartWorkspaces()).map((item) => ({ ...item, location: "cloud" })));
  }, [signedIn]);

  useEffect(() => {
    setLocal(readLocal());
    try { setSelectedId(localStorage.getItem(SELECTED_KEY) || ""); } catch { /* optional */ }
  }, []);
  useEffect(() => {
    if (sessionPending) return;
    setLoading(true);
    void reload().catch(() => toast.error("Cloud workspaces could not be loaded.")).finally(() => setLoading(false));
  }, [reload, sessionPending]);
  useEffect(() => {
    if (!initialized.current) { initialized.current = true; return; }
    if (selectedId && Date.now() >= ignoreChangesUntil.current) setDirty(true);
  }, [changeVersion, selectedId]);
  useEffect(() => {
    if (selectedId && !allItems.some((item) => item.id === selectedId)) { setSelectedId(""); setDirty(false); }
  }, [allItems, selectedId]);

  const remember = (id: string) => {
    setSelectedId(id);
    try { if (id) localStorage.setItem(SELECTED_KEY, id); else localStorage.removeItem(SELECTED_KEY); } catch { /* optional */ }
  };
  const snapshot = async () => {
    if (isSaveSuspended()) { toast.error("Exit bar replay before saving a workspace."); return null; }
    try { return await capture(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not capture this workspace."); return null; }
  };
  const load = async (item: Item, discardChanges = false) => {
    if (busy) return;
    if (dirty && selected?.id !== item.id && !discardChanges) { setOpen(false); setPendingLoad(item); return; }
    setBusy(`load:${item.id}`); ignoreChangesUntil.current = Date.now() + 1_200;
    try { await apply(item.state); remember(item.id); setDirty(false); setConflict(null); setOpen(false); toast.success(`Loaded ${item.name}.`); }
    catch { toast.error("Could not restore this workspace."); }
    finally { setBusy(""); }
  };
  const save = async () => {
    if (!selected || busy) return;
    const state = await snapshot(); if (!state) return;
    setBusy("save");
    if (selected.location === "local") {
      const next = local.map((item) => item.id === selected.id ? { ...item, state, revision: item.revision + 1, updatedAt: new Date().toISOString() } : item);
      setLocal(next); writeLocal(next); setDirty(false); setBusy(""); toast.success("Workspace saved on this device."); return;
    }
    const result = await saveChartWorkspace(selected.id, selected.revision, state); setBusy("");
    if (!result.success) { if (result.conflict) setConflict(result.conflict); toast.error(result.error); return; }
    setCloud((all) => all.map((item) => item.id === result.data.id ? { ...result.data, location: "cloud" } : item));
    setDirty(false); setConflict(null); toast.success("Workspace saved to the cloud.");
  };
  const openEditor = (mode: EditorMode) => {
    setEditor(mode); setLocation(mode === "cloud-copy" ? "cloud" : signedIn ? "cloud" : "local");
    setName(mode === "rename" ? selected?.name || "" : mode === "duplicate" || mode === "cloud-copy" ? `${selected?.name || "Workspace"} Copy` : "");
    setOpen(false);
  };
  const makeLocal = (workspaceName: string, state: ChartWorkspaceState) => {
    const now = new Date().toISOString();
    const item: Item = { id: `local:${crypto.randomUUID()}`, name: workspaceName, revision: 1, schemaVersion: 1, state, createdAt: now, updatedAt: now, location: "local" };
    const next = [item, ...local].slice(0, 30); setLocal(next); writeLocal(next); remember(item.id); setDirty(false);
  };
  const submit = async () => {
    const clean = name.trim().slice(0, 60); if (!clean || busy) return;
    if (editor === "rename" && selected) {
      setBusy("rename");
      if (selected.location === "local") { const next = local.map((item) => item.id === selected.id ? { ...item, name: clean, updatedAt: new Date().toISOString() } : item); setLocal(next); writeLocal(next); }
      else { const result = await renameChartWorkspace(selected.id, selected.revision, clean); if (!result.success) { setBusy(""); if (result.conflict) setConflict(result.conflict); toast.error(result.error); return; } setCloud((all) => all.map((item) => item.id === result.data.id ? { ...result.data, location: "cloud" } : item)); }
      setBusy(""); setEditor(null); toast.success("Workspace renamed."); return;
    }
    const state = await snapshot(); if (!state) return; setBusy("create");
    if (location === "local") { makeLocal(clean, state); setBusy(""); setEditor(null); toast.success("Workspace saved on this device."); return; }
    const result = await createChartWorkspace(clean, state); setBusy("");
    if (!result.success) { toast.error(result.error); return; }
    const item: Item = { ...result.data, location: "cloud" }; setCloud((all) => [item, ...all]); remember(item.id); setDirty(false); setEditor(null); toast.success("Workspace saved to the cloud.");
  };
  const remove = async () => {
    if (!selected || busy) return; setBusy("delete");
    if (selected.location === "local") { const next = local.filter((item) => item.id !== selected.id); setLocal(next); writeLocal(next); }
    else { const result = await deleteChartWorkspace(selected.id); if (!result.success) { setBusy(""); toast.error(result.error); return; } setCloud((all) => all.filter((item) => item.id !== selected.id)); }
    remember(""); setDirty(false); setBusy(""); setDeleteOpen(false); toast.success("Workspace deleted.");
  };

  return <>
    <div className={`flex h-7 shrink-0 items-center overflow-hidden rounded-lg border border-[var(--neu-rim-dark)] neu-inset-sm ${mobile ? "order-first" : ""}`}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild><button type="button" className={`flex h-full items-center gap-1.5 text-[10px] font-semibold text-text-secondary transition-colors hover:bg-[var(--neu-surface-raised)] hover:text-text-primary ${mobile ? "w-7 justify-center px-1" : "max-w-48 px-2"}`} title="Manage chart workspaces" aria-label="Manage chart workspaces">
          <span className="text-blue-500"><WorkspaceGlyph size="sm" /></span><span className={mobile ? "sr-only" : "max-w-28 truncate"}>{selected?.name || "Workspaces"}</span>{dirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shadow-[0_0_0_2px_rgb(245_158_11/0.15)]" title="Unsaved changes" />}{!mobile && <ChevronDown className="h-3 w-3 text-text-muted" />}
        </button></PopoverTrigger>
        <PopoverContent align={mobile ? "start" : "end"} sideOffset={mobile ? 6 : 8} className={`overflow-hidden border border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] neu-card p-0 ${mobile ? "w-[min(360px,calc(100vw-0.75rem))] rounded-xl shadow-elev-overlay" : "w-[min(400px,calc(100vw-1rem))] rounded-2xl shadow-elev-overlay"}`}>
          <div className={`flex items-center justify-between border-b border-[var(--neu-rim-dark)] bg-gradient-to-br from-blue-500/[0.07] via-transparent to-blue-500/[0.05] ${mobile ? "gap-2 px-3 py-2.5" : "px-4 py-3.5"}`}><div className="flex min-w-0 items-center gap-2.5"><span className={`flex shrink-0 items-center justify-center border border-blue-500/20 bg-blue-500/10 text-blue-500 ${mobile ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl"}`}><WorkspaceGlyph size={mobile ? "md" : "lg"} /></span><div className="min-w-0"><h3 className={`${mobile ? "text-xs" : "text-[13px]"} font-semibold leading-none text-text-primary`}>Chart workspaces</h3><p className={`truncate text-text-muted ${mobile ? "mt-1 text-[9px]" : "mt-1.5 text-[10px]"}`}>{mobile ? "Single-chart setups" : "Layouts, studies, drawings, and symbols"}</p></div></div><Button size="sm" variant="outline" className={`${mobile ? "h-7 rounded-md px-2 text-[9px]" : "h-8 rounded-lg px-2.5 text-[10px]"} shrink-0 gap-1.5 border border-[var(--neu-rim-dark)] neu-btn hover:border-blue-500/40 hover:text-blue-500`} onClick={() => openEditor("create")}><Plus className="h-3.5 w-3.5" />New</Button></div>
          <div className={`overflow-y-auto ${mobile ? "max-h-[min(52dvh,300px)] p-2" : "max-h-80 p-2.5"}`}>
            {loading ? <div className="flex h-28 items-center justify-center gap-2 text-xs text-text-muted"><Loader2 className="h-4 w-4 animate-spin text-blue-500" />Loading workspaces</div> : items.length === 0 ? <div className="rounded-xl border border-dashed border-[var(--neu-rim-dark)] neu-inset-sm px-5 py-8 text-center"><span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-500"><WorkspaceGlyph size="lg" /></span><p className="mt-2.5 text-xs font-semibold">{mobile ? "No mobile workspaces" : "No saved workspaces"}</p><p className="mt-1 text-[10px] text-text-muted">Capture the chart currently on screen.</p></div> : items.map((item) => {
              const active = item.id === selectedId;
              return <div key={item.id} className={`group relative flex items-center gap-2 overflow-hidden border transition-all ${mobile ? "rounded-lg px-2 py-2" : "rounded-xl px-2.5 py-2.5"} ${active ? "border-blue-500/40 bg-blue-500/[0.08] neu-card-sm" : "border-transparent hover:border-[var(--neu-rim-dark)] hover:bg-[var(--neu-surface-raised)]"}`}>
                <button type="button" onClick={() => void load(item)} disabled={Boolean(busy)} className={`flex min-w-0 flex-1 items-center text-left ${mobile ? "gap-2" : "gap-2.5"}`}><span className={`relative flex shrink-0 items-center justify-center border ${mobile ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl"} ${active ? "border-blue-500/30 bg-blue-500/15 text-blue-500" : "border-[var(--neu-rim-dark)] neu-inset-sm text-text-secondary"}`}>{busy === `load:${item.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <WorkspaceGlyph />}<span className={`absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-[var(--neu-surface)] ${item.location === "cloud" ? "bg-blue-500 text-white" : "bg-[var(--neu-surface-raised)] text-text-muted"}`}>{item.location === "cloud" ? <CloudCheck className="h-2.5 w-2.5" strokeWidth={2.5} /> : <HardDrive className="h-2.5 w-2.5" strokeWidth={2.5} />}</span></span><span className="min-w-0 flex-1"><span className="flex items-center gap-1.5"><span className={`truncate font-semibold text-text-primary ${mobile ? "text-[11px]" : "text-[12px]"}`}>{item.name}</span>{active && <span className="flex h-4 w-4 items-center justify-center rounded-full bg-blue-500 text-white"><Check className="h-2.5 w-2.5" strokeWidth={3} /></span>}</span><span className={`mt-0.5 flex items-center gap-1.5 text-text-muted ${mobile ? "text-[8px]" : "text-[9px]"}`}><span>{item.state.panes.length} pane{item.state.panes.length === 1 ? "" : "s"}</span><span className="h-0.5 w-0.5 rounded-full bg-text-muted" /><span>{item.location === "cloud" ? "Cloud" : "This device"}</span><span className="h-0.5 w-0.5 rounded-full bg-text-muted" /><span>{age(item.updatedAt)}</span></span></span></button>
                {active && <button type="button" className={`${mobile ? "rounded-md p-1.5" : "rounded-lg p-1.5"} border border-transparent text-text-muted transition-colors hover:border-[var(--neu-rim-dark)] neu-btn hover:text-text-primary`} onClick={() => openEditor("rename")} title="Rename workspace"><Pencil className="h-3.5 w-3.5" /></button>}
              </div>;
            })}
          </div>
          {selected && <div className={`flex items-center border-t border-[var(--neu-rim-dark)] bg-gradient-to-t from-[var(--neu-surface-raised)] to-[var(--neu-surface)] ${mobile ? "gap-1 px-2 py-1.5" : "gap-1 px-2.5 py-2"}`}><Button size="sm" variant="ghost" className={`${mobile ? "h-7 rounded-md px-2 text-[9px]" : "h-7 rounded-lg px-2 text-[10px]"} gap-1.5 text-text-secondary neu-btn`} onClick={() => openEditor("duplicate")}><Copy className="h-3.5 w-3.5" />Duplicate</Button>{signedIn && selected.location === "local" && <Button size="sm" variant="ghost" className={`${mobile ? "h-7 rounded-md px-2 text-[9px]" : "h-7 rounded-lg px-2 text-[10px]"} gap-1.5 text-blue-500 neu-btn`} onClick={() => openEditor("cloud-copy")}><CloudUpload className="h-3.5 w-3.5" />Sync</Button>}<span className={`ml-auto text-text-muted ${mobile ? "hidden" : "text-[9px]"}`}>Manual save</span><button type="button" className={`${mobile ? "rounded-md" : "rounded-lg"} p-1.5 text-text-muted neu-btn hover:text-rose-500`} onClick={() => { setOpen(false); setDeleteOpen(true); }} title="Delete workspace"><Trash2 className="h-3.5 w-3.5" /></button></div>}
        </PopoverContent>
      </Popover>
      {selected && <button type="button" onClick={() => void save()} disabled={Boolean(busy) || !dirty} className={`flex h-full items-center gap-1 border-l border-[var(--neu-rim-dark)] px-2 text-[10px] font-semibold ${dirty ? "bg-amber-500/10 text-amber-500 font-bold" : "text-text-muted disabled:opacity-60"}`} title={dirty ? "Save changes" : "Workspace is up to date"}>{busy === "save" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}<span className="hidden 2xl:inline">{dirty ? "Save" : "Saved"}</span></button>}
    </div>

    <Dialog open={editor !== null} onOpenChange={(next) => { if (!next && !busy) setEditor(null); }}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>{editor === "rename" ? "Rename workspace" : editor === "duplicate" ? "Duplicate workspace" : editor === "cloud-copy" ? "Save cloud copy" : "Create workspace"}</DialogTitle><DialogDescription>{editor === "rename" ? "Choose a clear name for this setup." : "Captures the current panes, symbols, studies, and drawings."}</DialogDescription></DialogHeader><Input autoFocus value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void submit(); }} maxLength={60} placeholder="e.g. US Open, Crypto, Research" />{editor === "create" && signedIn && <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setLocation("cloud")} className={`rounded-lg border p-3 text-left ${location === "cloud" ? "border-blue-500/40 bg-blue-500/8" : "border-hairline"}`}><CloudUpload className="mb-1.5 h-5 w-5 text-blue-500" strokeWidth={1.9} /><span className="block text-xs font-semibold">Cloud</span><span className="text-[10px] text-text-muted">Available on your devices</span></button><button type="button" onClick={() => setLocation("local")} className={`rounded-lg border p-3 text-left ${location === "local" ? "border-blue-500/40 bg-blue-500/8" : "border-hairline"}`}><HardDrive className="mb-1.5 h-4 w-4" /><span className="block text-xs font-semibold">This device</span><span className="text-[10px] text-text-muted">Stored in this browser</span></button></div>}{editor === "create" && !signedIn && <p className="rounded-lg border border-hairline bg-surface-2 p-2 text-[11px] text-text-muted">Saved locally. Sign in later to create a cloud copy.</p>}<DialogFooter><Button variant="outline" onClick={() => setEditor(null)} disabled={Boolean(busy)}>Cancel</Button><Button onClick={() => void submit()} disabled={!name.trim() || Boolean(busy)}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}{editor === "rename" ? "Rename" : "Save workspace"}</Button></DialogFooter></DialogContent></Dialog>
    <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete “{selected?.name}”?</AlertDialogTitle><AlertDialogDescription>The saved workspace is removed. Your open charts stay unchanged.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={(event) => { event.preventDefault(); void remove(); }} className="bg-rose-600 text-white hover:bg-rose-700">{busy === "delete" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={pendingLoad !== null} onOpenChange={(next) => { if (!next) setPendingLoad(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle><AlertDialogDescription>Changes to “{selected?.name}” have not been saved. Loading “{pendingLoad?.name}” will discard them.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction onClick={(event) => { event.preventDefault(); const item = pendingLoad; setPendingLoad(null); if (item) void load(item, true); }}>Discard and load</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <Dialog open={conflict !== null} onOpenChange={(next) => { if (!next) setConflict(null); }}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Newer workspace found</DialogTitle><DialogDescription>This workspace changed on another device. Reload it or preserve the current charts as a copy.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => { if (!conflict) return; const item: Item = { ...conflict, location: "cloud" }; setCloud((all) => all.map((entry) => entry.id === item.id ? item : entry)); setConflict(null); void load(item, true); }}>Reload newer version</Button><Button onClick={() => { setConflict(null); openEditor("duplicate"); }}>Save current as copy</Button></DialogFooter></DialogContent></Dialog>
  </>;
}
