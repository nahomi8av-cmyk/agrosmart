import {
  AssessmentStatus,
  classifyStation
} from "./classifier.js";

import {
  demoThresholds
} from "./knowledge/thresholds.js";

import {
  evaluateStationCompatibility,
  CompatibilityReason
} from "./compatibility.js";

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
  evaluateCombinedRules
} from "./rules/combined.rules.js";

import {
  AlertSeverity,
  AlertCategory
} from "./rules/rule.helpers.js";

import {
  consolidateRecommendations
} from "./consolidation.js";

import {
  STATION_AVAILABILITY
} from "../utils/station-availability.js";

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
// ORDEN DE SEVERIDADES
// =============================================

const severityRank = Object.freeze({
  [AlertSeverity.CRITICAL]: 3,
  [AlertSeverity.WARNING]: 2,
  [AlertSeverity.INFO]: 1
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
  weatherMaxAgeSeconds,
  maxStationTimeSkewSeconds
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

  if (
    !Number.isSafeInteger(
      maxStationTimeSkewSeconds
    ) ||
    maxStationTimeSkewSeconds < 0
  ) {
    throw new Error(
      "El desfase máximo entre estaciones no es válido."
    );
  }
}

// =============================================
// VALIDACIÓN DE ESTADOS DE ESTACIONES
// =============================================

function validateStationStatuses(
  stationStatuses,
  readings
) {
  if (
    stationStatuses === null ||
    typeof stationStatuses !== "object" ||
    Array.isArray(stationStatuses)
  ) {
    throw new TypeError(
      "Los estados de las estaciones no son válidos."
    );
  }

  const allowedStations = [
    "soil",
    "weather"
  ];

  const allowedStatuses = Object.values(
    STATION_AVAILABILITY
  );

  for (const [
    stationType,
    status
  ] of Object.entries(stationStatuses)) {
    if (!allowedStations.includes(stationType)) {
      throw new TypeError(
        "El tipo de estación no es válido."
      );
    }

    if (!allowedStatuses.includes(status)) {
      throw new TypeError(
        "El estado de disponibilidad no es válido."
      );
    }

    const hasReading =
      readings[stationType] !== null &&
      readings[stationType] !== undefined;

    const requiresReading =
      status === STATION_AVAILABILITY.AVAILABLE ||
      status === STATION_AVAILABILITY.STALE;

    if (requiresReading !== hasReading) {
      throw new TypeError(
        "El estado de disponibilidad no coincide " +
        "con la medición de la estación."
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
  const availableReadings = Object.values(
    readings
  ).filter(
    (reading) =>
      reading !== null &&
      reading !== undefined
  );

  if (plantConfig.referenceMode === "demo") {
    return availableReadings.every(
      (reading) => reading.source === "mock"
    )
      ? "demo"
      : "unavailable";
  }

  if (plantConfig.referenceMode === "validated") {
    const hasCompatibleKnowledge =
      plantConfig.scientificName === "Allium cepa" &&
      plantConfig.measurementCompatibility?.airTemperature === true;

    return (
      hasCompatibleKnowledge &&
      availableReadings.length > 0 &&
      availableReadings.every(
        (reading) => reading.source === "supabase"
      )
    )
      ? "validated"
      : "unavailable";
  }

  return "unavailable";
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

  // 3. Comprobar disponibilidad y conocimiento.
  if (
    dataStatus !== DataStatus.COMPLETE ||
    referenceMode === "unavailable"
  ) {
    return OverallStatus.INSUFFICIENT_DATA;
  }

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

  // 4. Las condiciones evaluables se encuentran
  //    dentro de sus referencias.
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

// Se conserva esta función pública para mantener
// compatibilidad con AGR-018.
//
// La implementación se delega al nuevo componente
// de consolidación desarrollado en AGR-019.

export function buildRecommendations(alerts) {
  return consolidateRecommendations(alerts);
}

// =============================================
// DESCRIPCIÓN DE COMPATIBILIDAD
// =============================================

function describeCompatibility(
  compatibility,
  stationStatuses = {}
) {
  if (compatibility.canCombine) {
    return (
      "Los registros de ambas estaciones cumplen " +
      "los criterios de compatibilidad configurados."
    );
  }

  const reasons = [];

  for (const reason of compatibility.reasons) {
    switch (reason) {
      case CompatibilityReason.SOIL_UNAVAILABLE:
  reasons.push(
    stationStatuses.soil ===
      STATION_AVAILABILITY.ERROR
      ? "error de consulta de suelo"
      : "ausencia de registros de suelo"
  );
  break;

case CompatibilityReason.WEATHER_UNAVAILABLE:
  reasons.push(
    stationStatuses.weather ===
      STATION_AVAILABILITY.ERROR
      ? "error de consulta meteorológica"
      : "ausencia de registros meteorológicos"
  );
  break;

      case CompatibilityReason.SOIL_INVALID_TIMESTAMP:
        reasons.push(
          "fecha de medición del suelo inválida"
        );
        break;

      case CompatibilityReason.WEATHER_INVALID_TIMESTAMP:
        reasons.push(
          "fecha de medición meteorológica inválida"
        );
        break;

      case CompatibilityReason.SOIL_STALE:
        reasons.push(
          "mediciones de suelo desactualizadas"
        );
        break;

      case CompatibilityReason.WEATHER_STALE:
        reasons.push(
          "mediciones meteorológicas desactualizadas"
        );
        break;

      case CompatibilityReason.SPATIAL_INCOMPATIBLE:
        reasons.push(
          "compatibilidad espacial no confirmada"
        );
        break;

      case CompatibilityReason.SOURCE_INCOMPATIBLE:
        reasons.push(
          "fuentes de datos incompatibles"
        );
        break;

      case CompatibilityReason.TIME_SKEW_EXCEEDED:
        reasons.push(
          `desfase temporal de ` +
          `${compatibility.timeSkewSeconds} segundos ` +
          `(máximo permitido: ` +
          `${compatibility.maxTimeSkewSeconds} segundos)`
        );
        break;
    }
  }

  return (
    `Las inferencias combinadas entre estaciones ` +
    `se encuentran limitadas por: ` +
    `${reasons.join("; ")}. ` +
    `Las variables individuales y las reglas de ` +
    `una misma estación pueden evaluarse cuando ` +
    `sus condiciones particulares lo permitan.`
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
  recommendations,
  compatibility,
  stationStatuses = {}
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
  if (referenceMode === "validated") {
  messages.push(
    "El análisis incorpora conocimiento agronómico " +
    "para la cebolla (Allium cepa). La temperatura " +
    "ambiental se compara con un intervalo " +
    "orientativo de cultivo de 13 a 25 °C. " +
    "Este intervalo no representa límites críticos " +
    "ni garantiza condiciones óptimas para la planta."
  );

  messages.push(
    "La etapa de crecimiento y la compatibilidad " +
    "de otros métodos de medición todavía requieren " +
    "confirmación."
  );
}
  // Incorporar las limitaciones de compatibilidad.
  messages.push(
  describeCompatibility(
    compatibility,
    stationStatuses
  )
);

  const criticalCount = assessments.filter(
    (assessment) =>
      assessment.status === AssessmentStatus.CRITICAL
  ).length;

  const warningCount = assessments.filter(
    (assessment) =>
      assessment.status === AssessmentStatus.WARNING
  ).length;

  const combinedCount = alerts.filter(
    (alert) =>
      alert.category === AlertCategory.COMBINED
  ).length;

  messages.push(
    `Variables evaluadas: ${assessments.length}. ` +
    `Condiciones críticas: ${criticalCount}. ` +
    `Advertencias agronómicas: ${warningCount}.`
  );

  messages.push(
    `Alertas generadas: ${alerts.length}. ` +
    `Alertas combinadas: ${combinedCount}. ` +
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
  weatherMaxAgeSeconds = 600,
  maxStationTimeSkewSeconds = 300,
  stationStatuses = {}
}) {
  validateAnalysisOptions({
    evaluatedAt,
    plantConfig,
    soilMaxAgeSeconds,
    weatherMaxAgeSeconds,
    maxStationTimeSkewSeconds
  });

  // Normalizar el instante de evaluación.
  const analysisDate = new Date(
    evaluatedAt
  ).toISOString();

  const readings = {
    soil,
    weather
  };

  validateStationStatuses(
  stationStatuses,
  readings
);

  const referenceMode = resolveReferenceMode(
    readings,
    plantConfig
  );

  // No modificar la configuración original.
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
  // 2. EVALUAR COMPATIBILIDAD
  // ===========================================

  const compatibility =
    evaluateStationCompatibility({
      soil,
      weather,
      evaluatedAt: analysisDate,
      plantConfig: effectivePlantConfig,
      soilMaxAgeSeconds,
      weatherMaxAgeSeconds,
      maxStationTimeSkewSeconds
    });

  // ===========================================
  // 3. CONSTRUIR EL CONTEXTO DE INFERENCIA
  // ===========================================

  const context = {
  assessments,
  readings,

  stationStatuses: {
    ...stationStatuses
  },

  plantConfig: effectivePlantConfig,
  compatibility,
  evaluatedAt: analysisDate
};

  // ===========================================
  // 4. EVALUAR LAS 28 REGLAS DE PRODUCCIÓN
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

  const combinedAlerts = evaluateCombinedRules(
    context
  );

  // ===========================================
  // 5. ORDENAR LAS ALERTAS
  // ===========================================

  const alerts = sortAlerts([
    ...soilAlerts,
    ...weatherAlerts,
    ...stationAlerts,
    ...combinedAlerts
  ]);

  // ===========================================
  // 6. CONSOLIDAR RECOMENDACIONES
  // ===========================================

  const recommendations = buildRecommendations(
    alerts
  );

  // ===========================================
  // 7. DETERMINAR DISPONIBILIDAD
  // ===========================================

  const dataStatus = determineDataStatus(
    assessments
  );

  // ===========================================
  // 8. DETERMINAR ESTADO GENERAL
  // ===========================================

  const overallStatus = determineOverallStatus({
    assessments,
    alerts,
    dataStatus,
    referenceMode
  });

  // ===========================================
  // 9. GENERAR RESUMEN
  // ===========================================

  const summary = createSummary({
  overallStatus,
  dataStatus,
  referenceMode,
  assessments,
  alerts,
  recommendations,
  compatibility,
  stationStatuses
});

  // ===========================================
  // 10. DEVOLVER EL RESULTADO DEL ANÁLISIS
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