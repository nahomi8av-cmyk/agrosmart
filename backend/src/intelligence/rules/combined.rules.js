import {
  AssessmentStatus
} from "../classifier.js";

import {
  AlertSeverity,
  AlertCategory,
  findAssessment,
  isBelowReference,
  isAboveReference,
  createEvidence,
  createAlert,
  evaluateRules
} from "./rule.helpers.js";

import {
  weatherRules
} from "./weather.rules.js";

// =============================================
// FUNCIONES AUXILIARES
// =============================================

// Obtener una evaluación del suelo.
function getSoilAssessment(context, variable) {
  return findAssessment(
    context.assessments,
    "soil",
    variable
  );
}

// Obtener una evaluación meteorológica.
function getWeatherAssessment(context, variable) {
  return findAssessment(
    context.assessments,
    "weather",
    variable
  );
}

// Comprobar si pueden relacionarse mediciones
// de ambas estaciones.
function canCombineStations(context) {
  return context.compatibility?.canCombine === true;
}

// Determinar si una evaluación se encuentra
// fuera de su referencia.
function isOutsideReference(assessment) {
  return (
    isBelowReference(assessment) ||
    isAboveReference(assessment)
  );
}

// Obtener la severidad más alta entre
// las condiciones que participan en la regla.
function getCombinedSeverity(assessments) {
  if (
    assessments.some(
      (assessment) =>
        assessment.status === AssessmentStatus.CRITICAL
    )
  ) {
    return AlertSeverity.CRITICAL;
  }

  return AlertSeverity.WARNING;
}

// Obtener el alcance de la alerta.
function getCombinedScopeId(
  context,
  requiresStationCompatibility
) {
  const soilId =
    context.readings.soil?.stationId ??
    "soil-01";

  if (!requiresStationCompatibility) {
    return soilId;
  }

  const weatherId =
    context.readings.weather?.stationId ??
    "weather-01";

  return `${soilId}:${weatherId}`;
}

// Agregar una aclaración cuando las evidencias
// utilizan referencias sintéticas.
function describeCombinedCondition(
  description,
  assessments
) {
  const usesDemoReferences = assessments.some(
    (assessment) =>
      assessment.reference?.isDemo === true
  );

  if (!usesDemoReferences) {
    return description;
  }

  return (
    `${description} ` +
    `Esta inferencia utiliza referencias ` +
    `sintéticas de demostración.`
  );
}

// =============================================
// CONSTRUCCIÓN DE REGLAS COMBINADAS
// =============================================

function createCombinedRule({
  id,
  title,
  description,
  requiresStationCompatibility = true,
  getEvidence,
  recommendationIds,
  resolveRecommendationIds = null
}) {
  const linkedRecommendations = Object.freeze([
    ...new Set(recommendationIds)
  ]);

  function getApplicableEvidence(context) {
    // Las reglas que relacionan ambas estaciones
    // requieren compatibilidad confirmada.
    if (
      requiresStationCompatibility &&
      !canCombineStations(context)
    ) {
      return [];
    }

    return getEvidence(context);
  }

  return Object.freeze({
    id,
    category: AlertCategory.COMBINED,
    title,
    requiresStationCompatibility,

    recommendationIds: linkedRecommendations,

    // IF: comprobar todas las condiciones.
    when(context) {
      return getApplicableEvidence(
        context
      ).length >= 2;
    },

    // THEN: generar la conclusión combinada.
    then(context) {
      const assessments =
        getApplicableEvidence(context);

      if (assessments.length < 2) {
        return null;
      }

      const selectedRecommendations =
        resolveRecommendationIds
          ? resolveRecommendationIds(
              assessments
            )
          : linkedRecommendations;

      return createAlert({
        ruleId: id,

        scopeId: getCombinedScopeId(
          context,
          requiresStationCompatibility
        ),

        severity: getCombinedSeverity(
          assessments
        ),

        category: AlertCategory.COMBINED,

        title,

        description: describeCombinedCondition(
          description,
          assessments
        ),

        evidence: assessments.map(
          createEvidence
        ),

        recommendationIds:
          selectedRecommendations,

        evaluatedAt: context.evaluatedAt
      });
    }
  });
}

// =============================================
// PRECIPITACIÓN UTILIZABLE
// =============================================

