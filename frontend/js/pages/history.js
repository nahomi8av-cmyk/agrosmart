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
  formatNumber,
  formatDateTime,
  initializeIcons
} from "../core/utils.js";

import {
  DEMO_SOIL_MEASUREMENTS,
  DEMO_WEATHER_MEASUREMENTS,
  DEMO_HISTORY_PERIODS,
  DEMO_EVALUATED_AT,
  getDemoHistory
} from "../core/demo-data.js";

const PAGE_SIZE = 10;

const STATION_VARIABLES = {
  soil: DEMO_SOIL_MEASUREMENTS,
  weather: DEMO_WEATHER_MEASUREMENTS
};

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
              Selecciona la información que deseas analizar.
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
              ${DEMO_HISTORY_PERIODS.map((period) => `
                <option
                  value="${period.value}"
                  ${period.value === "7d" ? "selected" : ""}
                >
                  ${escapeHtml(period.label)}
                </option>
              `).join("")}
            </select>
          </div>

          <button
            class="button button--primary"
            type="submit"
          >
            <i data-lucide="search" aria-hidden="true"></i>
            Consultar
          </button>

        </div>
      </form>

    </section>
  `;
}

// ========================================
// ESTADÍSTICAS
// ========================================

function renderStatistics(records, variable, unit) {
  const values = records
    .filter((record) =>
      record.quality === "valid" &&
      Number.isFinite(record.value)
    )
    .map((record) => record.value);

  const canAggregate =
    variable !== "windDirection" &&
    values.length > 0;

  const average = canAggregate
    ? values.reduce((sum, value) => sum + value, 0) /
      values.length
    : null;

  const statistics = [
    {
      label: "Valor mínimo",
      value: canAggregate ? Math.min(...values) : null,
      icon: "arrow-down-to-line",
      tone: "info"
    },
    {
      label: "Valor promedio",
      value: average,
      icon: "activity",
      tone: "primary"
    },
    {
      label: "Valor máximo",
      value: canAggregate ? Math.max(...values) : null,
      icon: "arrow-up-to-line",
      tone: "warning"
    },
    {
      label: "Registros válidos",
      value: values.length,
      icon: "database",
      tone: "success",
      isCount: true
    }
  ];

  return statistics.map((item) => `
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
          ${formatNumber(item.value)}
        </strong>

        ${
          !item.isCount &&
          Number.isFinite(item.value) &&
          unit
            ? `<span>${escapeHtml(unit)}</span>`
            : ""
        }

      </div>

      <p>
        ${
          item.isCount
            ? "Mediciones disponibles"
            : canAggregate
              ? "Sobre los registros obtenidos"
              : variable === "windDirection"
                ? "No aplica a datos circulares"
                : "Sin datos disponibles"
        }
      </p>

    </article>
  `).join("");
}

// ========================================
// GRÁFICA
// ========================================

function renderChartSection() {
  return `
    <section class="card">

      <div class="card-header">
        <div>
          <h2 id="history-chart-title" class="card-title">
            Comportamiento histórico
          </h2>

          <p
            id="history-chart-description"
            class="card-description"
          ></p>
        </div>
      </div>

      <div class="history-chart-container">
        <canvas
          id="history-chart"
          role="img"
          aria-label="Gráfica de mediciones históricas"
        ></canvas>
      </div>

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

        <span id="history-record-count" class="record-count">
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

      <section
        id="history-statistics"
        class="history-stat-grid"
        aria-label="Estadísticas de las mediciones"
      ></section>

      ${renderChartSection()}

      ${renderTableSection()}
    `
  });
}

// ========================================
// COMPORTAMIENTO DE LA PANTALLA
// ========================================

export function mountHistory(container) {
  const find = (selector) =>
    container.querySelector(selector);

  const controller = new AbortController();
  const eventOptions = {
    signal: controller.signal
  };

  const stationSelect = find("#history-station");
  const variableSelect = find("#history-variable");
  const periodSelect = find("#history-period");

  const filterForm = find("#history-filter-form");

  const previousButton = find("#history-prev-page");
  const nextButton = find("#history-next-page");

  let chart = null;

  let records = [];
  let currentPage = 1;
  let currentLabel = "";

  function updateVariableOptions() {
    const measurements =
      STATION_VARIABLES[stationSelect.value] ?? [];

    variableSelect.innerHTML = measurements.map(
      (measurement) => {
        const config = getVariableConfig(
          measurement.variable
        );

        return `
          <option value="${escapeHtml(measurement.variable)}">
            ${escapeHtml(config.label)}
          </option>
        `;
      }
    ).join("");

    variableSelect.value =
      stationSelect.value === "soil"
        ? "soilMoisture"
        : "airTemperature";
  }

  function renderTable() {
    const sorted = [...records].sort(
      (a, b) =>
        Date.parse(b.measuredAt) -
        Date.parse(a.measuredAt)
    );

    const total = sorted.length;

    const totalPages = Math.max(
      1,
      Math.ceil(total / PAGE_SIZE)
    );

    currentPage = Math.min(
      currentPage,
      totalPages
    );

    const start =
      (currentPage - 1) * PAGE_SIZE;

    const visible = sorted.slice(
      start,
      start + PAGE_SIZE
    );

    find("#history-table-body").innerHTML =
      visible.length
        ? visible.map((record) => `
          <tr>
            <td>
              ${escapeHtml(formatDateTime(record.measuredAt))}
            </td>

            <td>${escapeHtml(currentLabel)}</td>

            <td class="table-measurement tabular-numbers">
              ${
                record.quality === "valid"
                  ? formatNumber(record.value)
                  : "—"
              }

              ${escapeHtml(record.unit ?? "")}
            </td>

            <td>
              ${
                record.quality === "valid"
                  ? renderStatusBadge("available", "Válida")
                  : renderStatusBadge("invalid")
              }
            </td>
          </tr>
        `).join("")
        : `
          <tr>
            <td colspan="4" class="table-empty">
              No hay registros disponibles.
            </td>
          </tr>
        `;

    find("#history-record-count").textContent =
      `${total} registros`;

    find("#history-pagination-summary").textContent =
      total
        ? `Mostrando registros ${start + 1}–${Math.min(
            start + PAGE_SIZE,
            total
          )} de ${total}`
        : "Sin registros disponibles";

    find("#history-page-number").textContent =
      `${currentPage} / ${totalPages}`;

    previousButton.disabled = currentPage <= 1;

    nextButton.disabled =
      currentPage >= totalPages;
  }

  function updateHistory() {
    const station = stationSelect.value;
    const variable = variableSelect.value;
    const period = periodSelect.value;

    const measurement =
      STATION_VARIABLES[station]?.find(
        (item) => item.variable === variable
      );

    if (!measurement) {
      return;
    }

    currentLabel = getVariableConfig(variable).label;

    const unit = measurement.unit ?? "";

    records = getDemoHistory({
      station,
      variable,
      period
    });

    currentPage = 1;

    find("#history-statistics").innerHTML =
      renderStatistics(records, variable, unit);

    find("#history-chart-title").textContent =
      currentLabel;

    find("#history-chart-description").textContent =
      `${records.length} registros históricos`;

    if (records.length) {
      const firstDate =
        formatDateTime(records[0].measuredAt);

      const lastDate =
        formatDateTime(records.at(-1).measuredAt);

      find("#history-chart-interval").textContent =
        `Cobertura de registros: ${firstDate} — ${lastDate}. ` +
        `Fecha de consulta: ${formatDateTime(DEMO_EVALUATED_AT)}.`;
    } else {
      find("#history-chart-interval").textContent =
        "No hay registros para el periodo seleccionado.";
    }

    if (chart) {
      chart.destroy();
      chart = null;
    }

    chart = createHistoryChart(
      find("#history-chart"),

      {
        label: currentLabel,
        records,
        unit,
        variable
      }
    );

    renderTable();

    initializeIcons();
  }

  stationSelect.addEventListener(
    "change",
    updateVariableOptions,
    eventOptions
  );

  filterForm.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      updateHistory();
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

  function cleanup() {
    controller.abort();

    if (chart) {
      chart.destroy();
      chart = null;
    }
  }

  try {
    updateVariableOptions();
    updateHistory();
  } catch (error) {
    cleanup();
    throw error;
  }

  return cleanup;
}