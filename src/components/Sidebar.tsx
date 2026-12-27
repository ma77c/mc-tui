import { useState } from "react";
import { type TodoItem } from "../types";
import { newId } from "../ids";

interface SidebarProps {
  open: boolean;
  todos: TodoItem[];
  onChange: (todos: TodoItem[]) => void;
}

export default function Sidebar({ open, todos, onChange }: SidebarProps) {
  const [input, setInput] = useState("");

  if (!open) return null;

  const addTodo = () => {
    const text = input.trim();
    if (!text) return;
    onChange([...todos, { id: newId(), text, done: false }]);
    setInput("");
  };

  const toggleTodo = (id: string) => {
    onChange(todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };

  const removeTodo = (id: string) => {
    onChange(todos.filter((t) => t.id !== id));
  };

  const remaining = todos.filter((t) => !t.done).length;

  return (
    <div
      style={{
        zoom: "var(--ui-zoom)",
        width: "var(--sidebar-width)",
        height: "100%",
        background: "var(--bg)",
        borderRight: "1px solid var(--border)",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
      }}
    >
      <div style={{
        padding: "16px 16px 10px",
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
      }}>
        <span style={{
          fontWeight: 600,
          fontSize: 12,
          color: "var(--text-secondary)",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
        }}>
          Todo
        </span>
        {todos.length > 0 && (
          <span style={{ fontSize: 11, color: "var(--text-placeholder)" }}>
            {remaining} left
          </span>
        )}
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); addTodo(); }}
        style={{ display: "flex", gap: 6, padding: "0 12px 10px" }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="New task…"
          aria-label="New task"
          style={{
            flex: 1,
            minWidth: 0,
            padding: "6px 10px",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-sm)",
            fontSize: 13,
            outline: "none",
            background: "var(--bg-secondary)",
            color: "var(--text)",
          }}
        />
        <button
          type="submit"
          disabled={!input.trim()}
          style={{
            background: "var(--accent)",
            color: "#fff",
            border: "none",
            borderRadius: "var(--radius-sm)",
            padding: "6px 12px",
            fontSize: 12,
            fontWeight: 500,
            opacity: input.trim() ? 1 : 0.5,
          }}
        >
          Add
        </button>
      </form>

      <div style={{ flex: 1, overflowY: "auto", padding: "0 8px 8px" }}>
        {todos.length === 0 && (
          <div style={{ padding: "8px", fontSize: 12, color: "var(--text-placeholder)" }}>
            No tasks yet.
          </div>
        )}
        {todos.map((todo) => (
          <TodoRow
            key={todo.id}
            todo={todo}
            onToggle={() => toggleTodo(todo.id)}
            onRemove={() => removeTodo(todo.id)}
          />
        ))}
      </div>
    </div>
  );
}

function TodoRow({ todo, onToggle, onRemove }: { todo: TodoItem; onToggle: () => void; onRemove: () => void }) {
  const [hover, setHover] = useState(false);

  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 8,
        padding: "6px 8px",
        borderRadius: "var(--radius-sm)",
        background: hover ? "var(--bg-hover)" : "transparent",
      }}
    >
      <label style={{ display: "flex", alignItems: "flex-start", gap: 8, flex: 1, cursor: "pointer", minWidth: 0 }}>
        <input
          type="checkbox"
          checked={todo.done}
          onChange={onToggle}
          style={{ width: 15, height: 15, marginTop: 2, flexShrink: 0, accentColor: "var(--accent)", cursor: "pointer" }}
        />
        <span
          style={{
            fontSize: 13,
            lineHeight: "19px",
            color: todo.done ? "var(--text-placeholder)" : "var(--text)",
            textDecoration: todo.done ? "line-through" : "none",
            overflowWrap: "anywhere",
          }}
        >
          {todo.text}
        </span>
      </label>
      <button
        onClick={onRemove}
        aria-label={`Delete "${todo.text}"`}
        style={{
          background: "none",
          border: "none",
          color: "var(--text-secondary)",
          fontSize: 15,
          padding: "0 2px",
          lineHeight: "19px",
          visibility: hover ? "visible" : "hidden",
        }}
      >
        ×
      </button>
    </div>
  );
}
