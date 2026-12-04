import {
  renderPageShell
} from "../components/page-shell.js";

import {
  renderStatusBadge
} from "../components/status-badge.js";

import {
  renderEmptyState
} from "../components/empty-state.js";

import {
  renderAlertCard
} from "../components/alert-card.js";

import {
  renderRecommendationCard
} from "../components/recommendation-card.js";

import {
  escapeHtml,
  formatDateTime,
  initializeIcons
} from "../core/utils.js";

import {
  DEMO_ALERTS,
  DEMO_RECOMMENDATIONS,
  DEMO_ANALYSIS,
  DEMO_EVALUATED_AT
} from "../core/demo-data.js";

// ========================================
// RESUMEN DE ALERTAS
// ========================================

function renderSummary() {
  const criticalCount = DEMO_ALERTS.filter(
    (alert) => alert.severity === "critical"
  ).length;

  const warningCount = DEMO_ALERTS.filter(
    (alert) => alert.severity === "warning"
  ).length;

  const statistics = [
    {
      label: "Alertas activas",
      value: DEMO_ALERTS.length,
      icon: "bell",
      tone: "primary"
    },
    {
      label: "Condiciones críticas",
      value: criticalCount,
      icon: "circle-alert",
      tone: "critical"
    },
    {
      label: "Advertencias",
      value: warningCount,
      icon: "triangle-alert",
      tone: "warning"
    },
    {
      label: "Recomendaciones",
      value: DEMO_RECOMMENDATIONS.length,
      icon: "list-checks",
      tone: "success"
    }
  ];

  return `
    <section
      class="history-stat-grid"
      aria-label="Resumen de alertas"
    >
      ${statistics.map((item) => `
        <article class="card history-stat-card">

          <div class="history-stat-header">
            <span>${escapeHtml(item.label)}</span>

            <div class="history-stat-icon history-stat-icon--${item.tone}">
              <i
                data-lucide="${item.icon}"
                aria-hidden="true"
              ></i>
            </div>
          </div>

          <div class="history-stat-reading">
            <strong class="tabular-numbers">
              ${item.value}
            </strong>
          </div>

        </article>
      `).join("")}
    </section>
  `;
}

// ========================================
// EVALUACIÓN GENERAL
// ========================================

function renderAnalysisOverview() {
  return `
    <section class="dashboard-overview">

      <div class="overview-main">

        <div class="overview-icon">
          <i
            data-lucide="brain-circuit"
            aria-hidden="true"
          ></i>
        </div>

        <div>
          <p class="overview-eyebrow">
            Evaluación del sistema experto
          </p>

          <h2 class="overview-title">
            Requiere atención
          </h2>

          <p class="overview-description">
            ${escapeHtml(DEMO_ANALYSIS.summary)}
          </p>

          <div class="overview-badges">
            ${renderStatusBadge(DEMO_ANALYSIS.overallStatus)}
            ${renderStatusBadge(DEMO_ANALYSIS.dataStatus)}
          </div>

        </div>

      </div>

    </section>
  `;
}

// ========================================
// FILTROS DE ALERTAS
// ========================================

function renderAlertFilters() {
  return `
    <section class="card alert-filters">

      <div class="card-header">

        <div class="section-heading-identity">

          <div class="section-heading-icon">
            <i
              data-lucide="filter"
              aria-hidden="true"
            ></i>
          </div>

          <div>
            <h2 class="card-title">
              Filtros de alertas
            </h2>

            <p class="card-description">
              Consulta las condiciones según su severidad y origen.
            </p>
          </div>

        </div>

      </div>

      <div class="alert-filter-grid">

        <div class="form-field">
          <label for="alert-severity-filter">
            Severidad
          </label>

          <select id="alert-severity-filter">
            <option value="all">Todas las severidades</option>
            <option value="critical">Críticas</option>
            <option value="warning">Advertencias</option>
            <option value="info">Informativas</option>
          </select>
        </div>

        <div class="form-field">
          <label for="alert-category-filter">
            Origen de la alerta
          </label>

          <select id="alert-category-filter">
            <option value="all">Todos los orígenes</option>
            <option value="soil">Estación de suelo</option>
            <option value="weather">Estación meteorológica</option>
            <option value="combined">Análisis combinado</option>
            <option value="station">Estado de las estaciones</option>
          </select>
        </div>

        <button
          id="reset-alert-filters"
          class="button button--secondary"
          type="button"
        >
          <i
            data-lucide="rotate-ccw"
            aria-hidden="true"
          ></i>

          Restablecer
        </button>

      </div>

    </section>
  `;
}

// ========================================
// LISTADO DE ALERTAS
// ========================================

