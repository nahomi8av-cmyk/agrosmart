import {
  escapeHtml
} from "../core/utils.js";

import {
  renderStatusBadge
} from "./status-badge.js";

const ALLOWED_ICONS = new Set([
  "droplets",
  "cloud-sun",
  "sprout",
  "thermometer",
  "flask-conical",
  "wind",
  "activity",
  "list-checks"
]);

export function renderRecommendationCard(
  recommendation,
  alerts = []
) {
  const icon = ALLOWED_ICONS.has(recommendation.icon)
    ? recommendation.icon
    : "list-checks";

  const relatedAlerts = alerts.filter((alert) =>
    recommendation.relatedAlertIds?.includes(alert.id)
  );

  return `
    <article class="card expert-recommendation-card">

      <div class="expert-recommendation-header">

        <div class="expert-recommendation-identity">

          <div class="recommendation-icon">
            <i
              data-lucide="${icon}"
              aria-hidden="true"
            ></i>
          </div>

          <h3>${escapeHtml(recommendation.title)}</h3>

        </div>

        ${renderStatusBadge(recommendation.priority)}

      </div>

      <p class="expert-recommendation-description">
        ${escapeHtml(recommendation.description)}
      </p>

      <div class="recommendation-reason">

        <h4>
          <i data-lucide="brain-circuit" aria-hidden="true"></i>
          ¿Por qué se recomienda?
        </h4>

        <p>${escapeHtml(recommendation.reason)}</p>

      </div>

      ${
        relatedAlerts.length
          ? `
            <div class="recommendation-related">

              <h4>Alertas relacionadas</h4>

              <ul>
                ${relatedAlerts.map((alert) => `
                  <li>
                    <i
                      data-lucide="triangle-alert"
                      aria-hidden="true"
                    ></i>

                    ${escapeHtml(alert.title)}
                  </li>
                `).join("")}
              </ul>

            </div>
          `
          : ""
      }

    </article>
  `;
}