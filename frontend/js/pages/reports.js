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
  renderAlertCard
} from "../components/alert-card.js";

import {
  getUniqueRecommendations
} from "../core/alert-data.js";

import {
  renderRainfall
} from "./dashboard.js";

import {
  HISTORY_VARIABLES
} from "../core/history-data.js";

import {
  escapeHtml,
  initializeIcons
} from "../core/utils.js";

import {
  formatNumber,
  formatDateTime,
  formatMeasurement,
  formatMeasurementDate,
  formatWindDirectionLabel,
  formatAge
} from "../core/formatters.js";

import {
  getDailyReport,
  sendDailyReport
} from "../core/api.js";

const STATION_LABELS = Object.freeze({
  soil: "Estación de suelo",
  weather: "Estación meteorológica"
});

// ========================================
// ENCABEZADO DEL REPORTE
// ========================================

function renderReportHeader(report, meta) {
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
        <i
          data-lucide="file-chart-column"
          aria-hidden="true"
        ></i>

        Reporte diario
      </div>

    </header>

    <div class="report-title">

      <h2>
        Reporte de monitoreo agroambiental
      </h2>

      <p>
        Resumen de las condiciones registradas
        durante las últimas 24 horas.
      </p>

    </div>

    <div class="report-metadata">

      <div>
        <span>Inicio del periodo</span>

        <strong>
          ${escapeHtml(
            formatDateTime(report.period.from)
          )}
        </strong>
      </div>

      <div>
        <span>Fin del periodo</span>

        <strong>
          ${escapeHtml(
            formatDateTime(report.period.to)
          )}
        </strong>
      </div>

      <div>
        <span>Fecha de generación</span>

        <strong>
          ${escapeHtml(
            formatDateTime(report.generatedAt)
          )}
        </strong>
      </div>

      <div>
        <span>Origen de los datos</span>

        <strong>
          ${
            meta.source === "mock"
              ? "Datos simulados"
              : "Supabase"
          }
        </strong>
      </div>

    </div>
  `;
}

// ========================================
// INDICADORES GENERALES
// ========================================

function renderReportIndicators(report) {
  const indicators = [
    {
      label: "Estaciones monitoreadas",
      value: 2,
      icon: "radio-tower",
      tone: "primary"
    },
    {
      label: "Variables monitoreadas",
      value: 13,
      icon: "activity",
      tone: "success"
    },
    {
      label: "Alertas actuales",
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
              ${escapeHtml(formatNumber(item.value))}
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
  const referenceBadge =
    report.referenceMode === "demo"

      ? renderStatusBadge(
          "info",
          "Referencias de demostración"
        )

      : report.referenceMode === "validated"

  ? renderStatusBadge(
      "info",
      "Referencias agronómicas parciales"
    )

        : renderStatusBadge(
            "no_reference",
            "Sin referencias agronómicas validadas"
          );

  return `
    <section class="report-section">

      <div class="section-heading">
        <h2>Resumen ejecutivo</h2>
      </div>

      <div class="report-summary">

        <div class="overview-icon">
          <i
            data-lucide="brain-circuit"
            aria-hidden="true"
          ></i>
        </div>

        <div>

          <h3>
            Evaluación general de la planta
          </h3>

          <p class="report-summary-text">
            ${escapeHtml(report.summary)}
          </p>

          <div class="overview-badges">

            ${renderStatusBadge(
              report.overallStatus
            )}

            ${renderStatusBadge(
              report.dataStatus
            )}

            ${referenceBadge}

          </div>

        </div>

      </div>

    </section>
  `;
}

// ========================================
// MEDICIONES ACTUALES
// ========================================

export function getReportMeasurements(
  stationType,
  snapshot
) {
  const reading = snapshot.reading;

  return HISTORY_VARIABLES[
    stationType
  ].map((variable) => {
    const quality =
      reading?.quality?.[variable];

    const value =
      reading?.measurements?.[variable];

    const valid =
      quality === "valid" &&
      Number.isFinite(value);

    let status;
    let statusLabel;

    if (!reading) {
      status =
        snapshot.availability.status === "error"
          ? "error"
          : "no_data";

      statusLabel =
        status === "error"
          ? "Error de consulta"
          : "Sin datos";

    } else if (
      quality === "invalid" ||
      (quality === "valid" && !valid)
    ) {
      status = "invalid";
      statusLabel = "Dato inválido";

    } else if (!valid) {
      status = "no_data";
      statusLabel = "Dato faltante";

    } else if (
      snapshot.availability.status === "stale"
    ) {
      status = "stale";
      statusLabel = "Desactualizado";

    } else {
      status = "available";
      statusLabel = "Lectura válida";
    }

    return {
      variable,
      value: valid ? value : null,

      unit:
        reading?.units?.[variable] ??
        null,

      status,
      statusLabel
    };
  });
}

function renderMeasurementRow(measurement) {
  const config = getVariableConfig(
    measurement.variable
  );

  const formatted =
    measurement.variable === "windDirection"

      ? formatWindDirectionLabel(
          measurement.value
        )

      : formatMeasurement(
          measurement.value,
          measurement.unit
        );

  return `
    <tr>

      <td>

        <div class="report-variable-name">

          <i
            data-lucide="${config.icon}"
            aria-hidden="true"
          ></i>

          ${escapeHtml(config.label)}

        </div>

      </td>

      <td class="table-measurement tabular-numbers">
        ${escapeHtml(formatted)}
      </td>

      <td>
        ${renderStatusBadge(
          measurement.status,
          measurement.statusLabel
        )}
      </td>

    </tr>
  `;
}

function renderStationTable(
  stationType,
  snapshot
) {
  const measurements =
    getReportMeasurements(
      stationType,
      snapshot
    );

  const statusLabels = {
    available: "Disponible",
    stale: "Desactualizada",
    unavailable: "Sin datos",
    error: "Error de consulta"
  };

  return `
    <article class="report-station">

      <div class="report-station-header">

        <div>

          <h3>
            ${STATION_LABELS[stationType]}
          </h3>

          <p class="card-description">
            Última lectura:
            ${escapeHtml(
              formatMeasurementDate(
                snapshot.reading
              )
            )}
          </p>

          <p class="card-description">
            ${escapeHtml(
              formatAge(
                snapshot.availability.ageSeconds
              )
            )}
          </p>

        </div>

        ${renderStatusBadge(
          snapshot.availability.status,

          statusLabels[
            snapshot.availability.status
          ]
        )}

      </div>

      <div class="table-container">

        <table class="data-table report-table">

          <thead>
            <tr>
              <th scope="col">Variable</th>
              <th scope="col">Medición</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>

          <tbody>
            ${measurements.map(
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
            Últimas lecturas disponibles al generar
            el reporte. Pueden ser anteriores
            al periodo consultado.
          </p>
        </div>

      </div>

      <div class="report-station-grid">

        ${["soil", "weather"].map(
          (stationType) =>
            renderStationTable(
              stationType,

              report.latestMeasurements[
                stationType
              ]
            )
        ).join("")}

      </div>

      ${renderRainfall(
        report.latestMeasurements.weather
      )}

    </section>
  `;
}

// ========================================
// ESTADÍSTICAS HISTÓRICAS
// ========================================

function renderStatisticRow(statistic) {
  const config = getVariableConfig(
    statistic.variable
  );

  return `
    <tr>

      <td>
        ${escapeHtml(config.label)}
      </td>

      <td>
        ${escapeHtml(formatMeasurement(
          statistic.min,
          statistic.unit
        ))}
      </td>

      <td>
        ${escapeHtml(formatMeasurement(
          statistic.average,
          statistic.unit
        ))}
      </td>

      <td>
        ${escapeHtml(formatMeasurement(
          statistic.max,
          statistic.unit
        ))}
      </td>

      <td>
        ${escapeHtml(
          formatNumber(statistic.validCount)
        )}
      </td>

      <td>
        ${escapeHtml(
          formatNumber(statistic.discardedCount)
        )}
      </td>

    </tr>
  `;
}

export function renderReportStatistics(
  report,
  meta
) {
  return `
    <section class="report-section">

      <div class="section-heading">

        <div>
          <h2>Estadísticas históricas</h2>

          <p class="card-description">
            Resultados proporcionados por el backend
            sobre los registros procesados.
          </p>
        </div>

      </div>

      ${["soil", "weather"].map(
        (stationType) => {
          const statistics =
            report.statistics[stationType];

          const truncated =
            meta.historyTruncated?.[
              stationType
            ] === true;

          return `
            <article class="report-statistics">

              <div class="card-header">

                <div>
                  <h3>
                    ${STATION_LABELS[stationType]}
                  </h3>

                  <p class="card-description">
                    Estadísticas del periodo consultado
                  </p>
                </div>

                ${
                  truncated

                    ? renderStatusBadge(
                        "warning",
                        "Consulta truncada"
                      )

                    : ""
                }

              </div>

              ${
                truncated

                  ? `
                    <div class="monitoring-notice monitoring-notice--warning">
                      Las estadísticas corresponden
                      únicamente a los registros
                      obtenidos, no a todo el periodo.
                    </div>
                  `

                  : ""
              }

              ${
                statistics.length

                  ? `
                    <div class="table-container">

                      <table class="data-table report-table report-statistics-table">

                        <thead>
                          <tr>
                            <th scope="col">Variable</th>
                            <th scope="col">Mínimo</th>
                            <th scope="col">Promedio</th>
                            <th scope="col">Máximo</th>
                            <th scope="col">Válidas</th>
                            <th scope="col">Descartadas</th>
                          </tr>
                        </thead>

                        <tbody>
                          ${statistics.map(
                            renderStatisticRow
                          ).join("")}
                        </tbody>

                      </table>

                    </div>
                  `

                  : `
                    <p class="card-description">
                      No existen registros históricos
                      disponibles para esta estación
                      durante el periodo consultado.
                    </p>
                  `
              }

            </article>
          `;
        }
      ).join("")}

      <p class="card-description">
        La dirección del viento no utiliza promedios
        aritméticos. Los valores de precipitación
        conservan su significado original y no se
        suman para obtener acumulados adicionales.
      </p>

    </section>
  `;
}

// ========================================
// ALERTAS Y RECOMENDACIONES
// ========================================

function renderReportInsights(report) {
  const recommendations =
    getUniqueRecommendations(
      report.recommendations
    );

  return `
    <section class="report-section">

      <div class="section-heading">

        <div>
          <h2>Alertas actuales</h2>

          <p class="card-description">
            Resultados del análisis al generar
            el reporte, no un historial de alertas.
          </p>
        </div>

        <span class="record-count">
          ${report.alerts.length} alertas
        </span>

      </div>

      <div class="expert-alert-list">

        ${
          report.alerts.length

            ? report.alerts.map(
                (alert) =>
                  renderAlertCard(
                    alert,
                    recommendations
                  )
              ).join("")

            : `
              <p class="card-description">
                No se generaron alertas en el análisis
                actual. Esto no garantiza que las
                condiciones de la planta sean adecuadas.
              </p>
            `
        }

      </div>

    </section>

    <section class="report-section">

      <div class="section-heading">
        <h2>Recomendaciones del sistema experto</h2>
      </div>

      <div class="expert-recommendation-grid">

        ${
          recommendations.length

            ? recommendations.map(
                (item) =>
                  renderRecommendationCard(
                    item,
                    report.alerts
                  )
              ).join("")

            : `
              <p class="card-description">
                No se generaron recomendaciones.
              </p>
            `
        }

      </div>

    </section>
  `;
}

// ========================================
// LIMITACIONES DE LA INFORMACIÓN
// ========================================

function renderLimitations(report, meta) {
  const limitations = [
    "El periodo corresponde a las últimas 24 horas, no a un día calendario.",

    "Las alertas y recomendaciones corresponden al análisis actual, no a un historial de alertas.",

    "Las estadísticas corresponden a los registros procesados."
  ];

  if (meta.source === "mock") {
    limitations.push(
      "El reporte utiliza datos simulados y no representa mediciones físicas actuales."
    );
  }

  if (report.referenceMode === "demo") {
    limitations.push(
      "Las referencias de demostración no constituyen rangos agronómicos validados."
    );
  }

  if (
    report.referenceMode === "unavailable"
  ) {
    limitations.push(
      "No existen referencias agronómicas validadas y aplicables."
    );
  }

  if (report.referenceMode === "validated") {
  limitations.push(
    "Se dispone de referencias agronómicas parciales " +
    "para la cebolla (Allium cepa). No todas las " +
    "variables cuentan con referencias compatibles."
  );
}

  if (
    report.overallStatus === "insufficient_data" ||
    report.dataStatus !== "complete"
  ) {
    limitations.push(
      "La información disponible es insuficiente o parcial para determinar completamente las condiciones actuales."
    );
  }

  for (const stationType of [
    "soil",
    "weather"
  ]) {
    const snapshot =
      report.latestMeasurements[
        stationType
      ];

    const name =
      STATION_LABELS[stationType];

    const status =
      snapshot.availability.status;

    if (status === "stale") {
      limitations.push(
        `${name}: las últimas mediciones están desactualizadas.`
      );
    }

    if (status === "error") {
      limitations.push(
        `${name}: ocurrió un error durante la consulta.`
      );
    }

    if (status === "unavailable") {
      limitations.push(
        `${name}: no existen mediciones disponibles.`
      );
    }

    if (
      !report.statistics[
        stationType
      ].length
    ) {
      limitations.push(
        `${name}: sin registros históricos disponibles para el periodo.`
      );
    }

    if (
      meta.historyTruncated?.[
        stationType
      ]
    ) {
      limitations.push(
        `${name}: la consulta histórica fue truncada.`
      );
    }

    const metadata =
      snapshot.reading?.metadata;

    if (
      metadata?.measuredAtEstimated === true ||
      metadata?.timestampApproximation === true
    ) {
      limitations.push(
        `${name}: la fecha de medición es estimada.`
      );
    }

    if (
      metadata?.ambiguousZeroVariables?.length
    ) {
      limitations.push(
        `${name}: existen lecturas invalidadas por posibles ceros ambiguos.`
      );
    }
  }

  // Conservar las limitaciones adicionales
  // proporcionadas por el backend, si existen.
  if (Array.isArray(report.limitations)) {
    limitations.push(
      ...report.limitations.filter(
        (item) => typeof item === "string"
      )
    );
  }

  return `
    <section class="report-section">

      <div class="section-heading">
        <h2>Limitaciones de la información</h2>
      </div>

      <ul class="report-limitations">

        ${[...new Set(limitations)].map(
          (item) => `
            <li>${escapeHtml(item)}</li>
          `
        ).join("")}

      </ul>

    </section>
  `;
}

// ========================================
// DOCUMENTO PRINCIPAL
// ========================================

export function renderReportDocument({
  data: report,
  meta
}) {
  return `
    ${
      meta.source === "mock"

        ? `
          <div class="dashboard-demo-notice">

            <i
              data-lucide="info"
              aria-hidden="true"
            ></i>

            <div>
              <strong>Datos simulados</strong>

              <p>
                Este reporte utiliza mediciones
                de demostración.
              </p>
            </div>

          </div>
        `

        : ""
    }

    <article
      id="report-document"
      class="card report-document"
    >

      ${renderReportHeader(report, meta)}

      ${renderReportIndicators(report)}

      ${renderExecutiveSummary(report)}

      ${renderMeasurements(report)}

      ${renderReportStatistics(
        report,
        meta
      )}

      ${renderReportInsights(report)}

      ${renderLimitations(
        report,
        meta
      )}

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
          ${
            meta.source === "mock"
              ? "Datos simulados"
              : "Fuente Supabase"
          }
          ·
          Reporte generado a partir de
          los datos disponibles.
        </span>

      </footer>

    </article>
  `;
}

// ========================================
// INFORMACIÓN DE ENVÍO
// ========================================

function renderDeliveryInformation() {
  return `
    <section class="card report-delivery">

      <div class="card-header">

        <div class="section-heading-identity">

          <div class="section-heading-icon">
            <i
              data-lucide="mail"
              aria-hidden="true"
            ></i>
          </div>

          <div>

            <h2 class="card-title">
              Envío de reportes por correo
            </h2>

            <p class="card-description">
              Distribución de reportes mediante
              el servicio de correo de AgroSmart.
            </p>

          </div>

        </div>

      </div>

      <div class="report-delivery-grid">

        <div class="report-delivery-item">

          <i
            data-lucide="mail"
            aria-hidden="true"
          ></i>

          <div>
            <span>Destinatario</span>
            <strong>Configurado en el servidor</strong>
          </div>

        </div>

        <div class="report-delivery-item">

          <i
            data-lucide="calendar-days"
            aria-hidden="true"
          ></i>

          <div>
            <span>Envío programado</span>
            <strong>Según configuración</strong>
          </div>

        </div>

        <div class="report-delivery-item">

          <i
            data-lucide="clock"
            aria-hidden="true"
          ></i>

          <div>
            <span>Horario predeterminado</span>
            <strong>8:00 a.m. — México</strong>
          </div>

        </div>

      </div>

      <p class="card-description">
        El envío automático requiere que el backend
        permanezca ejecutándose y que la función
        esté habilitada en su configuración.
      </p>

      <p class="card-description">
        El envío manual genera un reporte actualizado
        antes de solicitar su distribución.
      </p>

    </section>
  `;
}

// ========================================
// PÁGINA DE REPORTES
// ========================================

export function renderReports() {
  return renderPageShell({
    title: "Reportes diarios",

    description:
      "Consulta los resúmenes de monitoreo, estadísticas y recomendaciones de AgroSmart.",

    actions: `
      <button
        id="refresh-report-button"
        class="button button--secondary"
        type="button"
      >
        <i
          data-lucide="refresh-cw"
          aria-hidden="true"
        ></i>

        <span>Actualizar</span>
      </button>

      <button
        id="print-report-button"
        class="button button--secondary"
        type="button"
        disabled
      >
        <i
          data-lucide="printer"
          aria-hidden="true"
        ></i>

        Imprimir / PDF
      </button>

      <button
        id="send-report-button"
        class="button button--primary"
        type="button"
        disabled
      >
        <i
          data-lucide="mail"
          aria-hidden="true"
        ></i>

        <span>Enviar por correo</span>
      </button>
    `,

    content: `
      <div
        id="report-feedback"
        class="dashboard-feedback"
        role="status"
        aria-live="polite"
      >
        Generando reporte...
      </div>

      <div
        id="report-delivery-feedback"
        class="dashboard-feedback"
        role="status"
        aria-live="polite"
        hidden
      ></div>

      <div
        id="report-content"
        class="page-sections"
        aria-busy="true"
      ></div>

      ${renderDeliveryInformation()}
    `
  });
}

// ========================================
// MONTAJE DE LA PÁGINA
// ========================================

export function mountReports(container) {
  const find = (selector) =>
    container.querySelector(selector);

  const refreshButton =
    find("#refresh-report-button");

  const printButton =
    find("#print-report-button");

  const sendButton =
    find("#send-report-button");

  const feedback =
    find("#report-feedback");

  const deliveryFeedback =
    find("#report-delivery-feedback");

  const content =
    find("#report-content");

  const events =
    new AbortController();

  const eventOptions = {
    signal: events.signal
  };

  let disposed = false;
  let loading = false;
  let sending = false;
  let hasReport = false;
  let emailDisabled = false;

  let requestController = null;

  let retryAt = 0;
  let countdownTimer = null;

  function setFeedback(
    element,
    message,
    status
  ) {
    element.textContent = message;
    element.dataset.status = status;
    element.hidden = !message;
  }

  // ========================================
  // CONTROLES
  // ========================================

  function getRetrySeconds() {
    return Math.max(
      0,

      Math.ceil(
        (retryAt - Date.now()) / 1000
      )
    );
  }

  function updateControls() {
    const seconds =
      getRetrySeconds();

    refreshButton.disabled =
      loading || sending;

    printButton.disabled =
      !hasReport || loading || sending;

    sendButton.disabled =
      !hasReport ||
      loading ||
      sending ||
      emailDisabled ||
      seconds > 0;

    refreshButton.querySelector("span")
      .textContent = loading
        ? "Generando..."
        : "Actualizar";

    sendButton.querySelector("span")
      .textContent = sending

        ? "Enviando..."

        : emailDisabled

          ? "Correo deshabilitado"

          : seconds > 0

            ? `Esperar ${seconds} s`

            : "Enviar por correo";

    content.setAttribute(
      "aria-busy",
      String(loading)
    );
  }

  // ========================================
  // CONTROL DE ESPERA
  // ========================================

  function startCooldown(seconds) {
    retryAt = Date.now() +
      Math.max(1, seconds) * 1000;

    if (countdownTimer !== null) {
      clearInterval(countdownTimer);
    }

    updateControls();

    countdownTimer = setInterval(
      () => {
        updateControls();

        if (getRetrySeconds() === 0) {
          clearInterval(countdownTimer);
          countdownTimer = null;
        }
      },
      1000
    );
  }

  // ========================================
  // GENERAR REPORTE
  // ========================================

  async function loadReport() {
    if (
      disposed ||
      loading ||
      sending
    ) {
      return;
    }

    loading = true;

    requestController =
      new AbortController();

    const controller =
      requestController;

    updateControls();

    setFeedback(
      feedback,
      "Generando reporte diario...",
      "loading"
    );

    try {
      const result = await getDailyReport({
        signal: controller.signal
      });

      if (
        disposed ||
        controller.signal.aborted
      ) {
        return;
      }

      const html =
        renderReportDocument(result);

      content.innerHTML = html;

      hasReport = true;

      setFeedback(
        feedback,
        "",
        "success"
      );

      initializeIcons();

    } catch (error) {
      if (
        disposed ||
        controller.signal.aborted
      ) {
        return;
      }

      const message = hasReport

        ? "No fue posible actualizar el reporte. Se conserva el reporte anterior."

        : "No fue posible generar el reporte.";

      setFeedback(
        feedback,

        `${message} ${error.message ?? ""}`,

        "error"
      );

    } finally {
      requestController = null;
      loading = false;

      if (!disposed) {
        updateControls();
      }
    }
  }

  // ========================================
  // ENVIAR REPORTE POR CORREO
  // ========================================

  async function handleSendReport() {
    if (
      disposed ||
      loading ||
      sending ||
      !hasReport ||
      emailDisabled ||
      getRetrySeconds() > 0
    ) {
      return;
    }

    const confirmed = window.confirm(
      "¿Deseas generar y enviar un reporte diario actualizado al correo configurado en AgroSmart?"
    );

    if (!confirmed) {
      return;
    }

    sending = true;

    updateControls();

    setFeedback(
      deliveryFeedback,
      "Generando y enviando el reporte por correo...",
      "loading"
    );

    try {
      const result =
        await sendDailyReport();

      if (disposed) {
        return;
      }

      if (
        result.data?.reportType !== "daily" ||
        result.data?.deliveryStatus !== "accepted"
      ) {
        throw new Error(
          "No se pudo confirmar la aceptación del envío."
        );
      }

      setFeedback(
        deliveryFeedback,

        `${result.data.message ?? "El proveedor aceptó el envío."} Fecha: ${formatDateTime(
          result.data.acceptedAt
        )}. La aceptación no garantiza la entrega en la bandeja de entrada.`,

        "success"
      );

      startCooldown(60);

    } catch (error) {
      if (disposed) {
        return;
      }

      if (
        error.code === "EMAIL_DISABLED"
      ) {
        emailDisabled = true;
      }

      if (
        error.code === "EMAIL_RATE_LIMIT"
      ) {
        startCooldown(
          error.retryAfterSeconds ?? 60
        );
      }

      if (
        error.code === "NETWORK_ERROR" ||
        error.code === "REQUEST_TIMEOUT"
      ) {
        startCooldown(60);
      }

      const message =
        error.code === "NETWORK_ERROR" ||
        error.code === "REQUEST_TIMEOUT"

          ? "No fue posible confirmar el resultado del envío. Verifica tu correo antes de intentar nuevamente."

          : error.message ??
            "No fue posible enviar el reporte.";

      setFeedback(
        deliveryFeedback,
        message,
        "error"
      );

    } finally {
      sending = false;

      if (!disposed) {
        updateControls();
      }
    }
  }

  // ========================================
  // EVENTOS
  // ========================================

  refreshButton.addEventListener(
    "click",
    () => void loadReport(),
    eventOptions
  );

  printButton.addEventListener(
    "click",
    () => window.print(),
    eventOptions
  );

  sendButton.addEventListener(
    "click",
    () => void handleSendReport(),
    eventOptions
  );

  // Navegación entre alertas y
  // recomendaciones relacionadas.
  content.addEventListener(
    "click",

    (event) => {
      const button =
        event.target.closest(
          "[data-scroll-target]"
        );

      if (!button) {
        return;
      }

      const target =
        document.getElementById(
          button.dataset.scrollTarget
        );

      if (
        target &&
        content.contains(target)
      ) {
        target.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    },

    eventOptions
  );

  // Generar el reporte al entrar a la página.
  void loadReport();

  return function cleanup() {
    disposed = true;

    events.abort();

    requestController?.abort();

    if (countdownTimer !== null) {
      clearInterval(countdownTimer);
    }
  };
}