import {
  escapeHtml
} from "../core/utils.js";

import {
  renderStatusBadge
} from "./status-badge.js";

import {
  getAlertCategoryLabel
} from "../core/alert-data.js";

const CATEGORY_ICONS = Object.freeze({
  soil: "sprout",
  weather: "cloud-sun",
  combined: "activity",
  monitoring: "radio-tower",
  watering: "droplets",
  nutrients: "sprout"
});

export function renderRecommendationCard(
  recommendation,
  alerts = []
) {
  const icon = Object.hasOwn(
    CATEGORY_ICONS,
    recommendation.category
  )
    ? CATEGORY_ICONS[
        recommendation.category
      ]
    : "list-checks";

  const relatedAlerts =
    alerts.filter((alert) =>
      recommendation.relatedAlertIds?.includes(
        alert.id
      )
    );

  return `
    <article
      class="card expert-recommendation-card"
      id="recommendation-${escapeHtml(encodeURIComponent(recommendation.id))}"
    >

      <div class="expert-recommendation-header">

        <div class="expert-recommendation-identity">

          <div class="recommendation-icon">
            <i
              data-lucide="${icon}"
              aria-hidden="true"
            ></i>
          </div>

          <div>
            <h3>
              ${escapeHtml(recommendation.title)}
            </h3>

            <p class="card-description">
              ${escapeHtml(
                getAlertCategoryLabel(
                  recommendation.category
                )
              )}
            </p>
          </div>

        </div>

        ${renderStatusBadge(
          recommendation.priority
        )}

      </div>

      <p class="expert-recommendation-description">
        ${escapeHtml(
          recommendation.description
        )}
      </p>

      <div class="recommendation-reason">

        <h4>
          <i
            data-lucide="brain-circuit"
            aria-hidden="true"
          ></i>

          ¿Por qué se recomienda?
        </h4>

        <p>
          ${escapeHtml(recommendation.reason)}
        </p>

      </div>

      ${
        relatedAlerts.length

          ? `
            <div class="recommendation-related">

              <h4>Alertas relacionadas</h4>

              <ul>
                ${relatedAlerts.map((alert) => `
                  <li>
                    <button
                      type="button"
                      class="text-link alert-reference-button"
                      data-scroll-target="alert-${escapeHtml(encodeURIComponent(alert.id))}"
                    >
                      <i
                        data-lucide="triangle-alert"
                        aria-hidden="true"
                      ></i>

                      ${escapeHtml(alert.title)}
                    </button>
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