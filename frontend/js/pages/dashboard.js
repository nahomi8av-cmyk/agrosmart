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
  initializeIcons
} from "../core/utils.js";

import {
  formatDateTime,
  formatMeasurement,
  formatMeasurementDate,
  formatAge
} from "../core/formatters.js";

import {
  getDashboard
} from "../core/api.js";

import {
  createPolling
} from "../core/polling.js";

// ========================================
// CONFIGURACIÓN VISUAL
// ========================================

const OVERALL_STATUS = Object.freeze({
  normal: {
    label: "Condiciones normales",
    icon: "sprout"
  },

  attention: {
    label: "Requiere atención",
    icon: "triangle-alert"
  },

  critical: {
    label: "Condiciones críticas",
    icon: "circle-alert"
  },

  insufficient_data: {
    label: "Información insuficiente",
    icon: "info"
  }
});

const STATIONS = Object.freeze([
  {
    type: "soil",
    name: "Estación de suelo",
    path: "/soil",
    icon: "sprout",

    variables: [
      "soilTemperature",
      "soilMoisture",
      "ph",
      "electricalConductivity",
      "nitrogen",
      "phosphorus",
      "potassium"
    ]
  },

  {
    type: "weather",
    name: "Estación meteorológica",
    path: "/weather",
    icon: "cloud-sun",

    variables: [
      "airTemperature",
      "airHumidity",
      "windSpeed",
      "windDirection",
      "rainfall",
      "luminosity"
    ]
  }
]);

const CATEGORY_LABELS = Object.freeze({
  soil: "Suelo",
  weather: "Meteorología",
  combined: "Condiciones combinadas",
  station: "Disponibilidad de estaciones"
});

// ========================================
// ESTADO GENERAL
// ========================================

function renderOverview(analysis) {
  const status = Object.hasOwn(
    OVERALL_STATUS,
    analysis.overallStatus
  )
    ? analysis.overallStatus
    : "insufficient_data";

  const config =
    OVERALL_STATUS[status];

  const referenceBadge =
    analysis.referenceMode === "demo"

      ? renderStatusBadge(
          "info",
          "Referencias de demostración"
        )

      : analysis.referenceMode === "validated"

        ? renderStatusBadge(
            "available",
            "Referencias validadas"
          )

        : renderStatusBadge(
            "no_reference",
            "Sin referencias agronómicas validadas"
          );

  return `
    <section
      class="dashboard-overview"
      data-overall-status="${status}"
      aria-label="Estado general de la planta"
    >
      <div class="overview-main">
        <div class="overview-icon">
          <i
            data-lucide="${config.icon}"
            aria-hidden="true"
          ></i>
        </div>

        <div>
          <p class="overview-eyebrow">
            Estado general de la planta
          </p>

          <h2 class="overview-title">
            ${escapeHtml(config.label)}
          </h2>

          <p class="overview-description">
            ${escapeHtml(analysis.summary)}
          </p>

          <div class="overview-badges">
            ${renderStatusBadge(status)}
            ${renderStatusBadge(analysis.dataStatus)}
            ${referenceBadge}
          </div>
        </div>
      </div>

      <div class="overview-stats">
        <a class="overview-stat" href="#/alerts">
          <span class="overview-stat-value">
            ${analysis.alerts.length}
          </span>

          <span>Alertas</span>
        </a>

        <a class="overview-stat" href="#/alerts">
          <span class="overview-stat-value">
            ${analysis.recommendations.length}
          </span>

          <span>Recomendaciones</span>
        </a>
      </div>
    </section>
  `;
}

// ========================================
// DISPONIBILIDAD DE ESTACIONES
// ========================================

function renderStationCard(
  station,
  snapshot
) {
  const {
    availability,
    reading
  } = snapshot;

  const statusLabels = {
    available: "Disponible",
    stale: "Desactualizada",
    unavailable: "Sin datos",
    error: "Error de consulta"
  };

  return `
    <a
      class="station-card"
      href="#${station.path}"
    >
      <div class="station-card-icon">
        <i
          data-lucide="${station.icon}"
          aria-hidden="true"
        ></i>
      </div>

      <div class="station-card-content">
        <h3>${escapeHtml(station.name)}</h3>

        <p class="station-card-meta">
          ${escapeHtml(availability.stationId)}
          ·
          ${station.variables.length} variables
        </p>

        <p class="station-card-time">
          Última medición:
          ${escapeHtml(formatMeasurementDate(reading))}
        </p>

        <p class="station-card-time">
          ${escapeHtml(formatAge(availability.ageSeconds))}
        </p>
      </div>

      <div class="station-card-actions">
        ${renderStatusBadge(
          availability.status,
          statusLabels[availability.status]
        )}

        <i
          data-lucide="chevron-right"
          class="station-card-arrow"
          aria-hidden="true"
        ></i>
      </div>
    </a>
  `;
}

