import { useEffect, useState } from "react";
import {
  apiRequest,
  exportToCsv,
  formatDateTime,
  getInitials,
  labelize,
} from "../api";
import CredentialSlipModal from "./CredentialSlipModal";
import { IconDownload, IconLock, IconPlus } from "./Icons";

export default function UsersModule({
  user,
  companies,
  companyFilter,
  notify,
  defaultRoleTab = "",
  onDataChanged,
  onNavigateCompanies,
}) {
  const isSuper = user.role === "SUPER_ADMIN";
  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState(defaultRoleTab || (isSuper ? "" : "CLIENT"));
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [issuedCredentials, setIssuedCredentials] = useState(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: isSuper ? "ADMIN" : "CLIENT",
    title: "",
    phone: "",
    companyId: "",
  });

  useEffect(() => {
    if (defaultRoleTab) setRoleFilter(defaultRoleTab);
  }, [defaultRoleTab]);

  async function loadUsers() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (roleFilter) params.set("role", roleFilter);
      if (search.trim()) params.set("search", search.trim());
      if (isSuper && companyFilter) params.set("companyId", companyFilter);
      const data = await apiRequest(`/users?${params.toString()}`);
      setUsers(data || []);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(loadUsers, 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleFilter, search, companyFilter]);

  async function handleCreate(e) {
    e.preventDefault();
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        role: isSuper ? form.role : "CLIENT",
        title: form.title.trim() || undefined,
        phone: form.phone.trim() || undefined,
        companyId: isSuper
          ? form.companyId || companyFilter || companies[0]?.id || null
          : user.companyId,
      };
      if (form.password.trim()) {
        payload.password = form.password.trim();
      }

      const res = await apiRequest("/users", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setForm({
        name: "",
        email: "",
        password: "",
        role: isSuper ? "ADMIN" : "CLIENT",
        title: "",
        phone: "",
        companyId: "",
      });
      setShowAdd(false);
      setIssuedCredentials(res.issuedCredentials);
      notify(
        `Enrolled ${res.user.name} with ID ${res.issuedCredentials.loginId}!`,
        "success"
      );
      loadUsers();
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleResetCredentials(target) {
    if (
      !confirm(
        `Generate a new temporary password for ${target.name} [${target.loginId}]? They will have to change it on next login.`
      )
    ) {
      return;
    }
    try {
      const res = await apiRequest(`/users/${target.id}/reset-credentials`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setIssuedCredentials(res.issuedCredentials);
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
      notify(`Fresh credentials issued for ${target.loginId}`, "success");
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleToggleActive(target) {
    try {
      const updated = await apiRequest(`/users/${target.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !target.isActive }),
      });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
      notify(
        `${target.name} ${target.isActive ? "deactivated" : "reactivated"}`,
        "success"
      );
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleDelete(target) {
    if (!confirm(`Permanently remove ${target.name} [${target.loginId}]?`)) return;
    try {
      await apiRequest(`/users/${target.id}`, { method: "DELETE" });
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      notify("User removed", "success");
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  function handleExport() {
    exportToCsv(
      "zolvit-enrolled-users.csv",
      [
        { label: "Login ID", value: "loginId" },
        { label: "Name", value: "name" },
        { label: "Email", value: "email" },
        { label: "Role", value: "role" },
        { label: "Title", value: "title" },
        { label: "Company", value: (u) => u.company?.name || "Platform" },
        { label: "Enrolled By", value: (u) => (u.createdBy ? `${u.createdBy.name} (${u.createdBy.loginId})` : "System") },
        { label: "Password Setup", value: (u) => (u.mustChangePassword ? "Pending First Login" : "Completed") },
        { label: "Status", value: (u) => (u.isActive ? "Active" : "Inactive") },
      ],
      users
    );
    notify("Exported enrolled accounts to CSV", "success");
  }

  const needsCompanyFirst = isSuper && companies.length === 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{isSuper ? "Admins & Clients Enrollment" : "Enroll & Manage Clients"}</h1>
          <p>
            {isSuper
              ? "Every Company Admin and Client receives a unique auto-generated Login ID and one-time credentials upon enrollment."
              : `Enroll clients into ${user.company?.name || "your company"} to auto-generate their Client ID (CLT-XXX-XXXX) and login credentials.`}
          </p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={handleExport} disabled={users.length === 0}>
            <IconDownload size={15} /> CSV
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              if (needsCompanyFirst) {
                notify("Create a company workspace first before enrolling an Admin.", "error");
                onNavigateCompanies?.();
                return;
              }
              setShowAdd(true);
            }}
          >
            <IconPlus size={15} /> {isSuper ? "Enroll Admin / Client" : "Enroll New Client"}
          </button>
        </div>
      </div>

      {needsCompanyFirst && (
        <div className="alert info">
          <span>
            No company workspaces exist yet. Provision your first company before enrolling Company Admins.
          </span>
          <button className="btn btn-primary btn-sm" onClick={onNavigateCompanies}>
            Provision Company
          </button>
        </div>
      )}

      <section className="card">
        <div className="toolbar">
          <div className="segmented">
            {isSuper && (
              <button
                type="button"
                className={roleFilter === "" ? "active" : ""}
                onClick={() => setRoleFilter("")}
              >
                All
              </button>
            )}
            {isSuper && (
              <button
                type="button"
                className={roleFilter === "ADMIN" ? "active" : ""}
                onClick={() => setRoleFilter("ADMIN")}
              >
                Admins
              </button>
            )}
            <button
              type="button"
              className={roleFilter === "CLIENT" ? "active" : ""}
              onClick={() => setRoleFilter("CLIENT")}
            >
              Clients
            </button>
            {!isSuper && (
              <button
                type="button"
                className={roleFilter === "ADMIN" ? "active" : ""}
                onClick={() => setRoleFilter("ADMIN")}
              >
                Admins
              </button>
            )}
          </div>
          <input
            className="input search-input"
            placeholder="Search by Login ID (ADM-/CLT-), name, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="empty">Loading enrolled accounts...</div>
          ) : users.length === 0 ? (
            <div className="empty">
              {isSuper
                ? "No Admins or Clients enrolled yet. Click \"Enroll Admin / Client\" to issue the first Login ID."
                : "No clients enrolled in your company yet. Click \"Enroll New Client\" to issue their Client ID & password."}
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Issued ID</th>
                  <th>User</th>
                  <th>Role</th>
                  {isSuper && <th>Company</th>}
                  <th>Enrolled By</th>
                  <th>Credential State</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const canManage =
                    isSuper
                      ? u.role !== "SUPER_ADMIN"
                      : user.role === "ADMIN" && u.role === "CLIENT";
                  return (
                    <tr key={u.id}>
                      <td>
                        <span
                          className="tag-chip"
                          style={{
                            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                            fontSize: "0.75rem",
                            color: "var(--primary)",
                            borderColor: "var(--primary-border)",
                            background: "var(--primary-soft)",
                          }}
                        >
                          {u.loginId}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                          <div className="avatar">{getInitials(u.name)}</div>
                          <div>
                            <div className="cell-title">{u.name}</div>
                            <div className="cell-sub">
                              {u.email} {u.title ? `· ${u.title}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-role-${u.role}`}>
                          {labelize(u.role)}
                        </span>
                      </td>
                      {isSuper && (
                        <td>
                          {u.company ? (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.82rem", fontWeight: 500 }}>
                              <span className="company-dot" style={{ background: u.company.logoColor }} />
                              {u.company.name}
                            </span>
                          ) : (
                            <span className="cell-sub">Global Platform</span>
                          )}
                        </td>
                      )}
                      <td>
                        {u.createdBy ? (
                          <div>
                            <div style={{ fontSize: "0.8rem", fontWeight: 600 }}>{u.createdBy.name}</div>
                            <div className="cell-sub">{u.createdBy.loginId}</div>
                          </div>
                        ) : (
                          <span className="cell-sub">Predefined</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                          <span className={`badge ${u.isActive ? "badge-active" : "badge-inactive"}`}>
                            {u.isActive ? "Active" : "Disabled"}
                          </span>
                          {u.mustChangePassword && (
                            <span className="badge badge-priority-HIGH">
                              <IconLock size={10} /> Pending 1st Login
                            </span>
                          )}
                          {u.lastLoginAt && (
                            <span className="cell-sub" style={{ fontSize: "0.69rem" }}>
                              Last: {formatDateTime(u.lastLoginAt)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {canManage ? (
                          <div style={{ display: "inline-flex", gap: 5, flexWrap: "wrap", justifyContent: "flex-end" }}>
                            <button
                              className="btn btn-soft btn-sm"
                              onClick={() => handleResetCredentials(u)}
                              title="Generate new temporary password and credential slip"
                            >
                              Re-issue
                            </button>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleToggleActive(u)}
                            >
                              {u.isActive ? "Disable" : "Enable"}
                            </button>
                            <button
                              className="btn btn-ghost-danger btn-sm"
                              onClick={() => handleDelete(u)}
                            >
                              Remove
                            </button>
                          </div>
                        ) : (
                          <span className="cell-sub">{u.id === user.id ? "Predefined" : "Read-only"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Enroll Modal */}
      {showAdd && (
        <div className="backdrop" onClick={() => setShowAdd(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>{isSuper ? "Enroll Admin or Client" : "Enroll New Client"}</h2>
                <div className="cell-sub">
                  A unique Login ID and temporary password will be issued immediately.
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowAdd(false)}>✕</button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                {isSuper && (
                  <div className="field-row">
                    <div className="field">
                      <label>Enroll Role *</label>
                      <select
                        className="select"
                        value={form.role}
                        onChange={(e) => setForm({ ...form, role: e.target.value })}
                      >
                        <option value="ADMIN">Company Admin (ADM-XXXX)</option>
                        <option value="CLIENT">Client (CLT-XXX-XXXX)</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Company Workspace *</label>
                      <select
                        className="select"
                        required
                        value={form.companyId || companyFilter || companies[0]?.id || ""}
                        onChange={(e) => setForm({ ...form, companyId: e.target.value })}
                      >
                        {companies.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
                <div className="field-row">
                  <div className="field">
                    <label>Full Name *</label>
                    <input
                      className="input"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Priya Krishnan"
                    />
                  </div>
                  <div className="field">
                    <label>Designation / Title</label>
                    <input
                      className="input"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="Operations Head"
                    />
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>Login Email *</label>
                    <input
                      className="input"
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="person@company.in"
                    />
                  </div>
                  <div className="field">
                    <label>Phone</label>
                    <input
                      className="input"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+91 98..."
                    />
                  </div>
                </div>
                <div className="field">
                  <label>Custom Temporary Password (leave blank to auto-generate)</label>
                  <input
                    className="input"
                    type="text"
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Auto-generates a secure password like Adm@Krt42Q9"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAdd(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Enroll & Issue Credentials
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Credential Slip Modal */}
      <CredentialSlipModal
        credentials={issuedCredentials}
        onClose={() => setIssuedCredentials(null)}
        notify={notify}
      />
    </div>
  );
}
