import { useState, useCallback, useEffect } from "react";
import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import TerminalPane from "./components/TerminalPane";
import { type Pane } from "./types";

let paneCounter = 0;
function createPane(type: "claude" | "shell"): Pane {
  paneCounter++;
  return {
    id: `pane-${paneCounter}`,
    type,
    title: type === "claude" ? `Claude ${paneCounter}` : `Shell ${paneCounter}`,
  };
}

export default function App() {
  const [panes, setPanes] = useState<Pane[]>([createPane("claude")]);
  const [activePane, setActivePane] = useState(panes[0].id);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const addPane = useCallback((type: "claude" | "shell") => {
    const pane = createPane(type);
    setPanes((prev) => [...prev, pane]);
    setActivePane(pane.id);
  }, []);

  const removePane = useCallback((id: string) => {
    setPanes((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (next.length === 0) {
        const fresh = createPane("claude");
        setActivePane(fresh.id);
        return [fresh];
      }
      if (activePane === id) {
        setActivePane(next[next.length - 1].id);
      }
      return next;
    });
  }, [activePane]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === "N") {
        e.preventDefault();
        addPane("claude");
      } else if (e.ctrlKey && e.shiftKey && e.key === "T") {
        e.preventDefault();
        addPane("shell");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [addPane]);

  const gridStyle = getGridStyle(panes.length);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Navbar
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        sidebarOpen={sidebarOpen}
        paneCount={panes.length}
      />
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        <Sidebar open={sidebarOpen} />
        <div
          style={{
            flex: 1,
            padding: "var(--pane-gap)",
            overflow: "hidden",
            display: "grid",
            gap: "var(--pane-gap)",
            ...gridStyle,
          }}
        >
          {panes.map((pane) => (
            <TerminalPane
              key={pane.id}
              pane={pane}
              isActive={pane.id === activePane}
              onFocus={() => setActivePane(pane.id)}
              onClose={() => removePane(pane.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function getGridStyle(count: number): React.CSSProperties {
  if (count <= 1) {
    return { gridTemplateColumns: "1fr", gridTemplateRows: "1fr" };
  }
  if (count === 2) {
    return { gridTemplateColumns: "1fr 1fr", gridTemplateRows: "1fr" };
  }
  const cols = 2;
  const rows = Math.ceil(count / cols);
  return {
    gridTemplateColumns: `repeat(${cols}, 1fr)`,
    gridTemplateRows: `repeat(${rows}, 1fr)`,
  };
}
