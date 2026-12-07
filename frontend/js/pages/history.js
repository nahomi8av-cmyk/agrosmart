import {
  renderPageShell
} from "../components/page-shell.js";

import {
  renderStatusBadge
} from "../components/status-badge.js";

import {
  getVariableConfig
} from "../components/metric-card.js";

import {
  createHistoryChart
} from "../components/history-chart.js";

import {
  escapeHtml,
  initializeIcons
} from "../core/utils.js";

import {
  formatNumber,
  formatMeasurement,
  formatDateTime,
  formatMeasurementDate,
  formatWindDirectionLabel
} from "../core/formatters.js";

import {
  getSoilHistory,
  getWeatherHistory
} from "../core/api.js";

import {
  HISTORY_VARIABLES,
  HISTORY_PERIODS,
  selectHistoryVariable
} from "../core/history-data.js";

const PAGE_SIZE = 10;
const HISTORY_LIMIT = 1000;

// ========================================
// FILTROS
// ========================================

function renderFilters() {
  return `
    <section class="card history-filters">

      <div class="card-header">
        <div class="section-heading-identity">

          <div class="section-heading-icon">
            <i
              data-lucide="sliders-horizontal"
              aria-hidden="true"
            ></i>
          </div>

          <div>
            <h2 class="card-title">
              Filtros de consulta
            </h2>

            <p class="card-description">
              Selecciona la información que
              deseas analizar.
            </p>
          </div>

        </div>
      </div>

      <form id="history-filter-form">

        <div class="history-filter-grid">

          <div class="form-field">
            <label for="history-station">
              Estación
            </label>

            <select id="history-station">
              <option value="soil">
                Estación de suelo
              </option>

              <option value="weather">
                Estación meteorológica
              </option>
            </select>
          </div>

          <div class="form-field">
            <label for="history-variable">
              Variable
            </label>

            <select id="history-variable"></select>
          </div>

          <div class="form-field">
            <label for="history-period">
              Periodo
            </label>

            <select id="history-period">
              ${HISTORY_PERIODS.map(
                (period) => `
                  <option value="${period.value}">
                    ${escapeHtml(period.label)}
                  </option>
                `
              ).join("")}
            </select>
          </div>

          <button
            id="history-refresh-button"
            class="button button--primary"
            type="submit"
          >
            <i
              data-lucide="search"
              aria-hidden="true"
            ></i>

            <span>Consultar</span>
          </button>

        </div>
      </form>

    </section>
  `;
}

// ========================================
// ESTADÍSTICAS DEL BACKEND
// ========================================

export function renderHistoryStatistics(
  selection
) {
  const {
    statistics,
    unit,
    variable
  } = selection;

  const cards = [
    {
      label: "Valor mínimo",
      value: statistics?.min ?? null,
      icon: "arrow-down-to-line",
      tone: "info"
    },

    {
      label: "Valor promedio",
      value: statistics?.average ?? null,
      icon: "activity",
      tone: "primary"
    },

    {
      label: "Valor máximo",
      value: statistics?.max ?? null,
      icon: "arrow-up-to-line",
      tone: "warning"
    },

    {
      label: "Registros válidos",
      value:
        statistics?.validCount ?? 0,
      icon: "database",
      tone: "success",
      isCount: true
    },

    {
      label: "Registros descartados",
      value:
        statistics?.discardedCount ?? 0,
      icon: "circle-alert",
      tone: "warning",
      isCount: true
    }
  ];

  return cards.map((item) => {
    const description = item.isCount

      ? "Sobre los registros recibidos"

      : variable === "windDirection"

        ? "No aplica a datos angulares"

        : Number.isFinite(item.value)

          ? "Sobre los registros procesados"

          : "Sin datos válidos";

    return `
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

          ${
            !item.isCount &&
            Number.isFinite(item.value) &&
            unit

              ? `<span>${escapeHtml(unit)}</span>`
              : ""
          }

        </div>

        <p>${escapeHtml(description)}</p>

      </article>
    `;
  }).join("");
}

// ========================================
// INFORMACIÓN DE LA CONSULTA
// ========================================

