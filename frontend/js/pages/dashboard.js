import {
  renderMetricCard
} from "../components/metric-card.js";

import {
  renderStatusBadge
} from "../components/status-badge.js";

import {
  renderPageShell
} from "../components/page-shell.js";

import {
  escapeHtml,
  formatDateTime,
  formatNumber
} from "../core/utils.js";

import {
  DEMO_EVALUATED_AT,
  DEMO_MEASUREMENTS,
  DEMO_STATIONS,
  DEMO_ALERTS,
  DEMO_RECOMMENDATIONS,
  DEMO_HISTORY,
  DEMO_ANALYSIS
} from "../core/demo-data.js";

// ========================================
// ESTADO GENERAL
// ========================================

function renderOverview() {
  return `
    <section
      class="dashboard-overview"
      aria-label="Estado general de la planta"
    >
      <div class="overview-main">
        <div class="overview-icon">
          <i data-lucide="sprout" aria-hidden="true"></i>
        </div>

        <div>
          <p class="overview-eyebrow">
            Estado general de la planta
          </p>

          <h2 class="overview-title">
            Requiere atención
          </h2>

          <p class="overview-description">
            ${escapeHtml(DEMO_ANALYSIS.summary)}
          </p>

          <div class="overview-badges">
            ${renderStatusBadge(DEMO_ANALYSIS.overallStatus)}
            ${renderStatusBadge(DEMO_ANALYSIS.dataStatus)}
          </div>
        </div>
      </div>

      <div class="overview-stats">
        <a class="overview-stat" href="#/alerts">
          <span class="overview-stat-value text-warning">
            ${DEMO_ALERTS.length}
          </span>

          <span>Alertas</span>
        </a>

        <a class="overview-stat" href="#/alerts">
          <span class="overview-stat-value text-success">
            ${DEMO_RECOMMENDATIONS.length}
          </span>

          <span>Recomendaciones</span>
        </a>
      </div>
    </section>
  `;
}

// ========================================
// ESTACIONES
// ========================================

function renderStationCard(station) {
  return `
    <a
      class="station-card"
      href="#${station.path}"
    >
      <div class="station-card-icon">
        <i data-lucide="${station.icon}" aria-hidden="true"></i>
      </div>

      <div class="station-card-content">
        <h3>${escapeHtml(station.name)}</h3>

        <p class="station-card-meta">
          ${escapeHtml(station.id)}
          ·
          ${station.variables} variables
        </p>

        <p class="station-card-time">
          ${escapeHtml(formatDateTime(station.measuredAt))}
        </p>
      </div>

      <div class="station-card-actions">
        ${renderStatusBadge(station.status)}

        <i
          data-lucide="chevron-right"
          class="station-card-arrow"
          aria-hidden="true"
        ></i>
      </div>
    </a>
  `;
}

function renderStations() {
  return `
    <section
      class="station-grid"
      aria-label="Estaciones de monitoreo"
    >
      ${DEMO_STATIONS.map(renderStationCard).join("")}
    </section>
  `;
}

// ========================================
// MEDICIONES PRINCIPALES
// ========================================

function renderMeasurements() {
  return `
    <section aria-label="Mediciones principales">
      <div class="section-heading">
        <h2>Mediciones principales</h2>
      </div>

      <div class="metric-grid">
        ${DEMO_MEASUREMENTS.map(renderMetricCard).join("")}
      </div>
    </section>
  `;
}

// ========================================
// GRÁFICA HISTÓRICA INICIAL
// ========================================

function renderHistoryChart() {
  const width = 600;
  const height = 200;

  const left = 44;
  const right = 16;
  const top = 12;
  const bottom = 30;

  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const yMin = 0;
  const yMax = 50;

  const points = DEMO_HISTORY.map((record, index) => {
    const x =
      left +
      (index / (DEMO_HISTORY.length - 1)) * plotWidth;

    const y =
      top +
      ((yMax - record.value) / (yMax - yMin)) * plotHeight;

    return {
      x: x.toFixed(2),
      y: y.toFixed(2)
    };
  });

  const linePath = points.map((point, index) =>
    `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`
  ).join(" ");

  const firstPoint = points[0];
  const lastPoint = points.at(-1);

  const areaPath = `
    ${linePath}
    L ${lastPoint.x} ${top + plotHeight}
    L ${firstPoint.x} ${top + plotHeight}
    Z
  `;

  const gridLines = [0, 10, 20, 30, 40, 50].map((value) => {
    const y =
      top +
      ((yMax - value) / (yMax - yMin)) * plotHeight;

    return `
      <line
        x1="${left}"
        y1="${y}"
        x2="${width - right}"
        y2="${y}"
        class="chart-grid-line"
      />

      <text
        x="${left - 10}"
        y="${y + 4}"
        text-anchor="end"
        class="chart-axis-label"
      >
        ${value}%
      </text>
    `;
  }).join("");

  const labels = [0, 6, 12, 19].map((index) => {
    const x = points[index].x;

    const time = new Intl.DateTimeFormat("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Mexico_City"
    }).format(new Date(DEMO_HISTORY[index].measuredAt));

    return `
      <text
        x="${x}"
        y="${height - 8}"
        text-anchor="middle"
        class="chart-axis-label"
      >
        ${time}
      </text>
    `;
  }).join("");

  return `
    <svg
      class="dashboard-chart"
      viewBox="0 0 ${width} ${height}"
      role="img"
      aria-label="Historial sintético de humedad del suelo, con 20 registros entre 20 y 39 por ciento."
    >
      <defs>
        <linearGradient
          id="dashboard-chart-gradient"
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop
            offset="0%"
            stop-color="#22c55e"
            stop-opacity="0.22"
          />

          <stop
            offset="100%"
            stop-color="#22c55e"
            stop-opacity="0.02"
          />
        </linearGradient>
      </defs>

      ${gridLines}

      <path
        d="${areaPath}"
        fill="url(#dashboard-chart-gradient)"
      />

      <path
        d="${linePath}"
        fill="none"
        class="chart-data-line"
      />

      ${points.map((point) => `
        <circle
          cx="${point.x}"
          cy="${point.y}"
          r="2.7"
          class="chart-data-point"
        />
      `).join("")}

      ${labels}
    </svg>
  `;
}

