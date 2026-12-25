import { type Activity, type Pane } from "./types";

/** Short status shown beside a Claude pane's name; idle shows nothing. */
export const ACTIVITY_LABEL: Record<Activity, string | null> = {
  idle: null,
  busy: "working",
  waiting: "needs you",
  done: "done",
};

export const ACTIVITY_COLOR: Record<Activity, string> = {
  idle: "var(--text-placeholder)",
  busy: "var(--accent)",
  waiting: "var(--danger)",
  done: "var(--success-text)",
};

/** Color of a pane's status dot. Shell panes have no activity. */
export function dotColor(pane: Pane, activity: Activity): string {
  return pane.type === "claude" ? ACTIVITY_COLOR[activity] : "var(--text-secondary)";
}

/** The name a pane shows: the title its program set, else its own. */
export function paneName(pane: Pane): string {
  return pane.termTitle ?? pane.title;
}
