import {
  createThresholdRule,
  evaluateRules
} from "./rule.helpers.js";

// =============================================
// REGLAS DE PRODUCCIÓN: ESTACIÓN DE SUELO
// =============================================

export const soilRules = Object.freeze([
  // ===========================================
  // HUMEDAD DEL SUELO
  // ===========================================

  // RULE-SOIL-001
  // IF: humedad inferior a la referencia.
  // THEN: alerta de humedad baja.
  createThresholdRule({
    id: "RULE-SOIL-001",
    stationType: "soil",
    variable: "soilMoisture",
    direction: "below",
    title: "Humedad baja del suelo",
    recommendationIds: [
      "REC-WATERING-001"
    ]
  }),

  // RULE-SOIL-002
  // IF: humedad superior a la referencia.
  // THEN: alerta de humedad elevada.
  createThresholdRule({
    id: "RULE-SOIL-002",
    stationType: "soil",
    variable: "soilMoisture",
    direction: "above",
    title: "Humedad elevada del suelo",
    recommendationIds: [
      "REC-WATERING-002"
    ]
  }),

  // ===========================================
  // TEMPERATURA DEL SUELO
  // ===========================================

  // RULE-SOIL-003
  createThresholdRule({
    id: "RULE-SOIL-003",
    stationType: "soil",
    variable: "soilTemperature",
    direction: "below",
    title: "Temperatura baja del suelo",
    recommendationIds: [
      "REC-SOIL-001"
    ]
  }),

  // RULE-SOIL-004
  createThresholdRule({
    id: "RULE-SOIL-004",
    stationType: "soil",
    variable: "soilTemperature",
    direction: "above",
    title: "Temperatura elevada del suelo",
    recommendationIds: [
      "REC-SOIL-001"
    ]
  }),

  // ===========================================
  // pH DEL SUELO
  // ===========================================

  // RULE-SOIL-005
  createThresholdRule({
    id: "RULE-SOIL-005",
    stationType: "soil",
    variable: "ph",
    direction: "below",
    title: "pH bajo del suelo",
    recommendationIds: [
      "REC-SOIL-002"
    ]
  }),

  // RULE-SOIL-006
  createThresholdRule({
    id: "RULE-SOIL-006",
    stationType: "soil",
    variable: "ph",
    direction: "above",
    title: "pH elevado del suelo",
    recommendationIds: [
      "REC-SOIL-002"
    ]
  }),

  // ===========================================
  // CONDUCTIVIDAD ELÉCTRICA
  // ===========================================

  // RULE-SOIL-007
  createThresholdRule({
    id: "RULE-SOIL-007",
    stationType: "soil",
    variable: "electricalConductivity",
    direction: "above",
    title: "Conductividad eléctrica elevada",
    recommendationIds: [
      "REC-SOIL-003"
    ]
  }),

  // ===========================================
  // NUTRIENTES
  // ===========================================

  // RULE-SOIL-008
  createThresholdRule({
    id: "RULE-SOIL-008",
    stationType: "soil",
    variable: "nitrogen",
    direction: "below",
    title: "Nivel bajo de nitrógeno",
    recommendationIds: [
      "REC-NUTRIENTS-001"
    ]
  }),

  // RULE-SOIL-009
  createThresholdRule({
    id: "RULE-SOIL-009",
    stationType: "soil",
    variable: "phosphorus",
    direction: "below",
    title: "Nivel bajo de fósforo",
    recommendationIds: [
      "REC-NUTRIENTS-002"
    ]
  }),

  // RULE-SOIL-010
  createThresholdRule({
    id: "RULE-SOIL-010",
    stationType: "soil",
    variable: "potassium",
    direction: "below",
    title: "Nivel bajo de potasio",
    recommendationIds: [
      "REC-NUTRIENTS-003"
    ]
  })
]);

// =============================================
// EVALUACIÓN DE REGLAS DEL SUELO
// =============================================

export function evaluateSoilRules(context) {
  return evaluateRules(
    soilRules,
    context
  );
}