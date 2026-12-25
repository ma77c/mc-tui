import { useState } from "react";
import { type TodoItem } from "../types";

interface SidebarProps {
  open: boolean;
}

let todoCounter = 0;

export default function Sidebar({ open }: SidebarProps) {
  const [todos, setTodos] = useState<TodoItem[]>([
    { id: "t1", text: "Wire PTY to terminal panes", done: false },
    { id: "t2", text: "Add session persistence", done: false },
    { id: "t3", text: "Claude integration", done: false },
  ]);
  const [input, setInput] = useState("");

  const addTodo = () => {
    const text = input.trim();
    if (!text) return;
    todoCounter++;
    setTodos((prev) => [...prev, { id: `t-${todoCounter}`, text, done: false }]);
    setInput("");
  };

  const toggleTodo = (id: string) => {
    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    );
  };

  const removeTodo = (id: string) => {
    setTodos((prev) => prev.filter((t) => t.id !== id));
  };

  if (!open) return null;

  return (
    <div
      style={{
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
        padding: "16px 16px 12px",
        fontWeight: 600,
        fontSize: 12,
        color: "var(--text-secondary)",
        textTransform: "uppercase",
        letterSpacing: "0.05em",
      }}>
        Todo
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "0 8px" }}>
        {todos.map((todo) => (
          <div
            key={todo.id}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 8,
              padding: "6px 8px",
              borderRadius: "var(--radius-sm)",
              cursor: "pointer",
            }}
            onClick={() => toggleTodo(todo.id)}
            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-hover)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
          >
            <div
              style={{
                width: 16,
                height: 16,
                borderRadius: 4,
                border: todo.done ? "none" : "1.5px solid var(--border)",
                background: todo.done ? "var(--accent)" : "transparent",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                marginTop: 1,
                fontSize: 10,
                color: "#fff",
              }}
            >
              {todo.done && "✓"}
            </div>
            <span
              style={{
                flex: 1,
                fontSize: 13,
                color: todo.done ? "var(--text-placeholder)" : "var(--text)",
                textDecoration: todo.done ? "line-through" : "none",
                lineHeight: "18px",
              }}
            >
              {todo.text}
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); removeTodo(todo.id); }}
              style={{
                background: "none",
                border: "none",
                color: "var(--text-placeholder)",
                fontSize: 14,
                padding: "0 2px",
                opacity: 0.5,
                lineHeight: 1,
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div style={{ padding: "8px", borderTop: "1px solid var(--border)" }}>
        <div style={{ display: "flex", gap: 6 }}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addTodo(); }}
            placeholder="Add a task..."
            style={{
              flex: 1,
              padding: "6px 10px",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-sm)",
              fontSize: 12,
              outline: "none",
              background: "var(--bg-secondary)",
              color: "var(--text)",
            }}
          />
          <button
            onClick={addTodo}
            style={{
              background: "var(--accent)",
              color: "#fff",
              border: "none",
              borderRadius: "var(--radius-sm)",
              padding: "6px 12px",
              fontSize: 12,
              fontWeight: 500,
            }}
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}
