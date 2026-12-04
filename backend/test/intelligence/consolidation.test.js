import { test } from "node:test";
import assert from "node:assert/strict";

import {
  consolidateRecommendations,
  applyRecommendationPrecautions,
  sortRecommendations,
  ConsolidationPolicy
} from "../../src/intelligence/consolidation.js";

import {
  getRecommendationTemplate
} from "../../src/intelligence/recommendations.js";

import {
  createAlert
} from "../../src/intelligence/rules/rule.helpers.js";

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function makeAlert({
  ruleId,
  recommendationIds,
  severity = "warning",
  description = null
}) {
  return createAlert({
    ruleId,
    scopeId: "soil-01",
    severity,
    category: "soil",
    title: "Alerta de prueba",

    description:
      description ?? `Condición detectada por ${ruleId}.`,

    recommendationIds,

    evaluatedAt:
      "2026-12-02T14:01:00.000Z"
  });
}

function findRecommendation(recommendations, id) {
  const result = recommendations.find(
    (item) => item.id === id
  );

  assert.ok(result, `No existe ${id}`);

  return result;
}

function hasPrecaution(recommendation) {
  return recommendation.description !==
    getRecommendationTemplate(
      recommendation.id
    ).description;
}

const lowMoisture = makeAlert({
  ruleId: "RULE-SOIL-001",
  recommendationIds: ["REC-WATERING-001"]
});

const highMoisture = makeAlert({
  ruleId: "RULE-SOIL-002",
  recommendationIds: ["REC-WATERING-002"]
});

const conductivity = makeAlert({
  ruleId: "RULE-SOIL-007",
  recommendationIds: ["REC-SOIL-003"]
});

const nitrogen = makeAlert({
  ruleId: "RULE-SOIL-008",
  recommendationIds: ["REC-NUTRIENTS-001"]
});

const phosphorus = makeAlert({
  ruleId: "RULE-SOIL-009",
  recommendationIds: ["REC-NUTRIENTS-002"]
});

const potassium = makeAlert({
  ruleId: "RULE-SOIL-010",
  recommendationIds: ["REC-NUTRIENTS-003"]
});

// =============================================
// POLÍTICAS BÁSICAS
// =============================================

// CONSOLIDATION-TEST-01
test("Las cinco políticas de consolidación tienen identificadores únicos", () => {
  assert.deepEqual(
    Object.values(ConsolidationPolicy).sort(),
    [
      "CONSOLIDATION-001",
      "CONSOLIDATION-002",
      "CONSOLIDATION-003",
      "CONSOLIDATION-004",
      "CONSOLIDATION-005"
    ]
  );
});

// CONSOLIDATION-TEST-02
test("La ausencia de alertas genera un arreglo vacío de recomendaciones", () => {
  assert.deepEqual(
    consolidateRecommendations([]),
    []
  );
});

// CONSOLIDATION-TEST-03
test("Las recomendaciones repetidas conservan relaciones y justificaciones únicas", () => {
  const first = makeAlert({
    ruleId: "TEST-RULE-001",
    recommendationIds: ["REC-WATERING-001"],
    description: "Primera justificación."
  });

  const second = makeAlert({
    ruleId: "TEST-RULE-002",
    recommendationIds: ["REC-WATERING-001"],
    description: "Segunda justificación."
  });

  const alerts = [first, second, first];

  const snapshot = structuredClone(alerts);

  const result =
    consolidateRecommendations(alerts);

  assert.equal(result.length, 1);

  assert.deepEqual(
    result[0].relatedAlertIds,
    [first.id, second.id]
  );

  assert.equal(
    result[0].reason,
    "Primera justificación. Segunda justificación."
  );

  assert.deepEqual(alerts, snapshot);
});

// CONSOLIDATION-TEST-04
test("La prioridad más alta se conserva independientemente del orden de entrada", () => {
  const alerts = [
    makeAlert({
      ruleId: "TEST-RULE-001",
      severity: "info",
      recommendationIds: ["REC-WATERING-001"]
    }),

    makeAlert({
      ruleId: "TEST-RULE-002",
      severity: "critical",
      recommendationIds: ["REC-WATERING-001"]
    }),

    lowMoisture
  ];

  for (const input of [
    alerts,
    [...alerts].reverse()
  ]) {
    const result =
      consolidateRecommendations(input);

    assert.equal(result.length, 1);
    assert.equal(result[0].priority, "high");
    assert.equal(result[0].relatedAlertIds.length, 3);
  }
});

// =============================================
// PRECAUCIONES CONTEXTUALES
// =============================================

// CONSOLIDATION-TEST-05
test("Las recomendaciones individuales no reciben precauciones injustificadas", () => {
  for (const alert of [
    lowMoisture,
    highMoisture,
    conductivity,
    nitrogen
  ]) {
    const recommendations =
      consolidateRecommendations([alert]);

    assert.equal(recommendations.length, 1);

    assert.equal(
      hasPrecaution(recommendations[0]),
      false
    );
  }
});

