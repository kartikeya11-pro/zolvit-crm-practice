export function DonutChart({ items, centerLabel, centerValue }) {
  const total = items.reduce((sum, i) => sum + i.value, 0);
  const size = 148;
  const stroke = 18;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;

  return (
    <div className="donut-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#edf1f7"
          strokeWidth={stroke}
        />
        {total > 0 &&
          items
            .filter((i) => i.value > 0)
            .map((item) => {
              const fraction = item.value / total;
              const dash = fraction * circumference;
              const offset = -cumulative * circumference;
              cumulative += fraction;
              return (
                <circle
                  key={item.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  style={{ transition: "stroke-dasharray 0.35s ease" }}
                />
              );
            })}
        <text
          x="50%"
          y="48%"
          textAnchor="middle"
          fontSize="24"
          fontWeight="800"
          fill="#0f172a"
        >
          {centerValue ?? total}
        </text>
        <text
          x="50%"
          y="62%"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="#64748b"
        >
          {centerLabel || "TOTAL"}
        </text>
      </svg>

      <div className="donut-legend">
        {items.map((item) => (
          <div key={item.label} className="legend-item">
            <div className="legend-left">
              <span className="legend-swatch" style={{ background: item.color }} />
              <span style={{ color: "var(--text-secondary)", fontWeight: 500 }}>
                {item.label}
              </span>
            </div>
            <strong style={{ color: "var(--text)" }}>{item.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HorizontalBarList({ items, formatValue = (v) => v }) {
  const max = Math.max(...items.map((i) => i.value), 1);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
      {items.map((item) => (
        <div key={item.label} className="chart-bar-row">
          <span
            style={{
              fontWeight: 600,
              color: "var(--text-secondary)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
            title={item.label}
          >
            {item.label}
          </span>
          <div className="chart-bar-track">
            <div
              className="chart-bar-fill"
              style={{
                width: `${Math.max((item.value / max) * 100, item.value > 0 ? 5 : 0)}%`,
                background: item.color || "var(--primary)",
              }}
            />
          </div>
          <strong style={{ textAlign: "right", color: "var(--text)" }}>
            {formatValue(item.value)}
          </strong>
        </div>
      ))}
    </div>
  );
}

export function ProgressRing({ value = 0, size = 68, stroke = 7, color = "#fff" }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = (clamped / 100) * c;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${dash} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="55%"
        textAnchor="middle"
        fontSize="14"
        fontWeight="800"
        fill={color}
      >
        {clamped}%
      </text>
    </svg>
  );
}