// Reutilizar el antecedente de RULE-WEATHER-006.
//
// De esta manera no duplicamos las validaciones
// de calidad, vigencia, unidad, valor positivo
// y significado temporal de la precipitación.

const rainfallRule = weatherRules.find(
  (rule) =>
    rule.id === "RULE-WEATHER-006"
);

function getUsableRainfall(context) {
  if (!rainfallRule?.when(context)) {
    return null;
  }

  return getWeatherAssessment(
    context,
    "rainfall"
  );
}

// =============================================
// RULE-COMBINED-001
// HUMEDAD BAJA + TEMPERATURA AMBIENTAL ELEVADA
// =============================================

const waterStressRule = createCombinedRule({
  id: "RULE-COMBINED-001",

  title: "Posible riesgo de estrés hídrico",

  description:
    "Coinciden humedad baja del suelo y temperatura " +
    "ambiental elevada en estaciones compatibles. " +
    "Esta combinación puede representar condiciones " +
    "que requieren revisar la disponibilidad de agua " +
    "y la exposición térmica de la planta.",

  requiresStationCompatibility: true,

  recommendationIds: [
    "REC-WATERING-001",
    "REC-WEATHER-001"
  ],

  getEvidence(context) {
    const moisture = getSoilAssessment(
      context,
      "soilMoisture"
    );

    const temperature = getWeatherAssessment(
      context,
      "airTemperature"
    );

    if (
      isBelowReference(moisture) &&
      isAboveReference(temperature)
    ) {
      return [
        moisture,
        temperature
      ];
    }

    return [];
  }
});

// =============================================
// RULE-COMBINED-002
// HUMEDAD ELEVADA + PRECIPITACIÓN
// =============================================

const excessMoistureRule = createCombinedRule({
  id: "RULE-COMBINED-002",

  title: "Posible riesgo de exceso de humedad",

  description:
    "Coinciden humedad elevada del suelo y " +
    "precipitación registrada en estaciones compatibles. " +
    "Se recomienda comprobar si la precipitación " +
    "alcanzó el entorno de la planta y revisar las " +
    "condiciones de humedad y drenaje del sustrato.",

  requiresStationCompatibility: true,

  recommendationIds: [
    "REC-WATERING-002",
    "REC-WEATHER-005"
  ],

  getEvidence(context) {
    const moisture = getSoilAssessment(
      context,
      "soilMoisture"
    );

    const rainfall = getUsableRainfall(
      context
    );

    if (
      isAboveReference(moisture) &&
      rainfall !== null
    ) {
      return [
        moisture,
        rainfall
      ];
    }

    return [];
  }
});

// =============================================
// RULE-COMBINED-003
// HUMEDAD BAJA + VIENTO ELEVADO
// =============================================

const windMoistureLossRule = createCombinedRule({
  id: "RULE-COMBINED-003",

  title: "Posible incremento de pérdida de humedad",

  description:
    "Coinciden humedad baja del suelo y velocidad " +
    "elevada del viento en estaciones compatibles. " +
    "Se recomienda revisar la humedad del sustrato " +
    "y comprobar la exposición de la planta al viento.",

  requiresStationCompatibility: true,

  recommendationIds: [
    "REC-WATERING-001",
    "REC-WEATHER-004"
  ],

  getEvidence(context) {
    const moisture = getSoilAssessment(
      context,
      "soilMoisture"
    );

    const wind = getWeatherAssessment(
      context,
      "windSpeed"
    );

    if (
      isBelowReference(moisture) &&
      isAboveReference(wind)
    ) {
      return [
        moisture,
        wind
      ];
    }

    return [];
  }
});

// =============================================
// RULE-COMBINED-004
// HUMEDAD BAJA + HUMEDAD AMBIENTAL BAJA
// =============================================

const dehydrationRiskRule = createCombinedRule({
  id: "RULE-COMBINED-004",

  title: "Posibles condiciones de deshidratación",

  description:
    "Coinciden humedad baja del suelo y humedad " +
    "ambiental baja en estaciones compatibles. " +
    "Esta combinación puede representar condiciones " +
    "que requieren revisar la disponibilidad de agua " +
    "y las características ambientales de la planta.",

  requiresStationCompatibility: true,

  recommendationIds: [
    "REC-WATERING-001",
    "REC-WEATHER-003"
  ],

  getEvidence(context) {
    const soilMoisture = getSoilAssessment(
      context,
      "soilMoisture"
    );

    const airHumidity = getWeatherAssessment(
      context,
      "airHumidity"
    );

    if (
      isBelowReference(soilMoisture) &&
      isBelowReference(airHumidity)
    ) {
      return [
        soilMoisture,
        airHumidity
      ];
    }

    return [];
  }
});

