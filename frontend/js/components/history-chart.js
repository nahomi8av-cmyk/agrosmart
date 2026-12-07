import {
  formatMeasurement,
  formatMeasurementDate,
  formatWindDirectionLabel
} from "../core/formatters.js";

import {
  FORMAT_CONFIG
} from "../core/config.js";

// ========================================
// CONFIGURACIÓN DE LA GRÁFICA
// ========================================

export function buildHistoryChartConfig({
  label,
  records,
  unit = "",
  variable,
  rainfallMode = null
}) {
  const isDirection =
    variable === "windDirection";

  const isRainfall =
    variable === "rainfall";

  // Usar barras únicamente cuando se conoce
  // el significado de la precipitación.
  const useBarChart =
    isRainfall &&
    rainfallMode === "interval";

  const chartColor =
    isRainfall ? "#0284c7" : "#166534";

  const timeFormatter =
    new Intl.DateTimeFormat(
      FORMAT_CONFIG.locale,
      {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,

        timeZone:
          FORMAT_CONFIG.timezone
      }
    );

  return {
    type: useBarChart
      ? "bar"
      : "line",

    data: {
      datasets: [
        {
          label,

          data: records.map(
            (record) => ({
              x: Date.parse(
                record.measuredAt
              ),

              y:
                record.quality === "valid" &&
                Number.isFinite(record.value)

                  ? record.value
                  : null
            })
          ),

          borderColor: chartColor,

          backgroundColor: useBarChart
            ? "rgba(2, 132, 199, 0.55)"
            : "rgba(22, 101, 52, 0.08)",

          borderWidth: 2,

          pointRadius: isDirection || isRainfall
            ? 3
            : records.length > 300
              ? 1
              : 2,

          pointHoverRadius: 5,

          pointBackgroundColor:
            chartColor,

          tension: 0,

          // No conectar valores angulares
          // ni precipitaciones de modo desconocido.
          showLine:
            !isDirection &&
            !isRainfall,

          spanGaps: false,

          fill: false,

          borderRadius: 3,

          maxBarThickness: 12
        }
      ]
    },

    options: {
      responsive: true,

      maintainAspectRatio: false,

      animation: false,

      locale:
        FORMAT_CONFIG.locale,

      interaction: {
        mode: "nearest",
        axis: "x",
        intersect: false
      },

      plugins: {
        legend: {
          display: true,

          align: "start",

          labels: {
            usePointStyle: true,
            boxWidth: 8,
            padding: 18,
            color: "#64748b"
          }
        },

        tooltip: {
          backgroundColor: "#123d2b",
          padding: 12,
          displayColors: false,

          callbacks: {
            title(items) {
              const record =
                records[items[0]?.dataIndex];

              return record
                ? formatMeasurementDate(record)
                : "";
            },

            label(context) {
              const value =
                context.parsed.y;

              const formatted = isDirection
                ? formatWindDirectionLabel(value)
                : formatMeasurement(value, unit);

              return `${label}: ${formatted}`;
            }
          }
        }
      },

      scales: {
        x: {
          type: "linear",

          grid: {
            display: false
          },

          ticks: {
            color: "#64748b",
            maxTicksLimit: 7,
            maxRotation: 0,

            callback(value) {
              return timeFormatter.format(
                new Date(Number(value))
              );
            }
          },

          title: {
            display: true,
            text: "Fecha y hora — México"
          }
        },

        y: {
          ...(isDirection
            ? {
                min: 0,
                max: 360
              }
            : {
                beginAtZero: isRainfall
              }),

          grid: {
            color: "#e2e8f0"
          },

          ticks: {
            color: "#64748b",

            callback(value) {
              return formatMeasurement(
                Number(value),
                unit
              );
            }
          }
        }
      }
    }
  };
}

// ========================================
// CREACIÓN DE LA INSTANCIA
// ========================================

export function createHistoryChart(
  canvas,
  options
) {
  if (typeof window.Chart !== "function") {
    throw new Error(
      "Chart.js no está disponible."
    );
  }

  return new window.Chart(
    canvas,
    buildHistoryChartConfig(options)
  );
}