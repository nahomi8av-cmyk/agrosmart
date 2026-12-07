import {
  AssessmentStatus
} from "../classifier.js";

import {
  demoThresholds
} from "../knowledge/thresholds.js";

import {
  AlertSeverity,
  AlertCategory,
  createEvidence,
  createAlert,
  evaluateRules
} from "./rule.helpers.js";

import {
  CompatibilityReason
} from "../compatibility.js";

import {
  STATION_AVAILABILITY
} from "../../utils/station-availability.js";

// =============================================
// ESTACIONES MONITOREADAS
// =============================================

const stationTypes = Object.freeze([
  "soil",
  "weather"
]);

const stationNames = Object.freeze({
  soil: "estación de suelo",
  weather: "estación meteorológica"
});

// =============================================
// FUNCIONES AUXILIARES
// =============================================

// Obtener las evaluaciones de una estación.
function getStationAssessments(
  context,
  stationType
) {
  return context.assessments.filter(
    (assessment) =>
      assessment.stationType === stationType
  );
}

// Verificar si existe un registro de la estación.
function hasReading(context, stationType) {
  return (
    context.readings[stationType] !== null &&
    context.readings[stationType] !== undefined
  );
}

// Verificar si ocurrió un error de consulta
// al recuperar información de una estación.
function hasQueryError(context, stationType) {
  return (
    context.stationStatuses?.[stationType] ===
    STATION_AVAILABILITY.ERROR
  );
}

// Distinguir una estación sin registros
// de una estación con error de consulta.
function isStationUnavailable(
  context,
  stationType
) {
  return (
    !hasReading(context, stationType) &&
    !hasQueryError(context, stationType)
  );
}

// Obtener el identificador de la estación.
function getStationScopeId(
  context,
  stationType
) {
  return (
    context.readings[stationType]?.stationId ??
    `${stationType}-01`
  );
}

// Determinar si una variable requiere
// una referencia agronómica general.
//
// Se utiliza el catálogo demo únicamente
// para identificar las variables contempladas,
// no para evaluar mediciones reales.
function requiresReference(
  stationType,
  variable
) {
  return Object.hasOwn(
    demoThresholds[stationType],
    variable
  );
}

// Obtener las mediciones afectadas por
// una condición técnica específica.
function getAffectedAssessments({
  context,
  stationType,
  status,
  filter = () => true
}) {
  // Una estación sin registros se atiende
  // mediante RULE-STATION-001.
  if (!hasReading(context, stationType)) {
    return [];
  }

  return getStationAssessments(
    context,
    stationType
  ).filter(
    (assessment) =>
      assessment.status === status &&
      filter(assessment)
  );
}

// Obtener una evidencia temporal representativa
// de cada estación.
//
// La fecha de medición pertenece al registro
// completo de la estación.

function getTemporalEvidence(context, stationType) {
  const usableStatuses = [
    AssessmentStatus.NORMAL,
    AssessmentStatus.WARNING,
    AssessmentStatus.CRITICAL,
    AssessmentStatus.NO_REFERENCE
  ];

  const assessment = getStationAssessments(
    context,
    stationType
  ).find(
    (item) =>
      usableStatuses.includes(item.status) &&
      Number.isFinite(item.value) &&
      typeof item.measuredAt === "string" &&
      Number.isFinite(Date.parse(item.measuredAt)) &&
      Date.parse(item.measuredAt) ===
        Date.parse(
          context.readings[stationType]?.measuredAt
        )
  );

  return assessment
    ? createEvidence(assessment)
    : null;
}
// =============================================
// CONSTRUCCIÓN DE REGLAS TÉCNICAS
// =============================================

function createStationStatusRule({
  id,
  status,
  severity,
  title,
  recommendationIds,
  describe,
  filter = () => true
}) {
  const linkedRecommendations = Object.freeze([
    ...new Set(recommendationIds)
  ]);

  function getAffected(context, stationType) {
    return getAffectedAssessments({
      context,
      stationType,
      status,
      filter
    });
  }

  return Object.freeze({
    id,
    category: AlertCategory.STATION,
    status,
    title,

    recommendationIds: linkedRecommendations,

    // IF: existe al menos una estación
    // con mediciones afectadas.
    when(context) {
      return stationTypes.some(
        (stationType) =>
          getAffected(
            context,
            stationType
          ).length > 0
      );
    },

    // THEN: generar una alerta por cada
    // estación afectada.
    then(context) {
      const alerts = [];

      for (const stationType of stationTypes) {
        const affected = getAffected(
          context,
          stationType
        );

        if (affected.length === 0) {
          continue;
        }

        const description = describe({
          stationName: stationNames[stationType],
          count: affected.length,
          affected
        });

        alerts.push(
          createAlert({
            ruleId: id,

            scopeId: getStationScopeId(
              context,
              stationType
            ),

            severity,
            category: AlertCategory.STATION,
            title,
            description,

            evidence: affected.map(
              createEvidence
            ),

            recommendationIds:
              linkedRecommendations,

            evaluatedAt: context.evaluatedAt
          })
        );
      }

      return alerts;
    }
  });
}

