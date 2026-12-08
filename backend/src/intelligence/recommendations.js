// Catálogo de recomendaciones del sistema experto.
//
// Las recomendaciones son orientativas.
// No representan acciones automáticas sobre la planta.

export const RecommendationPriority = Object.freeze({
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low"
});

export const RecommendationCategory = Object.freeze({
  WATERING: "watering",
  NUTRIENTS: "nutrients",
  SOIL: "soil",
  WEATHER: "weather",
  MONITORING: "monitoring"
});

function createRecommendationTemplate({
  id,
  category,
  title,
  description
}) {
  return Object.freeze({
    id,
    category,
    title,
    description
  });
}

// =============================================
// CATÁLOGO DE RECOMENDACIONES
// =============================================

export const recommendationCatalog = Object.freeze({
  // ===========================================
  // RIEGO
  // ===========================================

  "REC-WATERING-001": createRecommendationTemplate({
    id: "REC-WATERING-001",
    category: RecommendationCategory.WATERING,
    title: "Revisar la necesidad de riego",
    description:
      "Verificar la humedad del sustrato y valorar la necesidad de riego antes de agregar agua."
  }),

  "REC-WATERING-002": createRecommendationTemplate({
    id: "REC-WATERING-002",
    category: RecommendationCategory.WATERING,
    title: "Revisar el exceso de humedad",
    description:
      "Comprobar la humedad del sustrato y las condiciones de drenaje antes de realizar otro riego."
  }),

  // ===========================================
  // SUELO
  // ===========================================

  "REC-SOIL-001": createRecommendationTemplate({
    id: "REC-SOIL-001",
    category: RecommendationCategory.SOIL,
    title: "Revisar la temperatura del suelo",
    description:
      "Verificar las condiciones térmicas del sustrato y su compatibilidad con las necesidades de la planta."
  }),

  "REC-SOIL-002": createRecommendationTemplate({
    id: "REC-SOIL-002",
    category: RecommendationCategory.SOIL,
    title: "Revisar el pH del suelo",
    description:
      "Confirmar la medición de pH y consultar las condiciones requeridas por la especie antes de modificar el sustrato."
  }),

  "REC-SOIL-003": createRecommendationTemplate({
    id: "REC-SOIL-003",
    category: RecommendationCategory.SOIL,
    title: "Revisar la conductividad eléctrica",
    description:
      "Verificar la conductividad eléctrica, el método de medición y las condiciones del sustrato antes de aplicar medidas correctivas."
  }),

  // ===========================================
  // NUTRIENTES
  // ===========================================

  "REC-NUTRIENTS-001": createRecommendationTemplate({
    id: "REC-NUTRIENTS-001",
    category: RecommendationCategory.NUTRIENTS,
    title: "Revisar el nivel de nitrógeno",
    description:
      "Confirmar la medición de nitrógeno y las necesidades nutricionales de la planta antes de aplicar fertilizantes."
  }),

  "REC-NUTRIENTS-002": createRecommendationTemplate({
    id: "REC-NUTRIENTS-002",
    category: RecommendationCategory.NUTRIENTS,
    title: "Revisar el nivel de fósforo",
    description:
      "Confirmar la medición de fósforo y consultar los requerimientos de la especie antes de aplicar fertilizantes."
  }),

  "REC-NUTRIENTS-003": createRecommendationTemplate({
    id: "REC-NUTRIENTS-003",
    category: RecommendationCategory.NUTRIENTS,
    title: "Revisar el nivel de potasio",
    description:
      "Confirmar la medición de potasio y consultar los requerimientos de la especie antes de aplicar fertilizantes."
  }),

  // ===========================================
  // METEOROLOGÍA
  // ===========================================

  "REC-WEATHER-001": createRecommendationTemplate({
    id: "REC-WEATHER-001",
    category: RecommendationCategory.WEATHER,
    title: "Revisar la exposición a temperaturas elevadas",
    description:
      "Comprobar las condiciones térmicas del entorno de la planta y valorar medidas de protección apropiadas para la especie."
  }),

  "REC-WEATHER-002": createRecommendationTemplate({
    id: "REC-WEATHER-002",
    category: RecommendationCategory.WEATHER,
    title: "Revisar la exposición a temperaturas bajas",
    description:
      "Verificar las condiciones térmicas del entorno de la planta y su tolerancia a temperaturas bajas."
  }),

  "REC-WEATHER-003": createRecommendationTemplate({
    id: "REC-WEATHER-003",
    category: RecommendationCategory.WEATHER,
    title: "Revisar la humedad ambiental",
    description:
      "Comprobar si la humedad ambiental representa las condiciones del entorno de la planta y consultar los requerimientos de la especie."
  }),

  "REC-WEATHER-004": createRecommendationTemplate({
    id: "REC-WEATHER-004",
    category: RecommendationCategory.WEATHER,
    title: "Revisar la exposición al viento",
    description:
      "Verificar si la planta se encuentra expuesta al viento registrado y valorar medidas de protección cuando corresponda."
  }),

  "REC-WEATHER-005": createRecommendationTemplate({
    id: "REC-WEATHER-005",
    category: RecommendationCategory.WEATHER,
    title: "Considerar la precipitación registrada",
    description:
      "Comprobar si la precipitación alcanzó el entorno de la planta antes de modificar las decisiones de riego."
  }),

  // ===========================================
  // MONITOREO
  // ===========================================

  "REC-MONITORING-001": createRecommendationTemplate({
    id: "REC-MONITORING-001",
    category: RecommendationCategory.MONITORING,
    title: "Verificar la disponibilidad de la estación",
    description:
      "Comprobar la alimentación, conectividad y transmisión de datos de la estación de monitoreo."
  }),

  "REC-MONITORING-002": createRecommendationTemplate({
    id: "REC-MONITORING-002",
    category: RecommendationCategory.MONITORING,
    title: "Actualizar las mediciones",
    description:
      "Verificar la frecuencia de transmisión de la estación y esperar mediciones recientes antes de realizar interpretaciones."
  }),

  "REC-MONITORING-003": createRecommendationTemplate({
    id: "REC-MONITORING-003",
    category: RecommendationCategory.MONITORING,
    title: "Revisar la calidad de las mediciones",
    description:
      "Comprobar el funcionamiento, la configuración y la calibración de los sensores que presentan mediciones inválidas."
  }),

  "REC-MONITORING-004": createRecommendationTemplate({
    id: "REC-MONITORING-004",
    category: RecommendationCategory.MONITORING,
    title: "Verificar las mediciones faltantes",
    description:
      "Identificar las variables sin información y comprobar el funcionamiento de los sensores correspondientes."
  }),

  "REC-MONITORING-005": createRecommendationTemplate({
  id: "REC-MONITORING-005",
  category: RecommendationCategory.MONITORING,

  title: "Validar las referencias agronómicas restantes",

  description:
    "Consultar los requerimientos de la especie y su etapa de crecimiento, " +
    "así como verificar la compatibilidad y calibración de los sensores " +
    "para completar las referencias agronómicas aplicables."
}),

  "REC-MONITORING-006": createRecommendationTemplate({
  id: "REC-MONITORING-006",
  category: RecommendationCategory.MONITORING,
  title: "Verificar la sincronización temporal de las estaciones",
  description:
    "Comprobar la sincronización de los relojes, la frecuencia de registro y la transmisión de ambas estaciones antes de relacionar sus mediciones."
})
});

