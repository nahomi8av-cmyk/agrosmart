import {
  escapeHtml,
  formatNumber,
  formatDateTime
} from "../core/utils.js";

import {
  getVariableConfig
} from "./metric-card.js";

import {
  renderStatusBadge
} from "./status-badge.js";

const ALLOWED_SEVERITIES = new Set([
  "warning",
  "critical",
  "info"
]);

function renderEvidence(measurement) {
  const config = getVariableConfig(
    measurement.variable
  );

  const hasValue = Number.isFinite(
    measurement.value
  );

  const reference = measurement.reference;

  let referenceText = "Sin referencia";

  if (reference) {
    const hasMin = Number.isFinite(reference.min);
    const hasMax = Number.isFinite(reference.max);

    const unit = reference.unit ?? "";

    let range = "";

    if (hasMin && hasMax) {
      range =
        `${formatNumber(reference.min)} – ` +
        `${formatNumber(reference.max)} ${unit}`;
    } else if (hasMin) {
      range = `Desde ${formatNumber(reference.min)} ${unit}`;
    } else if (hasMax) {
      range = `Hasta ${formatNumber(reference.max)} ${unit}`;
    }

    if (range) {
      referenceText = reference.isDemo
        ? `Referencia de demostración: ${range}`
        : `Referencia: ${range}`;
    }
  }

  return `
    <div class="alert-evidence">

      <div class="alert-evidence-header">
        <i
          data-lucide="${config.icon}"
          aria-hidden="true"
        ></i>

        <span>${escapeHtml(config.label)}</span>
      </div>

      <div class="alert-evidence-reading">
        <strong class="tabular-numbers">
          ${hasValue ? formatNumber(measurement.value) : "—"}
        </strong>

        <span>
          ${hasValue ? escapeHtml(measurement.unit ?? "") : ""}
        </span>
      </div>

      <p>${escapeHtml(referenceText)}</p>

    </div>
  `;
}

export function renderAlertCard(alert) {
  const severity = ALLOWED_SEVERITIES.has(alert.severity)
    ? alert.severity
    : "info";

  const icon = severity === "info"
    ? "info"
    : severity === "critical"
      ? "circle-alert"
      : "triangle-alert";

  return `
    <article
      class="card expert-alert-card expert-alert-card--${severity}"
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
            <h3>${escapeHtml(alert.title)}</h3>

            <p>${escapeHtml(alert.category)}</p>
          </div>

        </div>

        ${renderStatusBadge(alert.severity)}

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
                ${alert.evidence.map(renderEvidence).join("")}
              </div>
            </div>
          `
          : ""
      }

      <div class="expert-alert-footer">

        <span>
          <i
            data-lucide="brain-circuit"
            aria-hidden="true"
          ></i>

          ${escapeHtml(alert.ruleId)}
        </span>

        <span>
          <i
            data-lucide="clock"
            aria-hidden="true"
          ></i>

          ${escapeHtml(formatDateTime(alert.evaluatedAt))}
        </span>

      </div>

    </article>
  `;
}