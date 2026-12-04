import {
  RecommendationPriority,
  RecommendationCategory,
  createRecommendation
} from "./recommendations.js";

import {
  getRecommendationPriority
} from "./rules/rule.helpers.js";

// =============================================
// ORDEN DE PRIORIDADES
// =============================================

const priorityRank = Object.freeze({
  [RecommendationPriority.HIGH]: 3,
  [RecommendationPriority.MEDIUM]: 2,
  [RecommendationPriority.LOW]: 1
});

// =============================================
// PRECAUCIONES CONTEXTUALES
// =============================================

const contextualPrecautions = Object.freeze({
  WATERING_CONFLICT:
    "Se identificaron recomendaciones relacionadas " +
    "con condiciones opuestas de humedad. Verificar " +
    "la consistencia de las mediciones y las condiciones " +
    "del sustrato antes de tomar decisiones de riego.",

  NUTRIENTS_AND_CONDUCTIVITY:
    "También se detectó conductividad eléctrica elevada. " +
    "Verificar conjuntamente las condiciones del " +
    "sustrato antes de considerar cualquier aplicación " +
    "de fertilizantes."
});

// =============================================
// POLÍTICAS DE CONSOLIDACIÓN
// =============================================

export const ConsolidationPolicy = Object.freeze({
  UNIQUE_RECOMMENDATIONS: "CONSOLIDATION-001",

  HIGHEST_PRIORITY: "CONSOLIDATION-002",

  UNIQUE_RELATIONS: "CONSOLIDATION-003",

  WATERING_CONFLICT: "CONSOLIDATION-004",

  NUTRIENTS_AND_CONDUCTIVITY: "CONSOLIDATION-005"
});

// =============================================
// AGRUPACIÓN DE RECOMENDACIONES
// CONSOLIDATION-001, 002 Y 003
// =============================================

function groupRecommendations(alerts) {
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

      // CONSOLIDATION-002:
      // conservar la prioridad más alta.
      if (
        priorityRank[priority] >
        priorityRank[current.priority]
      ) {
        current.priority = priority;
      }

      // CONSOLIDATION-003:
      // conservar justificaciones únicas.
      current.reasons.add(
        alert.description
      );

      // Conservar todas las relaciones únicas.
      current.relatedAlertIds.add(
        alert.id
      );
    }
  }

  // CONSOLIDATION-001:
  // construir una recomendación por identificador.
  return Array.from(grouped.values()).map(
    (item) =>
      createRecommendation({
        id: item.id,

        priority: item.priority,

        reason: [
          ...item.reasons
        ].join(" "),

        relatedAlertIds: [
          ...item.relatedAlertIds
        ]
      })
  );
}

// =============================================
// FUNCIÓN AUXILIAR PARA PRECAUCIONES
// =============================================

function appendPrecaution(
  recommendation,
  precaution
) {
  // Evitar agregar una misma precaución
  // más de una vez.
  if (
    recommendation.description.includes(
      precaution
    )
  ) {
    return {
      ...recommendation,

      relatedAlertIds: [
        ...recommendation.relatedAlertIds
      ]
    };
  }

  // No modificar la recomendación original.
  return {
    ...recommendation,

    description:
      `${recommendation.description} ` +
      `Precaución: ${precaution}`,

    relatedAlertIds: [
      ...recommendation.relatedAlertIds
    ]
  };
}

// =============================================
// CONSOLIDATION-004
// RECOMENDACIONES DE RIEGO CONTRAPUESTAS
// =============================================

function resolveWateringConflict(
  recommendations
) {
  const ids = new Set(
    recommendations.map(
      (recommendation) => recommendation.id
    )
  );

  const hasLowMoistureRecommendation =
    ids.has("REC-WATERING-001");

  const hasHighMoistureRecommendation =
    ids.has("REC-WATERING-002");

  if (
    !hasLowMoistureRecommendation ||
    !hasHighMoistureRecommendation
  ) {
    return recommendations;
  }

  return recommendations.map(
    (recommendation) => {
      const isWateringConflict =
        recommendation.id === "REC-WATERING-001" ||
        recommendation.id === "REC-WATERING-002";

      if (!isWateringConflict) {
        return recommendation;
      }

      return appendPrecaution(
        recommendation,

        contextualPrecautions.WATERING_CONFLICT
      );
    }
  );
}

// =============================================
// CONSOLIDATION-005
// NUTRIENTES Y CONDUCTIVIDAD ELÉCTRICA
// =============================================

function resolveNutrientPrecautions(
  recommendations
) {
  const hasConductivityRecommendation =
    recommendations.some(
      (recommendation) =>
        recommendation.id === "REC-SOIL-003"
    );

  if (!hasConductivityRecommendation) {
    return recommendations;
  }

  return recommendations.map(
    (recommendation) => {
      if (
        recommendation.category !==
        RecommendationCategory.NUTRIENTS
      ) {
        return recommendation;
      }

      return appendPrecaution(
        recommendation,

        contextualPrecautions.NUTRIENTS_AND_CONDUCTIVITY
      );
    }
  );
}

// =============================================
// CONTEXTUALIZACIÓN DE RECOMENDACIONES
// =============================================

export function applyRecommendationPrecautions(
  recommendations
) {
  if (!Array.isArray(recommendations)) {
    throw new Error(
      "Las recomendaciones deben ser un arreglo."
    );
  }

  // Trabajar con copias independientes.
  let result = recommendations.map(
    (recommendation) => ({
      ...recommendation,

      relatedAlertIds: [
        ...recommendation.relatedAlertIds
      ]
    })
  );

  // Aplicar precauciones de riego.
  result = resolveWateringConflict(result);

  // Aplicar precauciones nutricionales.
  result = resolveNutrientPrecautions(result);

  return result;
}

// =============================================
// ORDENAMIENTO DE RECOMENDACIONES
// =============================================

export function sortRecommendations(
  recommendations
) {
  return [...recommendations].sort(
    (first, second) => {
      const difference =
        priorityRank[second.priority] -
        priorityRank[first.priority];

      if (difference !== 0) {
        return difference;
      }

      return first.id.localeCompare(
        second.id
      );
    }
  );
}

// =============================================
// CONSOLIDACIÓN PRINCIPAL
// =============================================

export function consolidateRecommendations(
  alerts
) {
  if (!Array.isArray(alerts)) {
    throw new Error(
      "Las alertas deben ser un arreglo."
    );
  }

  // 1. Agrupar recomendaciones y conservar
  //    prioridades, justificaciones y relaciones.
  const grouped = groupRecommendations(
    alerts
  );

  // 2. Contextualizar las recomendaciones
  //    ante condiciones potencialmente conflictivas.
  const contextualized =
    applyRecommendationPrecautions(
      grouped
    );

  // 3. Ordenar por prioridad.
  return sortRecommendations(
    contextualized
  );
}