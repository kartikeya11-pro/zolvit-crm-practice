import { useEffect, useState } from "react";
import { apiRequest, getInitials } from "../api";
import { IconBuilding, IconCheck, IconPlus } from "./Icons";

const PLANS = ["STARTER", "GROWTH", "ENTERPRISE"];
const COLORS = ["#2563eb", "#4f46e5", "#0f766e", "#059669", "#d97706", "#dc2626", "#7c3aed"];

export default function CompaniesModule({
  user,
  companies,
  reloadCompanies,
  notify,
  onSelectCompanyLens,
  onDataChanged,
}) {
  const isSuper = user.role === "SUPER_ADMIN";
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: "",
    slug: "",
    industry: "",
    website: "",
    email: "",
    phone: "",
    address: "",
    logoColor: "#2563eb",
    plan: "GROWTH",
    isActive: true,
  });

  // For Admin: inline profile form
  const myCompany = !isSuper ? companies[0] : null;
  const [adminForm, setAdminForm] = useState(null);

  useEffect(() => {
    if (!isSuper && myCompany) {
      setAdminForm({
        name: myCompany.name || "",
        industry: myCompany.industry || "",
        website: myCompany.website || "",
        email: myCompany.email || "",
        phone: myCompany.phone || "",
        address: myCompany.address || "",
        logoColor: myCompany.logoColor || "#0284c7",
      });
    }
  }, [isSuper, myCompany]);

  function openCreate() {
    setEditing(null);
    setForm({
      name: "",
      slug: "",
      industry: "",
      website: "",
      email: "",
      phone: "",
      address: "",
      logoColor: "#2563eb",
      plan: "GROWTH",
      isActive: true,
    });
    setShowModal(true);
  }

  function openEdit(company) {
    setEditing(company);
    setForm({
      name: company.name || "",
      slug: company.slug || "",
      industry: company.industry || "",
      website: company.website || "",
      email: company.email || "",
      phone: company.phone || "",
      address: company.address || "",
      logoColor: company.logoColor || "#2563eb",
      plan: company.plan || "GROWTH",
      isActive: company.isActive,
    });
    setShowModal(true);
  }

  async function handleSaveCompany(e) {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        slug: form.slug.trim().toLowerCase() || undefined,
      };
      if (editing) {
        await apiRequest(`/companies/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        notify(`Updated "${form.name}"`, "success");
      } else {
        await apiRequest("/companies", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        notify(`Created workspace "${form.name}"`, "success");
      }
      setShowModal(false);
      await reloadCompanies();
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleToggleActive(company) {
    try {
      await apiRequest(`/companies/${company.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !company.isActive }),
      });
      notify(
        `${company.name} ${company.isActive ? "suspended" : "activated"}`,
        "success"
      );
      await reloadCompanies();
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleAdminProfileSave(e) {
    e.preventDefault();
    if (!myCompany || !adminForm) return;
    try {
      await apiRequest(`/companies/${myCompany.id}`, {
        method: "PATCH",
        body: JSON.stringify(adminForm),
      });
      notify("Company profile updated successfully", "success");
      await reloadCompanies();
      onDataChanged?.();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  // ADMIN VIEW: Rich Company Profile Editor
  if (!isSuper) {
    if (!myCompany || !adminForm) {
      return <div className="empty">Loading your company profile...</div>;
    }

    const admins = (myCompany.users || []).filter((u) => u.role === "ADMIN");
    const clients = (myCompany.users || []).filter((u) => u.role === "CLIENT");

    return (
      <div>
        <div className="page-header">
          <div>
            <h1>Company Profile</h1>
            <p>Manage your organization details, brand color, and client enrollment ID format.</p>
          </div>
          <span className={`badge badge-plan-${myCompany.plan}`}>{myCompany.plan} PLAN</span>
        </div>

        <div className="dashboard-grid">
          <section className="card">
            <div className="card-header">
              <div>
                <h3>Organization Details</h3>
                <p>Visible to your team and clients in the portal</p>
              </div>
              <div className="avatar lg" style={{ background: adminForm.logoColor, color: "#fff", border: "none" }}>
                {getInitials(adminForm.name || myCompany.name)}
              </div>
            </div>
            <form onSubmit={handleAdminProfileSave} className="card-body" style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              <div className="field-row">
                <div className="field">
                  <label>Company Name *</label>
                  <input
                    className="input"
                    required
                    value={adminForm.name}
                    onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Industry</label>
                  <input
                    className="input"
                    value={adminForm.industry}
                    onChange={(e) => setAdminForm({ ...adminForm, industry: e.target.value })}
                  />
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Official Email</label>
                  <input
                    className="input"
                    type="email"
                    value={adminForm.email}
                    onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Phone</label>
                  <input
                    className="input"
                    value={adminForm.phone}
                    onChange={(e) => setAdminForm({ ...adminForm, phone: e.target.value })}
                  />
                </div>
              </div>
              <div className="field">
                <label>Website</label>
                <input
                  className="input"
                  value={adminForm.website}
                  onChange={(e) => setAdminForm({ ...adminForm, website: e.target.value })}
                  placeholder="https://..."
                />
              </div>
              <div className="field">
                <label>Office Address</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={adminForm.address}
                  onChange={(e) => setAdminForm({ ...adminForm, address: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Workspace Brand Color</label>
                <div className="color-swatches">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-swatch ${adminForm.logoColor === c ? "selected" : ""}`}
                      style={{ background: c }}
                      onClick={() => setAdminForm({ ...adminForm, logoColor: c })}
                    />
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: 6 }}>
                <button type="submit" className="btn btn-primary">
                  <IconCheck size={15} /> Save Company Profile
                </button>
              </div>
            </form>
          </section>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <section className="card">
              <div className="card-header">
                <h3>Client Enrollment Policy</h3>
              </div>
              <div className="card-body">
                <p className="cell-sub" style={{ marginBottom: 10 }}>
                  Public self-signup is disabled. Every client you enroll from <strong>Company Clients</strong> automatically receives a unique ID and temporary password:
                </p>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    background: "var(--primary-soft)",
                    border: "1px solid var(--primary-border)",
                    borderRadius: 10,
                    padding: "12px 14px",
                  }}
                >
                  <strong
                    style={{
                      fontSize: "0.98rem",
                      color: "var(--primary)",
                      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                    }}
                  >
                    CLT-{(myCompany.slug || "CMP").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 3)}-XXXX
                  </strong>
                  <span className="badge badge-role-CLIENT">Auto-Issued</span>
                </div>
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <h3>Workspace Snapshot</h3>
              </div>
              <div className="card-body">
                <div className="company-stats-row">
                  <div>
                    <div className="company-stat-val">{admins.length}</div>
                    <div className="company-stat-lbl">Admins</div>
                  </div>
                  <div>
                    <div className="company-stat-val">{clients.length}</div>
                    <div className="company-stat-lbl">Clients</div>
                  </div>
                  <div>
                    <div className="company-stat-val">{myCompany._count?.requirements ?? 0}</div>
                    <div className="company-stat-lbl">Requirements</div>
                  </div>
                </div>
                <div className="meta-label" style={{ marginTop: 14, marginBottom: 8 }}>Company Admins</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {admins.map((a) => (
                    <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div className="avatar sm">{getInitials(a.name)}</div>
                      <div>
                        <div className="cell-title" style={{ fontSize: "0.83rem" }}>
                          {a.name}{" "}
                          {a.loginId && (
                            <span className="tag-chip" style={{ marginLeft: 4, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                              {a.loginId}
                            </span>
                          )}
                        </div>
                        <div className="cell-sub">{a.email}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // SUPER ADMIN VIEW: All Companies Directory
  const filtered = companies.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${c.name} ${c.slug} ${c.industry || ""}`.toLowerCase().includes(q);
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Companies Directory</h1>
          <p>Provision, monitor, and manage every client company workspace across the platform.</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <IconPlus size={15} /> Provision Company
        </button>
      </div>

      <div className="toolbar" style={{ borderRadius: 12, border: "1px solid var(--border)", marginBottom: 18 }}>
        <input
          className="input search-input"
          placeholder="Search companies by name, code, or industry..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="cell-sub">{filtered.length} workspaces</span>
      </div>

      {filtered.length === 0 ? (
        <div className="card empty">No companies found.</div>
      ) : (
        <div className="company-grid">
          {filtered.map((c) => {
            const adminsCount = (c.users || []).filter((u) => u.role === "ADMIN").length;
            const clientsCount = (c.users || []).filter((u) => u.role === "CLIENT").length;
            return (
              <div key={c.id} className="company-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div
                      className="avatar lg"
                      style={{ background: c.logoColor || "#2563eb", color: "#fff", border: "none" }}
                    >
                      <IconBuilding size={20} />
                    </div>
                    <div>
                      <div className="cell-title" style={{ fontSize: "1rem" }}>{c.name}</div>
                      <div className="cell-sub">{c.industry || "General"} · code: <strong>{c.slug}</strong></div>
                    </div>
                  </div>
                  <span className={`badge badge-plan-${c.plan}`}>{c.plan}</span>
                </div>

                <div className="company-stats-row">
                  <div>
                    <div className="company-stat-val">{adminsCount}</div>
                    <div className="company-stat-lbl">Admins</div>
                  </div>
                  <div>
                    <div className="company-stat-val">{clientsCount}</div>
                    <div className="company-stat-lbl">Clients</div>
                  </div>
                  <div>
                    <div className="company-stat-val">{c._count?.requirements ?? 0}</div>
                    <div className="company-stat-lbl">Reqs</div>
                  </div>
                </div>

                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "flex", flexDirection: "column", gap: 2 }}>
                  <span>{c.email || "No email set"} · {c.phone || "No phone"}</span>
                  <span>{c.address || "No address provided"}</span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                  <span className={`badge ${c.isActive ? "badge-active" : "badge-inactive"}`}>
                    {c.isActive ? "Active" : "Suspended"}
                  </span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button className="btn btn-soft btn-sm" onClick={() => onSelectCompanyLens(c.id)}>
                      Inspect
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={() => openEdit(c)}>
                      Edit
                    </button>
                    <button
                      className="btn btn-ghost-danger btn-sm"
                      onClick={() => handleToggleActive(c)}
                    >
                      {c.isActive ? "Suspend" : "Restore"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && (
        <div className="backdrop" onClick={() => setShowModal(false)}>
          <div className="modal lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editing ? `Edit ${editing.name}` : "Provision New Company"}</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>✕</button>
            </div>
            <form onSubmit={handleSaveCompany}>
              <div className="modal-body">
                <div className="field-row">
                  <div className="field">
                    <label>Company Name *</label>
                    <input
                      className="input"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Apex Cloud Corp"
                    />
                  </div>
                  <div className="field">
                    <label>Workspace Code (slug)</label>
                    <input
                      className="input"
                      value={form.slug}
                      onChange={(e) => setForm({ ...form, slug: e.target.value })}
                      placeholder="apex-cloud"
                    />
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>Industry</label>
                    <input
                      className="input"
                      value={form.industry}
                      onChange={(e) => setForm({ ...form, industry: e.target.value })}
                      placeholder="Enterprise SaaS"
                    />
                  </div>
                  <div className="field">
                    <label>Subscription Plan</label>
                    <select
                      className="select"
                      value={form.plan}
                      onChange={(e) => setForm({ ...form, plan: e.target.value })}
                    >
                      {PLANS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>Contact Email</label>
                    <input
                      className="input"
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Phone</label>
                    <input
                      className="input"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                </div>
                <div className="field">
                  <label>Address</label>
                  <input
                    className="input"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Brand Color</label>
                  <div className="color-swatches">
                    {COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`color-swatch ${form.logoColor === c ? "selected" : ""}`}
                        style={{ background: c }}
                        onClick={() => setForm({ ...form, logoColor: c })}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editing ? "Save Changes" : "Create Company"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

