import {
  AssessmentStatus
} from "../classifier.js";

import {
  AlertSeverity,
  AlertCategory,
  findAssessment,
  createEvidence,
  createAlert,
  createThresholdRule,
  evaluateRules
} from "./rule.helpers.js";

// =============================================
// REGLA ESPECIAL: PRECIPITACIÓN DETECTADA
// =============================================

const rainfallRule = Object.freeze({
  id: "RULE-WEATHER-006",
  category: AlertCategory.WEATHER,
  stationType: "weather",
  variable: "rainfall",
  title: "Precipitación detectada",

  recommendationIds: Object.freeze([
    "REC-WEATHER-005"
  ]),

  // IF: antecedente de la regla.
  when(context) {
    const assessment = findAssessment(
      context.assessments,
      "weather",
      "rainfall"
    );

    const reading = context.readings.weather;

    if (!assessment || !reading) {
      return false;
    }

    // La medición debe ser técnicamente válida.
    if (reading.quality?.rainfall !== "valid") {
      return false;
    }

    // Una medición sin referencia puede utilizarse
    // para detectar eventos meteorológicos.
    const usableStatuses = [
      AssessmentStatus.NORMAL,
      AssessmentStatus.WARNING,
      AssessmentStatus.CRITICAL,
      AssessmentStatus.NO_REFERENCE
    ];

    if (!usableStatuses.includes(assessment.status)) {
      return false;
    }

    // Validar el valor y la unidad.
    if (
      !Number.isFinite(assessment.value) ||
      assessment.value <= 0 ||
      assessment.unit !== "mm"
    ) {
      return false;
    }

    // Solamente utilizar precipitación cuyo
    // significado temporal esté confirmado.
    const metadata = reading.metadata;

    if (metadata?.rainfallMode !== "interval") {
      return false;
    }

    if (
      !Number.isSafeInteger(
        metadata.rainfallPeriodSeconds
      ) ||
      metadata.rainfallPeriodSeconds <= 0
    ) {
      return false;
    }

    return true;
  },

  // THEN: consecuente de la regla.
  then(context) {
    const assessment = findAssessment(
      context.assessments,
      "weather",
      "rainfall"
    );

    const reading = context.readings.weather;

    const periodSeconds =
      reading.metadata.rainfallPeriodSeconds;

    const description =
      `Se registraron ${assessment.value} mm de ` +
      `precipitación durante un intervalo de ` +
      `${periodSeconds} segundos.`;

    return createAlert({
      ruleId: "RULE-WEATHER-006",

      scopeId:
        reading.stationId ?? "weather-01",

      severity: AlertSeverity.INFO,
      category: AlertCategory.WEATHER,
      title: "Precipitación detectada",
      description,

      evidence: [
        createEvidence(assessment)
      ],

      recommendationIds: [
        "REC-WEATHER-005"
      ],

      evaluatedAt: context.evaluatedAt
    });
  }
});

// =============================================
// REGLAS DE PRODUCCIÓN: METEOROLOGÍA
// =============================================

export const weatherRules = Object.freeze([
  // ===========================================
  // TEMPERATURA AMBIENTAL
  // ===========================================

  // RULE-WEATHER-001
  createThresholdRule({
    id: "RULE-WEATHER-001",
    stationType: "weather",
    variable: "airTemperature",
    direction: "above",
    title: "Temperatura ambiental elevada",
    recommendationIds: [
      "REC-WEATHER-001"
    ]
  }),

  // RULE-WEATHER-002
  createThresholdRule({
    id: "RULE-WEATHER-002",
    stationType: "weather",
    variable: "airTemperature",
    direction: "below",
    title: "Temperatura ambiental baja",
    recommendationIds: [
      "REC-WEATHER-002"
    ]
  }),

  // ===========================================
  // HUMEDAD AMBIENTAL
  // ===========================================

  // RULE-WEATHER-003
  createThresholdRule({
    id: "RULE-WEATHER-003",
    stationType: "weather",
    variable: "airHumidity",
    direction: "below",
    title: "Humedad ambiental baja",
    recommendationIds: [
      "REC-WEATHER-003"
    ]
  }),

  // RULE-WEATHER-004
  createThresholdRule({
    id: "RULE-WEATHER-004",
    stationType: "weather",
    variable: "airHumidity",
    direction: "above",
    title: "Humedad ambiental elevada",
    recommendationIds: [
      "REC-WEATHER-003"
    ]
  }),

  // ===========================================
  // VELOCIDAD DEL VIENTO
  // ===========================================

  // RULE-WEATHER-005
  createThresholdRule({
    id: "RULE-WEATHER-005",
    stationType: "weather",
    variable: "windSpeed",
    direction: "above",
    title: "Velocidad elevada del viento",
    recommendationIds: [
      "REC-WEATHER-004"
    ]
  }),

  // ===========================================
  // PRECIPITACIÓN
  // ===========================================

  // RULE-WEATHER-006
  rainfallRule

  // RULE-WEATHER-007:
  // Pendiente de referencias de luminosidad.

  // RULE-WEATHER-008:
  // Pendiente de análisis histórico y contexto
  // temporal para detectar luminosidad baja
  // prolongada.
]);

// =============================================
// EVALUACIÓN DE REGLAS METEOROLÓGICAS
// =============================================

export function evaluateWeatherRules(context) {
  return evaluateRules(
    weatherRules,
    context
  );
}