function renderHistory() {
  const values = DEMO_HISTORY.map(
    (record) => record.value
  );

  const average =
    values.reduce((sum, value) => sum + value, 0) /
    values.length;

  const statistics = [
    {
      label: "Mínimo",
      value: Math.min(...values)
    },
    {
      label: "Promedio",
      value: average
    },
    {
      label: "Máximo",
      value: Math.max(...values)
    }
  ];

  return `
    <section class="card dashboard-history">
      <div class="card-header">
        <div>
          <h2 class="card-title">
            Comportamiento histórico
          </h2>

          <p class="card-description">
            Humedad del suelo · 20 registros de ejemplo
          </p>
        </div>

        <a class="text-link" href="#/history">
          Ver historial
          <i data-lucide="arrow-up-right" aria-hidden="true"></i>
        </a>
      </div>

      <div class="chart-legend">
        <span class="chart-legend-dot"></span>
        Humedad del suelo
      </div>

      ${renderHistoryChart()}

      <div class="chart-statistics">
        ${statistics.map((item) => `
          <div class="chart-statistic">
            <span>${item.label}</span>

            <strong class="tabular-numbers">
              ${formatNumber(item.value)} %
            </strong>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

// ========================================
// ALERTAS RECIENTES
// ========================================

function renderAlertItem(alert) {
  return `
    <article class="dashboard-alert">
      <div class="dashboard-alert-icon">
        <i data-lucide="${alert.icon}" aria-hidden="true"></i>
      </div>

      <div class="dashboard-alert-content">
        <div class="dashboard-alert-header">
          <h3>${escapeHtml(alert.title)}</h3>
        </div>

        <p class="dashboard-alert-category">
          ${escapeHtml(alert.category)}
        </p>

        <p class="dashboard-alert-description">
          ${escapeHtml(alert.description)}
        </p>
      </div>
    </article>
  `;
}

function renderAlerts() {
  return `
    <section class="card dashboard-alerts">
      <div class="card-header">
        <div>
          <h2 class="card-title">Alertas recientes</h2>

          <p class="card-description">
            Condiciones que requieren atención
          </p>
        </div>

        <a class="text-link" href="#/alerts">
          Ver todas
          <i data-lucide="arrow-up-right" aria-hidden="true"></i>
        </a>
      </div>

      <div class="dashboard-alert-list">
        ${DEMO_ALERTS.map(renderAlertItem).join("")}
      </div>
    </section>
  `;
}

// ========================================
// RECOMENDACIONES
// ========================================

function renderRecommendationItem(recommendation) {
  return `
    <article class="dashboard-recommendation">
      <div class="recommendation-icon">
        <i
          data-lucide="${recommendation.icon}"
          aria-hidden="true"
        ></i>
      </div>

      <div class="recommendation-content">
        <h3>${escapeHtml(recommendation.title)}</h3>

        <p>${escapeHtml(recommendation.description)}</p>

        ${renderStatusBadge(recommendation.priority)}
      </div>
    </article>
  `;
}

function renderRecommendations() {
  return `
    <section class="card dashboard-recommendations">
      <div class="card-header">
        <div>
          <h2 class="card-title">
            Recomendaciones del sistema experto
          </h2>

          <p class="card-description">
            Acciones sugeridas para el cuidado de tu planta
          </p>
        </div>

        <a class="text-link" href="#/alerts">
          Ver recomendaciones
          <i data-lucide="arrow-up-right" aria-hidden="true"></i>
        </a>
      </div>

      <div class="recommendation-grid">
        ${DEMO_RECOMMENDATIONS.map(renderRecommendationItem).join("")}
      </div>
    </section>
  `;
}

// ========================================
// ACCESO A AGROBOT
// ========================================

function renderAgroBotBanner() {
  return `
    <section class="agrobot-banner">
      <div class="agrobot-banner-icon">
        <i data-lucide="bot-message-square" aria-hidden="true"></i>
      </div>

      <div class="agrobot-banner-content">
        <span class="agrobot-banner-label">
          Asistente inteligente
        </span>

        <h2>¿Tienes preguntas sobre tu planta?</h2>

        <p>
          Comprende tus mediciones y consulta recomendaciones con AgroBot.
        </p>
      </div>

      <a
        class="button button--primary"
        href="#/chatbot"
      >
        <i data-lucide="message-circle" aria-hidden="true"></i>
        Consultar AgroBot
      </a>
    </section>
  `;
}

// ========================================
// PANTALLA PRINCIPAL
// ========================================

export function renderDashboard() {
  return renderPageShell({
    title: "Resumen de monitoreo",

    description:
      "Consulta las condiciones de tu planta y su entorno.",

    actions: `
      <div class="dashboard-updated">
        <i data-lucide="calendar-clock" aria-hidden="true"></i>

        <div>
          <span>Escenario MOCK-04</span>

          <strong>
            ${escapeHtml(formatDateTime(DEMO_EVALUATED_AT))}
          </strong>
        </div>
      </div>
    `,

    content: `
      ${renderOverview()}

      ${renderStations()}

      ${renderMeasurements()}

      <div class="dashboard-analysis-grid">
        ${renderHistory()}
        ${renderAlerts()}
      </div>

      ${renderRecommendations()}

      ${renderAgroBotBanner()}
    `
  });
}