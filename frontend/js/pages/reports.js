import {
  renderPageShell
} from "../components/page-shell.js";

import {
  renderStatusBadge
} from "../components/status-badge.js";

import {
  getVariableConfig
} from "../components/metric-card.js";

import {
  renderRecommendationCard
} from "../components/recommendation-card.js";

import {
  escapeHtml,
  formatNumber,
  formatDateTime
} from "../core/utils.js";

import {
  getDemoReport
} from "../core/demo-report.js";

// ========================================
// ENCABEZADO DEL REPORTE
// ========================================

function renderReportHeader(report) {
  return `
    <header class="report-document-header">

      <div class="report-brand">

        <img
          src="./assets/icons/favicon.svg"
          width="52"
          height="52"
          alt=""
        >

        <div>
          <h2>AgroSmart<span>.</span></h2>

          <p>
            Sistema inteligente de monitoreo agroambiental
          </p>
        </div>

      </div>

      <div class="report-document-type">
        <i data-lucide="file-chart-column" aria-hidden="true"></i>
        Reporte diario
      </div>

    </header>

    <div class="report-title">

      <h2>Reporte de monitoreo agroambiental</h2>

      <p>
        Resumen de mediciones, condiciones detectadas
        y recomendaciones del sistema experto.
      </p>

    </div>

    <div class="report-metadata">

      <div>
        <span>Inicio del periodo</span>

        <strong>
          ${escapeHtml(formatDateTime(report.period.from))}
        </strong>
      </div>

      <div>
        <span>Fin del periodo</span>

        <strong>
          ${escapeHtml(formatDateTime(report.period.to))}
        </strong>
      </div>

      <div>
        <span>Fecha de generación</span>

        <strong>
          ${escapeHtml(formatDateTime(report.generatedAt))}
        </strong>
      </div>

    </div>
  `;
}

// ========================================
// INDICADORES GENERALES
// ========================================

function renderReportIndicators(report) {
  const variableCount = report.stations.reduce(
    (total, station) =>
      total + station.measurements.length,
    0
  );

  const indicators = [
    {
      label: "Estaciones",
      value: report.stations.length,
      icon: "radio-tower",
      tone: "primary"
    },
    {
      label: "Variables monitoreadas",
      value: variableCount,
      icon: "activity",
      tone: "success"
    },
    {
      label: "Alertas detectadas",
      value: report.alerts.length,
      icon: "triangle-alert",
      tone: "warning"
    },
    {
      label: "Recomendaciones",
      value: report.recommendations.length,
      icon: "list-checks",
      tone: "primary"
    }
  ];

  return `
    <section class="report-indicator-grid">

      ${indicators.map((item) => `
        <article class="station-stat">

          <div class="station-stat-icon station-stat-icon--${item.tone}">
            <i
              data-lucide="${item.icon}"
              aria-hidden="true"
            ></i>
          </div>

          <div class="station-stat-content">
            <strong class="station-stat-value">
              ${item.value}
            </strong>

            <span class="station-stat-label">
              ${escapeHtml(item.label)}
            </span>
          </div>

        </article>
      `).join("")}

    </section>
  `;
}

// ========================================
// RESUMEN EJECUTIVO
// ========================================

function renderExecutiveSummary(report) {
  return `
    <section class="report-section">

      <div class="section-heading">
        <h2>Resumen ejecutivo</h2>
      </div>

      <div class="report-summary">

        <div class="overview-icon">
          <i data-lucide="brain-circuit" aria-hidden="true"></i>
        </div>

        <div>

          <h3>Evaluación general de la planta</h3>

          <p>
            ${escapeHtml(report.analysis.summary)}
          </p>

          <div class="overview-badges">
            ${renderStatusBadge(report.analysis.overallStatus)}
            ${renderStatusBadge(report.analysis.dataStatus)}
          </div>

        </div>

      </div>

    </section>
  `;
}

// ========================================
// MEDICIONES
// ========================================

