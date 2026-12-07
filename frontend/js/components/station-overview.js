import {
  escapeHtml
} from "../core/utils.js";

import {
  formatDateTime,
  formatAge
} from "../core/formatters.js";

import {
  renderStatusBadge
} from "./status-badge.js";

export function renderStationOverview({
  station,
  measurements
}) {
  const validCount = measurements.filter(
    (item) =>
      Number.isFinite(item.value) &&
      ["normal", "warning", "critical", "no_reference"]
        .includes(item.status)
  ).length;

  const warningCount = measurements.filter(
    (item) => item.status === "warning"
  ).length;

  const criticalCount = measurements.filter(
    (item) => item.status === "critical"
  ).length;

  const icon = station.path === "/soil"
    ? "sprout"
    : "cloud-sun";

  const statistics = [
    {
      label: "Variables monitoreadas",
      value: measurements.length,
      icon: "activity",
      tone: "primary"
    },
    {
      label: "Mediciones utilizables",
      value: `${validCount}/${measurements.length}`,
      icon: "circle-check",
      tone: "success"
    },
    {
      label: "Advertencias",
      value: warningCount,
      icon: "triangle-alert",
      tone: "warning"
    },
    {
      label: "Condiciones críticas",
      value: criticalCount,
      icon: "circle-alert",
      tone: "critical"
    }
  ];

  return `
    <section
      class="card station-overview"
      aria-label="Resumen de la estación"
    >
      <div class="station-overview-header">

        <div class="station-overview-identity">
          <div class="station-overview-icon">
            <i
              data-lucide="${icon}"
              aria-hidden="true"
            ></i>
          </div>

          <div>
            <h2>${escapeHtml(station.name)}</h2>

            <p class="card-description">
              Identificador: ${escapeHtml(station.id)}
            </p>

            <p class="station-overview-time">
            <p class="card-description">
  ${escapeHtml(formatAge(station.ageSeconds))}
</p>
              <i data-lucide="clock" aria-hidden="true"></i>

              Última lectura:
              ${escapeHtml(
  formatDateTime(station.measuredAt, {
    estimated: station.estimated === true
  })
)}
            </p>
          </div>
        </div>

        ${renderStatusBadge(
  station.status,
  {
    available: "Disponible",
    stale: "Desactualizada",
    unavailable: "Sin datos",
    error: "Error de consulta"
  }[station.status]
)}

      </div>

      <div class="station-overview-stats">
        ${statistics.map((item) => `
          <div class="station-stat">

            <div class="station-stat-icon station-stat-icon--${item.tone}">
              <i
                data-lucide="${item.icon}"
                aria-hidden="true"
              ></i>
            </div>

            <div class="station-stat-content">
              <strong class="station-stat-value tabular-numbers">
                ${escapeHtml(item.value)}
              </strong>

              <span class="station-stat-label">
                ${escapeHtml(item.label)}
              </span>
            </div>

          </div>
        `).join("")}
      </div>
    </section>
  `;
}