// =============================================
// NUTRIENTES MONITOREADOS
// =============================================

const nutrientRecommendations = Object.freeze({
  nitrogen: "REC-NUTRIENTS-001",
  phosphorus: "REC-NUTRIENTS-002",
  potassium: "REC-NUTRIENTS-003"
});

// =============================================
// RULE-COMBINED-005
// PH FUERA DE REFERENCIA + NUTRIENTES BAJOS
// =============================================

const nutrientAvailabilityRule = createCombinedRule({
  id: "RULE-COMBINED-005",

  title: "Posible problema de disponibilidad nutricional",

  description:
    "Se identificó un pH del suelo fuera de referencia " +
    "junto con uno o más niveles bajos de nutrientes. " +
    "Estas condiciones justifican revisar conjuntamente " +
    "el pH, las mediciones nutricionales y el sustrato. " +
    "No demuestran que el pH sea la causa de los " +
    "niveles bajos registrados.",

  requiresStationCompatibility: false,

  // Catálogo de todas las recomendaciones
  // que potencialmente puede utilizar esta regla.
  recommendationIds: [
    "REC-SOIL-002",
    "REC-NUTRIENTS-001",
    "REC-NUTRIENTS-002",
    "REC-NUTRIENTS-003"
  ],

  getEvidence(context) {
    const ph = getSoilAssessment(
      context,
      "ph"
    );

    if (!isOutsideReference(ph)) {
      return [];
    }

    // Identificar únicamente los nutrientes
    // que se encuentran por debajo de referencia.
    const lowNutrients = Object.keys(
      nutrientRecommendations
    )
      .map(
        (variable) =>
          getSoilAssessment(
            context,
            variable
          )
      )
      .filter(
        (assessment) =>
          isBelowReference(assessment)
      );

    if (lowNutrients.length === 0) {
      return [];
    }

    return [
      ph,
      ...lowNutrients
    ];
  },

  resolveRecommendationIds(assessments) {
    const recommendations = [
      "REC-SOIL-002"
    ];

    for (const assessment of assessments) {
      if (
        Object.hasOwn(
          nutrientRecommendations,
          assessment.variable
        )
      ) {
        recommendations.push(
          nutrientRecommendations[
            assessment.variable
          ]
        );
      }
    }

    return recommendations;
  }
});

// =============================================
// RULE-COMBINED-006
// CONDUCTIVIDAD ELEVADA + HUMEDAD BAJA
// =============================================

const salinityStressRule = createCombinedRule({
  id: "RULE-COMBINED-006",

  title: "Posible estrés asociado a salinidad",

  description:
    "Coinciden conductividad eléctrica elevada y " +
    "humedad baja del suelo. Se recomienda verificar " +
    "ambas mediciones, el método utilizado para medir " +
    "la conductividad y las condiciones del sustrato. " +
    "La combinación no confirma por sí sola un " +
    "problema de salinidad ni justifica aplicar " +
    "medidas correctivas automáticas.",

  requiresStationCompatibility: false,

  recommendationIds: [
    "REC-SOIL-003",
    "REC-WATERING-001"
  ],

  getEvidence(context) {
    const conductivity = getSoilAssessment(
      context,
      "electricalConductivity"
    );

    const moisture = getSoilAssessment(
      context,
      "soilMoisture"
    );

    if (
      isAboveReference(conductivity) &&
      isBelowReference(moisture)
    ) {
      return [
        conductivity,
        moisture
      ];
    }

    return [];
  }
});

// =============================================
// CATÁLOGO DE REGLAS COMBINADAS
// =============================================

export const combinedRules = Object.freeze([
  waterStressRule,
  excessMoistureRule,
  windMoistureLossRule,
  dehydrationRiskRule,
  nutrientAvailabilityRule,
  salinityStressRule
]);

// =============================================
// EVALUACIÓN DE REGLAS COMBINADAS
// =============================================

export function evaluateCombinedRules(context) {
  return evaluateRules(
    combinedRules,
    context
  );
}