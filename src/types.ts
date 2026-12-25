export type PaneKind = "claude" | "shell";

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
}

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}

/** Everything persisted to state.json between runs. */
export interface SavedState {
  version: 1;
  panes: Pane[];
  activePaneId: string;
  sidebarOpen: boolean;
  todos: TodoItem[];
  fontSize: number;
}

export interface AppConfig {
  defaultDirectory?: string | null;
}
