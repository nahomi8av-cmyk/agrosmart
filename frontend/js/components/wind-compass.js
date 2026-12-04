import {
  escapeHtml,
  formatNumber,
  formatDateTime
} from "../core/utils.js";

import {
  renderStatusBadge
} from "./status-badge.js";

const CARDINAL_DIRECTIONS = [
  { abbreviation: "N", label: "Norte" },
  { abbreviation: "NE", label: "Noreste" },
  { abbreviation: "E", label: "Este" },
  { abbreviation: "SE", label: "Sureste" },
  { abbreviation: "S", label: "Sur" },
  { abbreviation: "SO", label: "Suroeste" },
  { abbreviation: "O", label: "Oeste" },
  { abbreviation: "NO", label: "Noroeste" }
];

export function getWindDirection(degrees) {
  if (
    !Number.isFinite(degrees) ||
    degrees < 0 ||
    degrees > 360
  ) {
    return null;
  }

  const normalized = degrees % 360;

  const index =
    Math.round(normalized / 45) % 8;

  return CARDINAL_DIRECTIONS[index];
}

export function renderWindCompass({
  value = null,
  status = "no_data",
  measuredAt = null
} = {}) {
  const direction = getWindDirection(value);

  const hasValue =
    direction !== null &&
    !["invalid", "no_data", "unavailable"]
      .includes(status);

  const rotation = hasValue
    ? value % 360
    : 0;

  const ticks = Array.from(
    { length: 24 },

    (_, index) => `
      <line
        x1="80"
        y1="20"
        x2="80"
        y2="${index % 6 === 0 ? 30 : 25}"
        transform="rotate(${index * 15} 80 80)"
        class="compass-tick"
      />
    `
  ).join("");

  return `
    <article class="metric-card wind-compass-card">

      <div class="metric-card-header">
        <h3 class="metric-card-title">
          Dirección del viento
        </h3>

        <span class="metric-icon metric-icon--wind">
          <i
            data-lucide="compass"
            aria-hidden="true"
          ></i>
        </span>
      </div>

      <div class="wind-compass-body">

        <svg
          class="wind-compass"
          viewBox="0 0 160 160"
          role="img"
          aria-label="${
            hasValue
              ? escapeHtml(
                  `Dirección del viento: ${value} grados, ${direction.label}`
                )
              : "Dirección del viento no disponible"
          }"
        >
          <circle
            cx="80"
            cy="80"
            r="60"
            class="compass-circle"
          />

          <circle
            cx="80"
            cy="80"
            r="46"
            class="compass-inner-circle"
          />

          ${ticks}

          <g class="compass-labels">
            <text x="80" y="13">N</text>
            <text x="152" y="84">E</text>
            <text x="80" y="156">S</text>
            <text x="8" y="84">O</text>
          </g>

          ${
            hasValue
              ? `
                <g transform="rotate(${rotation} 80 80)">
                  <path
                    d="M80 31 L92 87 L80 80 L68 87 Z"
                    class="compass-needle-primary"
                  />

                  <path
                    d="M80 129 L92 87 L80 80 L68 87 Z"
                    class="compass-needle-secondary"
                  />
                </g>
              `
              : ""
          }

          <circle
            cx="80"
            cy="80"
            r="5"
            class="compass-center"
          />
        </svg>

        <div class="wind-compass-reading">

          <strong class="wind-compass-value tabular-numbers">
            ${
              hasValue
                ? `${formatNumber(value)}°`
                : "—"
            }
          </strong>

          <span class="wind-compass-direction">
            ${
              hasValue
                ? escapeHtml(direction.label)
                : "Sin dirección"
            }
          </span>

          <span class="wind-compass-description">
            Dirección de procedencia
          </span>

        </div>

      </div>

      <div class="metric-card-status">
        ${renderStatusBadge(status)}
      </div>

      <div class="metric-card-details">
        <p>Orientación respecto al norte</p>

        <p class="metric-card-timestamp">
          <i data-lucide="clock" aria-hidden="true"></i>
          ${escapeHtml(formatDateTime(measuredAt))}
        </p>
      </div>

    </article>
  `;
}