import { useEffect, useState } from "react";
import { apiRequest, exportToCsv, formatDateTime, labelize } from "../api";
import { IconDownload } from "./Icons";

export default function AuditModule({ user, companyFilter, notify }) {
  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (user.role === "SUPER_ADMIN" && companyFilter) {
      params.set("companyId", companyFilter);
    }
    apiRequest(`/audit-logs?${params.toString()}`)
      .then((data) => setLogs(data || []))
      .catch((err) => notify(err.message, "error"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyFilter]);

  const filtered = logs.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${l.action} ${l.summary} ${l.actorEmail} ${l.entityType}`.toLowerCase().includes(q);
  });

  function handleExport() {
    exportToCsv(
      "zolvit-audit-log.csv",
      [
        { label: "Time", value: (l) => formatDateTime(l.createdAt) },
        { label: "Action", value: "action" },
        { label: "Actor", value: "actorEmail" },
        { label: "Role", value: "actorRole" },
        { label: "Company", value: (l) => l.company?.name || "Platform" },
        { label: "Summary", value: "summary" },
      ],
      filtered
    );
    notify("Exported audit log to CSV", "success");
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Security & Audit Trail</h1>
          <p>Immutable log of sign-ins, provisioning events, pipeline updates, and requirement status changes.</p>
        </div>
        <button className="btn btn-secondary" onClick={handleExport} disabled={filtered.length === 0}>
          <IconDownload size={15} /> Export CSV
        </button>
      </div>

      <section className="card">
        <div className="toolbar">
          <input
            className="input search-input"
            placeholder="Filter by action, actor email, or event summary..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span className="cell-sub">{filtered.length} events</span>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="empty">Loading audit logs...</div>
          ) : filtered.length === 0 ? (
            <div className="empty">No audit events recorded yet.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Action</th>
                  <th>Actor</th>
                  {user.role === "SUPER_ADMIN" && <th>Company</th>}
                  <th>Summary</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((log) => (
                  <tr key={log.id}>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <span className="cell-sub">{formatDateTime(log.createdAt)}</span>
                    </td>
                    <td>
                      <span className="tag-chip">{log.action}</span>
                    </td>
                    <td>
                      <div className="cell-title" style={{ fontSize: "0.82rem" }}>{log.actorEmail}</div>
                      {log.actorRole && (
                        <span className={`badge badge-role-${log.actorRole}`} style={{ marginTop: 2 }}>
                          {labelize(log.actorRole)}
                        </span>
                      )}
                    </td>
                    {user.role === "SUPER_ADMIN" && (
                      <td>
                        {log.company ? (
                          <span style={{ fontSize: "0.82rem" }}>{log.company.name}</span>
                        ) : (
                          <span className="cell-sub">Global</span>
                        )}
                      </td>
                    )}
                    <td style={{ fontSize: "0.84rem" }}>{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

