import { useEffect, useState } from "react";
import {
  apiRequest,
  exportToCsv,
  formatCurrency,
  formatDateTime,
  getInitials,
} from "../api";
import {
  IconBoard,
  IconDownload,
  IconPlus,
  IconTable,
} from "./Icons";

const STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST"];
const NOTE_TYPES = ["NOTE", "CALL", "EMAIL", "MEETING"];
const SOURCES = ["Website", "Referral", "LinkedIn", "Partner", "Event", "Cold Outreach"];

export default function LeadsModule({
  user,
  companies,
  companyFilter,
  notify,
  initialOpenModal = false,
  onClearOpenModal,
  onDataChanged,
}) {
  const [leads, setLeads] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [tierFilter, setTierFilter] = useState("");
  const [viewMode, setViewMode] = useState("table"); // table | kanban
  const [loading, setLoading] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    company: "",
    companyId: "",
    source: "Website",
    value: "",
  });

  const [selectedLead, setSelectedLead] = useState(null);
  const [noteContent, setNoteContent] = useState("");
  const [noteType, setNoteType] = useState("NOTE");

  useEffect(() => {
    if (initialOpenModal) {
      setShowAdd(true);
      onClearOpenModal?.();
    }
  }, [initialOpenModal, onClearOpenModal]);

  async function loadLeads() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (tierFilter) params.set("tier", tierFilter);
      if (search.trim()) params.set("search", search.trim());
      if (user.role === "SUPER_ADMIN" && companyFilter) {
        params.set("companyId", companyFilter);
      }
      const data = await apiRequest(`/leads?${params.toString()}`);
      setLeads(data || []);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(loadLeads, 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, tierFilter, search, companyFilter]);

  async function openDrawer(id) {
    try {
      const data = await apiRequest(`/leads/${id}`);
      setSelectedLead(data);
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    try {
      await apiRequest("/leads", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          company: form.company.trim() || undefined,
          companyId:
            user.role === "SUPER_ADMIN"
              ? form.companyId || companies[0]?.id || null
              : undefined,
          source: form.source,
          value: form.value ? Number(form.value) : 0,
        }),
      });
      setForm({ name: "", email: "", phone: "", company: "", companyId: "", source: "Website", value: "" });
      setShowAdd(false);
      notify("Lead created with smart score computed!", "success");
      loadLeads();
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleStatusChange(id, newStatus) {
    try {
      const updated = await apiRequest(`/leads/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });
      setLeads((prev) =>
        prev.map((l) => (l.id === id ? { ...l, status: newStatus, score: updated.score, scoreBreakdown: updated.scoreBreakdown } : l))
      );
      if (selectedLead?.id === id) {
        setSelectedLead((prev) => ({
          ...prev,
          status: newStatus,
          score: updated.score,
          scoreBreakdown: updated.scoreBreakdown,
        }));
      }
      notify(`Lead moved to ${newStatus}`, "success");
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleDelete(id) {
    if (!confirm("Delete this lead and all its activity notes?")) return;
    try {
      await apiRequest(`/leads/${id}`, { method: "DELETE" });
      setLeads((prev) => prev.filter((l) => l.id !== id));
      if (selectedLead?.id === id) setSelectedLead(null);
      notify("Lead deleted", "success");
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!selectedLead || !noteContent.trim()) return;
    try {
      const created = await apiRequest(`/leads/${selectedLead.id}/notes`, {
        method: "POST",
        body: JSON.stringify({ content: noteContent.trim(), type: noteType }),
      });
      setNoteContent("");
      openDrawer(selectedLead.id);
      setLeads((prev) =>
        prev.map((l) =>
          l.id === selectedLead.id
            ? {
                ...l,
                score: created.updatedLeadScore ?? l.score,
                _count: { notes: (l._count?.notes ?? 0) + 1 },
              }
            : l
        )
      );
      notify("Activity note logged & score refreshed", "success");
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  function handleExport() {
    exportToCsv(
      "zolvit-leads.csv",
      [
        { label: "Name", value: "name" },
        { label: "Email", value: "email" },
        { label: "Phone", value: "phone" },
        { label: "Company", value: "company" },
        { label: "Workspace", value: (r) => r.companyRef?.name || "" },
        { label: "Status", value: "status" },
        { label: "Score", value: "score" },
        { label: "Deal Value (INR)", value: (r) => r.value || 0 },
        { label: "Source", value: "source" },
        { label: "Notes", value: (r) => r._count?.notes ?? 0 },
      ],
      leads
    );
    notify("Exported leads to CSV", "success");
  }

  const pipelineSum = leads
    .filter((l) => l.status !== "LOST")
    .reduce((sum, l) => sum + (l.value || 0), 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Leads Pipeline</h1>
          <p>
            {leads.length} leads · Active pipeline value{" "}
            <strong style={{ color: "var(--text)" }}>{formatCurrency(pipelineSum)}</strong>
          </p>
        </div>
        <div className="page-actions">
          <div className="segmented">
            <button
              type="button"
              className={viewMode === "table" ? "active" : ""}
              onClick={() => setViewMode("table")}
            >
              <IconTable size={14} /> Table
            </button>
            <button
              type="button"
              className={viewMode === "kanban" ? "active" : ""}
              onClick={() => setViewMode("kanban")}
            >
              <IconBoard size={14} /> Kanban
            </button>
          </div>
          <button className="btn btn-secondary" onClick={handleExport} disabled={leads.length === 0}>
            <IconDownload size={15} /> CSV
          </button>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
            <IconPlus size={15} /> Add Lead
          </button>
        </div>
      </div>

      <section className="card">
        <div className="toolbar">
          <input
            className="input search-input"
            placeholder="Search leads by name, email, or company..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Stages</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            className="select"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
          >
            <option value="">All Lead Scores</option>
            <option value="HOT">Hot (70+)</option>
            <option value="WARM">Warm (40–69)</option>
            <option value="COLD">Cold (&lt;40)</option>
          </select>
        </div>

        {loading ? (
          <div className="empty">Loading pipeline...</div>
        ) : leads.length === 0 ? (
          <div className="empty">No leads match your filters yet.</div>
        ) : viewMode === "table" ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Lead</th>
                  {user.role === "SUPER_ADMIN" && <th>Workspace</th>}
                  <th>Deal Value</th>
                  <th>Smart Score</th>
                  <th>Stage</th>
                  <th>Notes</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => {
                  const tier = lead.score >= 70 ? "HOT" : lead.score >= 40 ? "WARM" : "COLD";
                  return (
                    <tr key={lead.id}>
                      <td>
                        <div className="row-click" onClick={() => openDrawer(lead.id)}>
                          <div className="avatar">{getInitials(lead.name)}</div>
                          <div>
                            <div className="cell-title">{lead.name}</div>
                            <div className="cell-sub">
                              {lead.company || "No company"} · {lead.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      {user.role === "SUPER_ADMIN" && (
                        <td>
                          {lead.companyRef ? (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.82rem", fontWeight: 500 }}>
                              <span className="company-dot" style={{ background: lead.companyRef.logoColor }} />
                              {lead.companyRef.name}
                            </span>
                          ) : (
                            <span className="cell-sub">Unassigned</span>
                          )}
                        </td>
                      )}
                      <td>
                        <strong>{formatCurrency(lead.value || 0)}</strong>
                        <div className="cell-sub">{lead.source || "—"}</div>
                      </td>
                      <td>
                        <span className={`badge badge-score-${tier}`}>
                          {lead.score}/100 · {tier}
                        </span>
                      </td>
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
                        <button className="note-pill" onClick={() => openDrawer(lead.id)}>
                          {lead._count?.notes ?? 0} notes
                        </button>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <button className="btn btn-ghost-danger" onClick={() => handleDelete(lead.id)}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="kanban-board">
            {STATUSES.map((stage) => {
              const items = leads.filter((l) => l.status === stage);
              const stageSum = items.reduce((s, l) => s + (l.value || 0), 0);
              return (
                <div key={stage} className="kanban-col">
                  <div className="kanban-col-head">
                    <span className="kanban-col-title">{stage} ({items.length})</span>
                    <span className="kanban-col-sum">{formatCurrency(stageSum)}</span>
                  </div>
                  {items.length === 0 ? (
                    <div className="cell-sub" style={{ textAlign: "center", padding: "20px 6px" }}>
                      No leads
                    </div>
                  ) : (
                    items.map((lead) => {
                      const tier = lead.score >= 70 ? "HOT" : lead.score >= 40 ? "WARM" : "COLD";
                      return (
                        <div
                          key={lead.id}
                          className="kanban-card"
                          onClick={() => openDrawer(lead.id)}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 6 }}>
                            <div>
                              <div className="cell-title" style={{ fontSize: "0.86rem" }}>{lead.name}</div>
                              <div className="cell-sub">{lead.company || lead.email}</div>
                            </div>
                            <span className={`badge badge-score-${tier}`}>{lead.score}</span>
                          </div>
                          <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--text)" }}>
                            {formatCurrency(lead.value || 0)}
                          </div>
                          <div
                            className="kanban-card-actions"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="cell-sub">{lead._count?.notes ?? 0} notes</span>
                            <select
                              className="select"
                              style={{ padding: "3px 6px", fontSize: "0.71rem" }}
                              value={lead.status}
                              onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                            >
                              {STATUSES.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Lead Modal */}
      {showAdd && (
        <div className="backdrop" onClick={() => setShowAdd(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Add New Lead</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowAdd(false)}>✕</button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                <div className="field-row">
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
                </div>
                <div className="field-row">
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
                    <label>Prospect Company</label>
                    <input
                      className="input"
                      value={form.company}
                      onChange={(e) => setForm({ ...form, company: e.target.value })}
                      placeholder="Company Pvt Ltd"
                    />
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>Source</label>
                    <select
                      className="select"
                      value={form.source}
                      onChange={(e) => setForm({ ...form, source: e.target.value })}
                    >
                      {SOURCES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Estimated Value (₹)</label>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      value={form.value}
                      onChange={(e) => setForm({ ...form, value: e.target.value })}
                      placeholder="250000"
                    />
                  </div>
                </div>
                {user.role === "SUPER_ADMIN" && companies.length > 0 && (
                  <div className="field">
                    <label>Assign to Company Workspace</label>
                    <select
                      className="select"
                      value={form.companyId || companies[0]?.id || ""}
                      onChange={(e) => setForm({ ...form, companyId: e.target.value })}
                    >
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAdd(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">Save Lead</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lead Drawer */}
      {selectedLead && (
        <div className="drawer-backdrop" onClick={() => setSelectedLead(null)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>{selectedLead.name}</h2>
                <div className="cell-sub">{selectedLead.email}</div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setSelectedLead(null)}>✕</button>
            </div>
            <div className="drawer-content">
              <div className="meta-grid">
                <div>
                  <div className="meta-label">Company</div>
                  <div>{selectedLead.company || "—"}</div>
                </div>
                <div>
                  <div className="meta-label">Deal Value</div>
                  <strong>{formatCurrency(selectedLead.value || 0)}</strong>
                </div>
                <div>
                  <div className="meta-label">Phone</div>
                  <div>{selectedLead.phone || "—"}</div>
                </div>
                <div>
                  <div className="meta-label">Stage</div>
                  <select
                    className={`status-select status-${selectedLead.status}`}
                    value={selectedLead.status}
                    onChange={(e) => handleStatusChange(selectedLead.id, e.target.value)}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Smart Score Breakdown */}
              {selectedLead.scoreBreakdown && (
                <div className="score-box">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <strong style={{ fontSize: "0.82rem" }}>Smart Lead Score</strong>
                    <span className={`badge badge-score-${selectedLead.scoreBreakdown.tier}`}>
                      {selectedLead.scoreBreakdown.total}/100 · {selectedLead.scoreBreakdown.tier}
                    </span>
                  </div>
                  <div className="progress-track" style={{ marginBottom: 10 }}>
                    <div
                      className="progress-fill"
                      style={{ width: `${selectedLead.scoreBreakdown.total}%` }}
                    />
                  </div>
                  {selectedLead.scoreBreakdown.factors.map((f) => (
                    <div key={f.label} className="score-row">
                      <span>{f.label}</span>
                      <strong>+{f.points} pts</strong>
                    </div>
                  ))}
                </div>
              )}

              {/* Add Note */}
              <form onSubmit={handleAddNote} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: "0.83rem" }}>Log Activity / Note</strong>
                  <select
                    className="select"
                    value={noteType}
                    onChange={(e) => setNoteType(e.target.value)}
                    style={{ padding: "4px 8px", fontSize: "0.76rem" }}
                  >
                    {NOTE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <textarea
                  className="textarea"
                  rows={3}
                  required
                  placeholder="Write a call summary, follow-up, or meeting outcome..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                />
                <button type="submit" className="btn btn-primary">Add Note (+4 Score)</button>
              </form>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <strong style={{ fontSize: "0.83rem" }}>
                  Activity Timeline ({selectedLead.notes?.length ?? 0})
                </strong>
                {(!selectedLead.notes || selectedLead.notes.length === 0) ? (
                  <div className="cell-sub">No activity logged yet.</div>
                ) : (
                  selectedLead.notes.map((n) => (
                    <div key={n.id} className="note-item">
                      <div className="note-meta">
                        <span className="note-type">
                          {n.type} {n.author ? `· ${n.author.name}` : ""}
                        </span>
                        <span>{formatDateTime(n.createdAt)}</span>
                      </div>
                      <div style={{ fontSize: "0.84rem" }}>{n.content}</div>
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

