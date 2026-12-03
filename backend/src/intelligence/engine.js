import {
  AssessmentStatus,
  classifyStation
} from "./classifier.js";

import {
  demoThresholds
} from "./knowledge/thresholds.js";

import {
  evaluateSoilRules
} from "./rules/soil.rules.js";

import {
  evaluateWeatherRules
} from "./rules/weather.rules.js";

import {
  evaluateStationRules
} from "./rules/station.rules.js";

import {
  AlertSeverity,
  AlertCategory,
  getRecommendationPriority
} from "./rules/rule.helpers.js";

import {
  RecommendationPriority,
  createRecommendation
} from "./recommendations.js";

// =============================================
// ESTADOS GENERALES DEL ANÁLISIS
// =============================================

export const OverallStatus = Object.freeze({
  NORMAL: "normal",
  ATTENTION: "attention",
  CRITICAL: "critical",
  INSUFFICIENT_DATA: "insufficient_data"
});

export const DataStatus = Object.freeze({
  COMPLETE: "complete",
  PARTIAL: "partial",
  UNAVAILABLE: "unavailable"
});

// =============================================
// ORDEN DE SEVERIDADES Y PRIORIDADES
// =============================================

const severityRank = Object.freeze({
  [AlertSeverity.CRITICAL]: 3,
  [AlertSeverity.WARNING]: 2,
  [AlertSeverity.INFO]: 1
});

const priorityRank = Object.freeze({
  [RecommendationPriority.HIGH]: 3,
  [RecommendationPriority.MEDIUM]: 2,
  [RecommendationPriority.LOW]: 1
});

const usableStatuses = Object.freeze([
  AssessmentStatus.NORMAL,
  AssessmentStatus.WARNING,
  AssessmentStatus.CRITICAL,
  AssessmentStatus.NO_REFERENCE
]);

const agronomicStatuses = Object.freeze([
  AssessmentStatus.NORMAL,
  AssessmentStatus.WARNING,
  AssessmentStatus.CRITICAL
]);

// =============================================
// VALIDACIÓN DE PARÁMETROS
// =============================================

function validateAnalysisOptions({
  evaluatedAt,
  plantConfig,
  soilMaxAgeSeconds,
  weatherMaxAgeSeconds
}) {
  if (
    typeof evaluatedAt !== "string" ||
    !Number.isFinite(Date.parse(evaluatedAt))
  ) {
    throw new Error(
      "La fecha de evaluación no es válida."
    );
  }

  if (
    !plantConfig ||
    !["demo", "validated", "unavailable"]
      .includes(plantConfig.referenceMode)
  ) {
    throw new Error(
      "La configuración de referencias no es válida."
    );
  }

  for (const maxAgeSeconds of [
    soilMaxAgeSeconds,
    weatherMaxAgeSeconds
  ]) {
    if (
      !Number.isSafeInteger(maxAgeSeconds) ||
      maxAgeSeconds < 0
    ) {
      throw new Error(
        "La antigüedad máxima de las mediciones no es válida."
      );
    }
  }
}

// =============================================
// MODO EFECTIVO DE REFERENCIAS
// =============================================

function resolveReferenceMode(
  readings,
  plantConfig
) {
  // Las referencias validadas todavía
  // no están implementadas.
  if (plantConfig.referenceMode !== "demo") {
    return "unavailable";
  }

  const availableReadings = Object.values(
    readings
  ).filter(
    (reading) =>
      reading !== null &&
      reading !== undefined
  );

  // No permitir referencias sintéticas
  // cuando existan mediciones reales.
  if (
    availableReadings.some(
      (reading) => reading.source !== "mock"
    )
  ) {
    return "unavailable";
  }

  return "demo";
}

// =============================================
// DISPONIBILIDAD DE LOS DATOS
// =============================================

export function determineDataStatus(assessments) {
  if (assessments.length === 0) {
    return DataStatus.UNAVAILABLE;
  }

  const usableCount = assessments.filter(
    (assessment) =>
      usableStatuses.includes(assessment.status)
  ).length;

  if (usableCount === 0) {
    return DataStatus.UNAVAILABLE;
  }

  if (usableCount === assessments.length) {
    return DataStatus.COMPLETE;
  }

  return DataStatus.PARTIAL;
}

// =============================================
// ESTADO GENERAL DEL ANÁLISIS
// =============================================

