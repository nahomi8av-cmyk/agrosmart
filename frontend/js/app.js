import {
  getHealth
} from "./core/api.js";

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
  renderDashboard,
  mountDashboard
} from "./pages/dashboard.js";

import {
  renderSoil,
  mountSoil
} from "./pages/soil.js";

import {
  renderWeather,
  mountWeather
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
  renderChatbotPage,
  mountChatbotPage
} from "./pages/chatbot.js";

import {
  renderReports,
  mountReports
} from "./pages/reports.js";

import {
  initializeMobileNavigation
} from "./core/mobile-navigation.js";

import {
  mountChatbotWidget
} from "./components/chatbot-widget.js";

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
    const result = await getHealth();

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
  renderDashboard,
  mountDashboard
);

  registerRoute(
  "/soil",
  renderSoil,
  mountSoil
);

registerRoute(
  "/weather",
  renderWeather,
  mountWeather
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
  renderChatbotPage,
  mountChatbotPage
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
  mountChatbotWidget();
  checkHealth();
}

initializeApp();
