import { useCallback, useEffect, useMemo, useState } from "react";
import {
  apiRequest,
  getInitials,
  getStoredToken,
  labelize,
  onUnauthorized,
  setStoredToken,
} from "./api";
import AuditModule from "./components/AuditModule";
import CommandPalette from "./components/CommandPalette";
import CompaniesModule from "./components/CompaniesModule";
import DashboardHome from "./components/DashboardHome";
import ForcePasswordChangeView from "./components/ForcePasswordChangeView";
import {
  IconActivity,
  IconBuilding,
  IconClipboard,
  IconDashboard,
  IconLogout,
  IconMenu,
  IconPlus,
  IconSearch,
  IconSettings,
  IconTarget,
  IconUsers,
} from "./components/Icons";
import LeadsModule from "./components/LeadsModule";
import LoginView from "./components/LoginView";
import ProfileModal from "./components/ProfileModal";
import RequirementsModule from "./components/RequirementsModule";
import UsersModule from "./components/UsersModule";

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [activeView, setActiveView] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [companies, setCompanies] = useState([]);
  const [companyFilter, setCompanyFilter] = useState("");
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [cmdOpen, setCmdOpen] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [openLeadModal, setOpenLeadModal] = useState(false);
  const [openReqModal, setOpenReqModal] = useState(false);
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = "info") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const handleLogout = useCallback(() => {
    setStoredToken("");
    setUser(null);
    setSummary(null);
    setCompanies([]);
    setCompanyFilter("");
    setActiveView("dashboard");
  }, []);

  useEffect(() => {
    onUnauthorized(() => {
      handleLogout();
      notify("Your session expired. Please sign in again.", "error");
    });
  }, [handleLogout, notify]);

  // Restore session on mount
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    apiRequest("/auth/me")
      .then((res) => {
        setUser(res.user);
      })
      .catch(() => {
        setStoredToken("");
      })
      .finally(() => setBooting(false));
  }, []);

  const loadCompanies = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiRequest("/companies");
      setCompanies(data || []);
    } catch {
      // silent for non-critical sidebar reload
    }
  }, [user]);

  const loadSummary = useCallback(async () => {
    if (!user) return;
    setSummaryLoading(true);
    try {
      const qs =
        user.role === "SUPER_ADMIN" && companyFilter
          ? `?companyId=${encodeURIComponent(companyFilter)}`
          : "";
      const data = await apiRequest(`/dashboard/summary${qs}`);
      setSummary(data);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSummaryLoading(false);
    }
  }, [user, companyFilter, notify]);

  useEffect(() => {
    if (user) {
      loadCompanies();
      loadSummary();
    }
  }, [user, companyFilter, loadCompanies, loadSummary]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    if (!user) return;
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [user]);

  function handleAuthenticated(token, loggedInUser) {
    setStoredToken(token);
    setUser(loggedInUser);
    setActiveView("dashboard");
    setCompanyFilter("");
    notify(`Signed in as ${loggedInUser.name} (${labelize(loggedInUser.role)})`, "success");
  }

  function handleQuickAction(action) {
    if (action === "new-lead") {
      setActiveView("leads");
      setOpenLeadModal(true);
    } else if (action === "new-requirement") {
      setActiveView("requirements");
      setOpenReqModal(true);
    }
  }

  function handleSelectCompanyLens(id) {
    setCompanyFilter(id);
    setActiveView("dashboard");
    const target = companies.find((c) => c.id === id);
    if (target) notify(`Filtered workspace lens to ${target.name}`, "info");
  }

  const navItems = useMemo(() => {
    if (!user) return [];
    const k = summary?.kpis || {};
    if (user.role === "SUPER_ADMIN") {
      return [
        { id: "dashboard", label: "Overview", icon: IconDashboard, section: "Platform" },
        { id: "companies", label: "Companies", icon: IconBuilding, badge: k.totalCompanies, section: "Platform" },
        { id: "users", label: "Admins & Clients", icon: IconUsers, badge: (k.totalAdmins || 0) + (k.totalClients || 0), section: "Platform" },
        { id: "leads", label: "Leads Pipeline", icon: IconTarget, badge: k.totalLeads, section: "Operations" },
        {
          id: "requirements",
          label: "Requirements",
          icon: IconClipboard,
          badge: k.overdueRequirements > 0 ? `${k.overdueRequirements}!` : k.openRequirements,
          danger: k.overdueRequirements > 0,
          section: "Operations",
        },
        { id: "audit", label: "Audit Trail", icon: IconActivity, section: "Governance" },
      ];
    }
    if (user.role === "ADMIN") {
      return [
        { id: "dashboard", label: "Overview", icon: IconDashboard, section: "Workspace" },
        { id: "companies", label: "Company Profile", icon: IconBuilding, section: "Workspace" },
        { id: "users", label: "Company Clients", icon: IconUsers, badge: k.totalClients, section: "Workspace" },
        { id: "leads", label: "Leads Pipeline", icon: IconTarget, badge: k.totalLeads, section: "Operations" },
        {
          id: "requirements",
          label: "Requirements",
          icon: IconClipboard,
          badge: k.overdueRequirements > 0 ? `${k.overdueRequirements}!` : k.openRequirements,
          danger: k.overdueRequirements > 0,
          section: "Operations",
        },
        { id: "audit", label: "Audit Log", icon: IconActivity, section: "Governance" },
      ];
    }
    return [
      { id: "dashboard", label: "Portal Home", icon: IconDashboard, section: "Client Portal" },
      {
        id: "requirements",
        label: "Requirements",
        icon: IconClipboard,
        badge: k.activeRequirements,
        section: "Client Portal",
      },
    ];
  }, [user, summary]);

  const commands = useMemo(() => {
    if (!user) return [];
    const list = navItems.map((item) => {
      const Icon = item.icon;
      return {
        id: `nav-${item.id}`,
        label: `Go to ${item.label}`,
        group: "Navigate",
        icon: <Icon size={16} />,
        action: () => setActiveView(item.id),
      };
    });
    if (user.role !== "CLIENT") {
      list.push({
        id: "act-lead",
        label: "Create New Lead",
        group: "Quick Action",
        keywords: "add lead deal prospect",
        icon: <IconPlus size={16} />,
        action: () => handleQuickAction("new-lead"),
      });
    }
    list.push({
      id: "act-req",
      label: "Submit Customer Requirement",
      group: "Quick Action",
      keywords: "new request ticket",
      icon: <IconPlus size={16} />,
      action: () => handleQuickAction("new-requirement"),
    });
    list.push({
      id: "act-profile",
      label: "Account Settings & Password",
      group: "Account",
      icon: <IconSettings size={16} />,
      action: () => setShowProfile(true),
    });
    list.push({
      id: "act-logout",
      label: "Sign Out",
      group: "Account",
      icon: <IconLogout size={16} />,
      action: handleLogout,
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, navItems, handleLogout]);

  if (booting) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "var(--text-muted)" }}>
        Loading Zolvit CRM...
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginView onAuthenticated={handleAuthenticated} />
        <div className="toast-stack">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.type}`}>{t.message}</div>
          ))}
        </div>
      </>
    );
  }

  if (user.mustChangePassword) {
    return (
      <>
        <ForcePasswordChangeView
          user={user}
          onCompleted={(updatedUser) => {
            setUser(updatedUser);
            notify("Password updated! Welcome to your workspace.", "success");
          }}
          onLogout={handleLogout}
        />
        <div className="toast-stack">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.type}`}>{t.message}</div>
          ))}
        </div>
      </>
    );
  }

  const sections = [...new Set(navItems.map((i) => i.section))];
  const activeNavLabel = navItems.find((i) => i.id === activeView)?.label || "Workspace";

  return (
    <div className="shell" data-role={user.role}>
      {/* Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-top">
          <div className="brand-mark dark">Z</div>
          <div>
            <div className="sidebar-brand-title">Zolvit CRM</div>
            <div className="sidebar-brand-role">{labelize(user.role)}</div>
          </div>
        </div>

        <div className="sidebar-company-pill">
          <span
            className="company-dot"
            style={{ background: user.company?.logoColor || "var(--primary)" }}
          />
          <div style={{ minWidth: 0 }}>
            <div className="sidebar-company-name">
              {user.role === "SUPER_ADMIN"
                ? companyFilter
                  ? companies.find((c) => c.id === companyFilter)?.name || "Filtered Workspace"
                  : "All Companies"
                : user.company?.name || "Workspace"}
            </div>
            <div className="sidebar-company-sub">
              {user.role === "SUPER_ADMIN"
                ? `${companies.length} tenants active`
                : user.company?.plan
                  ? `${user.company.plan} plan`
                  : "Client Portal"}
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {sections.map((section) => (
            <div key={section}>
              <div className="nav-section-label">{section}</div>
              {navItems
                .filter((i) => i.section === section)
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`nav-item ${activeView === item.id ? "active" : ""}`}
                      onClick={() => {
                        setActiveView(item.id);
                        setSidebarOpen(false);
                      }}
                    >
                      <span className="nav-item-left">
                        <Icon size={17} />
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge !== null && (
                        <span className={`nav-badge ${item.danger ? "danger" : ""}`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="avatar sm">{getInitials(user.name)}</div>
            <div className="user-meta">
              <div className="user-name">{user.name}</div>
              <div className="user-email">
                {user.loginId ? `${user.loginId} · ` : ""}{user.email}
              </div>
            </div>
            <button
              className="btn btn-ghost btn-sm"
              title="Account Settings"
              onClick={() => setShowProfile(true)}
            >
              <IconSettings size={15} />
            </button>
            <button
              className="btn btn-ghost btn-sm"
              title="Sign Out"
              onClick={handleLogout}
            >
              <IconLogout size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              <IconMenu size={18} />
            </button>
            <div className="topbar-title">{activeNavLabel}</div>
          </div>

          <div className="topbar-right">
            {user.role === "SUPER_ADMIN" && companies.length > 0 && (
              <select
                className="select"
                style={{ padding: "6px 10px", fontSize: "0.79rem" }}
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                title="Switch Super Admin company filter lens"
              >
                <option value="">Lens: All Companies</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    Lens: {c.name}
                  </option>
                ))}
              </select>
            )}
            <button className="cmd-trigger" onClick={() => setCmdOpen(true)}>
              <IconSearch size={14} />
              <span>Quick jump</span>
              <span className="kbd">Ctrl+K</span>
            </button>
          </div>
        </header>

        <main className="page-content">
          {activeView === "dashboard" && (
            <DashboardHome
              user={user}
              summary={summary}
              loading={summaryLoading}
              onNavigate={setActiveView}
              onQuickAction={handleQuickAction}
              onSelectCompanyLens={handleSelectCompanyLens}
            />
          )}
          {activeView === "leads" && user.role !== "CLIENT" && (
            <LeadsModule
              user={user}
              companies={companies}
              companyFilter={companyFilter}
              notify={notify}
              initialOpenModal={openLeadModal}
              onClearOpenModal={() => setOpenLeadModal(false)}
              onDataChanged={loadSummary}
            />
          )}
          {activeView === "requirements" && (
            <RequirementsModule
              user={user}
              companies={companies}
              companyFilter={companyFilter}
              notify={notify}
              initialOpenModal={openReqModal}
              onClearOpenModal={() => setOpenReqModal(false)}
              onDataChanged={loadSummary}
            />
          )}
          {activeView === "companies" && user.role !== "CLIENT" && (
            <CompaniesModule
              user={user}
              companies={companies}
              reloadCompanies={loadCompanies}
              notify={notify}
              onSelectCompanyLens={handleSelectCompanyLens}
              onDataChanged={loadSummary}
            />
          )}
          {activeView === "users" && user.role !== "CLIENT" && (
            <UsersModule
              user={user}
              companies={companies}
              companyFilter={companyFilter}
              notify={notify}
              onNavigateCompanies={() => setActiveView("companies")}
              onDataChanged={() => {
                loadSummary();
                loadCompanies();
              }}
            />
          )}
          {activeView === "audit" && user.role !== "CLIENT" && (
            <AuditModule
              user={user}
              companyFilter={companyFilter}
              notify={notify}
            />
          )}
        </main>
      </div>

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.3)", zIndex: 25 }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} commands={commands} />

      {showProfile && (
        <ProfileModal
          user={user}
          onClose={() => setShowProfile(false)}
          onUpdated={(updated) => setUser(updated)}
          notify={notify}
        />
      )}

      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>{t.message}</div>
        ))}
      </div>
    </div>
  );
}