export function determineOverallStatus({
  assessments,
  alerts,
  dataStatus,
  referenceMode
}) {
  // Las alertas técnicas no representan
  // directamente condiciones agronómicas.
  const agronomicAlerts = alerts.filter(
    (alert) =>
      alert.category !== AlertCategory.STATION
  );

  const hasCriticalAssessment = assessments.some(
    (assessment) =>
      assessment.status === AssessmentStatus.CRITICAL
  );

  const hasCriticalAlert = agronomicAlerts.some(
    (alert) =>
      alert.severity === AlertSeverity.CRITICAL
  );

  // 1. Priorizar condiciones críticas.
  if (hasCriticalAssessment || hasCriticalAlert) {
    return OverallStatus.CRITICAL;
  }

  const hasWarningAssessment = assessments.some(
    (assessment) =>
      assessment.status === AssessmentStatus.WARNING
  );

  const hasWarningAlert = agronomicAlerts.some(
    (alert) =>
      alert.severity === AlertSeverity.WARNING
  );

  // 2. Identificar condiciones de advertencia.
  if (hasWarningAssessment || hasWarningAlert) {
    return OverallStatus.ATTENTION;
  }

  // 3. Comprobar si existen datos y
  // conocimiento suficientes.
  if (
    dataStatus !== DataStatus.COMPLETE ||
    referenceMode === "unavailable"
  ) {
    return OverallStatus.INSUFFICIENT_DATA;
  }

  // Estas claves solamente identifican las
  // variables que requieren referencias.
  // No se utilizan aquí sus límites numéricos.
  for (const stationType of ["soil", "weather"]) {
    const requiredVariables = Object.keys(
      demoThresholds[stationType]
    );

    for (const variable of requiredVariables) {
      const assessment = assessments.find(
        (item) =>
          item.stationType === stationType &&
          item.variable === variable
      );

      if (
        !assessment ||
        !agronomicStatuses.includes(
          assessment.status
        ) ||
        !assessment.reference
      ) {
        return OverallStatus.INSUFFICIENT_DATA;
      }
    }
  }

  // 4. Todas las condiciones evaluables
  // se encuentran dentro de sus referencias.
  return OverallStatus.NORMAL;
}

// =============================================
// ORDENAMIENTO DE ALERTAS
// =============================================

export function sortAlerts(alerts) {
  return [...alerts].sort(
    (first, second) => {
      const difference =
        severityRank[second.severity] -
        severityRank[first.severity];

      if (difference !== 0) {
        return difference;
      }

      return first.id.localeCompare(second.id);
    }
  );
}

// =============================================
// CONSTRUCCIÓN DE RECOMENDACIONES
// =============================================

export function buildRecommendations(alerts) {
  const grouped = new Map();

  for (const alert of alerts) {
    const priority = getRecommendationPriority(
      alert.severity
    );

    for (const id of alert.recommendationIds) {
      if (!grouped.has(id)) {
        grouped.set(id, {
          id,
          priority,
          reasons: new Set(),
          relatedAlertIds: new Set()
        });
      }

      const current = grouped.get(id);

      // Conservar la prioridad más alta.
      if (
        priorityRank[priority] >
        priorityRank[current.priority]
      ) {
        current.priority = priority;
      }

      // Conservar las justificaciones.
      current.reasons.add(alert.description);

      // Conservar las alertas relacionadas.
      current.relatedAlertIds.add(alert.id);
    }
  }

  const recommendations = Array.from(
    grouped.values()
  ).map((item) =>
    createRecommendation({
      id: item.id,
      priority: item.priority,

      reason: [...item.reasons].join(" "),

      relatedAlertIds: [
        ...item.relatedAlertIds
      ]
    })
  );

  // Ordenar primero las recomendaciones
  // con mayor prioridad.
  return recommendations.sort(
    (first, second) => {
      const difference =
        priorityRank[second.priority] -
        priorityRank[first.priority];

      if (difference !== 0) {
        return difference;
      }

      return first.id.localeCompare(second.id);
    }
  );
}

// =============================================
// GENERACIÓN DEL RESUMEN
// =============================================