// =============================================
// RULE-STATION-001
// ESTACIÓN SIN REGISTROS
// =============================================

const unavailableStationRule = Object.freeze({
  id: "RULE-STATION-001",
  category: AlertCategory.STATION,
  title: "Estación sin registros",

  recommendationIds: Object.freeze([
    "REC-MONITORING-001"
  ]),

  // IF: al menos una estación no contiene
  // registros disponibles.
  when(context) {
  return stationTypes.some(
    (stationType) =>
      isStationUnavailable(
        context,
        stationType
      )
  );
},

  // THEN: generar una alerta por cada
  // estación sin registros.
  then(context) {
    const alerts = [];

    for (const stationType of stationTypes) {
      if (!isStationUnavailable(
        context,
        stationType
      )) {
        continue;
      }

      const stationName =
        stationNames[stationType];

      alerts.push(
        createAlert({
          ruleId: "RULE-STATION-001",

          scopeId: getStationScopeId(
            context,
            stationType
          ),

          severity: AlertSeverity.WARNING,
          category: AlertCategory.STATION,
          title: "Estación sin registros",

          description:
            `No existen registros disponibles de la ` +
            `${stationName}. No es posible evaluar ` +
            `sus condiciones actuales.`,

          // No existen mediciones reales
          // que puedan utilizarse como evidencia.
          evidence: [],

          recommendationIds: [
            "REC-MONITORING-001"
          ],

          evaluatedAt: context.evaluatedAt
        })
      );
    }

    return alerts;
  }
});

// =============================================
// RULE-STATION-002
// MEDICIONES DESACTUALIZADAS
// =============================================

const staleMeasurementsRule =
  createStationStatusRule({
    id: "RULE-STATION-002",
    status: AssessmentStatus.STALE,
    severity: AlertSeverity.WARNING,
    title: "Mediciones desactualizadas",

    recommendationIds: [
      "REC-MONITORING-002"
    ],

    describe({ stationName, count }) {
      return (
        `Se detectaron ${count} mediciones ` +
        `desactualizadas en la ${stationName}. ` +
        `Estos valores no deben utilizarse para ` +
        `determinar las condiciones actuales.`
      );
    }
  });

// =============================================
// RULE-STATION-003
// MEDICIONES INVÁLIDAS
// =============================================

const invalidMeasurementsRule =
  createStationStatusRule({
    id: "RULE-STATION-003",
    status: AssessmentStatus.INVALID,
    severity: AlertSeverity.WARNING,
    title: "Mediciones inválidas",

    recommendationIds: [
      "REC-MONITORING-003"
    ],

    describe({ stationName, count }) {
      return (
        `Se detectaron ${count} mediciones ` +
        `inválidas en la ${stationName}. ` +
        `No pueden utilizarse debido a problemas ` +
        `de calidad o consistencia.`
      );
    }
  });

// =============================================
// RULE-STATION-004
// MEDICIONES FALTANTES
// =============================================

const missingMeasurementsRule =
  createStationStatusRule({
    id: "RULE-STATION-004",
    status: AssessmentStatus.NO_DATA,
    severity: AlertSeverity.WARNING,
    title: "Mediciones faltantes",

    recommendationIds: [
      "REC-MONITORING-004"
    ],

    describe({ stationName, count }) {
      return (
        `La ${stationName} contiene ${count} ` +
        `variables sin mediciones disponibles. ` +
        `El análisis puede encontrarse limitado ` +
        `por la falta de información.`
      );
    }
  });

// =============================================
// RULE-STATION-005
// INCOMPATIBILIDAD TEMPORAL ENTRE ESTACIONES
// =============================================

