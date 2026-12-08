"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "briefready.sidebar.collapsed";
const MOBILE_BREAKPOINT_QUERY = "(max-width: 767px)";

export function useSidebarCollapse() {
  // Default to collapsed on SSR and initial mount to avoid hydration mismatch.
  const [isCollapsed, setIsCollapsed] = useState(true);

  useEffect(() => {
    const mobileMq = window.matchMedia(MOBILE_BREAKPOINT_QUERY);

    if (mobileMq.matches) {
      setIsCollapsed(true);
    } else {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored === "false") {
          setIsCollapsed(false);
        } else {
          setIsCollapsed(true);
        }
      } catch {
        setIsCollapsed(true);
      }
    }

    const onBreakpointChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsCollapsed(true);
      }
    };

    mobileMq.addEventListener("change", onBreakpointChange);
    return () => mobileMq.removeEventListener("change", onBreakpointChange);
  }, []);

  const toggle = useCallback(() => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        if (!window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches) {
          window.localStorage.setItem(STORAGE_KEY, String(next));
        }
      } catch {
        // Ignore storage errors (e.g. private mode)
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  return { isCollapsed, toggle };
}
