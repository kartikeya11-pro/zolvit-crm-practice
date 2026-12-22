import { useState } from "react";
import { apiRequest, labelize } from "../api";
import { IconLock, IconLogout } from "./Icons";

export default function ForcePasswordChangeView({ user, onCompleted, onLogout }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Please choose a new password different from your temporary password.");
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest("/auth/complete-first-login", {
        method: "POST",
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      onCompleted(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      data-role={user.role}
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 20,
        background: "var(--bg)",
      }}
    >
      <div className="auth-card" style={{ maxWidth: 460 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <div className="kpi-icon" style={{ width: 42, height: 42, borderRadius: 12 }}>
            <IconLock size={20} />
          </div>
          <div>
            <h2 style={{ fontSize: "1.22rem" }}>Set Your Permanent Password</h2>
            <div className="cell-sub">
              First-login security check for <strong>{user.loginId}</strong>
            </div>
          </div>
        </div>

        <div
          style={{
            background: "var(--primary-soft)",
            border: "1px solid var(--primary-border)",
            borderRadius: 10,
            padding: "10px 12px",
            fontSize: "0.8rem",
            marginBottom: 16,
          }}
        >
          Welcome, <strong>{user.name}</strong> ({labelize(user.role)}
          {user.company ? ` · ${user.company.name}` : ""}). Because your account was enrolled with a temporary password, please replace it before accessing the portal.
        </div>

        {error && (
          <div className="alert" style={{ marginBottom: 14 }}>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="field">
            <label>Issued Temporary Password *</label>
            <input
              className="input"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter the password issued to you"
            />
          </div>
          <div className="field">
            <label>New Private Password *</label>
            <input
              className="input"
              type="password"
              minLength={6}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
            />
          </div>
          <div className="field">
            <label>Confirm New Password *</label>
            <input
              className="input"
              type="password"
              minLength={6}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? "Activating Account..." : "Save Password & Enter Workspace"}
          </button>
        </form>

        <div style={{ marginTop: 14, textAlign: "center" }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onLogout}
          >
            <IconLogout size={14} /> Sign out and come back later
          </button>
        </div>
      </div>
    </div>
  );
}

