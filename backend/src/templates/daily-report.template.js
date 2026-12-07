// ========================================
// ETIQUETAS
// ========================================

const LABELS = Object.freeze({
  soilTemperature: "Temperatura del suelo",
  soilMoisture: "Humedad del suelo",
  ph: "pH",
  electricalConductivity: "Conductividad eléctrica",
  nitrogen: "Nitrógeno",
  phosphorus: "Fósforo",
  potassium: "Potasio",
  airTemperature: "Temperatura ambiental",
  airHumidity: "Humedad ambiental",
  windSpeed: "Velocidad del viento",
  windDirection: "Dirección del viento",
  rainfall: "Precipitación",
  luminosity: "Luminosidad"
});

const STATUS_LABELS = Object.freeze({
  normal: "Normal",
  attention: "Requiere atención",
  critical: "Crítico",
  insufficient_data: "Información insuficiente",
  available: "Disponible",
  stale: "Desactualizada",
  unavailable: "No disponible",
  error: "Error de consulta",
  complete: "Completa",
  partial: "Parcial",
  demo: "Referencias de demostración",
  validated: "Referencias validadas"
});

const STATIONS = [
  ["soil", "Estación de suelo"],
  ["weather", "Estación meteorológica"]
];

// ========================================
// FORMATO SEGURO
// ========================================

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatValue(value, unit = null) {
  if (!Number.isFinite(value)) {
    return "No disponible";
  }

  const formatted = new Intl.NumberFormat(
    "es-MX",
    {
      maximumFractionDigits: 2
    }
  ).format(value);

  return unit
    ? `${formatted} ${unit}`
    : formatted;
}

function formatDate(value, timezone) {
  const date = new Date(value);

  if (
    value == null ||
    !Number.isFinite(date.getTime())
  ) {
    return "No disponible";
  }

  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone
  }).format(date);
}

function formatStatus(status) {
  return STATUS_LABELS[status] ?? status;
}

// ========================================
// CONSTRUIR CONTENIDO DEL REPORTE
// ========================================

