import {
  escapeHtml
} from "../core/utils.js";

export function renderPageShell({
  title,
  description = "",
  content = "",
  actions = ""
} = {}) {
  return `
    <div class="page-heading">
      <div>
        <h1>${escapeHtml(title)}</h1>

        ${
          description
            ? `
              <p class="page-heading-description">
                ${escapeHtml(description)}
              </p>
            `
            : ""
        }
      </div>

      ${
        actions
          ? `
            <div class="page-heading-actions">
              ${actions}
            </div>
          `
          : ""
      }
    </div>

    <div class="page-sections">
      ${content}
    </div>
  `;
}