export function renderHistorySummary(
  selection
) {
  const {
    meta,
    coverage,
    records,
    statistics,
    variable
  } = selection;

  const estimatedDates =
    records.some(
      (record) =>
        record.metadata.measuredAtEstimated === true ||
        record.metadata.timestampApproximation === true
    );

  return `
    ${
      meta.source === "mock"

        ? `
          <div class="dashboard-demo-notice">
            <i
              data-lucide="info"
              aria-hidden="true"
            ></i>

            <div>
              <strong>Datos simulados</strong>

              <p>
                Los registros históricos
                corresponden a una simulación.
              </p>
            </div>
          </div>
        `
        : ""
    }

    <section class="card history-query-summary">

      <div class="card-header">

        <div>
          <h2 class="card-title">
            Información de la consulta
          </h2>

          <p class="card-description">
            ${escapeHtml(
              meta.source === "mock"
                ? "Modo simulación"
                : "Fuente Supabase"
            )}
          </p>
        </div>

        ${renderStatusBadge(
          meta.truncated
            ? "warning"
            : records.length
              ? "available"
              : "unavailable",

          meta.truncated
            ? "Consulta truncada"
            : records.length
              ? "Registros disponibles"
              : "Sin registros"
        )}

      </div>

      <p>
        <strong>Periodo solicitado:</strong>

        ${escapeHtml(formatDateTime(meta.from))}
        —
        ${escapeHtml(formatDateTime(meta.to))}
      </p>

      <p>
        <strong>Registros recibidos:</strong>

        ${escapeHtml(
          formatNumber(meta.returnedCount)
        )}
      </p>

      <p>
        <strong>Cobertura de los registros:</strong>

        ${
          records.length

            ? `
              ${escapeHtml(
                formatDateTime(coverage.from)
              )}
              —
              ${escapeHtml(
                formatDateTime(coverage.to)
              )}
            `

            : "Sin registros disponibles."
        }
      </p>

      ${
        estimatedDates

          ? `
            <p>
              Las fechas de algunas mediciones
              son estimadas a partir de los
              registros disponibles.
            </p>
          `

          : ""
      }

      ${
        meta.truncated

          ? `
            <div class="monitoring-notice monitoring-notice--warning">
              <i
                data-lucide="triangle-alert"
                aria-hidden="true"
              ></i>

              <p>
                No se recibieron todos los registros
                del periodo solicitado. La gráfica
                y las estadísticas corresponden
                únicamente a los registros obtenidos.
              </p>
            </div>
          `

          : `
            <p class="card-description">
              Las estadísticas corresponden
              a los registros recibidos.
            </p>
          `
      }

      ${
        statistics?.discardedCount > 0

          ? `
            <div class="monitoring-notice">
              <i
                data-lucide="info"
                aria-hidden="true"
              ></i>

              <p>
                Información parcial:
                ${escapeHtml(
                  formatNumber(
                    statistics.discardedCount
                  )
                )}
                mediciones faltantes o inválidas
                fueron descartadas de las estadísticas.
              </p>
            </div>
          `

          : ""
      }

      ${
        variable === "rainfall"

          ? `
            <p class="card-description">
              Se muestran los valores originales
              de precipitación. No se calculan
              acumulados adicionales ni totales
              diarios.
            </p>
          `

          : ""
      }

      ${
        variable === "windDirection"

          ? `
            <p class="card-description">
              La dirección del viento se representa
              mediante puntos independientes.
              No se calcula un promedio aritmético
              de los ángulos.
            </p>
          `

          : ""
      }

    </section>
  `;
}

// ========================================
// SECCIÓN DE GRÁFICA
// ========================================

function renderChartSection() {
  return `
    <section class="card">

      <div class="card-header">
        <div>
          <h2
            id="history-chart-title"
            class="card-title"
          >
            Comportamiento histórico
          </h2>

          <p
            id="history-chart-description"
            class="card-description"
          ></p>
        </div>
      </div>

      <div
        id="history-chart-wrapper"
        class="history-chart-container"
      >
        <canvas
          id="history-chart"
          role="img"
          aria-label="Gráfica de mediciones históricas"
        ></canvas>
      </div>

      <p
        id="history-chart-empty"
        class="history-empty"
        hidden
      ></p>

      <div
        id="history-chart-interval"
        class="history-chart-interval"
      ></div>

    </section>
  `;
}

