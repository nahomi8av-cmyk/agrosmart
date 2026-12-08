import {
  renderPageShell
} from "../components/page-shell.js";

import {
  renderMetricCard
} from "../components/metric-card.js";

import {
  renderStationOverview
} from "../components/station-overview.js";

import {
  renderStatusBadge
} from "../components/status-badge.js";

import {
  renderRainfall
} from "./dashboard.js";

import {
  escapeHtml,
  initializeIcons
} from "../core/utils.js";

import {
  formatDateTime
} from "../core/formatters.js";

import {
  getDashboard
} from "../core/api.js";

import {
  createPolling
} from "../core/polling.js";

// ========================================
// CONFIGURACIÓN DE ESTACIONES
// ========================================

export const MONITORING_CONFIG = Object.freeze({
  soil: {
    title: "Estación de suelo",
    description:
      "Monitorea las condiciones físicas y químicas del sustrato de tu planta.",

    path: "/soil",

    groups: [
      {
        title: "Condiciones físicas",
        description:
          "Temperatura y humedad del sustrato.",
        icon: "thermometer",

        variables: [
          "soilTemperature",
          "soilMoisture"
        ]
      },

      {
        title: "Condiciones químicas",
        description:
          "Acidez y conductividad eléctrica del suelo.",
        icon: "flask-conical",

        variables: [
          "ph",
          "electricalConductivity"
        ]
      },

      {
        title: "Macronutrientes",
        description:
          "Concentraciones registradas de nitrógeno, fósforo y potasio.",
        icon: "sprout",

        variables: [
          "nitrogen",
          "phosphorus",
          "potassium"
        ]
      }
    ]
  },

  weather: {
    title: "Estación meteorológica",

    description:
      "Consulta las condiciones ambientales registradas por la estación exterior.",

    path: "/weather",

    groups: [
      {
        title: "Condiciones ambientales",
        description:
          "Temperatura y humedad del entorno exterior.",
        icon: "cloud-sun",

        variables: [
          "airTemperature",
          "airHumidity"
        ]
      },

      {
        title: "Condiciones del viento",
        description:
          "Velocidad y dirección registradas por la estación.",
        icon: "wind",

        variables: [
          "windSpeed",
          "windDirection"
        ]
      },

      {
        title: "Precipitación",
        description:
          "Precipitación registrada por el sensor.",
        icon: "cloud-rain",

        variables: [
          "rainfall"
        ]
      },

      {
        title: "Iluminación",
        description:
          "Luminosidad ambiental registrada.",
        icon: "sun",

        variables: [
          "luminosity"
        ]
      }
    ]
  }
});

const VARIABLE_LABELS = Object.freeze({
  airTemperature: "Temperatura ambiental",
  airHumidity: "Humedad ambiental",
  windSpeed: "Velocidad del viento",
  windDirection: "Dirección del viento",
  rainfall: "Precipitación",
  rainfallLastHour: "Acumulado horario",
  rainfallLastDay: "Acumulado diario",
  luminosity: "Luminosidad"
});

// ========================================
// MEDICIONES DE LA ESTACIÓN
// ========================================

export function getStationMeasurements(
  data,
  stationType
) {
  const config =
    MONITORING_CONFIG[stationType];

  const snapshot =
    data[stationType];

  const variables = config.groups.flatMap(
    (group) => group.variables
  );

  return variables.map((variable) => {
    const assessment =
      data.analysis.assessments.find(
        (item) =>
          item.stationType === stationType &&
          item.variable === variable
      );

    return {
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
    };
  });
}

// ========================================
// ALERTAS Y RECOMENDACIONES RELACIONADAS
// ========================================

