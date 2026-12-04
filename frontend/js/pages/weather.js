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
  renderWindCompass
} from "../components/wind-compass.js";

import {
  escapeHtml
} from "../core/utils.js";

import {
  DEMO_STATIONS,
  DEMO_WEATHER_MEASUREMENTS,
  DEMO_ALERTS
} from "../core/demo-data.js";

// ========================================
// CONFIGURACIÓN DE LA PANTALLA
// ========================================

const weatherStation = DEMO_STATIONS.find(
  (station) => station.id === "weather-01"
);

const measurementGroups = [
  {
    title: "Condiciones ambientales",
    description:
      "Temperatura y humedad presentes en el entorno de la planta.",
    icon: "cloud-sun",
    variables: [
      "airTemperature",
      "airHumidity"
    ]
  },
  {
    title: "Condiciones del viento",
    description:
      "Velocidad y dirección del viento registradas por la estación.",
    icon: "wind",
    variables: [
      "windSpeed",
      "windDirection"
    ]
  },
  {
    title: "Precipitación e iluminación",
    description:
      "Registros de precipitación y luminosidad ambiental.",
    icon: "sun",
    variables: [
      "rainfall",
      "luminosity"
    ]
  }
];

// ========================================
// GRUPOS DE MEDICIONES
// ========================================

function renderMeasurementGroup(group) {
  const measurements = group.variables.map(
    (variable) => DEMO_WEATHER_MEASUREMENTS.find(
      (item) => item.variable === variable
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
            <h2>${escapeHtml(group.title)}</h2>

            <p class="card-description">
              ${escapeHtml(group.description)}
            </p>
          </div>

        </div>
      </div>

      <div class="metric-grid station-metric-grid">

        ${measurements.map((measurement) =>
          measurement.variable === "windDirection"
            ? renderWindCompass(measurement)
            : renderMetricCard(measurement)
        ).join("")}

      </div>

    </section>
  `;
}

// ========================================
// ALERTAS DE LA ESTACIÓN
// ========================================

function renderWeatherAlerts() {
  const alerts = DEMO_ALERTS.filter(
    (alert) =>
      alert.category === "Estación meteorológica"
  );

  return `
    <section class="card station-alert-section">

      <div class="card-header">
        <div>
          <h2 class="card-title">
            Condiciones que requieren atención
          </h2>

          <p class="card-description">
            Evaluación de las condiciones ambientales
          </p>
        </div>

        <a class="text-link" href="#/alerts">
          Ver análisis completo

          <i
            data-lucide="arrow-up-right"
            aria-hidden="true"
          ></i>
        </a>
      </div>

      <div class="dashboard-alert-list">

        ${alerts.map((alert) => `
          <article class="dashboard-alert">

            <div class="dashboard-alert-icon">
              <i
                data-lucide="${alert.icon}"
                aria-hidden="true"
              ></i>
            </div>

            <div class="dashboard-alert-content">

              <div class="station-alert-heading">
                <h3>${escapeHtml(alert.title)}</h3>

                ${renderStatusBadge(alert.severity)}
              </div>

              <p class="dashboard-alert-description">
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
// INFLUENCIA DE LAS CONDICIONES AMBIENTALES
// ========================================

function renderWeatherInformation() {
  const conditions = [
    {
      icon: "thermometer",
      name: "Temperatura",
      description:
        "Influye en el metabolismo, el crecimiento y la pérdida de agua de las plantas."
    },
    {
      icon: "droplets",
      name: "Humedad ambiental",
      description:
        "Interviene en la transpiración y el intercambio de agua con el entorno."
    },
    {
      icon: "wind",
      name: "Viento",
      description:
        "Puede favorecer la pérdida de humedad y ejercer efectos mecánicos sobre las plantas."
    },
    {
      icon: "sun",
      name: "Luminosidad",
      description:
        "La luz participa en los procesos fotosintéticos necesarios para el desarrollo vegetal."
    }
  ];

  return `
    <section class="card">

      <div class="card-header">
        <div>
          <h2 class="card-title">
            Influencia de las condiciones ambientales
          </h2>

          <p class="card-description">
            Relación general entre el ambiente y el desarrollo vegetal
          </p>
        </div>
      </div>

      <div class="nutrient-information-grid">

        ${conditions.map((condition) => `
          <article class="nutrient-information">

            <div class="nutrient-symbol">
              <i
                data-lucide="${condition.icon}"
                aria-hidden="true"
              ></i>
            </div>

            <div>
              <h3>${escapeHtml(condition.name)}</h3>

              <p>
                ${escapeHtml(condition.description)}
              </p>
            </div>

          </article>
        `).join("")}

      </div>
    </section>
  `;
}

// ========================================
// ACCESO AL HISTORIAL
// ========================================

function renderHistoryAccess() {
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

        <h2>Conoce la evolución del ambiente</h2>

        <p>
          Consulta las tendencias y estadísticas
          de las variables meteorológicas.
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
// PANTALLA METEOROLÓGICA
// ========================================

export function renderWeather() {
  return renderPageShell({
    title: "Estación meteorológica",

    description:
      "Conoce las condiciones ambientales que rodean a tu planta.",

    actions: `
      <a
        class="button button--secondary"
        href="#/history"
      >
        <i
          data-lucide="chart-no-axes-combined"
          aria-hidden="true"
        ></i>

        Ver historial
      </a>
    `,

    content: `
      ${renderStationOverview({
        station: weatherStation,
        measurements: DEMO_WEATHER_MEASUREMENTS
      })}

      ${measurementGroups.map(
        renderMeasurementGroup
      ).join("")}

      ${renderWeatherAlerts()}

      ${renderWeatherInformation()}

      ${renderHistoryAccess()}
    `
  });
}