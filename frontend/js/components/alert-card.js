import {
  escapeHtml
} from "../core/utils.js";

import {
  formatMeasurement,
  formatDateTime,
  formatWindDirectionLabel
} from "../core/formatters.js";

import {
  getVariableConfig
} from "./metric-card.js";

import {
  renderStatusBadge
} from "./status-badge.js";

import {
  getAlertCategoryLabel,
  getAlertTypeLabel,
  getRelatedRecommendations
} from "../core/alert-data.js";

const ALLOWED_SEVERITIES = new Set([
  "warning",
  "critical",
  "info"
]);

// ========================================
// REFERENCIAS
// ========================================

function renderReferenceText(reference) {
  if (!reference) {
    return "Sin referencia";
  }

  const hasMin =
    Number.isFinite(reference.min);

  const hasMax =
    Number.isFinite(reference.max);

  if (!hasMin && !hasMax) {
    return "Sin rango de referencia disponible";
  }

  const min = formatMeasurement(
    reference.min,
    reference.unit
  );

  const max = formatMeasurement(
    reference.max,
    reference.unit
  );

  const range =
    hasMin && hasMax
      ? `${min} – ${max}`
      : hasMin
        ? `Desde ${min}`
        : `Hasta ${max}`;

  const label = reference.isDemo
    ? "Referencia de demostración"
    : "Referencia";

  return `${label}: ${range}`;
}

// ========================================
// EVIDENCIAS
// ========================================

export function renderAlertEvidence(measurement) {
  const config =
    getVariableConfig(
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
    <div class="alert-evidence">

      <div class="alert-evidence-header">
        <i
          data-lucide="${config.icon}"
          aria-hidden="true"
        ></i>

        <span>
          ${escapeHtml(config.label)}
        </span>
      </div>

      <p class="card-description">
        ${escapeHtml(
          getAlertCategoryLabel(
            measurement.stationType
          )
        )}
      </p>

      <div class="alert-evidence-reading">
        <strong class="tabular-numbers">
          ${escapeHtml(formatted)}
        </strong>
      </div>

      <p>
        ${escapeHtml(
          renderReferenceText(
            measurement.reference
          )
        )}
      </p>

      <p>
        Fecha de medición:
        ${escapeHtml(
          formatDateTime(
            measurement.measuredAt
          )
        )}
      </p>

    </div>
  `;
}

// ========================================
// TARJETA DE ALERTA
// ========================================

export function renderAlertCard(
  alert,
  recommendations = []
) {
  const severity =
    ALLOWED_SEVERITIES.has(alert.severity)
      ? alert.severity
      : "info";

  const isTechnical =
    alert.category === "station";

  const icon = isTechnical
    ? "radio-tower"
    : severity === "critical"
      ? "circle-alert"
      : severity === "warning"
        ? "triangle-alert"
        : "info";

  const related =
    getRelatedRecommendations(
      alert,
      recommendations
    );

  return `
    <article
      class="card expert-alert-card expert-alert-card--${severity}"
      id="alert-${escapeHtml(encodeURIComponent(alert.id))}"
      data-alert-type="${isTechnical ? "technical" : "agronomic"}"
    >

      <div class="expert-alert-header">

        <div class="expert-alert-identity">

          <div class="expert-alert-icon">
            <i
              data-lucide="${icon}"
              aria-hidden="true"
            ></i>
          </div>

          <div>
            <h3>
              ${escapeHtml(alert.title)}
            </h3>

            <p>
              ${escapeHtml(
                getAlertCategoryLabel(
                  alert.category
                )
              )}
            </p>
          </div>

        </div>

        ${renderStatusBadge(alert.severity)}

      </div>

      <div class="alert-type-label">
        ${renderStatusBadge(
          isTechnical ? "info" : "neutral",

          getAlertTypeLabel(alert)
        )}
      </div>

      <p class="expert-alert-description">
        ${escapeHtml(alert.description)}
      </p>

      ${
        alert.evidence?.length

          ? `
            <div class="expert-alert-evidence">
              <h4>Evidencias de la condición detectada</h4>

              <div class="alert-evidence-grid">
                ${alert.evidence
                  .map(renderAlertEvidence)
                  .join("")}
              </div>
            </div>
          `

          : `
            <p class="card-description">
              Esta alerta no incluye mediciones
              individuales como evidencia.
            </p>
          `
      }

      ${
        related.length

          ? `
            <div class="alert-related-links">
              <h4>Recomendaciones relacionadas</h4>

              ${related.map((item) => `
                <button
                  type="button"
                  class="text-link alert-reference-button"
                  data-scroll-target="recommendation-${escapeHtml(encodeURIComponent(item.id))}"
                >
                  ${escapeHtml(item.title)}

                  <i
                    data-lucide="arrow-down-right"
                    aria-hidden="true"
                  ></i>
                </button>
              `).join("")}

            </div>
          `

          : ""
      }

      <div class="expert-alert-footer">

        <span>
          <i
            data-lucide="clock"
            aria-hidden="true"
          ></i>

          Evaluada:
          ${escapeHtml(
            formatDateTime(alert.evaluatedAt)
          )}
        </span>

      </div>

      <details class="alert-technical-details">

        <summary>Detalles técnicos</summary>

        <p>
          Regla:
          ${escapeHtml(alert.ruleId)}
        </p>

        <p>
          Identificador:
          ${escapeHtml(alert.id)}
        </p>

      </details>

    </article>
  `;
}