function renderStations(data) {
  return `
    <section
      class="station-grid"
      aria-label="Estaciones de monitoreo"
    >
      ${STATIONS.map((station) =>
        renderStationCard(
          station,
          data[station.type]
        )
      ).join("")}
    </section>
  `;
}

// ========================================
// MEDICIONES POR ESTACIÓN
// ========================================

function renderMeasurements(
  station,
  snapshot,
  assessments
) {
  const readings =
    station.variables.map((variable) => {
      const assessment =
        assessments.find(
          (item) =>
            item.stationType === station.type &&
            item.variable === variable
        );

      return renderMetricCard({
        variable,

        value:
          assessment?.value ?? null,

        unit:
          assessment?.unit ?? null,

        status:
          assessment?.status ?? "no_data",

        measuredAt:
          assessment?.measuredAt ?? null,

        reference:
          assessment?.reference ?? null,

        message:
          assessment?.message ?? null,

        metadata:
          snapshot.reading?.metadata ?? null
      });
    });

  const title =
    station.type === "soil"
      ? "Condiciones del suelo"
      : "Condiciones meteorológicas";

  return `
    <section aria-label="${title}">
      <div class="section-heading">
        <h2>${title}</h2>

        <a
          class="text-link"
          href="#${station.path}"
        >
          Ver estación

          <i
            data-lucide="arrow-up-right"
            aria-hidden="true"
          ></i>
        </a>
      </div>

      <div class="metric-grid">
        ${readings.join("")}
      </div>
    </section>
  `;
}

// ========================================
// ACUMULADOS DE PRECIPITACIÓN
// ========================================

