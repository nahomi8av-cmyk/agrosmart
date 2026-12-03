import {
  AssessmentStatus
} from "../classifier.js";

import {
  RecommendationPriority,
  getRecommendationTemplate
} from "../recommendations.js";

// =============================================
// CONSTANTES
// =============================================

export const AlertSeverity = Object.freeze({
  INFO: "info",
  WARNING: "warning",
  CRITICAL: "critical"
});

export const AlertCategory = Object.freeze({
  SOIL: "soil",
  WEATHER: "weather",
  COMBINED: "combined",
  STATION: "station"
});

// =============================================
// CONSULTA DE MEDICIONES CLASIFICADAS
// =============================================

export function findAssessment(
  assessments,
  stationType,
  variable
) {
  return assessments.find(
    (assessment) =>
      assessment.stationType === stationType &&
      assessment.variable === variable
  ) ?? null;
}

// =============================================
// VALIDACIÓN AGRONÓMICA
// =============================================

export function isAgronomicAssessment(assessment) {
  if (!assessment) {
    return false;
  }

  const validStatuses = [
    AssessmentStatus.NORMAL,
    AssessmentStatus.WARNING,
    AssessmentStatus.CRITICAL
  ];

  return (
    validStatuses.includes(assessment.status) &&
    Number.isFinite(assessment.value) &&
    assessment.reference !== null &&
    assessment.reference !== undefined &&
    Number.isFinite(assessment.reference.min) &&
    Number.isFinite(assessment.reference.max) &&
    assessment.reference.min <= assessment.reference.max &&
    assessment.unit === assessment.reference.unit
  );
}

// =============================================
// CONDICIONES REUTILIZABLES
// =============================================

export function isBelowReference(assessment) {
  return (
    isAgronomicAssessment(assessment) &&
    [
      AssessmentStatus.WARNING,
      AssessmentStatus.CRITICAL
    ].includes(assessment.status) &&
    assessment.value < assessment.reference.min
  );
}

export function isAboveReference(assessment) {
  return (
    isAgronomicAssessment(assessment) &&
    [
      AssessmentStatus.WARNING,
      AssessmentStatus.CRITICAL
    ].includes(assessment.status) &&
    assessment.value > assessment.reference.max
  );
}

// =============================================
// SEVERIDAD Y PRIORIDAD
// =============================================

export function getAssessmentSeverity(assessment) {
  if (!isAgronomicAssessment(assessment)) {
    return null;
  }

  switch (assessment.status) {
    case AssessmentStatus.CRITICAL:
      return AlertSeverity.CRITICAL;

    case AssessmentStatus.WARNING:
      return AlertSeverity.WARNING;

    default:
      return null;
  }
}

export function getRecommendationPriority(severity) {
  switch (severity) {
    case AlertSeverity.CRITICAL:
      return RecommendationPriority.HIGH;

    case AlertSeverity.WARNING:
      return RecommendationPriority.MEDIUM;

    case AlertSeverity.INFO:
      return RecommendationPriority.LOW;

    default:
      throw new Error(
        `Severidad no válida: ${severity}`
      );
  }
}

// =============================================
// CONSTRUCCIÓN DE EVIDENCIAS
// =============================================

export function createEvidence(assessment) {
  return {
    variable: assessment.variable,
    stationType: assessment.stationType,
    value: assessment.value,
    unit: assessment.unit,
    measuredAt: assessment.measuredAt,

    reference: assessment.reference
      ? structuredClone(assessment.reference)
      : null
  };
}

// =============================================
// CONSTRUCCIÓN DE ALERTAS
// =============================================