// =============================================
// CONSULTA DEL CATÁLOGO
// =============================================

export function getRecommendationTemplate(id) {
  if (!Object.hasOwn(recommendationCatalog, id)) {
    return null;
  }

  return recommendationCatalog[id];
}

// =============================================
// CONSTRUCCIÓN DE RECOMENDACIONES
// =============================================

export function createRecommendation({
  id,
  priority,
  reason,
  relatedAlertIds
}) {
  const template = getRecommendationTemplate(id);

  if (!template) {
    throw new Error(
      `Recomendación no registrada: ${id}`
    );
  }

  if (
    !Object.values(RecommendationPriority)
      .includes(priority)
  ) {
    throw new Error(
      `Prioridad de recomendación no válida: ${priority}`
    );
  }

  if (
    typeof reason !== "string" ||
    reason.trim().length === 0
  ) {
    throw new Error(
      "La recomendación debe tener una justificación."
    );
  }

  if (
    !Array.isArray(relatedAlertIds) ||
    relatedAlertIds.length === 0 ||
    !relatedAlertIds.every(
      (alertId) =>
        typeof alertId === "string" &&
        alertId.trim().length > 0
    )
  ) {
    throw new Error(
      "La recomendación debe estar relacionada con alertas válidas."
    );
  }

  return {
    id: template.id,
    priority,
    category: template.category,
    title: template.title,
    description: template.description,
    reason: reason.trim(),

    relatedAlertIds: [
      ...new Set(relatedAlertIds)
    ]
  };
}