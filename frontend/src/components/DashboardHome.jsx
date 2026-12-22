import { formatCurrency, formatDate, labelize } from "../api";
import { DonutChart, HorizontalBarList, ProgressRing } from "./Charts";
import {
  IconActivity,
  IconAlert,
  IconBuilding,
  IconCheck,
  IconClipboard,
  IconPlus,
  IconTarget,
  IconUsers,
} from "./Icons";

const REQ_COLORS = {
  SUBMITTED: "#94a3b8",
  IN_REVIEW: "#f59e0b",
  IN_PROGRESS: "#0284c7",
  AWAITING_CLIENT: "#7c3aed",
  COMPLETED: "#059669",
  REJECTED: "#ef4444",
};

const LEAD_COLORS = {
  NEW: "#0284c7",
  CONTACTED: "#f59e0b",
  QUALIFIED: "#7c3aed",
  WON: "#059669",
  LOST: "#ef4444",
};

export default function DashboardHome({
  user,
  summary,
  loading,
  onNavigate,
  onQuickAction,
  onSelectCompanyLens,
}) {
  if (loading || !summary) {
    return <div className="empty">Loading workspace insights...</div>;
  }

  // ======================================
  // CLIENT DASHBOARD
  // ======================================
  if (user.role === "CLIENT") {
    const k = summary.kpis;
    const recent = summary.recentRequirements || [];
    const primaryAdmin = recent[0]?.assignedAdmin;
    const company = user.company || recent[0]?.company;

    const reqChartItems = Object.entries(summary.requirementBreakdown || {})
      .filter(([, count]) => count > 0)
      .map(([status, value]) => ({
        label: labelize(status),
        value,
        color: REQ_COLORS[status] || "#64748b",
      }));

    return (
      <div>
        <div className="client-banner">
          <div>
            <h2>Welcome back, {user.name.split(" ")[0]}</h2>
            <p>
              Track all your customer requirements submitted to{" "}
              <strong>{company?.name || "your workspace"}</strong>, review milestones,
              and approve ready deliverables directly from this portal.
            </p>
            <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
              <button
                className="btn"
                style={{ background: "#fff", color: "#065f46" }}
                onClick={() => onQuickAction("new-requirement")}
              >
                <IconPlus size={15} /> Submit Requirement
              </button>
              <button
                className="btn"
                style={{ background: "rgba(255,255,255,0.16)", color: "#fff", borderColor: "rgba(255,255,255,0.28)" }}
                onClick={() => onNavigate("requirements")}
              >
                View All Requirements
              </button>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
            <ProgressRing value={k.avgProgress} size={82} stroke={8} />
            {primaryAdmin && (
              <div className="support-chip">
                <div style={{ fontSize: "0.68rem", textTransform: "uppercase", opacity: 0.78, fontWeight: 700 }}>
                  Dedicated Account Admin
                </div>
                <div style={{ fontWeight: 700, fontSize: "0.92rem", marginTop: 2 }}>
                  {primaryAdmin.name}
                </div>
                <div style={{ opacity: 0.86 }}>{primaryAdmin.email}</div>
                {primaryAdmin.phone && <div style={{ opacity: 0.8 }}>{primaryAdmin.phone}</div>}
              </div>
            )}
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Total Requirements</span>
              <span className="kpi-icon"><IconClipboard size={17} /></span>
            </div>
            <div className="kpi-value">{k.totalRequirements}</div>
            <div className="kpi-sub">{k.activeRequirements} currently active</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Awaiting Your Sign-Off</span>
              <span className="kpi-icon warning"><IconAlert size={17} /></span>
            </div>
            <div className="kpi-value">{k.awaitingApproval}</div>
            <div className="kpi-sub">Ready for review & approval</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Completed</span>
              <span className="kpi-icon success"><IconCheck size={17} /></span>
            </div>
            <div className="kpi-value">{k.completedRequirements}</div>
            <div className="kpi-sub">Avg progress {k.avgProgress}%</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Total Scoped Budget</span>
              <span className="kpi-icon"><IconTarget size={17} /></span>
            </div>
            <div className="kpi-value">{formatCurrency(k.totalBudget)}</div>
            <div className="kpi-sub">{k.overdueRequirements} overdue target dates</div>
          </div>
        </div>

        <div className="dashboard-grid">
          <section className="card">
            <div className="card-header">
              <div>
                <h3>Recent Requirements</h3>
                <p>Click to view milestones, updates & approvals</p>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => onNavigate("requirements")}>
                Open All
              </button>
            </div>
            <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {recent.length === 0 ? (
                <div className="empty">No requirements submitted yet.</div>
              ) : (
                recent.map((r) => (
                  <div
                    key={r.id}
                    className="radar-item"
                    style={{ justifyContent: "space-between", alignItems: "center" }}
                    onClick={() => onNavigate("requirements")}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
                        <span className="tag-chip">{r.code}</span>
                        <span className={`badge badge-req-${r.status}`}>{labelize(r.status)}</span>
                      </div>
                      <div className="cell-title">{r.title}</div>
                      <div className="cell-sub">
                        Target: {formatDate(r.targetDate)} · {r.progress}% complete
                      </div>
                    </div>
                    <span className={`badge badge-priority-${r.priority}`}>{r.priority}</span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h3>Status Breakdown</h3>
                <p>Live distribution of your requests</p>
              </div>
            </div>
            <div className="card-body">
              <DonutChart
                items={reqChartItems}
                centerValue={k.totalRequirements}
                centerLabel="REQUESTS"
              />
              {summary.alerts?.length > 0 && (
                <div style={{ marginTop: 18, borderTop: "1px solid var(--border)", paddingTop: 14 }}>
                  <div className="meta-label" style={{ marginBottom: 8 }}>Action Needed</div>
                  <div className="radar-list">
                    {summary.alerts.map((a) => (
                      <div key={a.id} className="radar-item" onClick={() => onNavigate("requirements")}>
                        <span className={`radar-dot ${a.type}`} />
                        <div>
                          <div className="cell-title" style={{ fontSize: "0.82rem" }}>{a.title}</div>
                          <div className="cell-sub">
                            {a.code} · {a.type === "APPROVAL" ? "Awaiting your sign-off" : `Due ${formatDate(a.targetDate)}`}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ======================================
  // SUPER ADMIN & ADMIN DASHBOARD
  // ======================================
  const k = summary.kpis;
  const isSuper = user.role === "SUPER_ADMIN";

  const leadChart = Object.entries(summary.leadBreakdown || {}).map(([status, value]) => ({
    label: status,
    value,
    color: LEAD_COLORS[status] || "#64748b",
  }));

  const reqChart = Object.entries(summary.requirementBreakdown || {})
    .filter(([, count]) => count > 0)
    .map(([status, value]) => ({
      label: labelize(status),
      value,
      color: REQ_COLORS[status] || "#64748b",
    }));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{isSuper ? "Platform Executive Overview" : `${user.company?.name || "Company"} Dashboard`}</h1>
          <p>
            {isSuper
              ? "Live visibility across every company workspace, admin team, client account, lead pipeline, and requirement SLA."
              : "Real-time snapshot of your company clients, leads pipeline, smart lead scores, and customer requirements."}
          </p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={() => onQuickAction("new-lead")}>
            <IconPlus size={15} /> Add Lead
          </button>
          <button className="btn btn-primary" onClick={() => onQuickAction("new-requirement")}>
            <IconPlus size={15} /> New Requirement
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="kpi-grid">
        {isSuper && (
          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Companies</span>
              <span className="kpi-icon"><IconBuilding size={17} /></span>
            </div>
            <div className="kpi-value">{k.totalCompanies}</div>
            <div className="kpi-sub">{k.activeCompanies} active workspaces</div>
          </div>
        )}
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">{isSuper ? "Admins / Clients" : "Active Clients"}</span>
            <span className="kpi-icon"><IconUsers size={17} /></span>
          </div>
          <div className="kpi-value">
            {isSuper ? `${k.totalAdmins} / ${k.totalClients}` : k.totalClients}
          </div>
          <div className="kpi-sub">
            {isSuper ? "Cross-company accounts" : "Under your company profile"}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Pipeline Value</span>
            <span className="kpi-icon success"><IconTarget size={17} /></span>
          </div>
          <div className="kpi-value">{formatCurrency(k.totalPipelineValue)}</div>
          <div className="kpi-sub">{k.hotLeads} hot leads (score 70+)</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Open Requirements</span>
            <span className={`kpi-icon ${k.overdueRequirements > 0 ? "danger" : ""}`}>
              <IconClipboard size={17} />
            </span>
          </div>
          <div className="kpi-value">{k.openRequirements}</div>
          <div className="kpi-sub">
            {k.overdueRequirements} overdue · {k.urgentRequirements} urgent
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h3>Lead Pipeline Funnel</h3>
              <p>Distribution across sales stages</p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate("leads")}>
              Open Kanban
            </button>
          </div>
          <div className="card-body">
            <HorizontalBarList items={leadChart} />
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3>Customer Requirements</h3>
              <p>Current delivery status mix</p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate("requirements")}>
              Manage
            </button>
          </div>
          <div className="card-body">
            <DonutChart
              items={reqChart}
              centerValue={k.totalRequirements}
              centerLabel="REQS"
            />
          </div>
        </section>
      </div>

      {/* Company Leaderboard (Super Admin) */}
      {isSuper && summary.companyLeaderboard?.length > 0 && (
        <section className="card" style={{ marginBottom: 18 }}>
          <div className="card-header">
            <div>
              <h3>Company Workspace Leaderboard</h3>
              <p>Compare tenant adoption, clients, pipeline value, and SLA health</p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate("companies")}>
              Manage Companies
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Plan</th>
                  <th>Admins</th>
                  <th>Clients</th>
                  <th>Open Reqs</th>
                  <th>Pipeline Value</th>
                  <th style={{ textAlign: "right" }}>Focus</th>
                </tr>
              </thead>
              <tbody>
                {summary.companyLeaderboard.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div className="avatar sm" style={{ background: c.logoColor, color: "#fff", border: "none" }}>
                          {c.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="cell-title">{c.name}</div>
                          <div className="cell-sub">{c.industry || c.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td><span className={`badge badge-plan-${c.plan}`}>{c.plan}</span></td>
                    <td>{c.adminsCount}</td>
                    <td>{c.clientsCount}</td>
                    <td>
                      {c.openRequirements}{" "}
                      {c.overdueRequirements > 0 && (
                        <span className="badge badge-inactive" style={{ marginLeft: 4 }}>
                          {c.overdueRequirements} overdue
                        </span>
                      )}
                    </td>
                    <td><strong>{formatCurrency(c.pipelineValue)}</strong></td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        className="btn btn-soft btn-sm"
                        onClick={() => onSelectCompanyLens(c.id)}
                      >
                        Filter Lens
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Radar + Hot Leads + Audit */}
      <div className="dashboard-grid-equal">
        <section className="card">
          <div className="card-header">
            <div>
              <h3>SLA & Follow-Up Radar</h3>
              <p>Urgent, overdue, and stale items needing attention</p>
            </div>
            <span className={`badge ${summary.alerts?.length > 0 ? "badge-priority-HIGH" : "badge-active"}`}>
              {summary.alerts?.length || 0} alerts
            </span>
          </div>
          <div className="card-body">
            {(!summary.alerts || summary.alerts.length === 0) ? (
              <div className="empty" style={{ padding: "22px 10px" }}>
                All clear! No overdue requirements or urgent alerts.
              </div>
            ) : (
              <div className="radar-list">
                {summary.alerts.map((a) => (
                  <div
                    key={`${a.kind}-${a.id}`}
                    className="radar-item"
                    onClick={() => onNavigate(a.kind === "LEAD" ? "leads" : "requirements")}
                  >
                    <span className={`radar-dot ${a.severity}`} />
                    <div style={{ flex: 1 }}>
                      <div className="cell-title" style={{ fontSize: "0.83rem" }}>{a.title}</div>
                      <div className="cell-sub">{a.subtitle}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3>Recent Security & Audit Activity</h3>
              <p>Latest workspace events</p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate("audit")}>
              <IconActivity size={13} /> View Log
            </button>
          </div>
          <div className="card-body">
            {(!summary.recentAudits || summary.recentAudits.length === 0) ? (
              <div className="empty" style={{ padding: "22px 10px" }}>No recent audit entries.</div>
            ) : (
              <div className="radar-list">
                {summary.recentAudits.slice(0, 5).map((log) => (
                  <div key={log.id} className="radar-item" onClick={() => onNavigate("audit")}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                        <span className="tag-chip">{log.action}</span>
                        <span className="cell-sub">{formatDate(log.createdAt)}</span>
                      </div>
                      <div style={{ fontSize: "0.82rem", marginTop: 4 }}>{log.summary}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

