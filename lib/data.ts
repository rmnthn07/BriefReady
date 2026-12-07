export type NavId =
  | "dashboard"
  | "projects"
  | "insights"
  | "requirements"
  | "clients"
  | "approvals"
  | "settings"
  | "help";

export const NAV_ROUTES: Record<NavId, string> = {
  dashboard: "/",
  projects: "/projects",
  insights: "/insights",
  requirements: "/requirements",
  clients: "/clients",
  approvals: "/approvals",
  settings: "/settings",
  help: "/help",
};

export function resolveNavFromPathname(pathname: string): NavId {
  if (pathname === "/") return "dashboard";
  if (pathname.startsWith("/projects")) return "projects";
  if (pathname.startsWith("/insights")) return "insights";
  if (pathname.startsWith("/requirements")) return "requirements";
  if (pathname.startsWith("/clients")) return "clients";
  if (pathname.startsWith("/approvals")) return "approvals";
  if (pathname.startsWith("/settings")) return "settings";
  if (pathname.startsWith("/help")) return "help";
  return "dashboard";
}

export const PAGE_META: Record<NavId, { title: string; sub: string }> = {
  dashboard: {
    title: "Dashboard",
    sub: "Turn vague client requests into mutually approved briefs",
  },
  projects: {
    title: "Projects",
    sub: "Client requests, active briefs, and scoping progress",
  },
  insights: {
    title: "Insights",
    sub: "Requirement clarity, scope changes, and approval turnaround",
  },
  requirements: {
    title: "Requirements",
    sub: "Evidence-backed Confirmed, Unclear, and Missing items",
  },
  clients: {
    title: "Clients",
    sub: "People you work with",
  },
  approvals: {
    title: "Approvals",
    sub: "Briefs waiting on someone",
  },
  settings: {
    title: "Settings",
    sub: "Builder profile, workspace preferences, and session security",
  },
  help: {
    title: "Help",
    sub: "How BriefReady turns client requests into approved briefs",
  },
};