export function getStationInsights(
  data,
  stationType
) {
  const stationId =
    data[stationType].availability.stationId;

  const alerts = data.analysis.alerts.filter(
    (alert) => {
      // Alertas específicas de la estación.
      if (alert.category === stationType) {
        return true;
      }

      // Alertas combinadas y técnicas que
      // contienen evidencias de esta estación.
      if (
        alert.evidence.some(
          (item) =>
            item.stationType === stationType
        )
      ) {
        return true;
      }

      // Algunas alertas técnicas no contienen
      // evidencias porque no existe una lectura.
      //
      // El backend construye sus IDs mediante:
      // ruleId:scopeId
      if (
        alert.category === "station" ||
        alert.category === "combined"
      ) {
        const scopes =
          alert.id.split(":").slice(1);

        return scopes.includes(stationId);
      }

      return false;
    }
  );

  const alertIds = new Set(
    alerts.map((alert) => alert.id)
  );

  const recommendationIds = new Set(
    alerts.flatMap(
      (alert) => alert.recommendationIds
    )
  );

  const recommendations =
    data.analysis.recommendations.filter(
      (item) =>
        recommendationIds.has(item.id) ||
        item.relatedAlertIds.some(
          (id) => alertIds.has(id)
        )
    );

  return {
    alerts,
    recommendations
  };
}

// ========================================
// AVISOS SOBRE LA FUENTE Y REFERENCIAS
// ========================================

function renderSourceNotice(
  analysis,
  source
) {
  if (source === "mock") {
    return `
      <div class="dashboard-demo-notice">
        <i
          data-lucide="info"
          aria-hidden="true"
        ></i>

        <div>
          <strong>Datos simulados</strong>

          <p>
            Las mediciones proceden de una simulación.
            Las referencias de demostración no
            constituyen rangos agronómicos validados.
          </p>
        </div>
      </div>
    `;
  }

  if (analysis.referenceMode === "unavailable") {
    return `
      <div class="monitoring-notice">
        <i
          data-lucide="info"
          aria-hidden="true"
        ></i>

        <div>
          <strong>
            Referencias agronómicas no disponibles
          </strong>

          <p>
            Las mediciones pueden consultarse,
            pero no es posible determinar si
            sus valores son adecuados para la planta.
          </p>
        </div>
      </div>
    `;
  }
  if (analysis.referenceMode === "validated") {
  return `
    <div class="monitoring-notice">

      <i
        data-lucide="info"
        aria-hidden="true"
      ></i>

      <div>
        <strong>
          Referencias agronómicas parciales
        </strong>

        <p>
          La planta monitoreada es una cebolla
          (Allium cepa). Solamente se evalúan
          las variables que cuentan con
          referencias compatibles.
        </p>
      </div>

    </div>
  `;
}

  return "";
}

// ========================================
// LIMITACIONES METEOROLÓGICAS
// ========================================

function renderWeatherContext(snapshot) {
  const reading = snapshot.reading;
  const metadata = reading?.metadata ?? {};

  const ambiguousVariables =
    Array.isArray(metadata.ambiguousZeroVariables)
      ? metadata.ambiguousZeroVariables
      : [];

  const speed =
    reading?.measurements.windSpeed;

  const isCalm =
    reading?.quality.windSpeed === "valid" &&
    speed === 0;

  return `
    <section class="card monitoring-context">
      <div class="card-header">
        <div>
          <h2 class="card-title">
            Contexto de las mediciones
          </h2>

          <p class="card-description">
            Consideraciones para interpretar
            la información meteorológica
          </p>
        </div>

        <i
          data-lucide="info"
          aria-hidden="true"
        ></i>
      </div>

      <p>
        Las mediciones corresponden al entorno
        de la estación meteorológica exterior.
        No necesariamente representan el
        microclima específico de la planta.
      </p>

      ${
        ambiguousVariables.length > 0
          ? `
            <div class="monitoring-notice monitoring-notice--warning">
              <i
                data-lucide="triangle-alert"
                aria-hidden="true"
              ></i>

              <div>
                <strong>Lecturas ambiguas</strong>

                <p>
                  Algunos valores fueron invalidados
                  porque el sensor puede registrar cero
                  cuando falla una medición.
                </p>

                <p>
                  Variables afectadas:
                  ${escapeHtml(
                    ambiguousVariables.map(
                      (variable) =>
                        VARIABLE_LABELS[variable] ??
                        variable
                    ).join(", ")
                  )}.
                </p>

                <p>
                  Estos valores no representan ceros
                  confirmados.
                </p>
              </div>
            </div>
          `
          : ""
      }

      ${
        isCalm
          ? `
            <div class="monitoring-notice">
              <i
                data-lucide="wind"
                aria-hidden="true"
              ></i>

              <p>
                La velocidad registrada indica calma.
                La dirección del viento puede no ser
                representativa de un flujo de aire.
              </p>
            </div>
          `
          : ""
      }
    </section>
  `;
}

