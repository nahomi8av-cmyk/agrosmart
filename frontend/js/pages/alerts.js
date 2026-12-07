import {
  renderPageShell
} from "../components/page-shell.js";

import {
  renderAlertCard
} from "../components/alert-card.js";

import {
  renderRecommendationCard
} from "../components/recommendation-card.js";

import {
  escapeHtml,
  initializeIcons
} from "../core/utils.js";

import {
  formatDateTime,
  formatNumber
} from "../core/formatters.js";

import {
  getUniqueRecommendations
} from "../core/alert-data.js";

import {
  getAlerts
} from "../core/api.js";

import {
  createPolling
} from "../core/polling.js";

// ========================================
// CONTADORES
// ========================================

export function renderAlertsSummary(summary) {
  const statistics = [
    {
      label: "Total de alertas",
      value: summary.total,
      icon: "bell",
      tone: "primary"
    },

    {
      label: "Críticas",
      value: summary.critical,
      icon: "circle-alert",
      tone: "critical"
    },

    {
      label: "Advertencias",
      value: summary.warning,
      icon: "triangle-alert",
      tone: "warning"
    },

    {
      label: "Informativas",
      value: summary.info,
      icon: "info",
      tone: "info"
    }
  ];

  return `
    <section
      class="history-stat-grid alerts-summary-grid"
      aria-label="Resumen de alertas filtradas"
    >
      ${statistics.map((item) => `
        <article class="card history-stat-card">

          <div class="history-stat-header">

            <span>
              ${escapeHtml(item.label)}
            </span>

            <div class="history-stat-icon history-stat-icon--${item.tone}">
              <i
                data-lucide="${item.icon}"
                aria-hidden="true"
              ></i>
            </div>

          </div>

          <div class="history-stat-reading">
            <strong class="tabular-numbers">
              ${escapeHtml(
                formatNumber(item.value)
              )}
            </strong>
          </div>

          <p>
            Según los filtros aplicados
          </p>

        </article>
      `).join("")}
    </section>
  `;
}

// ========================================
// FILTROS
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
              Consulta las condiciones según
              su importancia y categoría.
            </p>
          </div>

        </div>
      </div>

      <div class="alert-filter-grid">

        <div class="form-field">

          <label for="alert-severity-filter">
            Importancia
          </label>

          <select id="alert-severity-filter">

            <option value="all">
              Todas
            </option>

            <option value="critical">
              Críticas
            </option>

            <option value="warning">
              Advertencias
            </option>

            <option value="info">
              Informativas
            </option>

          </select>

        </div>

        <div class="form-field">

          <label for="alert-category-filter">
            Categoría
          </label>

          <select id="alert-category-filter">

            <option value="all">
              Todas
            </option>

            <option value="soil">
              Suelo
            </option>

            <option value="weather">
              Meteorología
            </option>

            <option value="combined">
              Condiciones combinadas
            </option>

            <option value="station">
              Estaciones
            </option>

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
// AVISO DE INFORMACIÓN SIMULADA
// ========================================

function renderSourceNotice(meta) {
  if (meta.source !== "mock") {
    return "";
  }

  return `
    <div class="dashboard-demo-notice">

      <i
        data-lucide="info"
        aria-hidden="true"
      ></i>

      <div>

        <strong>Datos simulados</strong>

        <p>
          Las alertas se generan a partir de
          mediciones simuladas. Las referencias
          de demostración no constituyen rangos
          agronómicos validados.
        </p>

      </div>

    </div>
  `;
}

// ========================================
// INFORMACIÓN INSUFICIENTE
// ========================================

function renderInformationNotice(alerts) {
  const hasTechnicalAlerts =
    alerts.some(
      (alert) =>
        alert.category === "station"
    );

  if (!hasTechnicalAlerts) {
    return "";
  }

  return `
    <div class="monitoring-notice">

      <i
        data-lucide="info"
        aria-hidden="true"
      ></i>

      <div>

        <strong>
          Limitaciones de la información
        </strong>

        <p>
          Existen alertas relacionadas con la
          disponibilidad, calidad de las mediciones
          o referencias del sistema.
        </p>

        <p>
          Estas alertas no representan
          necesariamente condiciones agronómicas
          desfavorables de la planta.
        </p>

      </div>

    </div>
  `;
}

// ========================================
// RESULTADOS VACÍOS
// ========================================

