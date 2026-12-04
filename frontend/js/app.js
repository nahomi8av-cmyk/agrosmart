import {
  HEALTH_TIMEOUT_MS
} from "./core/constants.js";

import {
  initializeIcons
} from "./core/utils.js";

import {
  registerRoute,
  initializeRouter
} from "./core/router.js";

import {
  renderSidebar
} from "./components/sidebar.js";

import {
  renderHeader,
  setHeaderDataSource
} from "./components/header.js";

import {
  renderDashboard
} from "./pages/dashboard.js";

import {
  renderSoil
} from "./pages/soil.js";

import {
  renderWeather
} from "./pages/weather.js";

import {
  renderHistory,
  mountHistory
} from "./pages/history.js";

import {
  renderAlerts,
  mountAlerts
} from "./pages/alerts.js";

import {
  renderChatbot,
  mountChatbot
} from "./pages/chatbot.js";

import {
  renderReports,
  mountReports
} from "./pages/reports.js";

import {
  initializeMobileNavigation
} from "./core/mobile-navigation.js";
// ========================================
// ESTADO DEL SISTEMA
// ========================================

function setSystemStatus({
  status,
  message,
  version = null
}) {
  const indicator = document.getElementById(
    "sidebar-status-indicator"
  );

  const statusLabel = document.getElementById(
    "sidebar-system-status"
  );

  const versionLabel = document.getElementById(
    "sidebar-system-version"
  );

  indicator.dataset.status = status;

  statusLabel.textContent = message;

  versionLabel.textContent =
    `Versión ${version ?? "—"}`;
}

async function checkHealth() {
  const refreshButton = document.getElementById(
    "refresh-system-button"
  );

  if (refreshButton.disabled) {
    return;
  }

  refreshButton.disabled = true;

  refreshButton.classList.add("is-loading");

  setSystemStatus({
    status: "loading",
    message: "Verificando conexión..."
  });

  try {
    const response = await fetch("/api/v1/health", {
      signal: AbortSignal.timeout(
        HEALTH_TIMEOUT_MS
      ),
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(
        "La API no respondió correctamente."
      );
    }

    const result = await response.json();

    if (
      !result.success ||
      result.data?.status !== "ok"
    ) {
      throw new Error(
        "El estado de la API no es válido."
      );
    }

    const data = result.data;

    setSystemStatus({
      status: "available",
      message: "Sistema disponible",
      version: data.version
    });

    setHeaderDataSource(
      data.dataSource
    );
  } catch (error) {
    setSystemStatus({
      status: "error",
      message: "Error de conexión"
    });

    setHeaderDataSource(null);

    console.error(
      "Error al consultar el estado de la API:",
      error
    );
  } finally {
    refreshButton.disabled = false;

    refreshButton.classList.remove(
      "is-loading"
    );
  }
}

// ========================================
// REGISTRO DE PANTALLAS
// ========================================

function registerPages() {
  registerRoute(
    "/dashboard",
    renderDashboard
  );

  registerRoute(
    "/soil",
    renderSoil
  );

  registerRoute(
    "/weather",
    renderWeather
  );

  registerRoute(
  "/history",
  renderHistory,
  mountHistory
);

  registerRoute(
  "/alerts",
  renderAlerts,
  mountAlerts
);

  registerRoute(
  "/chatbot",
  renderChatbot,
  mountChatbot
);

 registerRoute(
  "/reports",
  renderReports,
  mountReports
);
}

// ========================================
// EVENTOS GENERALES
// ========================================

function initializeEvents() {
  document.getElementById(
    "refresh-system-button"
  ).addEventListener(
    "click",
    checkHealth
  );

  const skipLink = document.querySelector(
    ".skip-link"
  );

  skipLink.addEventListener("click", (event) => {
    event.preventDefault();

    document.getElementById(
      "page-content"
    ).focus();
  });
}

// ========================================
// INICIALIZACIÓN DE LA APLICACIÓN
// ========================================

function initializeApp() {
  const sidebar = document.getElementById(
    "app-sidebar"
  );

  const header = document.getElementById(
    "app-header"
  );

  sidebar.innerHTML = renderSidebar();

  header.innerHTML = renderHeader();

  initializeIcons();

  initializeEvents();

  registerPages();

  initializeMobileNavigation();

  initializeRouter();

  checkHealth();
}

initializeApp();
