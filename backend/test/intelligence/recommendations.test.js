import { test } from "node:test";
import assert from "node:assert/strict";

import {
  RecommendationPriority,
  RecommendationCategory,
  recommendationCatalog,
  getRecommendationTemplate,
  createRecommendation
} from "../../src/intelligence/recommendations.js";

const baseOptions = {
  id: "REC-WATERING-001",
  priority: "medium",
  reason: "Humedad baja del suelo.",
  relatedAlertIds: [
    "RULE-SOIL-001:soil-01"
  ]
};

// RECOMMENDATION-TEST-01
test("El catálogo contiene diecinueve plantillas válidas e inmutables", () => {
  assert.equal(
    Object.keys(recommendationCatalog).length,
    19
  );

  assert.ok(
    Object.isFrozen(recommendationCatalog)
  );

  for (const [id, template] of Object.entries(
    recommendationCatalog
  )) {
    assert.equal(template.id, id);

    assert.ok(
      Object.values(RecommendationCategory)
        .includes(template.category)
    );

    assert.ok(template.title.trim().length > 0);
    assert.ok(template.description.trim().length > 0);

    assert.ok(Object.isFrozen(template));
  }
});

// RECOMMENDATION-TEST-02
test("El catálogo permite consultar plantillas existentes y rechaza identificadores desconocidos", () => {
  assert.equal(
    getRecommendationTemplate("REC-WATERING-001"),
    recommendationCatalog["REC-WATERING-001"]
  );

  assert.equal(
    getRecommendationTemplate("REC-UNKNOWN"),
    null
  );

  assert.equal(
    getRecommendationTemplate("constructor"),
    null
  );
});

// RECOMMENDATION-TEST-03
test("Las recomendaciones generadas respetan el contrato establecido", () => {
  const result = createRecommendation(baseOptions);

  assert.deepEqual(result, {
    id: "REC-WATERING-001",
    priority: "medium",
    category: "watering",
    title: "Revisar la necesidad de riego",
    description:
      "Verificar la humedad del sustrato y valorar la necesidad de riego antes de agregar agua.",
    reason: "Humedad baja del suelo.",
    relatedAlertIds: [
      "RULE-SOIL-001:soil-01"
    ]
  });
});

// RECOMMENDATION-TEST-04
test("Se admiten las tres prioridades definidas", () => {
  for (const priority of Object.values(
    RecommendationPriority
  )) {
    const result = createRecommendation({
      ...baseOptions,
      priority
    });

    assert.equal(result.priority, priority);
  }
});

// RECOMMENDATION-TEST-05
test("Las recomendaciones rechazan parámetros inválidos", () => {
  const invalidOptions = [
    { id: "REC-UNKNOWN" },
    { priority: "urgent" },
    { priority: null },
    { reason: "" },
    { reason: "   " },
    { reason: null },
    { relatedAlertIds: [] },
    { relatedAlertIds: null },
    { relatedAlertIds: [""] },
    { relatedAlertIds: [123] }
  ];

  for (const options of invalidOptions) {
    assert.throws(() => {
      createRecommendation({
        ...baseOptions,
        ...options
      });
    });
  }
});

// RECOMMENDATION-TEST-06
test("Las recomendaciones eliminan relaciones duplicadas sin modificar las entradas", () => {
  const input = {
    ...baseOptions,

    reason: "  Humedad baja del suelo.  ",

    relatedAlertIds: [
      "RULE-SOIL-001:soil-01",
      "RULE-SOIL-001:soil-01",
      "RULE-WEATHER-001:weather-01"
    ]
  };

  const snapshot = structuredClone(input);

  const result = createRecommendation(input);

  assert.equal(
    result.reason,
    "Humedad baja del suelo."
  );

  assert.deepEqual(result.relatedAlertIds, [
    "RULE-SOIL-001:soil-01",
    "RULE-WEATHER-001:weather-01"
  ]);

  assert.deepEqual(input, snapshot);

  result.title = "Título modificado";

  assert.equal(
    getRecommendationTemplate(
      "REC-WATERING-001"
    ).title,
    "Revisar la necesidad de riego"
  );
});