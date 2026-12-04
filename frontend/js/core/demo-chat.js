import {
  DEMO_ALERTS,
  DEMO_RECOMMENDATIONS,
  DEMO_MEASUREMENTS,
  DEMO_HISTORY,
  DEMO_ANALYSIS
} from "./demo-data.js";

export const SUGGESTED_QUESTIONS = [
  {
    icon: "sprout",
    text: "¿Cómo está mi planta?",
    description: "Consulta su estado general."
  },
  {
    icon: "droplets",
    text: "¿Necesito regar mi planta?",
    description: "Revisa la humedad del suelo."
  },
  {
    icon: "triangle-alert",
    text: "¿Qué alertas requieren atención?",
    description: "Conoce las condiciones detectadas."
  },
  {
    icon: "chart-line",
    text: "¿Cuál fue la humedad promedio?",
    description: "Consulta las mediciones históricas."
  }
];

function normalizeMessage(message) {
  return message
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function createResponse(
  answer,
  relatedAlertIds = [],
  relatedRecommendationIds = []
) {
  return {
    answer,
    relatedAlertIds,
    relatedRecommendationIds,
    provider: "demo"
  };
}

export function getDemoChatResponse(message) {
  const normalized = normalizeMessage(message);

  const moisture = DEMO_MEASUREMENTS.find(
    (item) => item.variable === "soilMoisture"
  );

  const temperature = DEMO_MEASUREMENTS.find(
    (item) => item.variable === "airTemperature"
  );

  const ph = DEMO_MEASUREMENTS.find(
    (item) => item.variable === "ph"
  );

  const watering = DEMO_RECOMMENDATIONS.find(
    (item) => item.id === "REC-WATERING-001"
  );

  if (
    ["hola", "hola agrobot", "buenos dias",
      "buenas tardes", "buenas noches"]
      .includes(normalized)
  ) {
    return createResponse(
      "¡Hola! Soy AgroBot, tu asistente agroambiental. " +
      "Puedo ayudarte a conocer las condiciones de tu planta, " +
      "sus mediciones, alertas y recomendaciones."
    );
  }

  if (
    normalized === "como esta mi planta" ||
    normalized === "cual es el estado de mi planta"
  ) {
    return createResponse(
      "Actualmente, el estado general de tu planta requiere atención.\n\n" +
      DEMO_ANALYSIS.summary + "\n\n" +
      `• Humedad del suelo: ${moisture.value} %.\n` +
      `• Temperatura ambiental: ${temperature.value} °C.\n` +
      `• pH del suelo: ${ph.value}.\n\n` +
      "Estas condiciones podrían favorecer el estrés hídrico. " +
      "Te recomiendo revisar el sustrato y continuar monitoreando " +
      "las condiciones ambientales.",

      DEMO_ALERTS.map((alert) => alert.id),

      DEMO_RECOMMENDATIONS.map(
        (recommendation) => recommendation.id
      )
    );
  }

  if (
    normalized === "necesito regar mi planta" ||
    normalized === "debo regar mi planta"
  ) {
    return createResponse(
      `La humedad del suelo es de ${moisture.value} %, ` +
      "por debajo del rango de referencia de demostración " +
      "de 30 a 60 %.\n\n" +
      `Además, la temperatura ambiental es de ${temperature.value} °C, ` +
      "lo que podría favorecer la pérdida de humedad.\n\n" +
      "Antes de regar, comprueba las condiciones del sustrato " +
      "y considera las necesidades específicas de tu planta.",

      watering.relatedAlertIds,

      [watering.id]
    );
  }

  if (
    normalized === "que alertas requieren atencion" ||
    normalized === "que alertas hay"
  ) {
    const alertDescriptions = DEMO_ALERTS.map(
      (alert, index) =>
        `${index + 1}. ${alert.title}.\n${alert.description}`
    ).join("\n\n");

    return createResponse(
      `Se identificaron ${DEMO_ALERTS.length} alertas:\n\n` +
      alertDescriptions,

      DEMO_ALERTS.map((alert) => alert.id),

      DEMO_RECOMMENDATIONS.map(
        (recommendation) => recommendation.id
      )
    );
  }

  if (
    normalized === "cual fue la humedad promedio" ||
    normalized === "cual fue el promedio de humedad del suelo"
  ) {
    const values = DEMO_HISTORY.map(
      (record) => record.value
    );

    const average =
      values.reduce((sum, value) => sum + value, 0) /
      values.length;

    return createResponse(
      "La humedad promedio del suelo fue de " +
      `${average.toFixed(1)} %.\n\n` +
      `• Valor mínimo: ${Math.min(...values)} %.\n` +
      `• Valor máximo: ${Math.max(...values)} %.\n` +
      `• Registros analizados: ${values.length}.\n\n` +
      "Estas estadísticas corresponden únicamente " +
      "a los registros históricos disponibles."
    );
  }

  if (normalized === "cual es la humedad del suelo") {
    return createResponse(
      `La humedad del suelo es de ${moisture.value} %. ` +
      "Se encuentra por debajo del rango de referencia " +
      "de demostración de 30 a 60 %."
    );
  }

  if (
    normalized === "que es el ph" ||
    normalized === "que significa el ph"
  ) {
    return createResponse(
      "El pH es una medida de la acidez o alcalinidad " +
      "de una sustancia.\n\n" +
      "En el suelo, influye en la disponibilidad de nutrientes " +
      "para las plantas. El rango adecuado depende de la especie " +
      "vegetal y de las características del sustrato."
    );
  }

  return createResponse(
    "Todavía no puedo responder esta consulta en el modo local. " +
    "Puedes seleccionar una de las preguntas sugeridas " +
    "sobre el estado de tu planta, la humedad, las alertas " +
    "o las estadísticas históricas."
  );
}