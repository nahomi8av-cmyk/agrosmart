import {
  DEFAULT_ROUTE,
  NAVIGATION_ITEMS
} from "./constants.js";

import {
  setActiveNavigation
} from "../components/sidebar.js";

import {
  setHeaderPage
} from "../components/header.js";

import {
  renderEmptyState
} from "../components/empty-state.js";

import {
  initializeIcons
} from "./utils.js";

const routes = new Map();

let currentRoute = null;
let initialized = false;
let currentCleanup = null;

export function registerRoute(
  path,
  renderPage,
  mountPage = null
) {
  const isKnownRoute = NAVIGATION_ITEMS.some(
    (item) => item.path === path
  );

  if (!isKnownRoute) {
    throw new Error(`Ruta desconocida: ${path}`);
  }

  if (typeof renderPage !== "function") {
    throw new Error(
      "La ruta debe tener una función de renderización."
    );
  }

  if (
    mountPage !== null &&
    typeof mountPage !== "function"
  ) {
    throw new Error(
      "La inicialización de la pantalla no es válida."
    );
  }

  if (routes.has(path)) {
    throw new Error(`La ruta ya está registrada: ${path}`);
  }

  routes.set(path, {
    renderPage,
    mountPage
  });
}

export function getCurrentRoute() {
  return currentRoute;
}

function resolveRoute() {
  const path = window.location.hash.slice(1);

  return routes.has(path)
    ? path
    : DEFAULT_ROUTE;
}

function cleanupCurrentPage() {
  if (typeof currentCleanup === "function") {
    try {
      currentCleanup();
    } catch (error) {
      console.error(
        "Error al liberar la pantalla:",
        error
      );
    }
  }

  currentCleanup = null;
}

function renderRoute({ focusContent = true } = {}) {
  const path = resolveRoute();
  const canonicalHash = `#${path}`;

  if (window.location.hash !== canonicalHash) {
    window.history.replaceState(
      null,
      "",
      canonicalHash
    );
  }

  if (currentRoute === path) {
    return;
  }

  cleanupCurrentPage();

  const pageContent = document.getElementById(
    "page-content"
  );

  const route = routes.get(path);

  currentRoute = path;

  setActiveNavigation(path);
  setHeaderPage(path);

  try {
    pageContent.innerHTML = route.renderPage();

    initializeIcons();

    if (route.mountPage) {
      const cleanup = route.mountPage(pageContent);

      if (typeof cleanup === "function") {
        currentCleanup = cleanup;
      }
    }
  } catch (error) {
    console.error(
      "Error al renderizar la pantalla:",
      error
    );

    pageContent.innerHTML = renderEmptyState({
      icon: "triangle-alert",
      title: "No fue posible cargar la pantalla",
      description:
        "Intenta actualizar la página o seleccionar otra sección."
    });

    initializeIcons();
  }

  window.scrollTo({
    top: 0,
    behavior: "instant"
  });

  if (focusContent) {
    pageContent.focus({
      preventScroll: true
    });
  }
}

export function navigateTo(path) {
  const destination = routes.has(path)
    ? path
    : DEFAULT_ROUTE;

  if (window.location.hash === `#${destination}`) {
    return;
  }

  window.location.hash = destination;
}

export function initializeRouter() {
  if (initialized) {
    return;
  }

  if (!routes.has(DEFAULT_ROUTE)) {
    throw new Error(
      "La ruta principal no está registrada."
    );
  }

  initialized = true;

  window.addEventListener("hashchange", () => {
    renderRoute();
  });

  renderRoute({
    focusContent: false
  });
}