export const ALERT_CATEGORY_LABELS = Object.freeze({
  soil: "Suelo",
  weather: "Meteorología",
  combined: "Condiciones combinadas",
  station: "Disponibilidad y calidad de información",
  monitoring: "Monitoreo",
  watering: "Riego",
  nutrients: "Nutrientes"
});

export function getAlertCategoryLabel(category) {
  return Object.hasOwn(
    ALERT_CATEGORY_LABELS,
    category
  )
    ? ALERT_CATEGORY_LABELS[category]
    : "Sin categoría";
}

export function getAlertTypeLabel(alert) {
  if (alert.category !== "station") {
    return "Condición agronómica";
  }

  const types = {
    "RULE-STATION-001": "Disponibilidad de la estación",
    "RULE-STATION-002": "Mediciones desactualizadas",
    "RULE-STATION-003": "Mediciones inválidas",
    "RULE-STATION-004": "Mediciones faltantes",
    "RULE-STATION-005": "Compatibilidad temporal",
    "RULE-STATION-006": "Ausencia de referencias",
    "RULE-STATION-007": "Error de consulta"
  };

  return Object.hasOwn(types, alert.ruleId)
    ? types[alert.ruleId]
    : "Limitación de información";
}

export function getRelatedRecommendations(
  alert,
  recommendations
) {
  return recommendations.filter(
    (item) =>
      alert.recommendationIds?.includes(item.id) ||
      item.relatedAlertIds?.includes(alert.id)
  );
}

export function getUniqueRecommendations(
  recommendations
) {
  return [
    ...new Map(
      recommendations.map(
        (item) => [item.id, item]
      )
    ).values()
  ];
}