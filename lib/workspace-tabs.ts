export type WorkspaceTab =
  | "brief"
  | "questions"
  | "responses"
  | "updated"
  | "final";

export function normalizeWorkspaceTab(raw?: string): WorkspaceTab {
  switch (raw) {
    case "questions":
    case "responses":
    case "updated":
    case "final":
      return raw;
    case "brief":
    default:
      return "brief";
  }
}