// ========================================
// TABLA DE REGISTROS
// ========================================

function renderTableSection() {
  return `
    <section class="card">

      <div class="card-header">

        <div>
          <h2 class="card-title">
            Registros históricos
          </h2>

          <p class="card-description">
            Detalle de las mediciones obtenidas
          </p>
        </div>

        <span
          id="history-record-count"
          class="record-count"
        >
          0 registros
        </span>

      </div>

      <div class="table-container">
        <table class="data-table">

          <thead>
            <tr>
              <th scope="col">Fecha y hora</th>
              <th scope="col">Variable</th>
              <th scope="col">Medición</th>
              <th scope="col">Calidad</th>
            </tr>
          </thead>

          <tbody id="history-table-body"></tbody>

        </table>
      </div>

      <div class="table-pagination">

        <p id="history-pagination-summary"></p>

        <div class="pagination-controls">

          <button
            id="history-prev-page"
            class="icon-button"
            type="button"
            aria-label="Página anterior"
          >
            <i
              data-lucide="chevron-left"
              aria-hidden="true"
            ></i>
          </button>

          <span id="history-page-number">
            1 / 1
          </span>

          <button
            id="history-next-page"
            class="icon-button"
            type="button"
            aria-label="Página siguiente"
          >
            <i
              data-lucide="chevron-right"
              aria-hidden="true"
            ></i>
          </button>

        </div>
      </div>

    </section>
  `;
}

// ========================================
// ESTRUCTURA PRINCIPAL
// ========================================

export function renderHistory() {
  return renderPageShell({
    title: "Historial y estadísticas",

    description:
      "Analiza el comportamiento de las variables agroambientales a lo largo del tiempo.",

    content: `
      ${renderFilters()}

      <div
        id="history-feedback"
        class="dashboard-feedback"
        role="status"
        aria-live="polite"
      >
        Consultando historial...
      </div>

      <div
        id="history-results"
        class="page-sections"
        aria-busy="true"
        hidden
      >

        <div id="history-summary"></div>

        <section
          id="history-statistics"
          class="history-stat-grid"
          aria-label="Estadísticas de las mediciones"
        ></section>

        ${renderChartSection()}

        ${renderTableSection()}

      </div>
    `
  });
}

// ========================================
// COMPORTAMIENTO DE LA PÁGINA
// ========================================

