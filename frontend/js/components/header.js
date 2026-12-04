import {
  NAVIGATION_ITEMS,
  DATA_SOURCE_LABELS
} from "../core/constants.js";

export function renderHeader() {
  return `
    <div class="header-left">
      <button
        id="sidebar-toggle-button"
        class="icon-button sidebar-toggle-button"
        type="button"
        aria-label="Abrir menú"
        aria-controls="app-sidebar"
        aria-expanded="false"
        hidden
      >
        <i data-lucide="menu" aria-hidden="true"></i>
      </button>

      <div class="header-page">
        <p
          id="header-page-group"
          class="header-page-group"
        >
          Monitoreo
        </p>

        <span
          id="header-page-title"
          class="header-page-title"
        >
          Dashboard
        </span>
      </div>
    </div>

    <div class="header-actions">
      <div
        id="header-data-source"
        class="source-badge"
        data-source="unknown"
        role="status"
      >
        <i data-lucide="database" aria-hidden="true"></i>

        <span id="header-data-source-label">
          Verificando fuente
        </span>
      </div>

      <button
        id="refresh-system-button"
        class="icon-button"
        type="button"
        title="Actualizar estado del sistema"
        aria-label="Actualizar estado del sistema"
      >
        <i
          data-lucide="refresh-cw"
          aria-hidden="true"
        ></i>
      </button>
    </div>
  `;
}

export function setHeaderPage(route) {
  const page = NAVIGATION_ITEMS.find(
    (item) => item.path === route
  );

  if (!page) {
    return;
  }

  document.getElementById(
    "header-page-group"
  ).textContent = page.group;

  document.getElementById(
    "header-page-title"
  ).textContent = page.label;

  document.title = `AgroSmart | ${page.label}`;
}

export function setHeaderDataSource(source) {
  const badge = document.getElementById(
    "header-data-source"
  );

  const label = document.getElementById(
    "header-data-source-label"
  );

  const isKnown = Object.hasOwn(
    DATA_SOURCE_LABELS,
    source
  );

  badge.dataset.source = isKnown
    ? source
    : "unknown";

  label.textContent = isKnown
    ? DATA_SOURCE_LABELS[source]
    : "Fuente no disponible";
}