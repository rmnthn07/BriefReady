"use client";

import { useCallback, useState } from "react";

export type WorkspaceSelectionSource =
  | "card"
  | "source"
  | "next"
  | "keyboard"
  | "expand";

interface SelectionState {
  selectedId: string | null;
  source: WorkspaceSelectionSource | null;
  version: number;
}

export function useWorkspaceSelection() {
  const [selection, setSelection] = useState<SelectionState>({
    selectedId: null,
    source: null,
    version: 0,
  });

  const setSelected = useCallback(
    (id: string | null, source: WorkspaceSelectionSource) => {
      setSelection((current) => {
        if (id === null || (source === "card" && id === current.selectedId)) {
          return { ...current, selectedId: null, source: null };
        }
        return {
          selectedId: id,
          source,
          version: current.version + (id === current.selectedId && source === "expand" ? 0 : 1),
        };
      });
    },
    []
  );

  return {
    selectedId: selection.selectedId,
    selectedSource: selection.source,
    selectionVersion: selection.version,
    setSelected,
  };
}