// ========================================
// GRUPOS DE MEDICIONES
// ========================================

function renderMeasurementGroup(
  group,
  measurements
) {
  const items = group.variables.map(
    (variable) =>
      measurements.find(
        (item) =>
          item.variable === variable
      )
  ).filter(Boolean);

  return `
    <section class="station-measurement-section">
      <div class="section-heading">
        <div class="section-heading-identity">

          <div class="section-heading-icon">
            <i
              data-lucide="${group.icon}"
              aria-hidden="true"
            ></i>
          </div>

          <div>
            <h2>
              ${escapeHtml(group.title)}
            </h2>

            <p class="card-description">
              ${escapeHtml(group.description)}
            </p>
          </div>

        </div>
      </div>

      <div class="metric-grid station-metric-grid">
        ${items.map(renderMetricCard).join("")}
      </div>
    </section>
  `;
}

// ========================================
// ALERTAS
// ========================================

function renderStationAlerts(
  alerts,
  availability
) {
  const emptyMessage =
    availability.status === "available"

      ? "No se generaron alertas relacionadas con esta estación en el análisis actual."

      : "No hay alertas relacionadas disponibles. Esto no garantiza que las condiciones de la estación sean adecuadas.";

  return `
    <section class="card station-alert-section">
      <div class="card-header">
        <div>
          <h2 class="card-title">
            Alertas relacionadas
          </h2>

          <p class="card-description">
            ${alerts.length} alertas del análisis actual
          </p>
        </div>

        <a
          class="text-link"
          href="#/alerts"
        >
          Ver análisis completo

          <i
            data-lucide="arrow-up-right"
            aria-hidden="true"
          ></i>
        </a>
      </div>

      <div class="dashboard-alert-list">
        ${
          alerts.length > 0

            ? alerts.map((alert) => `
                <article class="dashboard-alert">

                  <div class="dashboard-alert-icon">
                    <i
                      data-lucide="triangle-alert"
                      aria-hidden="true"
                    ></i>
                  </div>

                  <div class="dashboard-alert-content">

                    <div class="station-alert-heading">
                      <h3>
                        ${escapeHtml(alert.title)}
                      </h3>

                      ${renderStatusBadge(alert.severity)}
                    </div>

                    <p class="dashboard-alert-description">
                      ${escapeHtml(alert.description)}
                    </p>

                  </div>
                </article>
              `).join("")

            : `<p>${escapeHtml(emptyMessage)}</p>`
        }
      </div>
    </section>
  `;
}

// ========================================
// RECOMENDACIONES
// ========================================

