export function createHistoryChart(
  canvas,
  {
    label,
    records,
    unit = "",
    variable
  }
) {
  if (typeof window.Chart !== "function") {
    throw new Error("Chart.js no está disponible.");
  }

  const timeFormatter = new Intl.DateTimeFormat(
    "es-MX",
    {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Mexico_City"
    }
  );

  const isDirection = variable === "windDirection";

  const isRainfall = variable === "rainfall";
const validValues = records
  .filter((record) =>
    record.quality === "valid" &&
    Number.isFinite(record.value)
  )
  .map((record) => record.value);

const hasOnlyZeroRainfall =
  isRainfall &&
  validValues.length > 0 &&
  validValues.every((value) => value === 0);

const useBarChart =
  isRainfall && !hasOnlyZeroRainfall;
  const chartColor = "#166534";

  return new window.Chart(canvas, {
    type: useBarChart ? "bar" : "line",

    data: {
      labels: records.map((record) =>
        timeFormatter.format(
          new Date(record.measuredAt)
        )
      ),

      datasets: [
        {
          label,

          data: records.map((record) =>
            record.quality === "valid"
              ? record.value
              : null
          ),

          borderColor: chartColor,

          backgroundColor: "rgba(22, 101, 52, 0.10)",

          borderWidth: 2,

          pointRadius: 3,

          pointHoverRadius: 6,

          pointBackgroundColor: chartColor,

          pointBorderColor: "#ffffff",

          pointBorderWidth: 1.5,

          tension: 0,

          fill: !isDirection && !isRainfall,

          showLine: !isDirection,

          spanGaps: false,

          borderRadius: 4
        }
      ]
    },

    options: {
      responsive: true,

      maintainAspectRatio: false,

      animation: false,

      interaction: {
        mode: "index",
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
            label(context) {
              return `${label}: ${context.parsed.y} ${unit}`.trim();
            }
          }
        }
      },

      scales: {
        x: {
          grid: {
            display: false
          },

          ticks: {
            color: "#64748b",
            maxTicksLimit: 8,
            maxRotation: 0
          }
        },

        y: {
          ...(isDirection
            ? { min: 0, max: 360 }
            : { beginAtZero: true }),

          grid: {
            color: "#e2e8f0"
          },

          ticks: {
            color: "#64748b",

            callback(value) {
              return `${value} ${unit}`.trim();
            }
          }
        }
      }
    }
  });
}