// CONSOLIDATION-TEST-06
test("Las recomendaciones de riego contrapuestas se conservan con precauciones", () => {
  const recommendations =
    consolidateRecommendations([
      lowMoisture,
      highMoisture
    ]);

  assert.equal(recommendations.length, 2);

  for (const recommendation of recommendations) {
    assert.equal(hasPrecaution(recommendation), true);

    assert.ok(
      recommendation.description.includes(
        "condiciones opuestas de humedad"
      )
    );

    assert.equal(recommendation.priority, "medium");
    assert.equal(recommendation.relatedAlertIds.length, 1);
  }
});

// CONSOLIDATION-TEST-07
test("La conductividad elevada contextualiza las recomendaciones nutricionales", () => {
  const recommendations =
    consolidateRecommendations([
      conductivity,
      nitrogen,
      phosphorus,
      potassium
    ]);

  assert.equal(recommendations.length, 4);

  for (const id of [
    "REC-NUTRIENTS-001",
    "REC-NUTRIENTS-002",
    "REC-NUTRIENTS-003"
  ]) {
    const recommendation = findRecommendation(
      recommendations,
      id
    );

    assert.equal(hasPrecaution(recommendation), true);

    assert.ok(
      recommendation.description.includes(
        "conductividad eléctrica elevada"
      )
    );

    assert.equal(recommendation.priority, "medium");
  }

  const soil = findRecommendation(
    recommendations,
    "REC-SOIL-003"
  );

  assert.equal(hasPrecaution(soil), false);
});

// CONSOLIDATION-TEST-08
test("Ambas políticas de precaución pueden aplicarse simultáneamente", () => {
  const alerts = [
    lowMoisture,
    highMoisture,
    conductivity,
    nitrogen,
    phosphorus,
    potassium
  ];

  const snapshot = structuredClone(alerts);

  const recommendations =
    consolidateRecommendations(alerts);

  assert.equal(recommendations.length, 6);

  assert.equal(
    recommendations.filter(hasPrecaution).length,
    5
  );

  for (const alert of alerts) {
    for (const id of alert.recommendationIds) {
      const recommendation = findRecommendation(
        recommendations,
        id
      );

      assert.ok(
        recommendation.relatedAlertIds.includes(
          alert.id
        )
      );
    }
  }

  assert.deepEqual(alerts, snapshot);
});

// CONSOLIDATION-TEST-09
test("Las precauciones son idempotentes y no modifican las entradas", () => {
  const recommendations =
    consolidateRecommendations([
      lowMoisture,
      highMoisture,
      conductivity,
      nitrogen
    ]);

  const snapshot =
    structuredClone(recommendations);

  const result =
    applyRecommendationPrecautions(
      recommendations
    );

  assert.deepEqual(result, recommendations);
  assert.deepEqual(recommendations, snapshot);

  assert.notEqual(result, recommendations);

  for (let index = 0; index < result.length; index++) {
    assert.notEqual(
      result[index],
      recommendations[index]
    );

    assert.notEqual(
      result[index].relatedAlertIds,
      recommendations[index].relatedAlertIds
    );
  }
});

// CONSOLIDATION-TEST-10
test("Las precauciones no alteran las plantillas del catálogo", () => {
  const template = getRecommendationTemplate(
    "REC-NUTRIENTS-001"
  );

  const originalDescription =
    template.description;

  const contextualized =
    consolidateRecommendations([
      nitrogen,
      conductivity
    ]);

  assert.ok(
    hasPrecaution(
      findRecommendation(
        contextualized,
        "REC-NUTRIENTS-001"
      )
    )
  );

  const nextAnalysis =
    consolidateRecommendations([nitrogen]);

  assert.equal(
    nextAnalysis[0].description,
    originalDescription
  );

  assert.equal(
    template.description,
    originalDescription
  );
});

// =============================================
// ORDEN Y VALIDACIÓN
// =============================================

// CONSOLIDATION-TEST-11
test("Las recomendaciones se ordenan por prioridad y después por identificador", () => {
  const alerts = [
    makeAlert({
      ruleId: "TEST-RULE-001",
      severity: "info",
      recommendationIds: ["REC-WEATHER-005"]
    }),

    makeAlert({
      ruleId: "TEST-RULE-002",
      severity: "critical",
      recommendationIds: ["REC-WATERING-001"]
    }),

    makeAlert({
      ruleId: "TEST-RULE-003",
      severity: "critical",
      recommendationIds: ["REC-SOIL-003"]
    }),

    nitrogen
  ];

  const recommendations =
    consolidateRecommendations(alerts);

  assert.deepEqual(
    recommendations.map((item) => item.id),
    [
      "REC-SOIL-003",
      "REC-WATERING-001",
      "REC-NUTRIENTS-001",
      "REC-WEATHER-005"
    ]
  );

  assert.deepEqual(
    recommendations.map((item) => item.priority),
    ["high", "high", "medium", "low"]
  );

  const reversed = [...recommendations].reverse();

  const snapshot = structuredClone(reversed);

  assert.deepEqual(
    sortRecommendations(reversed),
    recommendations
  );

  assert.deepEqual(reversed, snapshot);
});

// CONSOLIDATION-TEST-12
test("Las funciones de consolidación rechazan entradas que no son arreglos", () => {
  for (const value of [null, {}, "invalid", 123]) {
    assert.throws(() => {
      consolidateRecommendations(value);
    });

    assert.throws(() => {
      applyRecommendationPrecautions(value);
    });
  }
});