const temporalIncompatibilityRule = Object.freeze({
  id: "RULE-STATION-005",
  category: AlertCategory.STATION,

  title: "Incompatibilidad temporal entre estaciones",

  recommendationIds: Object.freeze([
    "REC-MONITORING-006"
  ]),

  // IF: ambas estaciones tienen registros
  // vigentes, pero presentan un desfase
  // temporal superior al límite permitido.
  when(context) {
    const compatibility = context.compatibility;

    if (!compatibility) {
      return false;
    }

    return (
      compatibility.soilAvailable === true &&
      compatibility.weatherAvailable === true &&
      compatibility.soilFresh === true &&
      compatibility.weatherFresh === true &&
      compatibility.sourcesCompatible === true &&

      Number.isFinite(
        compatibility.timeSkewSeconds
      ) &&

      compatibility.temporallyCompatible === false &&

      compatibility.reasons.includes(
        CompatibilityReason.TIME_SKEW_EXCEEDED
      )
    );
  },

  // THEN: generar una alerta técnica
  // que explique el desfase detectado.
  then(context) {
    const compatibility = context.compatibility;

    const soilId = getStationScopeId(
      context,
      "soil"
    );

    const weatherId = getStationScopeId(
      context,
      "weather"
    );

    const soilEvidence = getTemporalEvidence(
      context,
      "soil"
    );

    const weatherEvidence = getTemporalEvidence(
      context,
      "weather"
    );

    const evidence = [
      soilEvidence,
      weatherEvidence
    ].filter(
      (item) => item !== null
    );

    const description =
      `Las mediciones de las estaciones presentan ` +
      `un desfase temporal de ` +
      `${compatibility.timeSkewSeconds} segundos, ` +
      `superior al máximo permitido de ` +
      `${compatibility.maxTimeSkewSeconds} segundos. ` +
      `Las mediciones individuales pueden evaluarse ` +
      `cuando su calidad lo permita, pero no deben ` +
      `utilizarse para inferencias combinadas entre ` +
      `ambas estaciones.`;

    return createAlert({
      ruleId: "RULE-STATION-005",

      scopeId: `${soilId}:${weatherId}`,

      severity: AlertSeverity.WARNING,

      category: AlertCategory.STATION,

      title: "Incompatibilidad temporal entre estaciones",

      description,

      evidence,

      recommendationIds: [
        "REC-MONITORING-006"
      ],

      evaluatedAt: context.evaluatedAt
    });
  }
});

// =============================================
// RULE-STATION-006
// AUSENCIA DE REFERENCIAS APLICABLES
// =============================================

const unavailableReferencesRule =
  createStationStatusRule({
    id: "RULE-STATION-006",
    status: AssessmentStatus.NO_REFERENCE,
    severity: AlertSeverity.INFO,
    title: "Referencias agronómicas no disponibles",

    recommendationIds: [
      "REC-MONITORING-005"
    ],

    // Excluir variables que intencionalmente
    // no utilizan referencias generales.
    filter(assessment) {
      return requiresReference(
        assessment.stationType,
        assessment.variable
      );
    },

    describe({ stationName, count }) {
      return (
        `Se identificaron ${count} variables de la ` +
        `${stationName} sin referencias agronómicas ` +
        `aplicables. Las mediciones pueden consultarse, ` +
        `pero no es posible determinar si se encuentran ` +
        `dentro de condiciones adecuadas para la planta.`
      );
    }
  });

// =============================================
// RULE-STATION-007
// ERROR DE CONSULTA
// =============================================

const stationQueryErrorRule = Object.freeze({
  id: "RULE-STATION-007",

  category: AlertCategory.STATION,

  title: "Error de consulta",

  recommendationIds: Object.freeze([
    "REC-MONITORING-001"
  ]),

  // IF: al menos una estación presenta
  // un error de consulta.
  when(context) {
    return stationTypes.some(
      (stationType) =>
        hasQueryError(
          context,
          stationType
        )
    );
  },

  // THEN: generar una alerta técnica
  // por cada estación afectada.
  then(context) {
    const alerts = [];

    for (const stationType of stationTypes) {
      if (!hasQueryError(
        context,
        stationType
      )) {
        continue;
      }

      const stationName =
        stationNames[stationType];

      alerts.push(
        createAlert({
          ruleId: "RULE-STATION-007",

          scopeId: getStationScopeId(
            context,
            stationType
          ),

          severity: AlertSeverity.WARNING,

          category: AlertCategory.STATION,

          title: "Error de consulta",

          description:
            `No fue posible obtener información de la ` +
            `${stationName} debido a un error de consulta. ` +
            `El análisis se encuentra limitado y no es ` +
            `posible determinar sus condiciones actuales.`,

          // No se dispone de mediciones
          // que puedan utilizarse como evidencia.
          evidence: [],

          recommendationIds: [
            "REC-MONITORING-001"
          ],

          evaluatedAt: context.evaluatedAt
        })
      );
    }

    return alerts;
  }
});


// =============================================
// CATÁLOGO DE REGLAS TÉCNICAS
// =============================================

export const stationRules = Object.freeze([
  unavailableStationRule,
  staleMeasurementsRule,
  invalidMeasurementsRule,
  missingMeasurementsRule,
  temporalIncompatibilityRule,
  unavailableReferencesRule,
  stationQueryErrorRule
]);

// =============================================
// EVALUACIÓN DE REGLAS TÉCNICAS
// =============================================

export function evaluateStationRules(context) {
  return evaluateRules(
    stationRules,
    context
  );
}