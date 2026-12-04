import {
  NAVIGATION_GROUPS,
  DEFAULT_ROUTE
} from "../core/constants.js";

function renderNavigationItem(item) {
  return `
    <a
      href="#${item.path}"
      class="sidebar-link"
      data-route="${item.path}"
    >
      <i
        data-lucide="${item.icon}"
        class="sidebar-link-icon"
        aria-hidden="true"
      ></i>

      <span>${item.label}</span>
    </a>
  `;
}

function renderNavigationGroup(group) {
  return `
    <div class="sidebar-group">
      <p class="sidebar-group-label">
        ${group.label}
      </p>

      <div class="sidebar-links">
        ${group.items.map(renderNavigationItem).join("")}
      </div>
    </div>
  `;
}

export function renderSidebar() {
  return `
    <div class="sidebar-brand">
      <a
        class="sidebar-brand-link"
        href="#${DEFAULT_ROUTE}"
        aria-label="AgroSmart, inicio"
      >
        <img
          class="sidebar-logo"
          src="./assets/icons/favicon.svg"
          alt=""
          width="44"
          height="44"
        >

        <div class="sidebar-brand-text">
          <span class="sidebar-brand-name">
            AgroSmart<span>.</span>
          </span>

          <span class="sidebar-brand-description">
            Monitoreo inteligente
          </span>
        </div>
      </a>

      <button
        id="sidebar-close-button"
        class="sidebar-close-button"
        type="button"
        aria-label="Cerrar menú"
        hidden
      >
        <i data-lucide="x" aria-hidden="true"></i>
      </button>
    </div>

    <nav
      class="sidebar-navigation"
      aria-label="Navegación principal"
    >
      ${NAVIGATION_GROUPS.map(renderNavigationGroup).join("")}
    </nav>

    <div class="sidebar-footer">
      <div class="sidebar-system">
        <span
          id="sidebar-status-indicator"
          class="system-status-indicator"
          data-status="loading"
          aria-hidden="true"
        ></span>

        <div class="sidebar-system-details" role="status">
          <p id="sidebar-system-status">
            Verificando conexión...
          </p>

          <span id="sidebar-system-version">
            Versión —
          </span>
        </div>
      </div>
    </div>
  `;
}

export function setActiveNavigation(route) {
  const links = document.querySelectorAll(
    ".sidebar-link[data-route]"
  );

  for (const link of links) {
    const isActive = link.dataset.route === route;

    link.classList.toggle("is-active", isActive);

    if (isActive) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  }
}