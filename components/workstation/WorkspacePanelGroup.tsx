"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { Group, type GroupImperativeHandle, type Layout } from "react-resizable-panels";

type Props = Omit<React.ComponentProps<typeof Group>, "defaultLayout" | "groupRef"> & {
  revision: number;
  sizes: Layout;
};

function samePanelIds(a: Layout, b: Layout) {
  const ids = Object.keys(a);
  const expected = Object.keys(b);
  return ids.length === expected.length && ids.every((id) => Object.hasOwn(b, id));
}

export default function WorkspacePanelGroup({ revision, sizes, onLayoutChanged, orientation, ...props }: Props) {
  const groupRef = useRef<GroupImperativeHandle | null>(null);
  const lastRevision = useRef(revision);
  const restoring = useRef(false);

  const restoreIfReady = useCallback(() => {
    if (lastRevision.current === revision) return false;
    const group = groupRef.current;
    // Child Panels register in layout effects and trigger another Group render.
    // The handle can still describe the previous desk during this commit.
    // A zero-sized/hidden Group reports {} until its ResizeObserver runs.
    if (!group) return true;
    const registered = group.getLayout();
    if (!samePanelIds(registered, sizes)) return true;
    restoring.current = true;
    try {
      // The library pairs Object.values with registered constraints by index.
      const ordered = Object.fromEntries(Object.keys(registered).map((id) => [id, sizes[id]]));
      const applied = group.setLayout(ordered);
      lastRevision.current = revision;
      // setLayout can notify synchronously. Publish only its final constrained
      // result, never the temporary measurement that triggered restoration.
      onLayoutChanged?.(applied);
    } finally {
      restoring.current = false;
    }
    return true;
  }, [revision, sizes, onLayoutChanged]);

  const handleLayoutChanged = useCallback((measured: Layout) => {
    if (restoring.current || !samePanelIds(measured, sizes)) return;
    if (!restoreIfReady()) onLayoutChanged?.(measured);
  }, [sizes, restoreIfReady, onLayoutChanged]);

  // Passive effects run after registration updates. If still deferred, the
  // Group's next valid layout notification retries without timers or remounts.
  useEffect(() => { restoreIfReady(); }, [restoreIfReady]);

  return <Group {...props} key={orientation} orientation={orientation} defaultLayout={sizes} groupRef={groupRef} onLayoutChanged={handleLayoutChanged} />;
}
