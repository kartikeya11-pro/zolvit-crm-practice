import { useEffect, useRef, useState } from "react";
import { IconSearch } from "./Icons";

export default function CommandPalette({ open, onClose, commands }) {
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const filtered = commands.filter((c) => {
    const haystack = `${c.label} ${c.group || ""} ${c.keywords || ""}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="cmd-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-wrap">
          <IconSearch size={18} />
          <input
            ref={inputRef}
            placeholder="Jump to view, create item, or run action..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "Enter" && filtered[0]) {
                filtered[0].action();
                onClose();
              }
            }}
          />
          <span className="kbd">ESC</span>
        </div>
        <div className="cmd-list">
          {filtered.length === 0 ? (
            <div className="empty" style={{ padding: "26px 12px" }}>
              No matching commands found.
            </div>
          ) : (
            filtered.map((cmd) => (
              <button
                key={cmd.id}
                type="button"
                className="cmd-item"
                onClick={() => {
                  cmd.action();
                  onClose();
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontWeight: 600 }}>
                  {cmd.icon}
                  {cmd.label}
                </span>
                <span className="tag-chip">{cmd.group || "Action"}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

