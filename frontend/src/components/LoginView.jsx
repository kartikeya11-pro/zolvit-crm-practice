import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import {
  IconBuilding,
  IconCheck,
  IconLock,
  IconShield,
  IconSpark,
  IconUsers,
} from "./Icons";

const ROLE_META = {
  SUPER_ADMIN: {
    label: "Super Admin",
    shortLabel: "Super Admin",
    icon: IconShield,
    eyebrow: "Predefined Platform Authority",
    headline: "Command every company and enroll every Company Admin.",
    description:
      "Sign in with the predefined Super Admin credentials to provision company workspaces, enroll Admins, issue their Login IDs (ADM-xxxx), and monitor the entire platform.",
    features: [
      "Predefined master credentials initialized on startup",
      "Enroll Company Admins & auto-issue unique Admin IDs",
      "Reset credentials & govern all companies, clients & audit logs",
    ],
    placeholder: "e.g. ZSA-0001 or superadmin@zolvit.io",
  },
  ADMIN: {
    label: "Company Admin",
    shortLabel: "Admin",
    icon: IconBuilding,
    eyebrow: "Issued Company Admin Access",
    headline: "Run your company profile, enroll clients, and deliver SLAs.",
    description:
      "Sign in with the Admin ID (ADM-xxxx) or email and temporary password issued by your Super Admin. You will set your own private password on first login.",
    features: [
      "Admin ID & password issued exclusively by Super Admin",
      "Enroll your company's Clients & auto-issue Client IDs",
      "Manage leads pipeline, internal notes & customer requirements",
    ],
    placeholder: "e.g. ADM-1001 or admin@company.in",
  },
  CLIENT: {
    label: "Client Portal",
    shortLabel: "Client",
    icon: IconUsers,
    eyebrow: "Issued Client Access",
    headline: "Track every requirement, milestone, and delivery in real time.",
    description:
      "Sign in with the Client ID (CLT-xxx-xxxx) or email issued by your Company Admin after enrollment. Public self-signup is disabled for security.",
    features: [
      "Client ID & password issued directly by your Company Admin",
      "Submit requirements & monitor milestone progress live",
      "Collaborate directly and approve finished deliverables",
    ],
    placeholder: "e.g. CLT-BRI-2001 or you@company.in",
  },
};

export default function LoginView({ onAuthenticated }) {
  const [roleTab, setRoleTab] = useState("SUPER_ADMIN");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [portalInfo, setPortalInfo] = useState(null);

  useEffect(() => {
    apiRequest("/auth/portal-info")
      .then((data) => setPortalInfo(data))
      .catch(() => {});
  }, []);

  const meta = ROLE_META[roleTab];

  function switchRoleTab(nextRole) {
    setRoleTab(nextRole);
    setError("");
    setIdentifier("");
    setPassword("");
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          expectedRole: roleTab,
        }),
      });
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page" data-role={roleTab}>
      {/* Left Hero */}
      <div className={`auth-hero role-${roleTab}`}>
        <div className="auth-brand">
          <div className="brand-mark">Z</div>
          <div>
            <div>Zolvit CRM</div>
            <div style={{ fontSize: "0.7rem", fontWeight: 500, opacity: 0.72 }}>
              Controlled 3-Way Enrollment Portal
            </div>
          </div>
        </div>

        <div className="auth-hero-body">
          <div className="auth-eyebrow">
            <IconSpark size={13} />
            <span>{meta.eyebrow}</span>
          </div>
          <h1>{meta.headline}</h1>
          <p>{meta.description}</p>
          <div className="auth-feature-list">
            {meta.features.map((feat) => (
              <div key={feat} className="auth-feature">
                <div className="auth-feature-icon">
                  <IconCheck size={14} />
                </div>
                <span>{feat}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="auth-hero-footer">
          <span>Invite-Only Hierarchy: Super Admin → Admin → Client</span>
          <span>scrypt + HMAC-SHA256</span>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="auth-panel">
        <div className="auth-card">
          <h2>Sign in to Zolvit CRM</h2>
          <p className="auth-card-sub">
            Select your role and enter your issued <strong>Login ID</strong> or <strong>Email</strong>.
          </p>

          {/* 3-Way Role Selector */}
          <div className="role-switcher" role="tablist" aria-label="Authentication role">
            {Object.entries(ROLE_META).map(([roleKey, info]) => {
              const Icon = info.icon;
              return (
                <button
                  key={roleKey}
                  type="button"
                  role="tab"
                  aria-selected={roleTab === roleKey}
                  className={`role-tab ${roleTab === roleKey ? "active" : ""}`}
                  onClick={() => switchRoleTab(roleKey)}
                >
                  <Icon size={18} />
                  <span>{info.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {error && (
            <div className="alert" style={{ marginBottom: 14 }}>
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError("")}
                style={{ background: "none", border: "none", cursor: "pointer", fontWeight: 700 }}
              >
                ✕
              </button>
            </div>
          )}

          <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
            <div className="field">
              <label>{meta.shortLabel} Login ID or Email</label>
              <input
                className="input"
                type="text"
                autoComplete="username"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={meta.placeholder}
              />
            </div>
            <div className="field">
              <label>Password</label>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your issued password"
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
              style={{ marginTop: 4 }}
            >
              {loading ? "Signing in..." : `Sign in as ${meta.label}`}
            </button>
          </form>

          {/* Role-specific Enrollment Guidance */}
          <div className="demo-box">
            {roleTab === "SUPER_ADMIN" ? (
              <div
                style={{
                  background: "var(--primary-soft)",
                  border: "1px solid var(--primary-border)",
                  borderRadius: 10,
                  padding: "11px 13px",
                  fontSize: "0.79rem",
                  color: "var(--text-secondary)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, color: "var(--primary)", marginBottom: 4 }}>
                  <IconLock size={13} />
                  <span>Predefined Super Admin Account</span>
                </div>
                <div>
                  Login ID:{" "}
                  <strong>{portalInfo?.predefinedSuperAdminId || "ZSA-0001"}</strong>
                </div>
                <div>
                  Email:{" "}
                  <strong>{portalInfo?.predefinedSuperAdminEmail || "superadmin@zolvit.io"}</strong>
                </div>
                <div className="cell-sub" style={{ marginTop: 4 }}>
                  Configured via <code>SUPER_ADMIN_*</code> in <code>.env</code> (default password in README).
                </div>
              </div>
            ) : (
              <div
                style={{
                  background: "var(--surface-subtle)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: "11px 13px",
                  fontSize: "0.79rem",
                  color: "var(--text-secondary)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, marginBottom: 4 }}>
                  <IconLock size={13} />
                  <span>Enrollment-Only Access</span>
                </div>
                {roleTab === "ADMIN" ? (
                  <div>
                    Admin Login IDs (<code>ADM-XXXX</code>) and temporary passwords are created and issued exclusively by the <strong>Super Admin</strong> after enrolling you in a company workspace.
                  </div>
                ) : (
                  <div>
                    Client Login IDs (<code>CLT-XXX-XXXX</code>) and temporary passwords are created and issued exclusively by your <strong>Company Admin</strong> after enrollment. No public self-signup is enabled.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
