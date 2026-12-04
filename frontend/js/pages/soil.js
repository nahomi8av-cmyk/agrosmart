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
  escapeHtml
} from "../core/utils.js";

import {
  DEMO_STATIONS,
  DEMO_SOIL_MEASUREMENTS,
  DEMO_ALERTS
} from "../core/demo-data.js";

// ========================================
// CONFIGURACIÓN DE LA PANTALLA
// ========================================

const soilStation = DEMO_STATIONS.find(
  (station) => station.id === "soil-01"
);

const measurementGroups = [
  {
    title: "Condiciones físicas",
    description:
      "Temperatura y disponibilidad de humedad en el sustrato.",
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
];

// ========================================
// GRUPOS DE MEDICIONES
// ========================================

function renderMeasurementGroup(group) {
  const measurements = group.variables.map(
    (variable) => DEMO_SOIL_MEASUREMENTS.find(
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
        ${measurements.map(renderMetricCard).join("")}
      </div>

    </section>
  `;
}

// ========================================
// ALERTAS DE LA ESTACIÓN
// ========================================

function renderSoilAlerts() {
  const alerts = DEMO_ALERTS.filter(
    (alert) => alert.category === "Estación de suelo"
  );

  return `
    <section class="card station-alert-section">

      <div class="card-header">
        <div>
          <h2 class="card-title">
            Condiciones que requieren atención
          </h2>

          <p class="card-description">
            Evaluación de las mediciones del suelo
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
// INFORMACIÓN DE MACRONUTRIENTES
// ========================================

function renderNutrientInformation() {
  const nutrients = [
    {
      symbol: "N",
      name: "Nitrógeno",
      description:
        "Participa en el crecimiento vegetativo y en la formación de clorofila."
    },
    {
      symbol: "P",
      name: "Fósforo",
      description:
        "Interviene en la transferencia de energía y el desarrollo de las raíces."
    },
    {
      symbol: "K",
      name: "Potasio",
      description:
        "Contribuye a la regulación del agua y a diversos procesos fisiológicos."
    }
  ];

  return `
    <section class="card">

      <div class="card-header">
        <div>
          <h2 class="card-title">
            Importancia de los macronutrientes
          </h2>

          <p class="card-description">
            Funciones generales de los nutrientes monitoreados
          </p>
        </div>
      </div>

      <div class="nutrient-information-grid">
        ${nutrients.map((nutrient) => `
          <article class="nutrient-information">

            <div class="nutrient-symbol">
              ${escapeHtml(nutrient.symbol)}
            </div>

            <div>
              <h3>${escapeHtml(nutrient.name)}</h3>

              <p>${escapeHtml(nutrient.description)}</p>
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

        <h2>Conoce la evolución de tu suelo</h2>

        <p>
          Consulta el comportamiento y las estadísticas
          de las variables del sustrato a lo largo del tiempo.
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
// PANTALLA DE SUELO
// ========================================

export function renderSoil() {
  return renderPageShell({
    title: "Estación de suelo",

    description:
      "Monitorea las condiciones físicas y químicas del sustrato de tu planta.",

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
        station: soilStation,
        measurements: DEMO_SOIL_MEASUREMENTS
      })}

      ${measurementGroups.map(renderMeasurementGroup).join("")}

      ${renderSoilAlerts()}

      ${renderNutrientInformation()}

      ${renderHistoryAccess()}
    `
  });
}