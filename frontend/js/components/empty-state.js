import { escapeHtml } from "../core/utils.js";

const ALLOWED_ICONS = new Set([
  "database",
  "inbox",
  "chart-no-axes-combined",
  "cloud-off",
  "triangle-alert",
  "circle-check",
  "file-text",
  "bot-message-square",
  "sprout",
  "construction",
  "wifi-off"
]);

export function renderEmptyState({
  icon = "inbox",
  title = "No hay información disponible",
  description = ""
} = {}) {
  const safeIcon = ALLOWED_ICONS.has(icon)
    ? icon
    : "inbox";

  return `
    <section class="empty-state">
      <div class="empty-state-icon">
        <i
          data-lucide="${safeIcon}"
          aria-hidden="true"
        ></i>
      </div>

      <h2 class="empty-state-title">
        ${escapeHtml(title)}
      </h2>

      ${
        description
          ? `
            <p class="empty-state-description">
              ${escapeHtml(description)}
            </p>
          `
          : ""
      }
    </section>
  `;
}