function renderMeasurementRow(measurement) {
  const config = getVariableConfig(
    measurement.variable
  );

  const hasValue =
    Number.isFinite(measurement.value) &&
    !["invalid", "no_data", "unavailable"]
      .includes(measurement.status);

  return `
    <tr>

      <td>
        <div class="report-variable-name">

          <i
            data-lucide="${config.icon}"
            aria-hidden="true"
          ></i>

          ${escapeHtml(measurement.label ?? config.label)}

        </div>
      </td>

      <td class="table-measurement tabular-numbers">
        ${hasValue ? formatNumber(measurement.value) : "—"}
        ${hasValue ? escapeHtml(measurement.unit ?? "") : ""}
      </td>

      <td>
        ${renderStatusBadge(measurement.status)}
      </td>

    </tr>
  `;
}

function renderStationTable(station) {
  return `
    <article class="report-station">

      <div class="report-station-header">

        <div>
          <h3>${escapeHtml(station.name)}</h3>

          <p class="card-description">
            Última lectura:
            ${escapeHtml(formatDateTime(station.measuredAt))}
          </p>
        </div>

        ${renderStatusBadge(station.status)}

      </div>

      <div class="table-container">

        <table class="data-table report-table">

          <thead>
            <tr>
              <th scope="col">Variable</th>
              <th scope="col">Medición</th>
              <th scope="col">Evaluación</th>
            </tr>
          </thead>

          <tbody>
            ${station.measurements.map(
              renderMeasurementRow
            ).join("")}
          </tbody>

        </table>

      </div>

    </article>
  `;
}

function renderMeasurements(report) {
  return `
    <section class="report-section">

      <div class="section-heading">
        <div>
          <h2>Mediciones de las estaciones</h2>

          <p class="card-description">
            Últimas lecturas disponibles al cierre del periodo.
          </p>
        </div>
      </div>

      <div class="report-station-grid">

        ${report.stations.map(
          renderStationTable
        ).join("")}

      </div>

    </section>
  `;
}

// ========================================
// ESTADÍSTICAS HISTÓRICAS
// ========================================

function renderStatistics(report) {
  return `
    <section class="report-section">

      <div class="section-heading">

        <div>
          <h2>Estadísticas históricas</h2>

          <p class="card-description">
            Resultados calculados sobre los registros disponibles.
          </p>
        </div>

      </div>

      ${report.statistics.map((statistic) => {
        const config = getVariableConfig(
          statistic.variable
        );

        return `
          <article class="report-statistics">

            <div class="card-header">

              <div>
                <h3>${escapeHtml(config.label)}</h3>

                <p class="card-description">
                  ${statistic.validCount} registros válidos
                </p>
              </div>

              <i data-lucide="chart-line" aria-hidden="true"></i>

            </div>

            <div class="chart-statistics">

              ${[
                ["Mínimo", statistic.min],
                ["Promedio", statistic.average],
                ["Máximo", statistic.max]
              ].map(([label, value]) => `
                <div class="chart-statistic">

                  <span>${label}</span>

                  <strong class="tabular-numbers">
                    ${formatNumber(value)}
                    ${escapeHtml(statistic.unit)}
                  </strong>

                </div>
              `).join("")}

            </div>

            <p class="report-statistics-coverage">
              Cobertura:
              ${escapeHtml(formatDateTime(statistic.firstMeasuredAt))}
              —
              ${escapeHtml(formatDateTime(statistic.lastMeasuredAt))}
            </p>

          </article>
        `;
      }).join("") || `
        <p class="text-secondary">
          No hay estadísticas disponibles para este periodo.
        </p>
      `}

    </section>
  `;
}

// ========================================
// ALERTAS
// ========================================

function renderAlerts(report) {
  return `
    <section class="report-section">

      <div class="section-heading">
        <h2>Alertas detectadas</h2>

        <span class="record-count">
          ${report.alerts.length} alertas
        </span>
      </div>

      <div class="report-alert-list">

        ${report.alerts.map((alert) => `
          <article class="report-alert">

            <div class="dashboard-alert-icon">
              <i data-lucide="triangle-alert" aria-hidden="true"></i>
            </div>

            <div class="report-alert-content">

              <div class="station-alert-heading">
                <h3>${escapeHtml(alert.title)}</h3>

                ${renderStatusBadge(alert.severity)}
              </div>

              <p class="card-description">
                ${escapeHtml(alert.category)}
              </p>

              <p class="report-alert-description">
                ${escapeHtml(alert.description)}
              </p>

            </div>

          </article>
        `).join("")}

      </div>

    </section>
  `;
}