function createSummary({
  overallStatus,
  dataStatus,
  referenceMode,
  assessments,
  alerts,
  recommendations
}) {
  const messages = [];

  switch (overallStatus) {
    case OverallStatus.CRITICAL:
      messages.push(
        "Se detectaron condiciones críticas que requieren atención prioritaria."
      );
      break;

    case OverallStatus.ATTENTION:
      messages.push(
        "Se detectaron condiciones fuera de referencia que requieren atención."
      );
      break;

    case OverallStatus.INSUFFICIENT_DATA:
      messages.push(
        "No existe información o conocimiento suficiente para determinar el estado general."
      );
      break;

    case OverallStatus.NORMAL:
      messages.push(
        "Las variables evaluables se encuentran dentro de sus rangos de referencia."
      );
      break;
  }

  switch (dataStatus) {
    case DataStatus.COMPLETE:
      messages.push(
        "Las mediciones monitoreadas se encuentran disponibles y vigentes según las validaciones actuales."
      );
      break;

    case DataStatus.PARTIAL:
      messages.push(
        "El análisis está limitado por la disponibilidad, calidad o antigüedad de algunas mediciones."
      );
      break;

    case DataStatus.UNAVAILABLE:
      messages.push(
        "No existen mediciones actuales utilizables."
      );
      break;
  }

  if (referenceMode === "demo") {
    messages.push(
      "El análisis utiliza referencias sintéticas de demostración, no referencias agronómicas validadas."
    );
  }

  if (referenceMode === "unavailable") {
    messages.push(
      "No se dispone de referencias agronómicas validadas y aplicables para evaluar las condiciones de la planta."
    );
  }

  const criticalCount = assessments.filter(
    (assessment) =>
      assessment.status === AssessmentStatus.CRITICAL
  ).length;

  const warningCount = assessments.filter(
    (assessment) =>
      assessment.status === AssessmentStatus.WARNING
  ).length;

  messages.push(
    `Variables evaluadas: ${assessments.length}. ` +
    `Condiciones críticas: ${criticalCount}. ` +
    `Advertencias agronómicas: ${warningCount}.`
  );

  messages.push(
    `Alertas generadas: ${alerts.length}. ` +
    `Recomendaciones generadas: ${recommendations.length}.`
  );

  return messages.join(" ");
}

// =============================================
// MOTOR DE INFERENCIA
// =============================================

export function analyzeMeasurements({
  soil = null,
  weather = null,
  evaluatedAt,
  plantConfig,
  soilMaxAgeSeconds = 600,
  weatherMaxAgeSeconds = 600
}) {
  validateAnalysisOptions({
    evaluatedAt,
    plantConfig,
    soilMaxAgeSeconds,
    weatherMaxAgeSeconds
  });

  // Normalizar el instante de evaluación.
  const analysisDate = new Date(
    evaluatedAt
  ).toISOString();

  const readings = {
    soil,
    weather
  };

  const referenceMode = resolveReferenceMode(
    readings,
    plantConfig
  );

  // Utilizar una configuración efectiva
  // sin modificar la configuración original.
  const effectivePlantConfig = {
    ...plantConfig,
    referenceMode
  };

  // ===========================================
  // 1. CLASIFICAR LAS MEDICIONES
  // ===========================================

  const soilAssessments = classifyStation({
    reading: soil,
    stationType: "soil",
    evaluatedAt: analysisDate,
    maxAgeSeconds: soilMaxAgeSeconds,
    plantConfig: effectivePlantConfig
  });

  const weatherAssessments = classifyStation({
    reading: weather,
    stationType: "weather",
    evaluatedAt: analysisDate,
    maxAgeSeconds: weatherMaxAgeSeconds,
    plantConfig: effectivePlantConfig
  });

  const assessments = [
    ...soilAssessments,
    ...weatherAssessments
  ];

  // ===========================================
  // 2. CONSTRUIR EL CONTEXTO DE INFERENCIA
  // ===========================================

  const context = {
    assessments,
    readings,
    plantConfig: effectivePlantConfig,
    evaluatedAt: analysisDate
  };

  // ===========================================
  // 3. EVALUAR LAS REGLAS DE PRODUCCIÓN
  // ===========================================

  const soilAlerts = evaluateSoilRules(
    context
  );

  const weatherAlerts = evaluateWeatherRules(
    context
  );

  const stationAlerts = evaluateStationRules(
    context
  );

  // AGR-019 incorporará las reglas
  // combinadas en esta sección.

  // ===========================================
  // 4. ORDENAR LAS ALERTAS
  // ===========================================

  const alerts = sortAlerts([
    ...soilAlerts,
    ...weatherAlerts,
    ...stationAlerts
  ]);

  // ===========================================
  // 5. GENERAR LAS RECOMENDACIONES
  // ===========================================

  const recommendations = buildRecommendations(
    alerts
  );

  // ===========================================
  // 6. DETERMINAR LA DISPONIBILIDAD
  // ===========================================

  const dataStatus = determineDataStatus(
    assessments
  );

  // ===========================================
  // 7. DETERMINAR EL ESTADO GENERAL
  // ===========================================

  const overallStatus = determineOverallStatus({
    assessments,
    alerts,
    dataStatus,
    referenceMode
  });

  // ===========================================
  // 8. GENERAR EL RESUMEN
  // ===========================================

  const summary = createSummary({
    overallStatus,
    dataStatus,
    referenceMode,
    assessments,
    alerts,
    recommendations
  });

  // ===========================================
  // 9. DEVOLVER EL RESULTADO DEL ANÁLISIS
  // ===========================================

  return {
    evaluatedAt: analysisDate,
    overallStatus,
    dataStatus,
    referenceMode,
    summary,
    assessments,
    alerts,
    recommendations
  };
}