import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";
const STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST"];
const NOTE_TYPES = ["NOTE", "CALL", "EMAIL", "MEETING"];

function getInitials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export default function App() {
  const [leads, setLeads] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Add Lead Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    company: "",
    source: "Website",
  });

  // Lead Detail Drawer
  const [selectedLead, setSelectedLead] = useState(null);
  const [noteContent, setNoteContent] = useState("");
  const [noteType, setNoteType] = useState("NOTE");

  async function fetchLeads() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`${API_URL}/leads?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load leads");
      setLeads(await res.json());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(fetchLeads, 200);
    return () => clearTimeout(timer);
  }, [statusFilter, search]);

  async function openLeadDrawer(id) {
    setError("");
    try {
      const res = await fetch(`${API_URL}/leads/${id}`);
      if (!res.ok) throw new Error("Could not load lead details");
      setSelectedLead(await res.json());
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    try {
      const res = await fetch(`${API_URL}/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create lead");
      setForm({ name: "", email: "", phone: "", company: "", source: "Website" });
      setShowAddModal(false);
      fetchLeads();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleStatusChange(id, newStatus) {
    setError("");
    try {
      const res = await fetch(`${API_URL}/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed to update status");
      setLeads((prev) =>
        prev.map((l) => (l.id === id ? { ...l, status: newStatus } : l))
      );
      if (selectedLead?.id === id) {
        setSelectedLead((prev) => ({ ...prev, status: newStatus }));
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(id) {
    setError("");
    try {
      const res = await fetch(`${API_URL}/leads/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete lead");
      setLeads((prev) => prev.filter((l) => l.id !== id));
      if (selectedLead?.id === id) setSelectedLead(null);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!selectedLead || !noteContent.trim()) return;
    setError("");
    try {
      const res = await fetch(`${API_URL}/leads/${selectedLead.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: noteContent.trim(), type: noteType }),
      });
      const created = await res.json();
      if (!res.ok) throw new Error(created.error || "Could not add note");
      setSelectedLead((prev) => ({
        ...prev,
        notes: [created, ...(prev.notes || [])],
      }));
      setLeads((prev) =>
        prev.map((l) =>
          l.id === selectedLead.id
            ? { ...l, _count: { notes: (l._count?.notes ?? 0) + 1 } }
            : l
        )
      );
      setNoteContent("");
    } catch (err) {
      setError(err.message);
    }
  }

  const countByStatus = (status) => leads.filter((l) => l.status === status).length;

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div>
          <h1>CRM Leads Dashboard</h1>
          <p>Manage pipeline stages, follow-ups, and lead notes in real time</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
          + Add Lead
        </button>
      </header>

      {error && (
        <div className="alert">
          <span>{error}</span>
          <button
            onClick={() => setError("")}
            style={{ background: "none", border: "none", cursor: "pointer", fontWeight: 700 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Leads</div>
          <div className="kpi-value">{leads.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">New</div>
          <div className="kpi-value">{countByStatus("NEW")}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Qualified</div>
          <div className="kpi-value">{countByStatus("QUALIFIED")}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Won</div>
          <div className="kpi-value">{countByStatus("WON")}</div>
        </div>
      </section>

      {/* Main Table Card */}
      <section className="card">
        <div className="toolbar">
          <input
            className="input search-input"
            placeholder="Search by name, email, or company..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="empty">Loading leads...</div>
          ) : leads.length === 0 ? (
            <div className="empty">No leads match your current filter.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Lead</th>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Notes</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <div className="lead-cell" onClick={() => openLeadDrawer(lead.id)}>
                        <div className="avatar">{getInitials(lead.name)}</div>
                        <div>
                          <div className="lead-name">{lead.name}</div>
                          <div className="lead-sub">{lead.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>{lead.company || "—"}</td>
                    <td>
                      <select
                        className={`status-select status-${lead.status}`}
                        value={lead.status}
                        onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <button className="note-pill" onClick={() => openLeadDrawer(lead.id)}>
                        {lead._count?.notes ?? 0} notes
                      </button>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        className="btn btn-ghost-danger"
                        onClick={() => handleDelete(lead.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Add Lead Modal */}
      {showAddModal && (
        <div className="backdrop" onClick={() => setShowAddModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Add New Lead</h2>
              <button
                className="btn btn-secondary"
                style={{ padding: "4px 8px" }}
                onClick={() => setShowAddModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                <div className="field">
                  <label>Full Name *</label>
                  <input
                    className="input"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Karthik Rao"
                  />
                </div>
                <div className="field">
                  <label>Email *</label>
                  <input
                    className="input"
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="karthik@company.in"
                  />
                </div>
                <div className="field">
                  <label>Phone</label>
                  <input
                    className="input"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="9876543210"
                  />
                </div>
                <div className="field">
                  <label>Company</label>
                  <input
                    className="input"
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                    placeholder="Company Pvt Ltd"
                  />
                </div>
                <div className="field">
                  <label>Source</label>
                  <select
                    className="select"
                    value={form.source}
                    onChange={(e) => setForm({ ...form, source: e.target.value })}
                  >
                    <option value="Website">Website</option>
                    <option value="Referral">Referral</option>
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Cold Outreach">Cold Outreach</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lead Detail & Notes Drawer */}
      {selectedLead && (
        <div className="drawer-backdrop" onClick={() => setSelectedLead(null)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>{selectedLead.name}</h2>
                <div className="lead-sub">{selectedLead.email}</div>
              </div>
              <button
                className="btn btn-secondary"
                style={{ padding: "4px 8px" }}
                onClick={() => setSelectedLead(null)}
              >
                ✕
              </button>
            </div>

            <div className="drawer-content">
              <div className="meta-grid">
                <div>
                  <div className="meta-label">Company</div>
                  <div>{selectedLead.company || "—"}</div>
                </div>
                <div>
                  <div className="meta-label">Phone</div>
                  <div>{selectedLead.phone || "—"}</div>
                </div>
                <div>
                  <div className="meta-label">Source</div>
                  <div>{selectedLead.source || "—"}</div>
                </div>
                <div>
                  <div className="meta-label">Status</div>
                  <select
                    className={`status-select status-${selectedLead.status}`}
                    value={selectedLead.status}
                    onChange={(e) => handleStatusChange(selectedLead.id, e.target.value)}
                    style={{ marginTop: 2 }}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <form onSubmit={handleAddNote} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label style={{ fontSize: "0.85rem", fontWeight: 700 }}>Add Note / Activity</label>
                  <select
                    className="select"
                    value={noteType}
                    onChange={(e) => setNoteType(e.target.value)}
                    style={{ padding: "4px 8px", fontSize: "0.78rem" }}
                  >
                    {NOTE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <textarea
                  className="textarea"
                  rows={3}
                  placeholder="Write a call summary, follow-up, or meeting note..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-primary">
                  Add Note
                </button>
              </form>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <h3 style={{ fontSize: "0.85rem", fontWeight: 700, color: "#334155" }}>
                  Activity History ({selectedLead.notes?.length ?? 0})
                </h3>
                {(!selectedLead.notes || selectedLead.notes.length === 0) ? (
                  <div className="lead-sub">No notes yet. Add one above.</div>
                ) : (
                  selectedLead.notes.map((n) => (
                    <div key={n.id} className="note-item">
                      <div className="note-meta">
                        <span className="note-type">{n.type}</span>
                        <span>{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                      <div style={{ fontSize: "0.86rem" }}>{n.content}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}