export function renderRainfall(snapshot) {
  const reading = snapshot.reading;

  const metadata = reading?.metadata;

  if (!metadata) {
    return "";
  }

  const hasLastHour =
    Number.isFinite(
      metadata.rainfallLastHour
    );

  const hasLastDay =
    Number.isFinite(
      metadata.rainfallLastDay
    );

  if (!hasLastHour && !hasLastDay) {
    return "";
  }

  const unit =
    metadata.rainfallAccumulationUnit ?? null;

  const rolling =
    metadata.rainfallMode === "interval";

  const hourLabel = rolling
    ? "Acumulado de la última hora"
    : "Acumulado horario informado";

  const dayLabel = rolling
    ? "Acumulado de las últimas 24 horas"
    : "Acumulado diario informado";

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">
            Acumulados de precipitación
          </h2>

          <p class="card-description">
            Valores proporcionados por la estación
          </p>
        </div>

        ${renderStatusBadge(
          snapshot.availability.status
        )}
      </div>

      <div class="dashboard-rainfall-grid">
        ${
          hasLastHour
            ? `
              <div class="chart-statistic">
                <span>${hourLabel}</span>

                <strong class="tabular-numbers">
                  ${escapeHtml(formatMeasurement(
                    metadata.rainfallLastHour,
                    unit
                  ))}
                </strong>

                ${
                  metadata.rainfallLastHourComplete === false
                    ? "<span>Acumulado incompleto</span>"
                    : ""
                }
              </div>
            `
            : ""
        }

        ${
          hasLastDay
            ? `
              <div class="chart-statistic">
                <span>${dayLabel}</span>

                <strong class="tabular-numbers">
                  ${escapeHtml(formatMeasurement(
                    metadata.rainfallLastDay,
                    unit
                  ))}
                </strong>

                ${
                  metadata.rainfallLastDayComplete === false
                    ? "<span>Acumulado incompleto</span>"
                    : ""
                }
              </div>
            `
            : ""
        }
      </div>

      <p class="card-description">
        ${
          rolling
            ? "Acumulados de ventanas móviles de tiempo."

            : "Se conserva el significado informado por la estación. No se interpreta como lluvia total de las últimas 24 horas ni se presupone un horario de reinicio."
        }
      </p>
    </section>
  `;
}

// ========================================
// ALERTAS ACTUALES
// ========================================

function renderAlertItem(alert) {
  return `
    <article class="dashboard-alert">
      <div class="dashboard-alert-icon">
        <i
          data-lucide="triangle-alert"
          aria-hidden="true"
        ></i>
      </div>

      <div class="dashboard-alert-content">
        <div class="dashboard-alert-header">
          <h3>${escapeHtml(alert.title)}</h3>

          ${renderStatusBadge(alert.severity)}
        </div>

        <p class="dashboard-alert-category">
          ${escapeHtml(
            CATEGORY_LABELS[alert.category] ??
            alert.category
          )}
        </p>

        <p class="dashboard-alert-description">
          ${escapeHtml(alert.description)}
        </p>
      </div>
    </article>
  `;
}

function renderAlerts(analysis) {
  // Las alertas ya vienen ordenadas por
  // importancia desde el motor inteligente.
  const alerts =
    analysis.alerts.slice(0, 3);

  const hasEnoughInformation =
    analysis.overallStatus === "normal" &&
    analysis.dataStatus === "complete";

  const emptyMessage = hasEnoughInformation
    ? "No se identificaron alertas en el análisis actual."
    : "No se generaron alertas, pero la información disponible no permite asegurar que las condiciones sean adecuadas.";

  return `
    <section class="card dashboard-alerts">
      <div class="card-header">
        <div>
          <h2 class="card-title">
            Alertas actuales
          </h2>

          <p class="card-description">
            ${analysis.alerts.length} alertas generadas
          </p>
        </div>

        <a class="text-link" href="#/alerts">
          Ver todas

          <i
            data-lucide="arrow-up-right"
            aria-hidden="true"
          ></i>
        </a>
      </div>

      <div class="dashboard-alert-list">
        ${
          alerts.length > 0
            ? alerts.map(renderAlertItem).join("")
            : `<p>${escapeHtml(emptyMessage)}</p>`
        }
      </div>
    </section>
  `;
}

// ========================================
// RECOMENDACIONES
// ========================================

function renderRecommendationItem(item) {
  return `
    <article class="dashboard-recommendation">
      <div class="recommendation-icon">
        <i
          data-lucide="lightbulb"
          aria-hidden="true"
        ></i>
      </div>

      <div class="recommendation-content">
        <h3>${escapeHtml(item.title)}</h3>

        <p>${escapeHtml(item.description)}</p>

        ${
          item.reason
            ? `<p>${escapeHtml(item.reason)}</p>`
            : ""
        }

        ${renderStatusBadge(item.priority)}
      </div>
    </article>
  `;
}

function renderRecommendations(analysis) {
  const priority = {
    high: 0,
    medium: 1,
    low: 2
  };

  const recommendations = [
    ...analysis.recommendations
  ]
    .sort((a, b) =>
      (priority[a.priority] ?? 3) -
      (priority[b.priority] ?? 3)
    )
    .slice(0, 3);

  return `
    <section class="card dashboard-recommendations">
      <div class="card-header">
        <div>
          <h2 class="card-title">
            Recomendaciones del sistema experto
          </h2>

          <p class="card-description">
            Recomendaciones principales
          </p>
        </div>

        <a class="text-link" href="#/alerts">
          Ver recomendaciones

          <i
            data-lucide="arrow-up-right"
            aria-hidden="true"
          ></i>
        </a>
      </div>

      <div class="recommendation-grid">
        ${
          recommendations.length > 0

            ? recommendations
                .map(renderRecommendationItem)
                .join("")

            : "<p>No se generaron recomendaciones en el análisis actual.</p>"
        }
      </div>
    </section>
  `;
}

// ========================================
// ACCESO AL HISTORIAL
// ========================================

function renderHistoryLink() {
  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">
            Comportamiento histórico
          </h2>

          <p class="card-description">
            Consulta la evolución de las mediciones
            y sus estadísticas.
          </p>
        </div>

        <a class="text-link" href="#/history">
          Ver historial

          <i
            data-lucide="arrow-up-right"
            aria-hidden="true"
          ></i>
        </a>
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
        <i
          data-lucide="bot-message-square"
          aria-hidden="true"
        ></i>
      </div>

      <div class="agrobot-banner-content">
        <span class="agrobot-banner-label">
          Asistente inteligente
        </span>

        <h2>
          ¿Tienes preguntas sobre tu planta?
        </h2>

        <p>
          Comprende tus mediciones y consulta
          recomendaciones con AgroBot.
        </p>
      </div>

      <a
        class="button button--primary"
        href="#/chatbot"
      >
        <i
          data-lucide="message-circle"
          aria-hidden="true"
        ></i>

        Consultar AgroBot
      </a>
    </section>
  `;
}

// ========================================
// CONTENIDO DEL DASHBOARD
// ========================================

export function renderDashboardContent({
  data,
  meta
}) {
  const analysis = data.analysis;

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
                Las mediciones y referencias de
                demostración no representan una
                evaluación agronómica real.
              </p>
            </div>
          </div>
        `
        : ""
    }

    ${renderOverview(analysis)}

    ${renderStations(data)}

    ${STATIONS.map((station) =>
      renderMeasurements(
        station,
        data[station.type],
        analysis.assessments
      )
    ).join("")}

    ${renderRainfall(data.weather)}

    ${renderAlerts(analysis)}

    ${renderRecommendations(analysis)}

    ${renderHistoryLink()}

    ${renderAgroBotBanner()}
  `;
}

