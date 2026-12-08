import {
  stationVariables
} from "../classifier.js";

import {
  ChatIntent,
  PeriodResolution
} from "./context-requirements.js";

import {
  getPlantConfig
} from "../../config/plant.config.js";

import {
  onionAgronomicKnowledge
} from "../knowledge/onion.references.js";

// =============================================
// CONFIGURACIÓN
// =============================================

const MAX_HISTORY_SAMPLE_SIZE = 12;

const STATION_TYPES = Object.freeze([
  "soil",
  "weather"
]);

const SUPPORTED_SOURCES = Object.freeze([
  "mock",
  "supabase"
]);

// =============================================
// NOMBRES DE VARIABLES MONITOREADAS
// =============================================

export const VariableLabel = Object.freeze({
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

// =============================================
// LIMITACIONES DEL CONTEXTO
// =============================================

export const ContextLimitationCode = Object.freeze({
  SIMULATED_DATA: "SIMULATED_DATA",

  DEMO_REFERENCES: "DEMO_REFERENCES",

  REFERENCES_UNAVAILABLE: "REFERENCES_UNAVAILABLE",

  ANALYSIS_UNAVAILABLE: "ANALYSIS_UNAVAILABLE",

  ANALYSIS_TIME_MISMATCH: "ANALYSIS_TIME_MISMATCH",

  PARTIAL_DATA: "PARTIAL_DATA",

  UNAVAILABLE_DATA: "UNAVAILABLE_DATA",

  MEASUREMENT_UNAVAILABLE: "MEASUREMENT_UNAVAILABLE",

  PLANT_NOT_IDENTIFIED: "PLANT_NOT_IDENTIFIED",

  HISTORY_UNAVAILABLE: "HISTORY_UNAVAILABLE",

  HISTORY_TRUNCATED: "HISTORY_TRUNCATED",

  HISTORY_PERIOD_UNSUPPORTED: "HISTORY_PERIOD_UNSUPPORTED",

  HISTORY_PERIOD_APPROXIMATE: "HISTORY_PERIOD_APPROXIMATE",

  HISTORY_PERIOD_DEFAULT: "HISTORY_PERIOD_DEFAULT"
});

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function isNonEmptyString(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
}

function normalizeTimestamp(value) {
  if (
    typeof value !== "string" ||
    !Number.isFinite(Date.parse(value))
  ) {
    return null;
  }

  return new Date(value).toISOString();
}

function finiteOrNull(value) {
  return Number.isFinite(value)
    ? value
    : null;
}

function stringOrNull(value) {
  return isNonEmptyString(value)
    ? value
    : null;
}

function countOrNull(value) {
  return (
    Number.isSafeInteger(value) &&
    value >= 0
  )
    ? value
    : null;
}

function addLimitation(
  limitations,
  code,
  message,
  details = {}
) {
  limitations.push({
    code,
    message,
    ...details
  });
}

// =============================================
// VALIDACIÓN DE ENTRADAS
// =============================================

function validateRequirements(requirements) {
  if (!isObject(requirements)) {
    throw new Error(
      "Los requerimientos de contexto no son válidos."
    );
  }

  if (
    !Array.isArray(requirements.intents) ||
    requirements.intents.length === 0 ||
    requirements.intents.some(
      (intent) =>
        !Object.values(ChatIntent).includes(intent)
    )
  ) {
    throw new Error(
      "Las intenciones de contexto no son válidas."
    );
  }

  if (
    !Array.isArray(requirements.variables) ||
    requirements.variables.some(
      (variable) =>
        !Object.hasOwn(VariableLabel, variable)
    )
  ) {
    throw new Error(
      "Las variables de contexto no son válidas."
    );
  }

  if (
    !Array.isArray(requirements.stationTypes) ||
    requirements.stationTypes.some(
      (stationType) =>
        !STATION_TYPES.includes(stationType)
    )
  ) {
    throw new Error(
      "Las estaciones de contexto no son válidas."
    );
  }

  const booleanFields = [
    "includeLatest",
    "includeAnalysis",
    "includeAlerts",
    "includeRecommendations",
    "includeHistory",
    "includeStatistics",
    "usedConversationHistory"
  ];

  for (const field of booleanFields) {
    if (typeof requirements[field] !== "boolean") {
      throw new Error(
        `El requerimiento ${field} no es válido.`
      );
    }
  }

  if (
    !Object.values(PeriodResolution).includes(
      requirements.periodResolution
    )
  ) {
    throw new Error(
      "La resolución del periodo no es válida."
    );
  }

  if (
    ![null, "24h", "7d", "30d"].includes(
      requirements.historyPeriod
    )
  ) {
    throw new Error(
      "El periodo histórico no es válido."
    );
  }

  if (
    requirements.includeHistory &&
    (
      requirements.historyPeriod === null ||
      requirements.stationTypes.length === 0 ||
      requirements.periodResolution === PeriodResolution.UNSUPPORTED
    )
  ) {
    throw new Error(
      "Los requerimientos históricos son inconsistentes."
    );
  }

  if (
    requirements.includeStatistics &&
    !requirements.includeHistory
  ) {
    throw new Error(
      "Las estadísticas requieren un periodo histórico."
    );
  }

  if (!normalizeTimestamp(requirements.evaluatedAt)) {
    throw new Error(
      "La fecha de evaluación del contexto no es válida."
    );
  }
}

// =============================================
// PROYECCIÓN DE REQUERIMIENTOS
// =============================================

function projectRequirements(requirements) {
  return {
    intents: [...requirements.intents],

    variables: [...requirements.variables],

    stationTypes: [...requirements.stationTypes],

    includeLatest: requirements.includeLatest,

    includeAnalysis: requirements.includeAnalysis,

    includeAlerts: requirements.includeAlerts,

    includeRecommendations:
      requirements.includeRecommendations,

    includeHistory: requirements.includeHistory,

    includeStatistics:
      requirements.includeStatistics,

    historyPeriod: requirements.historyPeriod,

    periodResolution: requirements.periodResolution,

    usedConversationHistory:
      requirements.usedConversationHistory
  };
}

// =============================================
// INFORMACIÓN DE LA PLANTA
// =============================================

function buildPlantContext(source, limitations) {
  const config = getPlantConfig(source);

  if (!isNonEmptyString(config.scientificName)) {
    addLimitation(
      limitations,

      ContextLimitationCode.PLANT_NOT_IDENTIFIED,

      "No se ha confirmado la especie de la planta. " +
      "No deben asumirse requerimientos específicos."
    );
  }

  const context = {
    id: config.id,

    commonName: stringOrNull(config.commonName),

    scientificName: stringOrNull(config.scientificName),

    substrate: stringOrNull(config.substrate),

    environment: stringOrNull(config.environment),

    containerType: stringOrNull(config.containerType)
  };

  // Incorporar el conocimiento de la planta
  // únicamente cuando corresponde al prototipo real.
  if (
    source === "supabase" &&
    config.scientificName === "Allium cepa"
  ) {
    context.growthStage =
      config.growthStage ?? null;

    context.container =
      structuredClone(config.container);

    context.cultivation =
      structuredClone(config.cultivation);

    context.soilSensor =
      structuredClone(config.soilSensor);

    context.agronomicKnowledge =
      structuredClone(onionAgronomicKnowledge);

    context.limitations = [
      "La etapa de crecimiento de la cebolla no está confirmada.",

      "La maceta no cuenta con drenaje.",

      "El riego se realiza de manera irregular.",

      "La calibración y el método exacto de medición del sensor de suelo no están confirmados.",

      "Las estaciones se encuentran próximas y bajo techo, pero la compatibilidad espacial no está completamente validada.",

      "Las referencias bibliográficas no deben convertirse automáticamente en límites de evaluación."
    ];
  }

  return context;
}

// =============================================
// PROYECCIÓN DE REFERENCIAS
// =============================================

function projectReference(reference) {
  if (!isObject(reference)) {
    return null;
  }

  return {
    min: finiteOrNull(reference.min),

    max: finiteOrNull(reference.max),

    unit: stringOrNull(reference.unit),

    isDemo: reference.isDemo === true
  };
}

// =============================================
// PROYECCIÓN DE EVALUACIONES
// =============================================

function projectAssessment(assessment) {
  return {
    variable: assessment.variable,

    label: VariableLabel[assessment.variable],

    stationType: assessment.stationType,

    value: finiteOrNull(assessment.value),

    unit: stringOrNull(assessment.unit),

    status: assessment.status,

    measuredAt: normalizeTimestamp(
      assessment.measuredAt
    ),

    reference: projectReference(
      assessment.reference
    ),

    message: assessment.message
  };
}

function isKnownAssessment(assessment) {
  return (
    isObject(assessment) &&
    STATION_TYPES.includes(assessment.stationType) &&
    stationVariables[assessment.stationType].includes(
      assessment.variable
    )
  );
}

// =============================================
// SELECCIÓN DE EVALUACIONES
// =============================================

function requiresBroadContext(requirements) {
  const broadIntents = [
    ChatIntent.GENERAL_STATUS,
    ChatIntent.ALERTS,
    ChatIntent.RECOMMENDATIONS,
    ChatIntent.UNKNOWN
  ];

  return requirements.intents.some(
    (intent) => broadIntents.includes(intent)
  );
}

function selectMeasurements(
  requirements,
  assessments
) {
  if (!requirements.includeLatest) {
    return [];
  }

  const knownAssessments = assessments.filter(
    isKnownAssessment
  );

  // Estado general, alertas y recomendaciones:
  // conservar el contexto agronómico completo.
  if (requiresBroadContext(requirements)) {
    return knownAssessments.map(
      projectAssessment
    );
  }

  // Consultas a variables específicas.
  if (requirements.variables.length > 0) {
    return knownAssessments
      .filter(
        (assessment) =>
          requirements.variables.includes(
            assessment.variable
          )
      )
      .map(projectAssessment);
  }

  // Consultas generales a una estación.
  return knownAssessments
    .filter(
      (assessment) =>
        requirements.stationTypes.includes(
          assessment.stationType
        )
    )
    .map(projectAssessment);
}

// =============================================
// PROYECCIÓN DE ALERTAS
// =============================================

function projectEvidence(evidence) {
  return {
    variable: evidence.variable,

    label: VariableLabel[evidence.variable],

    stationType: evidence.stationType,

    value: finiteOrNull(evidence.value),

    unit: stringOrNull(evidence.unit),

    measuredAt: normalizeTimestamp(
      evidence.measuredAt
    ),

    reference: projectReference(
      evidence.reference
    )
  };
}

function projectAlert(alert) {
  return {
    id: alert.id,

    ruleId: alert.ruleId,

    severity: alert.severity,

    category: alert.category,

    title: alert.title,

    description: alert.description,

    evidence: alert.evidence.map(
      projectEvidence
    ),

    recommendationIds: [
      ...alert.recommendationIds
    ],

    evaluatedAt: normalizeTimestamp(
      alert.evaluatedAt
    )
  };
}

// =============================================
// PROYECCIÓN DE RECOMENDACIONES
// =============================================

function projectRecommendation(recommendation) {
  return {
    id: recommendation.id,

    priority: recommendation.priority,

    category: recommendation.category,

    title: recommendation.title,

    description: recommendation.description,

    reason: recommendation.reason,

    relatedAlertIds: [
      ...recommendation.relatedAlertIds
    ]
  };
}

// =============================================
// VALIDACIÓN DEL ANÁLISIS
// =============================================

function isUsableAnalysis(analysis) {
  return (
    isObject(analysis) &&

    Array.isArray(analysis.assessments) &&
    Array.isArray(analysis.alerts) &&
    Array.isArray(analysis.recommendations) &&

    [
      "normal",
      "attention",
      "critical",
      "insufficient_data"
    ].includes(analysis.overallStatus) &&

    [
      "complete",
      "partial",
      "unavailable"
    ].includes(analysis.dataStatus) &&

    [
      "demo",
      "validated",
      "unavailable"
    ].includes(analysis.referenceMode)
  );
}

// =============================================
// LIMITACIONES DEL ANÁLISIS
// =============================================

function addAnalysisLimitations(
  analysis,
  limitations
) {
  if (analysis.referenceMode === "demo") {
    addLimitation(
      limitations,

      ContextLimitationCode.DEMO_REFERENCES,

      "Las referencias utilizadas son sintéticas " +
      "y no representan rangos agronómicos validados."
    );
  }

  if (analysis.referenceMode === "unavailable") {
    addLimitation(
      limitations,

      ContextLimitationCode.REFERENCES_UNAVAILABLE,

      "No existen referencias agronómicas " +
      "validadas y aplicables para interpretar " +
      "las condiciones de la planta."
    );
  }

  if (analysis.dataStatus === "partial") {
    addLimitation(
      limitations,

      ContextLimitationCode.PARTIAL_DATA,

      "Algunas mediciones están ausentes, " +
      "son inválidas o están desactualizadas."
    );
  }

  if (analysis.dataStatus === "unavailable") {
    addLimitation(
      limitations,

      ContextLimitationCode.UNAVAILABLE_DATA,

      "No existen mediciones actuales utilizables."
    );
  }
}

// =============================================
// LIMITACIONES DE MEDICIONES ESPECÍFICAS
// =============================================

function addMeasurementLimitations({
  requirements,
  measurements,
  limitations
}) {
  if (!requirements.includeLatest) {
    return;
  }

  const selectedVariables =
    requirements.variables.length > 0

      ? requirements.variables

      : requirements.stationTypes.flatMap(
          (stationType) =>
            stationVariables[stationType]
        );

  for (const variable of selectedVariables) {
    const measurement = measurements.find(
      (item) => item.variable === variable
    );

    if (
      !measurement ||
      [
        "no_data",
        "invalid",
        "stale"
      ].includes(measurement.status)
    ) {
      addLimitation(
        limitations,

        ContextLimitationCode.MEASUREMENT_UNAVAILABLE,

        `La variable ${VariableLabel[variable]} ` +
        `no dispone de una medición actual utilizable.`,

        {
          variable,

          status: measurement?.status ?? "no_data"
        }
      );
    }
  }
}

// =============================================
// INFORMACIÓN HISTÓRICA
// =============================================

function resolveHistoryVariables(
  requirements,
  stationType
) {
  if (requirements.variables.length === 0) {
    return [
      ...stationVariables[stationType]
    ];
  }

  return stationVariables[stationType].filter(
    (variable) =>
      requirements.variables.includes(variable)
  );
}

// =============================================
// PROYECCIÓN DE ESTADÍSTICAS
// =============================================

function projectStatistic(statistic) {
  return {
    variable: statistic.variable,

    label: VariableLabel[statistic.variable],

    unit: stringOrNull(statistic.unit),

    min: finiteOrNull(statistic.min),

    max: finiteOrNull(statistic.max),

    average: finiteOrNull(statistic.average),

    validCount: countOrNull(statistic.validCount),

    discardedCount: countOrNull(
      statistic.discardedCount
    )
  };
}

// =============================================
// MUESTREO DE REGISTROS HISTÓRICOS
// =============================================

function selectHistorySample(records) {
  if (records.length <= MAX_HISTORY_SAMPLE_SIZE) {
    return [...records];
  }

  const sampled = [];

  for (
    let index = 0;
    index < MAX_HISTORY_SAMPLE_SIZE;
    index++
  ) {
    const position = Math.round(
      index *
      (records.length - 1) /
      (MAX_HISTORY_SAMPLE_SIZE - 1)
    );

    sampled.push(records[position]);
  }

  return sampled;
}

function projectHistoryRecord(record, variables) {
  return {
    measuredAt: normalizeTimestamp(
      record.measuredAt
    ),

    measurements: variables.map((variable) => {
      const quality = record.quality?.[variable];

      const rawValue =
        record.measurements?.[variable];

      let effectiveQuality = quality;

      if (
        !["valid", "missing", "invalid"]
          .includes(effectiveQuality)
      ) {
        effectiveQuality = "invalid";
      }

      if (
        effectiveQuality === "valid" &&
        !Number.isFinite(rawValue)
      ) {
        effectiveQuality = "invalid";
      }

      return {
        variable,

        value: effectiveQuality === "valid"
          ? rawValue
          : null,

        unit: stringOrNull(
          record.units?.[variable]
        ),

        quality: effectiveQuality
      };
    })
  };
}

// =============================================
// VALIDACIÓN DEL HISTORIAL
// =============================================

function isUsableHistory({
  entry,
  source,
  stationType,
  requirements
}) {
  if (
    !isObject(entry?.data) ||
    !isObject(entry?.meta)
  ) {
    return false;
  }

  const { data, meta } = entry;

  if (
    data.stationType !== stationType ||
    meta.source !== source ||

    meta.period !== requirements.historyPeriod ||

    !Array.isArray(data.records) ||
    !Array.isArray(data.statistics) ||

    meta.statisticsScope !== "returned_records" ||

    typeof meta.truncated !== "boolean" ||

    meta.returnedCount !== data.records.length
  ) {
    return false;
  }

  const from = normalizeTimestamp(meta.from);

  const to = normalizeTimestamp(meta.to);

  const evaluatedAt = normalizeTimestamp(
    requirements.evaluatedAt
  );

  if (
    from === null ||
    to === null ||
    Date.parse(from) >= Date.parse(to) ||
    Date.parse(to) > Date.parse(evaluatedAt)
  ) {
    return false;
  }

  // Los periodos admitidos son móviles.
  const durationMs = {
    "24h": 24 * 60 * 60 * 1000,
    "7d": 7 * 24 * 60 * 60 * 1000,
    "30d": 30 * 24 * 60 * 60 * 1000
  }[requirements.historyPeriod];

  if (
    Date.parse(to) - Date.parse(from) !== durationMs ||
    to !== evaluatedAt
  ) {
    return false;
  }

  // No aceptar registros de otras fuentes,
  // estaciones o intervalos de tiempo.
  return data.records.every((record) => {
    const measuredAt = normalizeTimestamp(
      record?.measuredAt
    );

    return (
      record?.source === source &&

      record?.stationType === stationType &&

      measuredAt !== null &&

      Date.parse(measuredAt) >= Date.parse(from) &&

      Date.parse(measuredAt) < Date.parse(to)
    );
  });
}

// =============================================
// CONSTRUIR HISTORIAL DE UNA ESTACIÓN
// =============================================

function buildStationHistory({
  stationType,
  entry,
  source,
  requirements,
  limitations
}) {
  const variables = resolveHistoryVariables(
    requirements,
    stationType
  );

  if (variables.length === 0) {
    return null;
  }

  if (
    !isUsableHistory({
      entry,
      source,
      stationType,
      requirements
    })
  ) {
    addLimitation(
      limitations,

      ContextLimitationCode.HISTORY_UNAVAILABLE,

      "No existe información histórica compatible " +
      "para la estación solicitada.",

      {
        stationType
      }
    );

    return {
      stationType,
      variables,
      status: "unavailable",
      statistics: [],
      sample: []
    };
  }

  const { data, meta } = entry;

  // Ordenar una copia, sin modificar los datos
  // recibidos desde la capa de servicios.
  const records = [...data.records].sort(
    (first, second) =>
      Date.parse(first.measuredAt) -
      Date.parse(second.measuredAt)
  );

  const sampledRecords = selectHistorySample(
    records
  );

  const statistics = requirements.includeStatistics

    ? data.statistics
        .filter(
          (statistic) =>
            variables.includes(statistic?.variable)
        )
        .map(projectStatistic)

    : [];

  if (meta.truncated) {
    addLimitation(
      limitations,

      ContextLimitationCode.HISTORY_TRUNCATED,

      "Las estadísticas corresponden a los registros " +
      "devueltos y no necesariamente a todo el " +
      "periodo solicitado.",

      {
        stationType,

        returnedCount: meta.returnedCount
      }
    );
  }

  if (records.length === 0) {
    addLimitation(
      limitations,

      ContextLimitationCode.HISTORY_UNAVAILABLE,

      "No se encontraron registros en el periodo solicitado.",

      {
        stationType
      }
    );
  }

  return {
    stationType,

    variables,

    status: records.length > 0
      ? "available"
      : "empty",

    period: meta.period,

    from: normalizeTimestamp(meta.from),

    to: normalizeTimestamp(meta.to),

    firstMeasuredAt: normalizeTimestamp(
      records[0]?.measuredAt
    ),

    lastMeasuredAt: normalizeTimestamp(
      records.at(-1)?.measuredAt
    ),

    returnedCount: records.length,

    truncated: meta.truncated,

    statisticsScope: meta.statisticsScope,

    statistics: records.length > 0
      ? statistics
      : [],

    sampleCount: sampledRecords.length,

    sampleMethod: "uniform_by_record_index",

    sample: sampledRecords.map(
      (record) =>
        projectHistoryRecord(record, variables)
    )
  };
}

// =============================================
// CONSTRUIR CONTEXTO HISTÓRICO
// =============================================

function buildHistoricalContext({
  requirements,
  historyByStation,
  source,
  limitations
}) {
  if (
    requirements.periodResolution ===
    PeriodResolution.UNSUPPORTED
  ) {
    addLimitation(
      limitations,

      ContextLimitationCode.HISTORY_PERIOD_UNSUPPORTED,

      "El periodo solicitado no puede resolverse " +
      "mediante los intervalos admitidos de " +
      "24 horas, 7 días o 30 días."
    );
  }

  if (!requirements.includeHistory) {
    return null;
  }

  if (
    requirements.periodResolution ===
    PeriodResolution.APPROXIMATE
  ) {
    addLimitation(
      limitations,

      ContextLimitationCode.HISTORY_PERIOD_APPROXIMATE,

      "El periodo se interpretó como un intervalo " +
      "móvil aproximado, no como un periodo calendario."
    );
  }

  if (
    requirements.periodResolution ===
    PeriodResolution.DEFAULT
  ) {
    addLimitation(
      limitations,

      ContextLimitationCode.HISTORY_PERIOD_DEFAULT,

      "Se utilizaron los últimos 7 días porque " +
      "no se especificó un periodo histórico."
    );
  }

  const stations = {};

  for (const stationType of requirements.stationTypes) {
    const stationHistory = buildStationHistory({
      stationType,

      entry: historyByStation[stationType],

      source,

      requirements,

      limitations
    });

    if (stationHistory !== null) {
      stations[stationType] = stationHistory;
    }
  }

  return {
    period: requirements.historyPeriod,

    periodResolution: requirements.periodResolution,

    stations
  };
}

// =============================================
// FUNCIÓN PRINCIPAL
// =============================================

export function buildChatContext({
  requirements,
  source,
  analysis = null,
  historyByStation = {}
}) {
  validateRequirements(requirements);

  if (!SUPPORTED_SOURCES.includes(source)) {
    throw new Error(
      "La fuente de datos del contexto no es válida."
    );
  }

  if (!isObject(historyByStation)) {
    throw new Error(
      "La información histórica no es válida."
    );
  }

  const evaluatedAt = normalizeTimestamp(
    requirements.evaluatedAt
  );

  const limitations = [];

  if (source === "mock") {
    addLimitation(
      limitations,

      ContextLimitationCode.SIMULATED_DATA,

      "La información procede de datos simulados " +
      "y no representa mediciones físicas actuales."
    );
  }

  const plant = buildPlantContext(
    source,
    limitations
  );

  const context = {
    source,

    evaluatedAt,

    plant,

    requirements: projectRequirements(
      requirements
    ),

    analysis: null,

    measurements: [],

    alerts: [],

    recommendations: [],

    historical: null,

    limitations
  };

  const requiresAnalysis =
    requirements.includeAnalysis ||
    requirements.includeLatest ||
    requirements.includeAlerts ||
    requirements.includeRecommendations;

  if (requiresAnalysis) {
    if (
      !isUsableAnalysis(analysis) ||

      // Impedir que análisis de demostración
      // se presenten como análisis reales.
      (
        source === "supabase" &&
        (
          analysis.referenceMode === "demo" ||

          analysis.assessments.some(
            (item) =>
              item.reference?.isDemo === true
          )
        )
      )
    ) {
      addLimitation(
        limitations,

        ContextLimitationCode.ANALYSIS_UNAVAILABLE,

        "No existe un análisis inteligente compatible " +
        "con la consulta y la fuente de datos."
      );

    } else if (
      normalizeTimestamp(analysis.evaluatedAt) !==
      evaluatedAt
    ) {
      addLimitation(
        limitations,

        ContextLimitationCode.ANALYSIS_TIME_MISMATCH,

        "El análisis disponible corresponde " +
        "a otro instante de evaluación."
      );

    } else {
      if (requirements.includeAnalysis) {
        context.analysis = {
          overallStatus: analysis.overallStatus,

          dataStatus: analysis.dataStatus,

          referenceMode: analysis.referenceMode,

          // El resumen completo puede incluir
          // conclusiones ajenas a una consulta específica.
          summary: requiresBroadContext(requirements)
            ? analysis.summary
            : null
        };
      }

      context.measurements = selectMeasurements(
        requirements,

        analysis.assessments
      );

      if (requirements.includeAlerts) {
        context.alerts = analysis.alerts.map(
          projectAlert
        );
      }

      if (requirements.includeRecommendations) {
        context.recommendations =
          analysis.recommendations.map(
            projectRecommendation
          );
      }

      addAnalysisLimitations(
        analysis,
        limitations
      );
    }

    addMeasurementLimitations({
      requirements,

      measurements: context.measurements,

      limitations
    });
  }

  context.historical = buildHistoricalContext({
    requirements,

    historyByStation,

    source,

    limitations
  });

  return context;
}