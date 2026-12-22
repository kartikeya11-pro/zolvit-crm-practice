import { formatDateTime, labelize } from "../api";
import { IconCheck, IconDownload, IconLock } from "./Icons";

export default function CredentialSlipModal({ credentials, onClose, notify }) {
  if (!credentials) return null;

  const slipText = [
    "==========================================",
    "  ZOLVIT CRM — ENROLLED LOGIN CREDENTIALS",
    "==========================================",
    `Name            : ${credentials.name}`,
    `Portal Role     : ${labelize(credentials.role)}`,
    `Company         : ${credentials.companyName} (${credentials.companySlug})`,
    `Issued Login ID : ${credentials.loginId}`,
    `Login Email     : ${credentials.email}`,
    `Temp Password   : ${credentials.tempPassword}`,
    `Issued By       : ${credentials.issuedByName} [${credentials.issuedById}]`,
    `Issued At       : ${formatDateTime(credentials.issuedAt)}`,
    "------------------------------------------",
    "Instructions:",
    `1. Open Zolvit CRM and select the "${labelize(credentials.role)}" tab.`,
    `2. Sign in using Login ID (${credentials.loginId}) or Email + Temp Password.`,
    "3. You will be prompted to set a permanent private password on first login.",
    "==========================================",
  ].join("\n");

  function handleCopy() {
    navigator.clipboard?.writeText(slipText);
    notify("Credentials slip copied to clipboard!", "success");
  }

  function handleDownload() {
    const blob = new Blob([slipText], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${credentials.loginId}-credentials.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify(`Downloaded ${credentials.loginId}-credentials.txt`, "success");
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="kpi-icon success" style={{ width: 36, height: 36 }}>
              <IconCheck size={18} />
            </div>
            <div>
              <h2>
                {credentials.isReset
                  ? "Credentials Re-Issued"
                  : `${labelize(credentials.role)} Enrolled Successfully`}
              </h2>
              <div className="cell-sub">
                Share these one-time login credentials securely with {credentials.name}.
              </div>
            </div>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          <div
            style={{
              background: "var(--surface-subtle)",
              border: "1px dashed var(--border-strong)",
              borderRadius: 12,
              padding: 16,
              display: "flex",
              flexDirection: "column",
              gap: 11,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="meta-label">Issued Login ID</span>
              <strong
                style={{
                  fontSize: "1.12rem",
                  letterSpacing: "0.04em",
                  color: "var(--primary)",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                }}
              >
                {credentials.loginId}
              </strong>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="meta-label">Portal Role</span>
              <span className={`badge badge-role-${credentials.role}`}>
                {labelize(credentials.role)}
              </span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="meta-label">Company Workspace</span>
              <strong>{credentials.companyName}</strong>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="meta-label">Login Email</span>
              <span style={{ fontSize: "0.86rem", fontWeight: 600 }}>{credentials.email}</span>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#fff",
                border: "1px solid var(--primary-border)",
                borderRadius: 9,
                padding: "9px 12px",
              }}
            >
              <span className="meta-label" style={{ color: "var(--primary)" }}>Temporary Password</span>
              <strong
                style={{
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                  fontSize: "0.98rem",
                  letterSpacing: "0.03em",
                  userSelect: "all",
                }}
              >
                {credentials.tempPassword}
              </strong>
            </div>
          </div>

          <div
            className="alert info"
            style={{ margin: 0, fontSize: "0.79rem", justifyContent: "flex-start" }}
          >
            <IconLock size={14} />
            <span>
              This temporary password is shown <strong>only once</strong>. On first login,{" "}
              {credentials.name} will be required to set their own private password.
            </span>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownload}>
              <IconDownload size={14} /> Download .txt
            </button>
            <button type="button" className="btn btn-soft btn-sm" onClick={handleCopy}>
              Copy Credential Slip
            </button>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

