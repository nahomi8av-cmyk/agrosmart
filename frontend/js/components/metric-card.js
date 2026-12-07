import {
  escapeHtml
} from "../core/utils.js";

import {
  formatNumber,
  formatDateTime,
  formatWindDirectionLabel
} from "../core/formatters.js";

import {
  renderStatusBadge
} from "./status-badge.js";

const VARIABLE_CONFIG = Object.freeze({
  soilTemperature: {
    label: "Temperatura del suelo",
    icon: "thermometer",
    color: "temperature"
  },
  soilMoisture: {
    label: "Humedad del suelo",
    icon: "droplets",
    color: "moisture"
  },
  ph: {
    label: "pH del suelo",
    icon: "flask-conical",
    color: "ph"
  },
  electricalConductivity: {
    label: "Conductividad eléctrica",
    icon: "zap",
    color: "conductivity"
  },
  nitrogen: {
    label: "Nitrógeno",
    icon: "sprout",
    color: "nutrients"
  },
  phosphorus: {
    label: "Fósforo",
    icon: "sprout",
    color: "nutrients"
  },
  potassium: {
    label: "Potasio",
    icon: "sprout",
    color: "nutrients"
  },
  airTemperature: {
    label: "Temperatura ambiental",
    icon: "thermometer",
    color: "temperature"
  },
  airHumidity: {
    label: "Humedad ambiental",
    icon: "droplets",
    color: "moisture"
  },
  windSpeed: {
    label: "Velocidad del viento",
    icon: "wind",
    color: "wind"
  },
  windDirection: {
    label: "Dirección del viento",
    icon: "compass",
    color: "wind"
  },
  rainfall: {
    label: "Precipitación",
    icon: "cloud-rain",
    color: "rainfall"
  },
  luminosity: {
    label: "Luminosidad",
    icon: "sun",
    color: "luminosity"
  }
});

export function getVariableConfig(variable) {
  return Object.hasOwn(VARIABLE_CONFIG, variable)
    ? VARIABLE_CONFIG[variable]
    : {
        label: "Medición",
        icon: "activity",
        color: "neutral"
      };
}

function renderReference(reference) {
  if (!reference) {
    return "Sin referencia de evaluación";
  }

  const hasMin = Number.isFinite(reference.min);
  const hasMax = Number.isFinite(reference.max);

  if (!hasMin && !hasMax) {
    return "Sin rango de evaluación";
  }

  let range;

  if (hasMin && hasMax) {
    range = `${formatNumber(reference.min)} – ${formatNumber(reference.max)}`;
  } else if (hasMin) {
    range = `Desde ${formatNumber(reference.min)}`;
  } else {
    range = `Hasta ${formatNumber(reference.max)}`;
  }

  const unit = reference.unit ?? "";

  const label = reference.isDemo
    ? "Referencia de demostración"
    : "Referencia";

  return `${label}: ${range} ${unit}`.trim();
}

export function renderMetricCard({
  variable,
  label,
  value = null,
  unit = null,
  status = "no_data",
  measuredAt = null,
  reference = null,
  message = null,
  metadata = null
} = {}) {
  const config =
    getVariableConfig(variable);

  const hasValue =
    Number.isFinite(value) &&
    status !== "invalid" &&
    status !== "no_data" &&
    status !== "unavailable";

  const isWindDirection =
    variable === "windDirection";

  const displayValue = !hasValue
    ? "—"
    : isWindDirection
      ? formatWindDirectionLabel(value)
      : formatNumber(value);

  const estimated =
    metadata?.measuredAtEstimated === true ||
    metadata?.timestampApproximation === true;

  return `
    <article class="metric-card">
      <div class="metric-card-header">
        <h3 class="metric-card-title">
          ${escapeHtml(label ?? config.label)}
        </h3>

        <span class="metric-icon metric-icon--${config.color}">
          <i
            data-lucide="${config.icon}"
            aria-hidden="true"
          ></i>
        </span>
      </div>

      <div class="metric-card-reading">
        <span class="metric-card-value tabular-numbers">
          ${escapeHtml(displayValue)}
        </span>

        ${
          hasValue && unit && !isWindDirection
            ? `
              <span class="metric-card-unit">
                ${escapeHtml(unit)}
              </span>
            `
            : ""
        }
      </div>

      <div class="metric-card-status">
        ${renderStatusBadge(status)}
      </div>

      <div class="metric-card-details">
        <p>
          ${escapeHtml(renderReference(reference))}
        </p>

        ${
          message
            ? `<p>${escapeHtml(message)}</p>`
            : ""
        }

        <p class="metric-card-timestamp">
          <i
            data-lucide="clock"
            aria-hidden="true"
          ></i>

          ${escapeHtml(
            formatDateTime(measuredAt, {
              estimated
            })
          )}
        </p>
      </div>
    </article>
  `;
}