function renderStationRecommendations(
  recommendations
) {
  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">
            Recomendaciones relacionadas
          </h2>

          <p class="card-description">
            Sugerencias generadas por el motor inteligente
          </p>
        </div>
      </div>

      <div class="recommendation-grid">
        ${
          recommendations.length > 0

            ? recommendations.map((item) => `
                <article class="dashboard-recommendation">

                  <div class="recommendation-icon">
                    <i
                      data-lucide="lightbulb"
                      aria-hidden="true"
                    ></i>
                  </div>

                  <div class="recommendation-content">
                    <h3>
                      ${escapeHtml(item.title)}
                    </h3>

                    <p>
                      ${escapeHtml(item.description)}
                    </p>

                    ${
                      item.reason
                        ? `<p>${escapeHtml(item.reason)}</p>`
                        : ""
                    }

                    ${renderStatusBadge(item.priority)}
                  </div>

                </article>
              `).join("")

            : "<p>No se generaron recomendaciones relacionadas.</p>"
        }
      </div>
    </section>
  `;
}

// ========================================
// ACCESO AL HISTORIAL
// ========================================

function renderHistoryAccess(stationType) {
  return `
    <section class="agrobot-banner">
      <div class="agrobot-banner-icon">
        <i
          data-lucide="chart-no-axes-combined"
          aria-hidden="true"
        ></i>
      </div>

      <div class="agrobot-banner-content">
        <span class="agrobot-banner-label">
          Análisis histórico
        </span>

        <h2>
          ${
            stationType === "soil"
              ? "Conoce la evolución de tu suelo"
              : "Conoce la evolución del ambiente"
          }
        </h2>

        <p>
          Consulta el comportamiento de las variables
          y sus estadísticas a lo largo del tiempo.
        </p>
      </div>

      <a
        class="button button--primary"
        href="#/history"
      >
        <i
          data-lucide="chart-line"
          aria-hidden="true"
        ></i>

        Consultar historial
      </a>
    </section>
  `;
}

// ========================================
// CONTENIDO CONSOLIDADO
// ========================================

export function renderMonitoringContent(
  stationType,
  result
) {
  const {
    data,
    meta
  } = result;

  const config =
    MONITORING_CONFIG[stationType];

  const snapshot =
    data[stationType];

  const measurements =
    getStationMeasurements(
      data,
      stationType
    );

  const {
    alerts,
    recommendations
  } = getStationInsights(
    data,
    stationType
  );

  const metadata =
    snapshot.reading?.metadata ?? {};

  const station = {
    id:
      snapshot.availability.stationId,

    name:
      config.title,

    path:
      config.path,

    status:
      snapshot.availability.status,

    measuredAt:
      snapshot.availability.lastMeasuredAt,

    ageSeconds:
      snapshot.availability.ageSeconds,

    estimated:
      metadata.measuredAtEstimated === true ||
      metadata.timestampApproximation === true
  };

  return `
    ${renderSourceNotice(
      data.analysis,
      meta.source
    )}

    ${renderStationOverview({
      station,
      measurements
    })}

    ${
      stationType === "weather"
        ? renderWeatherContext(snapshot)
        : ""
    }

    ${config.groups.map(
      (group) => renderMeasurementGroup(
        group,
        measurements
      )
    ).join("")}

    ${
      stationType === "weather"
        ? renderRainfall(snapshot)
        : ""
    }

    ${renderStationAlerts(
      alerts,
      snapshot.availability
    )}

    ${renderStationRecommendations(
      recommendations
    )}

    ${renderHistoryAccess(stationType)}
  `;
}

// ========================================
// ESTRUCTURA INICIAL
// ========================================

export function renderMonitoringPage(
  stationType
) {
  const config =
    MONITORING_CONFIG[stationType];

  return renderPageShell({
    title: config.title,

    description:
      config.description,

    actions: `
      <div class="dashboard-updated">
        <i
          data-lucide="calendar-clock"
          aria-hidden="true"
        ></i>

        <div>
          <span id="monitoring-source">
            Consultando fuente
          </span>

          <strong id="monitoring-updated-at">
            Sin actualización
          </strong>
        </div>
      </div>

      <a
        class="button button--secondary"
        href="#/history"
      >
        <i
          data-lucide="chart-line"
          aria-hidden="true"
        ></i>

        Ver historial
      </a>

      <button
        id="monitoring-refresh-button"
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
        id="monitoring-feedback"
        class="dashboard-feedback"
        role="status"
        aria-live="polite"
      >
        Consultando mediciones...
      </div>

      <div
        id="monitoring-content"
        class="page-sections"
        aria-busy="true"
      ></div>
    `
  });
}

// ========================================
// MONTAJE Y ACTUALIZACIÓN
// ========================================

export function mountMonitoringPage(
  container,
  stationType
) {
  const content = container.querySelector(
    "#monitoring-content"
  );

  const feedback = container.querySelector(
    "#monitoring-feedback"
  );

  const updatedAt = container.querySelector(
    "#monitoring-updated-at"
  );

  const source = container.querySelector(
    "#monitoring-source"
  );

  const refreshButton = container.querySelector(
    "#monitoring-refresh-button"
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

  function setFeedback(
    message,
    status
  ) {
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

        const html =
          renderMonitoringContent(
            stationType,
            result
          );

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

          ? "No fue posible actualizar la estación. Se conservan los últimos datos consultados, que podrían estar desactualizados."

          : "No fue posible consultar la estación. Verifica la conexión e intenta nuevamente.";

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

  function handlePageHide() {
    polling.stop();
  }

  function handlePageShow() {
    if (!disposed) {
      polling.start();
    }
  }

  refreshButton.addEventListener(
    "click",
    handleRefresh
  );

  window.addEventListener(
    "pagehide",
    handlePageHide
  );

  window.addEventListener(
    "pageshow",
    handlePageShow
  );

  polling.start();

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