// ========================================
// ESTRUCTURA INICIAL
// ========================================

export function renderDashboard() {
  return renderPageShell({
    title: "Resumen de monitoreo",

    description:
      "Consulta las condiciones de tu planta y su entorno.",

    actions: `
      <div class="dashboard-updated">
        <i
          data-lucide="calendar-clock"
          aria-hidden="true"
        ></i>

        <div>
          <span id="dashboard-source">
            Consultando fuente
          </span>

          <strong id="dashboard-updated-at">
            Sin actualización
          </strong>
        </div>
      </div>

      <button
        id="dashboard-refresh-button"
        class="button button--secondary"
        type="button"
      >
        <i
          data-lucide="refresh-cw"
          aria-hidden="true"
        ></i>

        <span>Actualizar</span>
      </button>
    `,

    content: `
      <div
        id="dashboard-feedback"
        class="dashboard-feedback"
        role="status"
        aria-live="polite"
      >
        Consultando mediciones...
      </div>

      <div
        id="dashboard-content"
        class="page-sections"
        aria-busy="true"
      ></div>
    `
  });
}

// ========================================
// MONTAJE Y ACTUALIZACIÓN
// ========================================

export function mountDashboard(container) {
  const content = container.querySelector(
    "#dashboard-content"
  );

  const feedback = container.querySelector(
    "#dashboard-feedback"
  );

  const updatedAt = container.querySelector(
    "#dashboard-updated-at"
  );

  const source = container.querySelector(
    "#dashboard-source"
  );

  const refreshButton = container.querySelector(
    "#dashboard-refresh-button"
  );

  let disposed = false;
  let hasData = false;

  function setLoading(loading) {
    refreshButton.disabled = loading;

    refreshButton.classList.toggle(
      "is-loading",
      loading
    );

    content.setAttribute(
      "aria-busy",
      String(loading)
    );

    refreshButton.querySelector("span")
      .textContent = loading
        ? "Actualizando..."
        : "Actualizar";
  }

  function setFeedback(message, status) {
    feedback.textContent = message;

    feedback.dataset.status = status;

    feedback.hidden = !message;
  }

  const polling = createPolling({
    async task({ signal }) {
      if (disposed) {
        return;
      }

      setLoading(true);

      setFeedback(
        hasData
          ? "Actualizando mediciones..."
          : "Consultando mediciones...",

        "loading"
      );

      try {
        const result =
          await getDashboard({
            signal
          });

        if (
          disposed ||
          signal.aborted
        ) {
          return;
        }

        // Construir primero el nuevo contenido.
        // Si ocurre un error, conservar el anterior.
        const html =
          renderDashboardContent(result);

        content.innerHTML = html;

        hasData = true;

        updatedAt.textContent =
          formatDateTime(
            result.meta.generatedAt
          );

        source.textContent =
          result.meta.source === "mock"
            ? "Modo simulación"
            : "Fuente Supabase";

        setFeedback("", "success");

        initializeIcons();

      } catch (error) {
        if (
          disposed ||
          signal.aborted
        ) {
          return;
        }

        const message = hasData
          ? "No fue posible actualizar el dashboard. Se conservan los últimos datos consultados, que podrían estar desactualizados."
          : "No fue posible cargar el dashboard. Verifica la conexión e intenta actualizar nuevamente.";

        setFeedback(
          `${message} ${error.message ?? ""}`,

          "error"
        );

      } finally {
        if (!disposed) {
          setLoading(false);
        }
      }
    }
  });

  function handleRefresh() {
    void polling.refresh();
  }

  refreshButton.addEventListener(
    "click",
    handleRefresh
  );

  // Cancelar cuando se abandona el documento.
  function handlePageHide() {
    polling.stop();
  }

  function handlePageShow() {
    if (!disposed) {
      polling.start();
    }
  }

  window.addEventListener(
    "pagehide",
    handlePageHide
  );

  window.addEventListener(
    "pageshow",
    handlePageShow
  );

  // Primera consulta y actualizaciones periódicas.
  polling.start();

  // El router ejecutará esta función cuando
  // el usuario cambie de sección.
  return function cleanup() {
    disposed = true;

    polling.stop();

    refreshButton.removeEventListener(
      "click",
      handleRefresh
    );

    window.removeEventListener(
      "pagehide",
      handlePageHide
    );

    window.removeEventListener(
      "pageshow",
      handlePageShow
    );
  };
}