// ========================================
// RECOMENDACIONES
// ========================================

function renderRecommendations(report) {
  return `
    <section class="report-section">

      <div class="section-heading">
        <h2>Recomendaciones del sistema experto</h2>
      </div>

      <div class="expert-recommendation-grid">

        ${report.recommendations.map(
          (recommendation) =>
            renderRecommendationCard(
              recommendation,
              report.alerts
            )
        ).join("")}

      </div>

    </section>
  `;
}

// ========================================
// CONFIGURACIÓN DEL REPORTE
// ========================================

function renderDeliverySettings() {
  return `
    <section class="card report-delivery">

      <div class="card-header">

        <div class="section-heading-identity">

          <div class="section-heading-icon">
            <i data-lucide="mail" aria-hidden="true"></i>
          </div>

          <div>
            <h2 class="card-title">
              Envío automático de reportes
            </h2>

            <p class="card-description">
              Configuración de la distribución diaria
              de reportes de monitoreo.
            </p>
          </div>

        </div>

        ${renderStatusBadge("unavailable", "Sin configurar")}

      </div>

      <div class="report-delivery-grid">

        <div class="report-delivery-item">
          <i data-lucide="mail" aria-hidden="true"></i>

          <div>
            <span>Correo destinatario</span>
            <strong>Sin configurar</strong>
          </div>
        </div>

        <div class="report-delivery-item">
          <i data-lucide="calendar-days" aria-hidden="true"></i>

          <div>
            <span>Frecuencia prevista</span>
            <strong>Diaria</strong>
          </div>
        </div>

        <div class="report-delivery-item">
          <i data-lucide="clock" aria-hidden="true"></i>

          <div>
            <span>Horario previsto</span>
            <strong>8:00 a.m.</strong>
          </div>
        </div>

      </div>

    </section>
  `;
}

// ========================================
// DOCUMENTO PRINCIPAL
// ========================================

function renderReportDocument(report) {
  return `
    <article
      id="report-document"
      class="card report-document"
    >

      ${renderReportHeader(report)}

      ${renderReportIndicators(report)}

      ${renderExecutiveSummary(report)}

      ${renderMeasurements(report)}

      ${renderStatistics(report)}

      ${renderAlerts(report)}

      ${renderRecommendations(report)}

      <footer class="report-document-footer">

        <img
          src="./assets/icons/favicon.svg"
          width="24"
          height="24"
          alt=""
        >

        <div>
          <strong>AgroSmart</strong>

          <p>
            Monitoreo agroambiental inteligente
          </p>
        </div>

        <span>
          ${report.source === "mock"
            ? "Datos simulados"
            : escapeHtml(report.source)}
          ·
          Reporte generado a partir de los datos disponibles.
        </span>

      </footer>

    </article>
  `;
}

// ========================================
// PANTALLA DE REPORTES
// ========================================

export function renderReports() {
  const report = getDemoReport();

  return renderPageShell({
    title: "Reportes diarios",

    description:
      "Consulta los resúmenes de monitoreo, estadísticas y recomendaciones de AgroSmart.",

    actions: `
      <button
        id="print-report-button"
        class="button button--secondary"
        type="button"
      >
        <i data-lucide="printer" aria-hidden="true"></i>
        Imprimir / PDF
      </button>

      <button
        class="button button--primary"
        type="button"
        disabled
        title="Servicio de correo sin configurar"
      >
        <i data-lucide="mail" aria-hidden="true"></i>
        Enviar por correo
      </button>
    `,

    content: `
      ${renderReportDocument(report)}

      ${renderDeliverySettings()}
    `
  });
}

// ========================================
// EVENTOS DE LA PANTALLA
// ========================================

export function mountReports(container) {
  const controller = new AbortController();

  const printButton = container.querySelector(
    "#print-report-button"
  );

  printButton.addEventListener(
    "click",
    () => window.print(),
    {
      signal: controller.signal
    }
  );

  return () => {
    controller.abort();
  };
}