function renderEmptyAlerts(hasFilters) {
  const title = hasFilters

    ? "Sin resultados para los filtros seleccionados"

    : "No se generaron alertas";

  const description = hasFilters

    ? "Prueba seleccionando otra categoría o nivel de importancia."

    : "El análisis actual no generó alertas. Esto no garantiza que las condiciones de la planta sean adecuadas, ya que pueden existir limitaciones de información.";

  return `
    <article class="card alerts-empty-state">

      <div class="alerts-empty-icon">

        <i
          data-lucide="${hasFilters ? "search" : "bell-off"}"
          aria-hidden="true"
        ></i>

      </div>

      <h3>
        ${escapeHtml(title)}
      </h3>

      <p>
        ${escapeHtml(description)}
      </p>

      ${
        hasFilters

          ? `
            <button
              type="button"
              class="button button--secondary"
              data-reset-filters
            >
              Restablecer filtros
            </button>
          `

          : `
            <a
              class="text-link"
              href="#/dashboard"
            >
              Consultar estado general

              <i
                data-lucide="arrow-up-right"
                aria-hidden="true"
              ></i>
            </a>
          `
      }

    </article>
  `;
}

// ========================================
// CONTENIDO CONSOLIDADO
// ========================================

export function renderAlertsContent({
  data,
  meta
}) {
  const alerts = data.alerts;

  const recommendations =
    getUniqueRecommendations(
      data.recommendations
    );

  const hasFilters =
    Boolean(meta.filters?.severity) ||
    Boolean(meta.filters?.category);

  return `
    ${renderSourceNotice(meta)}

    ${renderAlertsSummary(
      data.summary
    )}

    ${renderInformationNotice(alerts)}

    <section aria-label="Alertas actuales">

      <div class="section-heading">

        <div>

          <h2>Alertas detectadas</h2>

          <p class="card-description">
            ${escapeHtml(
              formatNumber(data.summary.total)
            )}
            alertas según los filtros aplicados.
          </p>

          <p class="card-description">
            Evaluación:
            ${escapeHtml(
              formatDateTime(data.evaluatedAt)
            )}
          </p>

        </div>

      </div>

      <div class="expert-alert-list">

        ${
          alerts.length > 0

            ? alerts.map(
                (alert) =>
                  renderAlertCard(
                    alert,
                    recommendations
                  )
              ).join("")

            : renderEmptyAlerts(
                hasFilters
              )
        }

      </div>

    </section>

    <section aria-label="Recomendaciones del sistema">

      <div class="section-heading">

        <div>

          <h2>Recomendaciones del sistema experto</h2>

          <p class="card-description">
            ${recommendations.length}
            recomendaciones relacionadas con
            las alertas mostradas.
          </p>

        </div>

      </div>

      <div class="expert-recommendation-grid">

        ${
          recommendations.length > 0

            ? recommendations.map(
                (item) =>
                  renderRecommendationCard(
                    item,
                    alerts
                  )
              ).join("")

            : `
              <article class="card">

                <p class="card-description">
                  No existen recomendaciones
                  relacionadas con los
                  resultados actuales.
                </p>

              </article>
            `
        }

      </div>

    </section>

    <section class="card alerts-information">

      <div class="section-heading-identity">

        <div class="section-heading-icon">
          <i
            data-lucide="info"
            aria-hidden="true"
          ></i>
        </div>

        <div>

          <h2 class="card-title">
            Acerca del análisis
          </h2>

          <p class="card-description">
            Las alertas se calculan dinámicamente
            con las mediciones disponibles.
            Las recomendaciones son orientativas
            y no ejecutan acciones físicas.
          </p>

        </div>

      </div>

    </section>
  `;
}

// ========================================
// ESTRUCTURA INICIAL
// ========================================

export function renderAlerts() {
  return renderPageShell({
    title: "Alertas y recomendaciones",

    description:
      "Consulta las condiciones detectadas por el sistema experto y comprende sus recomendaciones.",

    actions: `
      <div class="dashboard-updated">

        <i
          data-lucide="calendar-clock"
          aria-hidden="true"
        ></i>

        <div>

          <span id="alerts-source">
            Consultando fuente
          </span>

          <strong id="alerts-updated-at">
            Sin actualización
          </strong>

        </div>

      </div>

      <button
        id="alerts-refresh-button"
        class="button button--secondary"
        type="button"
      >
        <i
          data-lucide="refresh-cw"
          aria-hidden="true"
        ></i>

        <span>Actualizar</span>
      </button>
    `,

    content: `
      ${renderAlertFilters()}

      <div
        id="alerts-feedback"
        class="dashboard-feedback"
        role="status"
        aria-live="polite"
      >
        Consultando alertas...
      </div>

      <div
        id="alerts-content"
        class="page-sections"
        aria-busy="true"
      ></div>
    `
  });
}

// ========================================
// MONTAJE Y ACTUALIZACIÓN
// ========================================