function renderAlertSection() {
  return `
    <section>

      <div class="section-heading">

        <div>
          <h2>Alertas detectadas</h2>

          <p class="card-description">
            Condiciones identificadas mediante las reglas del sistema experto.
          </p>
        </div>

        <span
          id="alert-result-count"
          class="record-count"
          role="status"
        >
          ${DEMO_ALERTS.length} alertas
        </span>

      </div>

      <div
        id="expert-alert-list"
        class="expert-alert-list"
      >
        ${DEMO_ALERTS.map(renderAlertCard).join("")}
      </div>

    </section>
  `;
}

// ========================================
// RECOMENDACIONES
// ========================================

function renderRecommendations() {
  const priorityOrder = {
    high: 0,
    medium: 1,
    low: 2
  };

  const sorted = [...DEMO_RECOMMENDATIONS].sort(
    (a, b) =>
      (priorityOrder[a.priority] ?? 99) -
      (priorityOrder[b.priority] ?? 99)
  );

  return `
    <section>

      <div class="section-heading">

        <div>
          <h2>Recomendaciones del sistema experto</h2>

          <p class="card-description">
            Acciones sugeridas, organizadas por prioridad de atención.
          </p>
        </div>

        <span class="record-count">
          ${sorted.length} recomendaciones
        </span>

      </div>

      <div class="expert-recommendation-grid">

        ${sorted.map((recommendation) =>
          renderRecommendationCard(
            recommendation,
            DEMO_ALERTS
          )
        ).join("")}

      </div>

    </section>
  `;
}

// ========================================
// ACCESO A AGROBOT
// ========================================

function renderAgroBotAccess() {
  return `
    <section class="agrobot-banner">

      <div class="agrobot-banner-icon">
        <i
          data-lucide="bot-message-square"
          aria-hidden="true"
        ></i>
      </div>

      <div class="agrobot-banner-content">

        <span class="agrobot-banner-label">
          Asistente inteligente
        </span>

        <h2>Comprende mejor estas recomendaciones</h2>

        <p>
          Consulta con AgroBot el significado de las alertas
          y las acciones sugeridas por el sistema experto.
        </p>

      </div>

      <a
        class="button button--primary"
        href="#/chatbot"
      >
        <i
          data-lucide="message-circle"
          aria-hidden="true"
        ></i>

        Consultar AgroBot
      </a>

    </section>
  `;
}

// ========================================
// PANTALLA PRINCIPAL
// ========================================

export function renderAlerts() {
  return renderPageShell({
    title: "Alertas y recomendaciones",

    description:
      "Consulta las condiciones identificadas por el sistema experto y las acciones sugeridas.",

    actions: `
      <div class="dashboard-updated">
        <i
          data-lucide="calendar-clock"
          aria-hidden="true"
        ></i>

        <div>
          <span>Última evaluación</span>

          <strong>
            ${escapeHtml(formatDateTime(DEMO_EVALUATED_AT))}
          </strong>
        </div>
      </div>
    `,

    content: `
      ${renderAnalysisOverview()}

      ${renderSummary()}

      ${renderAlertFilters()}

      ${renderAlertSection()}

      ${renderRecommendations()}

      ${renderAgroBotAccess()}
    `
  });
}

// ========================================
// COMPORTAMIENTO DE LOS FILTROS
// ========================================

export function mountAlerts(container) {
  const severitySelect = container.querySelector(
    "#alert-severity-filter"
  );

  const categorySelect = container.querySelector(
    "#alert-category-filter"
  );

  const resetButton = container.querySelector(
    "#reset-alert-filters"
  );

  const alertList = container.querySelector(
    "#expert-alert-list"
  );

  const resultCount = container.querySelector(
    "#alert-result-count"
  );

  const controller = new AbortController();

  const eventOptions = {
    signal: controller.signal
  };

  function applyFilters() {
    const severity = severitySelect.value;
    const category = categorySelect.value;

    const filtered = DEMO_ALERTS.filter((alert) => {
      const matchesSeverity =
        severity === "all" ||
        alert.severity === severity;

      const matchesCategory =
        category === "all" ||
        alert.categoryType === category;

      return matchesSeverity && matchesCategory;
    });

    resultCount.textContent =
      `${filtered.length} ${filtered.length === 1 ? "alerta" : "alertas"}`;

    alertList.innerHTML = filtered.length
      ? filtered.map(renderAlertCard).join("")
      : renderEmptyState({
          icon: "circle-check",

          title: "No se encontraron alertas",

          description:
            "No hay condiciones detectadas que coincidan con los filtros seleccionados."
        });

    initializeIcons();
  }

  severitySelect.addEventListener(
    "change",
    applyFilters,
    eventOptions
  );

  categorySelect.addEventListener(
    "change",
    applyFilters,
    eventOptions
  );

  resetButton.addEventListener(
    "click",
    () => {
      severitySelect.value = "all";
      categorySelect.value = "all";

      applyFilters();
    },
    eventOptions
  );

  return () => {
    controller.abort();
  };
}