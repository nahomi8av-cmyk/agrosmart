import {
  ChatIntent
} from "./context-requirements.js";

// ========================================
// FORMATO DE VALORES
// ========================================

function formatValue(value, unit) {
  if (!Number.isFinite(value)) {
    return "no disponible";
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

// ========================================
// RESPUESTA ALTERNATIVA
// ========================================

export function generateFallbackResponse({
  context
}) {
  const paragraphs = [
    "El asistente generativo no está disponible en este momento. Te responderé utilizando la información disponible en AgroSmart."
  ];

  const intents =
    context.requirements.intents;

  // ========================================
  // SALUDOS Y CAPACIDADES
  // ========================================

  if (intents.includes(ChatIntent.GREETING)) {
    paragraphs.push(
      "¡Hola! Soy AgroBot, tu asistente de monitoreo."
    );
  }

  if (
    intents.includes(ChatIntent.CAPABILITIES) ||
    intents.includes(ChatIntent.CONCEPTUAL)
  ) {
    paragraphs.push(
      "Puedo consultar las mediciones de suelo y clima, alertas, recomendaciones y estadísticas históricas. Las explicaciones generativas detalladas están temporalmente limitadas."
    );
  }

  // ========================================
  // ANÁLISIS GENERAL
  // ========================================

  if (context.analysis?.summary) {
    paragraphs.push(
      context.analysis.summary
    );
  }

  // ========================================
  // MEDICIONES
  // ========================================

  if (context.measurements.length > 0) {
    const measurements =
      context.measurements.map((item) => {
        if (
          item.status === "no_data" ||
          item.status === "invalid" ||
          !Number.isFinite(item.value)
        ) {
          return `${item.label}: sin medición utilizable.`;
        }

        const value = formatValue(
          item.value,
          item.unit
        );

        if (item.status === "stale") {
          return `${item.label}: ${value} (medición desactualizada).`;
        }

        return `${item.label}: ${value}. ${item.message}`;
      });

    paragraphs.push(
      "Mediciones disponibles:\n" +
      measurements.join("\n")
    );
  }

  // ========================================
  // ALERTAS
  // ========================================

  if (context.alerts.length > 0) {
    paragraphs.push(
      "Alertas identificadas:\n" +

      context.alerts.map((alert) =>
        `- ${alert.title}: ${alert.description}`
      ).join("\n")
    );
  } else if (
    context.requirements.includeAlerts &&
    context.analysis
  ) {
    paragraphs.push(
      "El análisis no generó alertas. Esto no garantiza por sí solo que las condiciones de la planta sean adecuadas."
    );
  }

  // ========================================
  // RECOMENDACIONES
  // ========================================

  if (context.recommendations.length > 0) {
    paragraphs.push(
      "Recomendaciones del sistema:\n" +

      context.recommendations.map((item) =>
        `- ${item.title}: ${item.description}`
      ).join("\n")
    );
  }

  // ========================================
  // ESTADÍSTICAS HISTÓRICAS
  // ========================================

  if (context.historical) {
    const historical = context.historical;

    paragraphs.push(
      `Periodo histórico consultado: ${historical.period}.`
    );

    for (const station of Object.values(
      historical.stations
    )) {
      const stationName =
        station.stationType === "soil"
          ? "Estación de suelo"
          : "Estación meteorológica";

      if (station.status !== "available") {
        paragraphs.push(
          `${stationName}: no hay información histórica utilizable para el periodo solicitado.`
        );

        continue;
      }

      const statistics =
        station.statistics.map((item) => {
          if (!item.validCount) {
            return `- ${item.label}: sin registros válidos.`;
          }

          // Algunas variables, como la dirección
          // del viento, no tienen media aritmética.
          const values = [
            ["Mínimo", item.min],
            ["Máximo", item.max],
            ["Promedio", item.average]
          ]
            .filter(([, value]) =>
              Number.isFinite(value)
            )
            .map(([label, value]) =>
              `${label}: ${formatValue(value, item.unit)}`
            );

          return [
            `- ${item.label}`,
            ...values,
            `Registros válidos: ${item.validCount}`
          ].join(". ");
        });

      paragraphs.push(
        `${stationName}: ${station.returnedCount} registros consultados.\n` +

        statistics.join("\n")
      );
    }
  }

  // ========================================
  // LIMITACIONES DEL CONTEXTO
  // ========================================

  if (context.limitations.length > 0) {
    const limitations = [
      ...new Set(
        context.limitations.map(
          (item) => item.message
        )
      )
    ];

    paragraphs.push(
      "Consideraciones:\n" +
      limitations.map(
        (message) => `- ${message}`
      ).join("\n")
    );
  }

  // ========================================
  // RESULTADO ESTRUCTURADO
  // ========================================

  return {
    answer: paragraphs.join("\n\n"),

    provider: "rules",

    fallback: true,

    relatedAlertIds: [
      ...new Set(
        context.alerts.map(
          (alert) => alert.id
        )
      )
    ],

    relatedRecommendationIds: [
      ...new Set(
        context.recommendations.map(
          (item) => item.id
        )
      )
    ],

    evaluatedAt: context.evaluatedAt
  };
}