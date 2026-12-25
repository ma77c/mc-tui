export interface Pane {
  id: string;
  type: "claude" | "shell";
  title: string;
}

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}
