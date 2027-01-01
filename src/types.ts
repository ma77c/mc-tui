export type PaneKind = "claude" | "shell";

/**
 * What a Claude pane is doing. Not saved. "done" means a turn finished while
 * the pane wasn't in view; it clears to "idle" when the pane is focused.
 */
export type Activity = "idle" | "busy" | "waiting" | "done";

/** Where an activity report came from; see `reportActivity` in App.tsx. */
export type ActivitySource = "hook" | "title" | "exit";

export interface PaneSessionReport {
  sessionId: string;
  permissionMode?: string | null;
  activity?: "idle" | "busy" | "waiting" | null;
}

export interface Pane {
  id: string;
  type: PaneKind;
  title: string;
  /** Title the running program set (OSC 0/2 escape), shown in place of `title`. */
  termTitle?: string;
  /** Set once the process starts; restored panes reopen here. */
  cwd?: string;
  /** Claude panes only: the Claude Code session to resume on restart. */
  sessionId?: string;
  /** Claude panes only: the permission mode last reported, restored on restart. */
  permissionMode?: string;
  /** Hidden from the grid and shown as a pill in the bottom bar. Keeps running. */
  minimized?: boolean;
}

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}

export type Theme = "light" | "dark";

/** Text sizes and the actions that change them, for the Settings panel. */
export interface SizeControls {
  fontSize: number;
  defaultFontSize: number;
  uiScale: number;
  /** Changes the terminal font by `delta` points, or resets it when null. */
  changeFont: (delta: number | null) => void;
  /** Changes the interface scale by `delta`, or resets it when null. */
  changeScale: (delta: number | null) => void;
}

/** Everything persisted to state.json between runs. */
export interface SavedState {
  version: 1;
  panes: Pane[];
  activePaneId: string;
  sidebarOpen: boolean;
  todos: TodoItem[];
  fontSize: number;
  /** Scale of the app's interface, apart from the terminals (1 = normal). */
  uiScale?: number;
  /** Light or dark colours. Follows the system until first chosen. */
  theme?: Theme;
  /** The pane filling the grid, if one is zoomed. */
  zoomedPaneId?: string;
}

export interface AppConfig {
  defaultDirectory?: string | null;
}