export function mountAlerts(container) {
  const find = (selector) =>
    container.querySelector(selector);

  const severitySelect =
    find("#alert-severity-filter");

  const categorySelect =
    find("#alert-category-filter");

  const resetButton =
    find("#reset-alert-filters");

  const refreshButton =
    find("#alerts-refresh-button");

  const content =
    find("#alerts-content");

  const feedback =
    find("#alerts-feedback");

  const source =
    find("#alerts-source");

  const updatedAt =
    find("#alerts-updated-at");

  const events =
    new AbortController();

  const eventOptions = {
    signal: events.signal
  };

  let disposed = false;
  let hasData = false;

  let renderedKey = null;

  function currentKey() {
    return `${severitySelect.value}:${categorySelect.value}`;
  }

  // ========================================
  // ESTADOS DE INTERFAZ
  // ========================================

  function setLoading(loading) {
    refreshButton.disabled = loading;

    severitySelect.disabled = loading;
    categorySelect.disabled = loading;
    resetButton.disabled = loading;

    refreshButton.classList.toggle(
      "is-loading",
      loading
    );

    refreshButton.querySelector("span")
      .textContent = loading

        ? "Actualizando..."

        : "Actualizar";

    content.setAttribute(
      "aria-busy",
      String(loading)
    );
  }

  function setFeedback(message, status) {
    feedback.textContent = message;
    feedback.dataset.status = status;
    feedback.hidden = !message;
  }

  // ========================================
  // CONSULTAR ALERTAS
  // ========================================

  const polling = createPolling({
    async task({ signal }) {
      if (disposed) {
        return;
      }

      const key = currentKey();

      const sameFilters =
        renderedKey === key;

      setLoading(true);

      setFeedback(
        hasData && sameFilters

          ? "Actualizando alertas..."

          : "Consultando alertas...",

        "loading"
      );

      // No mostrar resultados de otros filtros.
      if (!sameFilters) {
        content.hidden = true;
      }

      try {
        const result = await getAlerts({
          severity:
            severitySelect.value === "all"

              ? undefined

              : severitySelect.value,

          category:
            categorySelect.value === "all"

              ? undefined

              : categorySelect.value,

          signal
        });

        if (
          disposed ||
          signal.aborted
        ) {
          return;
        }

        const html =
          renderAlertsContent(result);

        content.innerHTML = html;
        content.hidden = false;

        hasData = true;
        renderedKey = key;

        updatedAt.textContent =
          formatDateTime(
            result.meta.generatedAt
          );

        source.textContent =
          result.meta.source === "mock"

            ? "Modo simulación"

            : "Fuente Supabase";

        setFeedback("", "success");

        initializeIcons();

      } catch (error) {
        if (
          disposed ||
          signal.aborted
        ) {
          return;
        }

        const preserveData =
          hasData && sameFilters;

        content.hidden =
          !preserveData;

        const message = preserveData

          ? "No fue posible actualizar las alertas. Se conservan los últimos resultados, que podrían estar desactualizados."

          : "No fue posible consultar las alertas para los filtros seleccionados.";

        setFeedback(
          `${message} ${error.message ?? ""}`,

          "error"
        );

      } finally {
        if (!disposed) {
          setLoading(false);
        }
      }
    }
  });

  // ========================================
  // FILTROS Y ACTUALIZACIÓN MANUAL
  // ========================================

  function refresh() {
    void polling.refresh();
  }

  function resetFilters() {
    if (polling.isRunning()) {
      return;
    }

    severitySelect.value = "all";
    categorySelect.value = "all";

    refresh();
  }

  severitySelect.addEventListener(
    "change",
    refresh,
    eventOptions
  );

  categorySelect.addEventListener(
    "change",
    refresh,
    eventOptions
  );

  resetButton.addEventListener(
    "click",
    resetFilters,
    eventOptions
  );

  refreshButton.addEventListener(
    "click",
    refresh,
    eventOptions
  );

  // ========================================
  // NAVEGACIÓN ENTRE TARJETAS
  // ========================================

  content.addEventListener(
    "click",

    (event) => {
      const reset = event.target.closest(
        "[data-reset-filters]"
      );

      if (reset) {
        resetFilters();
        return;
      }

      const button = event.target.closest(
        "[data-scroll-target]"
      );

      if (!button) {
        return;
      }

      const target =
        document.getElementById(
          button.dataset.scrollTarget
        );

      if (
        target &&
        content.contains(target)
      ) {
        target.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    },

    eventOptions
  );

  // ========================================
  // CICLO DE VIDA
  // ========================================

  window.addEventListener(
    "pagehide",

    () => polling.stop(),

    eventOptions
  );

  window.addEventListener(
    "pageshow",

    () => {
      if (!disposed) {
        polling.start();
      }
    },

    eventOptions
  );

  polling.start();

  return function cleanup() {
    disposed = true;

    polling.stop();

    events.abort();
  };
}