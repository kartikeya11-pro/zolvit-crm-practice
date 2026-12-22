import { useEffect, useState } from "react";
import {
  apiRequest,
  exportToCsv,
  formatCurrency,
  formatDate,
  formatDateTime,
  labelize,
} from "../api";
import {
  IconAlert,
  IconCheck,
  IconDownload,
  IconLock,
  IconPlus,
} from "./Icons";

const REQ_STATUSES = [
  "SUBMITTED",
  "IN_REVIEW",
  "IN_PROGRESS",
  "AWAITING_CLIENT",
  "COMPLETED",
  "REJECTED",
];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const CATEGORIES = [
  "Product Engineering",
  "Compliance",
  "Security",
  "Reporting",
  "Mobile App",
  "Data & Risk",
  "Support & Change",
  "General",
];

export default function RequirementsModule({
  user,
  companies,
  companyFilter,
  notify,
  initialOpenModal = false,
  onClearOpenModal,
  onDataChanged,
}) {
  const isClient = user.role === "CLIENT";
  const isStaff = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [requirements, setRequirements] = useState([]);
  const [clientsList, setClientsList] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [loading, setLoading] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: "",
    category: "Product Engineering",
    description: "",
    priority: "MEDIUM",
    budget: "",
    targetDate: "",
    tags: "",
    clientId: "",
  });

  const [selected, setSelected] = useState(null);
  const [commentBody, setCommentBody] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [milestoneTitle, setMilestoneTitle] = useState("");

  useEffect(() => {
    if (initialOpenModal) {
      setShowAdd(true);
      onClearOpenModal?.();
    }
  }, [initialOpenModal, onClearOpenModal]);

  async function loadRequirements() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (priorityFilter) params.set("priority", priorityFilter);
      if (search.trim()) params.set("search", search.trim());
      if (user.role === "SUPER_ADMIN" && companyFilter) {
        params.set("companyId", companyFilter);
      }
      const data = await apiRequest(`/requirements?${params.toString()}`);
      setRequirements(data || []);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(loadRequirements, 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, priorityFilter, search, companyFilter]);

  useEffect(() => {
    if (isStaff) {
      const params = new URLSearchParams({ role: "CLIENT" });
      if (user.role === "SUPER_ADMIN" && companyFilter) {
        params.set("companyId", companyFilter);
      }
      apiRequest(`/users?${params.toString()}`)
        .then((data) => {
          const list = data || [];
          setClientsList(list);
          setForm((prev) => ({
            ...prev,
            clientId: list.some((c) => c.id === prev.clientId)
              ? prev.clientId
              : list[0]?.id || "",
          }));
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStaff, companyFilter]);

  async function openDrawer(id) {
    try {
      const data = await apiRequest(`/requirements/${id}`);
      setSelected(data);
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category,
        description: form.description.trim(),
        priority: form.priority,
        budget: form.budget ? Number(form.budget) : null,
        targetDate: form.targetDate || null,
        tags: form.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      };
      if (isStaff) {
        payload.clientId = form.clientId || clientsList[0]?.id;
      }
      await apiRequest("/requirements", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setForm({
        title: "",
        category: "Product Engineering",
        description: "",
        priority: "MEDIUM",
        budget: "",
        targetDate: "",
        tags: "",
        clientId: clientsList[0]?.id || "",
      });
      setShowAdd(false);
      notify("Customer requirement submitted!", "success");
      loadRequirements();
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleUpdateField(id, patch, successMsg = "Requirement updated") {
    try {
      const updated = await apiRequest(`/requirements/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setRequirements((prev) => prev.map((r) => (r.id === id ? { ...r, ...updated } : r)));
      if (selected?.id === id) {
        setSelected((prev) => ({ ...prev, ...updated }));
      }
      notify(successMsg, "success");
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleDelete(id) {
    if (!confirm("Remove this requirement permanently?")) return;
    try {
      await apiRequest(`/requirements/${id}`, { method: "DELETE" });
      setRequirements((prev) => prev.filter((r) => r.id !== id));
      if (selected?.id === id) setSelected(null);
      notify("Requirement deleted", "success");
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleAddComment(e) {
    e.preventDefault();
    if (!selected || !commentBody.trim()) return;
    try {
      const comment = await apiRequest(`/requirements/${selected.id}/comments`, {
        method: "POST",
        body: JSON.stringify({
          body: commentBody.trim(),
          isInternal: isStaff ? isInternal : false,
        }),
      });
      setSelected((prev) => ({
        ...prev,
        comments: [...(prev.comments || []), comment],
      }));
      setRequirements((prev) =>
        prev.map((r) =>
          r.id === selected.id
            ? { ...r, _count: { ...r._count, comments: (r._count?.comments ?? 0) + 1 } }
            : r
        )
      );
      setCommentBody("");
      setIsInternal(false);
      notify(comment.isInternal ? "Internal team note saved" : "Reply posted", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleAddMilestone(e) {
    e.preventDefault();
    if (!selected || !milestoneTitle.trim()) return;
    try {
      const res = await apiRequest(`/requirements/${selected.id}/milestones`, {
        method: "POST",
        body: JSON.stringify({ title: milestoneTitle.trim() }),
      });
      setSelected((prev) => ({
        ...prev,
        milestones: [...(prev.milestones || []), res.milestone],
        progress: res.progress,
      }));
      setRequirements((prev) =>
        prev.map((r) => (r.id === selected.id ? { ...r, progress: res.progress } : r))
      );
      setMilestoneTitle("");
      notify("Milestone added", "success");
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleToggleMilestone(milestone) {
    if (!selected || !isStaff) return;
    try {
      const res = await apiRequest(
        `/requirements/${selected.id}/milestones/${milestone.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ isDone: !milestone.isDone }),
        }
      );
      setSelected((prev) => ({
        ...prev,
        milestones: prev.milestones.map((m) =>
          m.id === milestone.id ? res.milestone : m
        ),
        progress: res.progress,
      }));
      setRequirements((prev) =>
        prev.map((r) => (r.id === selected.id ? { ...r, progress: res.progress } : r))
      );
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleDeleteMilestone(milestoneId) {
    if (!selected || !isStaff) return;
    try {
      const res = await apiRequest(
        `/requirements/${selected.id}/milestones/${milestoneId}`,
        { method: "DELETE" }
      );
      setSelected((prev) => ({
        ...prev,
        milestones: prev.milestones.filter((m) => m.id !== milestoneId),
        progress: res.progress,
      }));
      setRequirements((prev) =>
        prev.map((r) => (r.id === selected.id ? { ...r, progress: res.progress } : r))
      );
    } catch (err) {
      notify(err.message, "error");
    }
  }

  function handleExport() {
    exportToCsv(
      "zolvit-requirements.csv",
      [
        { label: "Code", value: "code" },
        { label: "Title", value: "title" },
        { label: "Category", value: "category" },
        { label: "Company", value: (r) => r.company?.name || "" },
        { label: "Client", value: (r) => r.client?.name || "" },
        { label: "Status", value: "status" },
        { label: "Priority", value: "priority" },
        { label: "Progress (%)", value: "progress" },
        { label: "Budget (INR)", value: (r) => r.budget || 0 },
        { label: "Target Date", value: (r) => formatDate(r.targetDate) },
      ],
      requirements
    );
    notify("Exported requirements to CSV", "success");
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{isClient ? "My Customer Requirements" : "Customer Requirements"}</h1>
          <p>
            {isClient
              ? "Submit requests, track delivery milestones, and approve completed work."
              : "Triage client requests, manage milestones, and collaborate securely with internal notes."}
          </p>
        </div>
        <div className="page-actions">
          <button
            className="btn btn-secondary"
            onClick={handleExport}
            disabled={requirements.length === 0}
          >
            <IconDownload size={15} /> CSV
          </button>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
            <IconPlus size={15} /> {isClient ? "Submit Requirement" : "New Requirement"}
          </button>
        </div>
      </div>

      <section className="card">
        <div className="toolbar">
          <input
            className="input search-input"
            placeholder="Search by code (REQ-...), title, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            {REQ_STATUSES.map((s) => (
              <option key={s} value={s}>{labelize(s)}</option>
            ))}
          </select>
          <select
            className="select"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="">All Priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="empty">Loading requirements...</div>
          ) : requirements.length === 0 ? (
            <div className="empty">No customer requirements match your filter.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Requirement</th>
                  {isStaff && <th>Client</th>}
                  <th>Priority</th>
                  <th>Status</th>
                  <th style={{ minWidth: 140 }}>Progress</th>
                  <th>Target Date</th>
                  <th style={{ textAlign: "right" }}>Budget</th>
                </tr>
              </thead>
              <tbody>
                {requirements.map((req) => (
                  <tr
                    key={req.id}
                    style={{ cursor: "pointer" }}
                    onClick={() => openDrawer(req.id)}
                  >
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span className="tag-chip">{req.code}</span>
                        {req.isOverdue && (
                          <span className="badge badge-inactive">
                            <IconAlert size={11} /> Overdue
                          </span>
                        )}
                      </div>
                      <div className="cell-title" style={{ marginTop: 4 }}>{req.title}</div>
                      <div className="cell-sub">
                        {req.category}
                        {user.role === "SUPER_ADMIN" && req.company ? ` · ${req.company.name}` : ""}
                      </div>
                    </td>
                    {isStaff && (
                      <td>
                        <div className="cell-title" style={{ fontSize: "0.84rem" }}>
                          {req.client?.name}
                        </div>
                        <div className="cell-sub">{req.client?.email}</div>
                      </td>
                    )}
                    <td>
                      <span className={`badge badge-priority-${req.priority}`}>
                        {req.priority}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-req-${req.status}`}>
                        {labelize(req.status)}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div className="progress-track">
                          <div
                            className={`progress-fill ${req.progress === 100 ? "done" : ""}`}
                            style={{ width: `${req.progress}%` }}
                          />
                        </div>
                        <span style={{ fontSize: "0.74rem", fontWeight: 700, minWidth: 32 }}>
                          {req.progress}%
                        </span>
                      </div>
                      <div className="cell-sub" style={{ marginTop: 2 }}>
                        {req._count?.milestones ?? 0} milestones · {req._count?.comments ?? 0} msgs
                      </div>
                    </td>
                    <td>
                      <div style={{ color: req.isOverdue ? "var(--danger)" : "inherit", fontWeight: req.isOverdue ? 700 : 500 }}>
                        {formatDate(req.targetDate)}
                      </div>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <strong>{req.budget ? formatCurrency(req.budget) : "—"}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Create Requirement Modal */}
      {showAdd && (
        <div className="backdrop" onClick={() => setShowAdd(false)}>
          <div className="modal lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{isClient ? "Submit New Requirement" : "Create Customer Requirement"}</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowAdd(false)}>✕</button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                {isStaff && (
                  <div className="field">
                    <label>Client *</label>
                    <select
                      className="select"
                      required
                      value={form.clientId}
                      onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                    >
                      <option value="">Select client...</option>
                      {clientsList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.company?.name || c.email})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="field">
                  <label>Requirement Title *</label>
                  <input
                    className="input"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Automated Invoice Approval Workflow"
                  />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>Category</label>
                    <select
                      className="select"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Priority</label>
                    <select
                      className="select"
                      value={form.priority}
                      onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label>Detailed Description *</label>
                  <textarea
                    className="textarea"
                    rows={4}
                    required
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Describe goals, expected users, acceptance criteria, and any constraints..."
                  />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>Estimated Budget (₹)</label>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      value={form.budget}
                      onChange={(e) => setForm({ ...form, budget: e.target.value })}
                      placeholder="150000"
                    />
                  </div>
                  <div className="field">
                    <label>Target Delivery Date</label>
                    <input
                      className="input"
                      type="date"
                      value={form.targetDate}
                      onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
                    />
                  </div>
                </div>
                <div className="field">
                  <label>Tags (comma separated)</label>
                  <input
                    className="input"
                    value={form.tags}
                    onChange={(e) => setForm({ ...form, tags: e.target.value })}
                    placeholder="e.g. Analytics, Phase-2, High-Impact"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAdd(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Submit Requirement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Requirement Detail Drawer */}
      {selected && (
        <div className="drawer-backdrop" onClick={() => setSelected(null)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 4 }}>
                  <span className="tag-chip">{selected.code}</span>
                  <span className={`badge badge-priority-${selected.priority}`}>
                    {selected.priority}
                  </span>
                  {selected.isOverdue && <span className="badge badge-inactive">Overdue</span>}
                </div>
                <h2 style={{ fontSize: "1.02rem" }}>{selected.title}</h2>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setSelected(null)}>✕</button>
            </div>

            <div className="drawer-content">
              {/* Client Sign-off Banner */}
              {isClient && selected.status === "AWAITING_CLIENT" && (
                <div
                  className="alert info"
                  style={{ flexDirection: "column", alignItems: "flex-start", gap: 10, margin: 0 }}
                >
                  <div>
                    <strong>Action Required: Ready for your sign-off!</strong>
                    <div style={{ fontSize: "0.78rem", opacity: 0.9 }}>
                      Your delivery team marked this requirement ready for review. Approve to complete or request changes.
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      className="btn btn-success btn-sm"
                      onClick={() =>
                        handleUpdateField(selected.id, { status: "COMPLETED" }, "Requirement approved & completed!")
                      }
                    >
                      <IconCheck size={14} /> Approve Delivery
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        handleUpdateField(selected.id, { status: "IN_PROGRESS" }, "Revision requested")
                      }
                    >
                      Request Revision
                    </button>
                  </div>
                </div>
              )}

              {/* Metadata Grid */}
              <div className="meta-grid">
                <div>
                  <div className="meta-label">Status</div>
                  {isStaff ? (
                    <select
                      className="select"
                      style={{ padding: "4px 8px", fontSize: "0.76rem", marginTop: 2, width: "100%" }}
                      value={selected.status}
                      onChange={(e) => handleUpdateField(selected.id, { status: e.target.value })}
                    >
                      {REQ_STATUSES.map((s) => (
                        <option key={s} value={s}>{labelize(s)}</option>
                      ))}
                    </select>
                  ) : (
                    <span className={`badge badge-req-${selected.status}`}>
                      {labelize(selected.status)}
                    </span>
                  )}
                </div>
                <div>
                  <div className="meta-label">Priority</div>
                  {isStaff ? (
                    <select
                      className="select"
                      style={{ padding: "4px 8px", fontSize: "0.76rem", marginTop: 2, width: "100%" }}
                      value={selected.priority}
                      onChange={(e) => handleUpdateField(selected.id, { priority: e.target.value })}
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  ) : (
                    <span className={`badge badge-priority-${selected.priority}`}>
                      {selected.priority}
                    </span>
                  )}
                </div>
                <div>
                  <div className="meta-label">Client</div>
                  <div>{selected.client?.name}</div>
                  <div className="cell-sub">{selected.company?.name}</div>
                </div>
                <div>
                  <div className="meta-label">Assigned Admin</div>
                  <div>{selected.assignedAdmin?.name || "Unassigned"}</div>
                  <div className="cell-sub">{selected.assignedAdmin?.email || ""}</div>
                </div>
                <div>
                  <div className="meta-label">Target Date</div>
                  <div>{formatDate(selected.targetDate)}</div>
                </div>
                <div>
                  <div className="meta-label">Estimated Budget</div>
                  <strong>{selected.budget ? formatCurrency(selected.budget) : "—"}</strong>
                </div>
              </div>

              {/* Description */}
              <div>
                <div className="meta-label" style={{ marginBottom: 4 }}>Requirement Scope</div>
                <p style={{ fontSize: "0.86rem", color: "var(--text-secondary)", lineHeight: 1.55 }}>
                  {selected.description}
                </p>
                {selected.tags?.length > 0 && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                    {selected.tags.map((tag) => (
                      <span key={tag} className="tag-chip">#{tag}</span>
                    ))}
                  </div>
                )}
              </div>

              {/* Milestones */}
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: "0.83rem" }}>
                    Delivery Milestones ({selected.progress}%)
                  </strong>
                </div>
                <div className="progress-track">
                  <div
                    className={`progress-fill ${selected.progress === 100 ? "done" : ""}`}
                    style={{ width: `${selected.progress}%` }}
                  />
                </div>
                {(!selected.milestones || selected.milestones.length === 0) ? (
                  <div className="cell-sub">No milestones defined yet.</div>
                ) : (
                  selected.milestones.map((m) => (
                    <div key={m.id} className="milestone-item">
                      <label>
                        <input
                          type="checkbox"
                          checked={m.isDone}
                          disabled={!isStaff}
                          onChange={() => handleToggleMilestone(m)}
                        />
                        <span className={m.isDone ? "milestone-done" : ""}>{m.title}</span>
                      </label>
                      {isStaff && (
                        <button
                          className="btn btn-ghost-danger btn-sm"
                          onClick={() => handleDeleteMilestone(m.id)}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))
                )}
                {isStaff && (
                  <form onSubmit={handleAddMilestone} style={{ display: "flex", gap: 6 }}>
                    <input
                      className="input"
                      style={{ flex: 1, padding: "6px 10px" }}
                      placeholder="Add new deliverable milestone..."
                      value={milestoneTitle}
                      onChange={(e) => setMilestoneTitle(e.target.value)}
                    />
                    <button type="submit" className="btn btn-secondary btn-sm">Add</button>
                  </form>
                )}
              </div>

              {/* Comments Thread */}
              <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
                <strong style={{ fontSize: "0.83rem" }}>
                  Updates & Collaboration ({selected.comments?.length ?? 0})
                </strong>
                {(!selected.comments || selected.comments.length === 0) ? (
                  <div className="cell-sub">No messages yet. Start the conversation below.</div>
                ) : (
                  selected.comments.map((c) => (
                    <div key={c.id} className={`note-item ${c.isInternal ? "internal" : ""}`}>
                      <div className="note-meta">
                        <span className="note-type" style={{ color: c.isInternal ? "#b45309" : "var(--primary)" }}>
                          {c.isInternal && <IconLock size={11} />} {c.author?.name} ({labelize(c.author?.role || "")})
                          {c.isInternal ? " · Internal Only" : ""}
                        </span>
                        <span>{formatDateTime(c.createdAt)}</span>
                      </div>
                      <div style={{ fontSize: "0.84rem" }}>{c.body}</div>
                    </div>
                  ))
                )}

                <form onSubmit={handleAddComment} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
                  <textarea
                    className="textarea"
                    rows={2}
                    required
                    placeholder={
                      isInternal
                        ? "Write an internal note (hidden from client)..."
                        : "Post an update or question..."
                    }
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                  />
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    {isStaff ? (
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.78rem", color: "#92400e", fontWeight: 600, cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={isInternal}
                          onChange={(e) => setIsInternal(e.target.checked)}
                        />
                        Internal note (hide from client)
                      </label>
                    ) : (
                      <span className="cell-sub">Visible to your company admin team</span>
                    )}
                    <button type="submit" className="btn btn-primary btn-sm">
                      {isInternal ? "Save Internal Note" : "Send Reply"}
                    </button>
                  </div>
                </form>
              </div>

              {(isStaff || (isClient && selected.status === "SUBMITTED")) && (
                <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12, display: "flex", justifyContent: "flex-end" }}>
                  <button
                    className="btn btn-ghost-danger btn-sm"
                    onClick={() => handleDelete(selected.id)}
                  >
                    {isClient ? "Withdraw Requirement" : "Delete Requirement"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