export function createAlert({
  ruleId,
  scopeId,
  severity,
  category,
  title,
  description,
  evidence = [],
  recommendationIds = [],
  evaluatedAt
}) {
  if (
    typeof ruleId !== "string" ||
    ruleId.trim().length === 0
  ) {
    throw new Error(
      "La alerta debe tener un identificador de regla."
    );
  }

  if (
    typeof scopeId !== "string" ||
    scopeId.trim().length === 0
  ) {
    throw new Error(
      "La alerta debe tener un identificador de alcance."
    );
  }

  if (!Object.values(AlertSeverity).includes(severity)) {
    throw new Error(
      `Severidad de alerta no válida: ${severity}`
    );
  }

  if (!Object.values(AlertCategory).includes(category)) {
    throw new Error(
      `Categoría de alerta no válida: ${category}`
    );
  }

  if (
    typeof title !== "string" ||
    title.trim().length === 0
  ) {
    throw new Error(
      "La alerta debe tener un título."
    );
  }

  if (
    typeof description !== "string" ||
    description.trim().length === 0
  ) {
    throw new Error(
      "La alerta debe tener una descripción."
    );
  }

  if (!Array.isArray(evidence)) {
    throw new Error(
      "Las evidencias deben ser un arreglo."
    );
  }

  if (!Array.isArray(recommendationIds)) {
    throw new Error(
      "Los identificadores de recomendaciones deben ser un arreglo."
    );
  }

  for (const id of recommendationIds) {
    if (!getRecommendationTemplate(id)) {
      throw new Error(
        `Recomendación no registrada: ${id}`
      );
    }
  }

  if (
    typeof evaluatedAt !== "string" ||
    !Number.isFinite(Date.parse(evaluatedAt))
  ) {
    throw new Error(
      "La fecha de evaluación no es válida."
    );
  }

  return {
    id: `${ruleId}:${scopeId}`,
    ruleId,
    severity,
    category,
    title: title.trim(),
    description: description.trim(),

    evidence: structuredClone(evidence),

    recommendationIds: [
      ...new Set(recommendationIds)
    ],

    evaluatedAt
  };
}

// =============================================
// CONSTRUCCIÓN DE REGLAS BASADAS EN REFERENCIAS
// =============================================

export function createThresholdRule({
  id,
  stationType,
  variable,
  direction,
  title,
  recommendationIds
}) {
  if (!["soil", "weather"].includes(stationType)) {
    throw new Error(
      `Tipo de estación no válido: ${stationType}`
    );
  }

  if (!["below", "above"].includes(direction)) {
    throw new Error(
      `Dirección de comparación no válida: ${direction}`
    );
  }

  const condition =
    direction === "below"
      ? isBelowReference
      : isAboveReference;

  const linkedRecommendations = Object.freeze([
    ...new Set(recommendationIds)
  ]);

  return Object.freeze({
    id,
    category: stationType,
    stationType,
    variable,
    direction,
    title,

    recommendationIds: linkedRecommendations,

    // IF: antecedente de la regla.
    when(context) {
      const assessment = findAssessment(
        context.assessments,
        stationType,
        variable
      );

      return condition(assessment);
    },

    // THEN: consecuente de la regla.
    then(context) {
      const assessment = findAssessment(
        context.assessments,
        stationType,
        variable
      );

      const severity = getAssessmentSeverity(
        assessment
      );

      const reading =
        context.readings[stationType];

      const scopeId =
        reading?.stationId ??
        `${stationType}-01`;

      return createAlert({
        ruleId: id,
        scopeId,
        severity,
        category: stationType,
        title,
        description: assessment.message,

        evidence: [
          createEvidence(assessment)
        ],

        recommendationIds:
          linkedRecommendations,

        evaluatedAt: context.evaluatedAt
      });
    }
  });
}

// =============================================
// EVALUACIÓN DE REGLAS
// =============================================

export function evaluateRules(rules, context) {
  const alerts = [];

  for (const rule of rules) {
    // Evaluar el antecedente.
    if (!rule.when(context)) {
      continue;
    }

    // Ejecutar el consecuente.
    const result = rule.then(context);

    // Algunas reglas pueden generar varias alertas.
    if (Array.isArray(result)) {
      alerts.push(...result);
    } else if (result !== null && result !== undefined) {
      alerts.push(result);
    }
  }

  return alerts;
}