export function buildDailyReportEmail({
  report,
  timezone = "America/Mexico_City"
}) {
  const { data, meta } = report;

  const sections = [];

  function addSection(title, lines) {
    sections.push({
      title,
      lines
    });
  }

  // ========================================
  // INFORMACIÓN GENERAL
  // ========================================

  addSection("Información general", [
    `Generado: ${formatDate(data.generatedAt, timezone)}`,
    `Desde: ${formatDate(data.period.from, timezone)}`,
    `Hasta: ${formatDate(data.period.to, timezone)}`,
    `Zona horaria: ${timezone}`,
    `Fuente: ${meta.source === "mock" ? "Datos simulados" : "Supabase"}`,
    `Estado general: ${formatStatus(data.overallStatus)}`,
    `Disponibilidad de datos: ${formatStatus(data.dataStatus)}`,
    `Referencias: ${formatStatus(data.referenceMode)}`
  ]);

  addSection("Resumen y limitaciones", [
    data.summary
  ]);

  // ========================================
  // ÚLTIMAS MEDICIONES
  // ========================================

  for (const [stationType, title] of STATIONS) {
    const snapshot =
      data.latestMeasurements[stationType];

    const lines = [
      `Disponibilidad: ${formatStatus(snapshot.availability.status)}`
    ];

    const reading = snapshot.reading;

    if (reading === null) {
      lines.push(
        "No existe una medición disponible."
      );
    } else {
      lines.push(
        `Medición: ${formatDate(reading.measuredAt, timezone)}`
      );

      for (const [variable, value] of Object.entries(
        reading.measurements
      )) {
        const label = LABELS[variable] ?? variable;

        const formatted =
          reading.quality[variable] === "valid"
            ? formatValue(
                value,
                reading.units[variable]
              )
            : "No disponible";

        lines.push(
          `${label}: ${formatted}`
        );
      }

      if (stationType === "weather") {
        const metadata = reading.metadata ?? {};

        if (
          Number.isFinite(
            metadata.rainfallLastHour
          )
        ) {
          lines.push(
            `Precipitación acumulada de la última hora (según estación): ${
              formatValue(
                metadata.rainfallLastHour,
                metadata.rainfallAccumulationUnit
              )
            }`
          );
        }

        if (
          Number.isFinite(
            metadata.rainfallLastDay
          )
        ) {
          lines.push(
            `Acumulado diario de precipitación (según estación): ${
              formatValue(
                metadata.rainfallLastDay,
                metadata.rainfallAccumulationUnit
              )
            }`
          );
        }

        if (metadata.rainfallMode) {
          lines.push(
            `Modo de precipitación: ${metadata.rainfallMode}`
          );
        }

        if (metadata.rainfallLastHourComplete === false) {
          lines.push(
            "El acumulado de la última hora está incompleto."
          );
        }

        if (metadata.rainfallLastDayComplete === false) {
          lines.push(
            "El acumulado diario está incompleto."
          );
        }

        lines.push(
          "Los acumulados no representan necesariamente el total de las últimas 24 horas."
        );
      }
    }

    addSection(title, lines);
  }

  // ========================================
  // ESTADÍSTICAS
  // ========================================

  for (const [stationType, title] of STATIONS) {
    const statistics = data.statistics[stationType];

    const lines = [];

    if (statistics.length === 0) {
      lines.push(
        "No hay estadísticas disponibles para el periodo."
      );
    }

    for (const item of statistics) {
      const label =
        LABELS[item.variable] ?? item.variable;

      const values = [
        `Válidas: ${item.validCount}`,
        `Descartadas: ${item.discardedCount}`
      ];

      for (const [name, value] of [
        ["Mínimo", item.min],
        ["Máximo", item.max],
        ["Promedio", item.average]
      ]) {
        if (Number.isFinite(value)) {
          values.push(
            `${name}: ${formatValue(value, item.unit)}`
          );
        }
      }

      lines.push(
        `${label}: ${values.join(" | ")}`
      );
    }

    if (meta.historyTruncated[stationType]) {
      lines.push(
        "Historial truncado: las estadísticas representan únicamente los registros procesados."
      );
    }

    addSection(
      `Estadísticas — ${title}`,
      lines
    );
  }

  // ========================================
  // ALERTAS Y RECOMENDACIONES
  // ========================================

  addSection(
    "Alertas actuales",

    data.alerts.length > 0
      ? data.alerts.map(
          (alert) =>
            `[${alert.severity}] ${alert.title}: ${alert.description}`
        )

      : ["No se generaron alertas."]
  );

  addSection(
    "Recomendaciones",

    data.recommendations.length > 0
      ? data.recommendations.map(
          (item) =>
            `[${item.priority}] ${item.title}: ${item.description}`
        )

      : ["No se generaron recomendaciones."]
  );

  // ========================================
  // VERSIÓN DE TEXTO PLANO
  // ========================================

  const text = [
    "AgroSmart — Reporte diario",

    ...sections.map(
      ({ title, lines }) =>
        `${title}\n${lines.join("\n")}`
    ),

    "Reporte informativo generado por AgroSmart."
  ].join("\n\n");

  // ========================================
  // VERSIÓN HTML
  // ========================================

  const html = `
    <!DOCTYPE html>
    <html lang="es">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport"
              content="width=device-width, initial-scale=1">
      </head>

      <body style="margin:0;background:#f3f5f4;color:#202b25;
                   font-family:Arial,sans-serif;">

        <div style="max-width:680px;margin:0 auto;padding:20px;">

          <div style="background:#246343;color:white;
                      padding:24px;border-radius:12px;">

            <p style="font-size:14px;margin:0;">
              AgroSmart
            </p>

            <h1 style="font-size:25px;margin:8px 0;">
              Reporte diario
            </h1>

            <p style="margin:0;">
              Monitoreo inteligente agroambiental
            </p>
          </div>

          ${meta.source === "mock"
            ? `<p style="background:#fff3cd;padding:12px;">
                 Este reporte contiene datos simulados.
               </p>`
            : ""}

          ${sections.map(
            ({ title, lines }) => `
              <div style="background:white;margin-top:16px;
                          padding:20px;border-radius:10px;">

                <h2 style="font-size:18px;color:#246343;
                           margin-top:0;">
                  ${escapeHtml(title)}
                </h2>

                ${lines.map(
                  (line) => `
                    <p style="font-size:14px;line-height:1.6;">
                      ${escapeHtml(line)
                        .replaceAll("\n", "<br>")}
                    </p>
                  `
                ).join("")}

              </div>
            `
          ).join("")}

          <p style="font-size:12px;color:#69736e;
                    text-align:center;margin:24px 0;">
            Reporte informativo generado por AgroSmart.
          </p>

        </div>
      </body>
    </html>
  `;

  return {
    subject:
      meta.source === "mock"
        ? "AgroSmart | Reporte diario (simulación)"
        : "AgroSmart | Reporte diario",

    text,
    html
  };
}