export function mountHistory(container) {
  const find = (selector) =>
    container.querySelector(selector);

  const eventController =
    new AbortController();

  const eventOptions = {
    signal: eventController.signal
  };

  const stationSelect =
    find("#history-station");

  const variableSelect =
    find("#history-variable");

  const periodSelect =
    find("#history-period");

  const filterForm =
    find("#history-filter-form");

  const refreshButton =
    find("#history-refresh-button");

  const previousButton =
    find("#history-prev-page");

  const nextButton =
    find("#history-next-page");

  const feedback =
    find("#history-feedback");

  const results =
    find("#history-results");

  let chart = null;
  let cachedResult = null;
  let cachedKey = null;

  let currentSelection = null;
  let tableRecords = [];
  let currentPage = 1;

  let requestController = null;
  let disposed = false;

  // ========================================
  // CONTROLES
  // ========================================

  function currentKey() {
    return `${stationSelect.value}:${periodSelect.value}`;
  }

  function setFeedback(message, status) {
    feedback.textContent = message;
    feedback.dataset.status = status;
    feedback.hidden = !message;
  }

  function setLoading(loading) {
    refreshButton.disabled = loading;
    variableSelect.disabled = loading;

    refreshButton.classList.toggle(
      "is-loading",
      loading
    );

    refreshButton.querySelector("span")
      .textContent = loading
        ? "Consultando..."
        : "Consultar";

    results.setAttribute(
      "aria-busy",
      String(loading)
    );
  }

  function destroyChart() {
    if (chart) {
      chart.destroy();
      chart = null;
    }
  }

  function updateVariableOptions() {
    const variables =
      HISTORY_VARIABLES[
        stationSelect.value
      ] ?? [];

    variableSelect.innerHTML =
      variables.map((variable) => `
        <option value="${escapeHtml(variable)}">
          ${escapeHtml(
            getVariableConfig(variable).label
          )}
        </option>
      `).join("");

    variableSelect.value =
      stationSelect.value === "soil"
        ? "soilMoisture"
        : "airTemperature";
  }

  // ========================================
  // TABLA PAGINADA
  // ========================================

  function renderTable() {
    if (!currentSelection) {
      return;
    }

    const total = tableRecords.length;

    const totalPages = Math.max(
      1,
      Math.ceil(total / PAGE_SIZE)
    );

    currentPage = Math.max(
      1,
      Math.min(currentPage, totalPages)
    );

    const start =
      (currentPage - 1) * PAGE_SIZE;

    const visible =
      tableRecords.slice(
        start,
        start + PAGE_SIZE
      );

    const label = getVariableConfig(
      currentSelection.variable
    ).label;

    find("#history-table-body").innerHTML =
      visible.length

        ? visible.map((record) => {
            const measurement =
              currentSelection.variable === "windDirection"

                ? formatWindDirectionLabel(
                    record.value
                  )

                : formatMeasurement(
                    record.value,
                    record.unit
                  );

            const qualityBadge =
              record.quality === "valid"

                ? renderStatusBadge(
                    "available",
                    "Válida"
                  )

                : record.quality === "missing"

                  ? renderStatusBadge(
                      "no_data",
                      "Faltante"
                    )

                  : renderStatusBadge(
                      "invalid"
                    );

            return `
              <tr>
                <td>
                  ${escapeHtml(
                    formatMeasurementDate(record)
                  )}
                </td>

                <td>
                  ${escapeHtml(label)}
                </td>

                <td class="table-measurement tabular-numbers">
                  ${escapeHtml(measurement)}
                </td>

                <td>
                  ${qualityBadge}
                </td>
              </tr>
            `;
          }).join("")

        : `
          <tr>
            <td colspan="4" class="table-empty">
              No hay registros disponibles.
            </td>
          </tr>
        `;

    find("#history-record-count")
      .textContent = `${total} registros`;

    find("#history-pagination-summary")
      .textContent = total

        ? `Mostrando registros ${start + 1}–${Math.min(
            start + PAGE_SIZE,
            total
          )} de ${total}`

        : "Sin registros disponibles";

    find("#history-page-number")
      .textContent =
        `${currentPage} / ${totalPages}`;

    previousButton.disabled =
      currentPage <= 1;

    nextButton.disabled =
      currentPage >= totalPages;
  }

  // ========================================
  // MOSTRAR VARIABLE SELECCIONADA
  // ========================================

  function renderSelection() {
    if (
      disposed ||
      !cachedResult ||
      cachedKey !== currentKey()
    ) {
      return;
    }

    currentSelection =
      selectHistoryVariable(
        cachedResult,
        variableSelect.value
      );

    const selection =
      currentSelection;

    const label =
      getVariableConfig(
        selection.variable
      ).label;

    currentPage = 1;

    // Los registros originales están
    // ordenados de menor a mayor fecha.
    // La tabla muestra primero los recientes.
    tableRecords = [
      ...selection.records
    ].reverse();

    find("#history-summary").innerHTML =
      renderHistorySummary(selection);

    find("#history-statistics").innerHTML =
      renderHistoryStatistics(selection);

    find("#history-chart-title")
      .textContent = label;

    find("#history-chart-description")
      .textContent =
        `${selection.records.length} registros históricos`;

    find("#history-chart-interval")
      .textContent =
        `Fecha de consulta: ${
          formatDateTime(
            selection.meta.generatedAt
          )
        }.`;

    destroyChart();

    const hasValidValues =
      selection.records.some(
        (record) =>
          record.quality === "valid" &&
          Number.isFinite(record.value)
      );

    const chartWrapper =
      find("#history-chart-wrapper");

    const chartEmpty =
      find("#history-chart-empty");

    chartWrapper.hidden =
      !hasValidValues;

    chartEmpty.hidden =
      hasValidValues;

    if (!hasValidValues) {
      chartEmpty.textContent =
        selection.records.length

          ? "No existen mediciones válidas de esta variable para construir la gráfica."

          : "No hay registros históricos para el periodo seleccionado.";
    }

    results.hidden = false;

    if (hasValidValues) {
      chart = createHistoryChart(
        find("#history-chart"),

        {
          label,

          records:
            selection.records,

          unit:
            selection.unit ?? "",

          variable:
            selection.variable,

          rainfallMode:
            selection.rainfallMode
        }
      );
    }

    renderTable();
    initializeIcons();
  }

  // ========================================
  // CONSULTAR HISTORIAL
  // ========================================

  async function loadHistory({
    force = false
  } = {}) {
    if (disposed) {
      return;
    }

    const key = currentKey();

    // Evitar solicitudes repetidas para
    // los mismos filtros mientras se carga.
    if (
      requestController &&
      requestController.key === key
    ) {
      return;
    }

    // Reutilizar los registros existentes.
    if (
      !force &&
      cachedResult &&
      cachedKey === key &&
      !requestController
    ) {
      renderSelection();
      return;
    }

    // Cancelar una consulta anterior si
    // el usuario cambió los filtros.
    requestController?.abort();

    const controller =
      new AbortController();

    controller.key = key;

    requestController =
      controller;

    const station =
      stationSelect.value;

    const period =
      periodSelect.value;

    setLoading(true);

    setFeedback(
      "Consultando registros históricos...",
      "loading"
    );

    // No mostrar datos de otros filtros
    // durante la nueva consulta.
    results.hidden = true;

    destroyChart();

    try {
      const getHistory =
        station === "soil"

          ? getSoilHistory

          : getWeatherHistory;

      const response =
        await getHistory({
          period,
          limit: HISTORY_LIMIT,
          signal: controller.signal
        });

      // Una respuesta antigua no debe
      // reemplazar una consulta más reciente.
      if (
        disposed ||
        controller.signal.aborted ||
        requestController !== controller
      ) {
        return;
      }

      cachedResult = response;
      cachedKey = key;

      renderSelection();

      setFeedback("", "success");

    } catch (error) {
      if (
        disposed ||
        controller.signal.aborted ||
        requestController !== controller
      ) {
        return;
      }

      destroyChart();

      results.hidden = true;

      cachedResult = null;
      cachedKey = null;

      setFeedback(
        `No fue posible consultar el historial. ${
          error.message ?? ""
        }`,

        "error"
      );

    } finally {
      if (
        !disposed &&
        requestController === controller
      ) {
        requestController = null;

        setLoading(false);
      }
    }
  }

  // ========================================
  // EVENTOS
  // ========================================

  stationSelect.addEventListener(
    "change",

    () => {
      updateVariableOptions();

      void loadHistory();
    },

    eventOptions
  );

  periodSelect.addEventListener(
    "change",

    () => {
      void loadHistory();
    },

    eventOptions
  );

  variableSelect.addEventListener(
    "change",

    () => {
      // No consultar nuevamente la API.
      renderSelection();
    },

    eventOptions
  );

  filterForm.addEventListener(
    "submit",

    (event) => {
      event.preventDefault();

      void loadHistory({
        force: true
      });
    },

    eventOptions
  );

  previousButton.addEventListener(
    "click",

    () => {
      currentPage--;
      renderTable();
    },

    eventOptions
  );

  nextButton.addEventListener(
    "click",

    () => {
      currentPage++;
      renderTable();
    },

    eventOptions
  );

  // ========================================
  // INICIALIZACIÓN
  // ========================================

  updateVariableOptions();

  void loadHistory();

  function handlePageHide() {
    requestController?.abort();
  }

  function handlePageShow(event) {
    if (event.persisted && !disposed) {
      void loadHistory({
        force: true
      });
    }
  }

  window.addEventListener(
    "pagehide",
    handlePageHide,
    eventOptions
  );

  window.addEventListener(
    "pageshow",
    handlePageShow,
    eventOptions
  );

  // ========================================
  // LIMPIEZA
  // ========================================

  return function cleanup() {
    disposed = true;

    eventController.abort();

    requestController?.abort();

    requestController = null;

    destroyChart();

    cachedResult = null;
    currentSelection = null;
    tableRecords = [];
  };
}