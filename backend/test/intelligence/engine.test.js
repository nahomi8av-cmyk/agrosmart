import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  analyzeMeasurements,
  buildRecommendations,
  sortAlerts
} from "../../src/intelligence/engine.js";

import {
  getPlantConfig
} from "../../src/config/plant.config.js";

import {
  createAlert
} from "../../src/intelligence/rules/rule.helpers.js";

import {
  getRecommendationTemplate
} from "../../src/intelligence/recommendations.js";

// =============================================
// CONFIGURACIÓN Y FUNCIONES AUXILIARES
// =============================================

const scenarios = JSON.parse(
  await readFile(
    new URL(
      "../../../database/mock/scenarios.json",
      import.meta.url
    ),
    "utf8"
  )
);

function getScenario(id = "MOCK-01") {
  const scenario = scenarios.find(
    (item) => item.id === id
  );

  assert.ok(scenario, `No existe ${id}`);

  return structuredClone(scenario);
}

function createInput(scenario, options = {}) {
  return {
    soil: scenario.soil,
    weather: scenario.weather,
    evaluatedAt: scenario.evaluatedAt,

    plantConfig: {
      ...getPlantConfig("mock"),
      referenceMode: scenario.referenceMode
    },

    soilMaxAgeSeconds: 600,
    weatherMaxAgeSeconds: 600,

    ...options
  };
}

function analyzeScenario(scenario, options = {}) {
  return analyzeMeasurements(
    createInput(scenario, options)
  );
}

// =============================================
// VALIDACIÓN DEL CONTRATO ANALYSISRESULT
// =============================================

function assertAnalysisContract(result) {
  assert.deepEqual(
    Object.keys(result).sort(),
    [
      "evaluatedAt",
      "overallStatus",
      "dataStatus",
      "referenceMode",
      "summary",
      "assessments",
      "alerts",
      "recommendations"
    ].sort()
  );

  assert.ok(
    Number.isFinite(
      Date.parse(result.evaluatedAt)
    )
  );

  assert.ok(
    [
      "normal",
      "attention",
      "critical",
      "insufficient_data"
    ].includes(result.overallStatus)
  );

  assert.ok(
    [
      "complete",
      "partial",
      "unavailable"
    ].includes(result.dataStatus)
  );

  assert.ok(
    [
      "demo",
      "validated",
      "unavailable"
    ].includes(result.referenceMode)
  );

  assert.ok(
    typeof result.summary === "string" &&
    result.summary.trim().length > 0
  );

  assert.equal(result.assessments.length, 13);

  assert.equal(
    result.assessments.filter(
      (item) => item.stationType === "soil"
    ).length,
    7
  );

  assert.equal(
    result.assessments.filter(
      (item) => item.stationType === "weather"
    ).length,
    6
  );

  // Identificadores únicos.
  const alertIds = new Set(
    result.alerts.map((alert) => alert.id)
  );

  const recommendationIds = new Set(
    result.recommendations.map(
      (item) => item.id
    )
  );

  assert.equal(
    alertIds.size,
    result.alerts.length
  );

  assert.equal(
    recommendationIds.size,
    result.recommendations.length
  );

  // Relaciones entre alertas y recomendaciones.
  for (const alert of result.alerts) {
    assert.equal(
      alert.evaluatedAt,
      result.evaluatedAt
    );

    for (const id of alert.recommendationIds) {
      const recommendation =
        result.recommendations.find(
          (item) => item.id === id
        );

      assert.ok(recommendation);

      assert.ok(
        recommendation.relatedAlertIds
          .includes(alert.id)
      );
    }
  }

  for (const recommendation of result.recommendations) {
    assert.ok(
      getRecommendationTemplate(
        recommendation.id
      )
    );

    assert.ok(
      recommendation.reason.trim().length > 0
    );

    assert.ok(
      recommendation.relatedAlertIds.length > 0
    );

    for (const id of recommendation.relatedAlertIds) {
      assert.ok(alertIds.has(id));

      const alert = result.alerts.find(
        (item) => item.id === id
      );

      assert.ok(
        alert.recommendationIds.includes(
          recommendation.id
        )
      );
    }
  }
}

function assertResult(result, expected) {
  assertAnalysisContract(result);

  assert.deepEqual(
    [
      result.overallStatus,
      result.dataStatus,
      result.alerts.length,
      result.recommendations.length
    ],
    expected
  );
}

// =============================================
// ESCENARIOS ORIGINALES
// 12 PRUEBAS
// =============================================

const expectedScenarios = {
  "MOCK-01": ["normal", "complete", 0, 0],
  "MOCK-02": ["attention", "complete", 1, 1],
  "MOCK-03": ["attention", "complete", 1, 1],
  "MOCK-04": ["attention", "complete", 2, 2],
  "MOCK-05": ["attention", "complete", 3, 3],
  "MOCK-06": ["insufficient_data", "partial", 1, 1],
  "MOCK-07": ["insufficient_data", "partial", 2, 1],
  "MOCK-08": ["insufficient_data", "unavailable", 2, 1],
  "MOCK-09": ["insufficient_data", "partial", 1, 1],
  "MOCK-10": ["normal", "complete", 0, 0],
  "MOCK-11": ["attention", "complete", 2, 2],
  "MOCK-12": ["insufficient_data", "complete", 2, 1]
};

for (const [id, expected] of Object.entries(
  expectedScenarios
)) {
  test(`${id} genera el resultado de análisis esperado`, () => {
    const scenario = getScenario(id);

    const input = createInput(scenario);

    const snapshot = structuredClone(input);

    const result = analyzeMeasurements(input);

    assertResult(result, expected);

    assert.equal(
      result.referenceMode,
      scenario.referenceMode
    );

    // Verificar reproducibilidad.
    assert.deepEqual(
      result,
      analyzeMeasurements(input)
    );

    // Verificar que las entradas no cambian.
    assert.deepEqual(input, snapshot);
  });
}

// =============================================
// CASOS ESPECIALES DEL MOTOR
// 10 PRUEBAS
// =============================================

// ENGINE-TEST-13
test("El motor asigna prioridad a condiciones críticas incluso con datos parciales", () => {
  const scenario = getScenario();

  scenario.soil.measurements.soilMoisture =
    10;

  scenario.soil.measurements.nitrogen =
    null;

  scenario.soil.quality.nitrogen =
    "missing";

  const result = analyzeScenario(scenario);

  assertResult(result, [
    "critical",
    "partial",
    2,
    2
  ]);

  assert.equal(
    result.alerts[0].severity,
    "critical"
  );

  assert.equal(
    result.alerts[0].ruleId,
    "RULE-SOIL-001"
  );

  assert.equal(
    result.recommendations[0].priority,
    "high"
  );

  assert.equal(
    result.recommendations[0].id,
    "REC-WATERING-001"
  );
});

// ENGINE-TEST-14
test("Una advertencia agronómica conocida no se oculta cuando faltan mediciones", () => {
  const scenario = getScenario();

  scenario.soil.measurements.soilMoisture =
    24;

  scenario.soil.measurements.nitrogen =
    null;

  scenario.soil.quality.nitrogen =
    "missing";

  const result = analyzeScenario(scenario);

  assertResult(result, [
    "attention",
    "partial",
    2,
    2
  ]);
});

// ENGINE-TEST-15
test("El motor reconoce la ausencia total de registros sin generar conclusiones agronómicas", () => {
  const scenario = getScenario();

  scenario.soil = null;
  scenario.weather = null;

  const result = analyzeScenario(scenario);

  assertResult(result, [
    "insufficient_data",
    "unavailable",
    2,
    1
  ]);

  assert.ok(
    result.assessments.every(
      (item) => item.status === "no_data"
    )
  );

  assert.ok(
    result.alerts.every(
      (alert) =>
        alert.ruleId === "RULE-STATION-001"
    )
  );
});

// ENGINE-TEST-16
test("La precipitación informativa no cambia por sí sola el estado general", () => {
  const scenario = getScenario();

  scenario.weather.measurements.rainfall =
    2.5;

  scenario.weather.metadata.rainfallLastHour =
    2.5;

  scenario.weather.metadata.rainfallLastDay =
    2.5;

  const result = analyzeScenario(scenario);

  assertResult(result, [
    "normal",
    "complete",
    1,
    1
  ]);

  assert.equal(
    result.alerts[0].severity,
    "info"
  );

  assert.equal(
    result.recommendations[0].priority,
    "low"
  );
});

// ENGINE-TEST-17
test("El estado general considera advertencias que todavía no tienen reglas individuales", () => {
  const scenario = getScenario();

  scenario.soil.measurements.nitrogen =
    100;

  const result = analyzeScenario(scenario);

  assertResult(result, [
    "attention",
    "complete",
    0,
    0
  ]);

  const assessment = result.assessments.find(
    (item) => item.variable === "nitrogen"
  );

  assert.equal(
    assessment.status,
    "warning"
  );
});

// ENGINE-TEST-18
test("Las unidades incompatibles impiden declarar condiciones normales", () => {
  const scenario = getScenario();

  scenario.soil.units.soilMoisture =
    "mg/kg";

  const result = analyzeScenario(scenario);

  assertResult(result, [
    "insufficient_data",
    "complete",
    1,
    1
  ]);

  assert.equal(
    result.alerts[0].ruleId,
    "RULE-STATION-006"
  );
});

// ENGINE-TEST-19
test("El motor deshabilita referencias ficticias ante datos reales o modos no implementados", () => {
  const realScenario = getScenario();

  realScenario.soil.source = "supabase";
  realScenario.weather.source = "supabase";

  const mixedScenario = getScenario();

  mixedScenario.weather.source = "supabase";

  const validatedScenario = getScenario();

  validatedScenario.referenceMode =
    "validated";

  for (const scenario of [
    realScenario,
    mixedScenario,
    validatedScenario
  ]) {
    const result = analyzeScenario(scenario);

    assertResult(result, [
      "insufficient_data",
      "complete",
      2,
      1
    ]);

    assert.equal(
      result.referenceMode,
      "unavailable"
    );

    assert.ok(
      result.assessments.every(
        (item) =>
          item.status === "no_reference" &&
          item.reference === null
      )
    );
  }
});

// ENGINE-TEST-20
test("Las recomendaciones se agrupan conservando la prioridad más alta y todas sus relaciones", () => {
  const evaluatedAt =
    getScenario().evaluatedAt;

  const base = {
    scopeId: "soil-01",
    category: "soil",
    title: "Alerta de prueba",

    recommendationIds: [
      "REC-WATERING-001"
    ],

    evaluatedAt
  };

  const warning = createAlert({
    ...base,
    ruleId: "TEST-RULE-001",
    severity: "warning",
    description: "Primera justificación."
  });

  const critical = createAlert({
    ...base,
    ruleId: "TEST-RULE-002",
    severity: "critical",
    description: "Segunda justificación."
  });

  const alerts = [
    warning,
    critical,
    warning
  ];

  const snapshot = structuredClone(alerts);

  const recommendations =
    buildRecommendations(alerts);

  assert.equal(
    recommendations.length,
    1
  );

  const result = recommendations[0];

  assert.equal(
    result.priority,
    "high"
  );

  assert.equal(
    result.reason,
    "Primera justificación. Segunda justificación."
  );

  assert.deepEqual(
    result.relatedAlertIds,
    [
      warning.id,
      critical.id
    ]
  );

  assert.deepEqual(alerts, snapshot);
});

// ENGINE-TEST-21
test("Las alertas se ordenan por severidad y el motor admite antigüedades independientes", () => {
  const scenario = getScenario("MOCK-05");

  scenario.soil.measurements.soilMoisture =
    90;

  const result = analyzeScenario(scenario);

  assertResult(result, [
    "critical",
    "complete",
    3,
    3
  ]);

  assert.deepEqual(
    result.alerts.map(
      (alert) => alert.severity
    ),
    [
      "critical",
      "warning",
      "info"
    ]
  );

  assert.deepEqual(
    result.recommendations.map(
      (item) => item.priority
    ),
    [
      "high",
      "medium",
      "low"
    ]
  );

  const reversed = [...result.alerts].reverse();

  const snapshot = structuredClone(reversed);

  assert.deepEqual(
    sortAlerts(reversed),
    result.alerts
  );

  assert.deepEqual(reversed, snapshot);

  // MOCK-11 contiene suelo de un minuto
  // y meteorología de nueve minutos.
  const independentAges = analyzeScenario(
    getScenario("MOCK-11"),
    {
      soilMaxAgeSeconds: 600,
      weatherMaxAgeSeconds: 300
    }
  );

  assertResult(independentAges, [
    "attention",
    "partial",
    2,
    2
  ]);

  assert.ok(
    independentAges.alerts.some(
      (alert) =>
        alert.id ===
          "RULE-STATION-002:weather-01"
    )
  );

  assert.ok(
    !independentAges.alerts.some(
      (alert) =>
        alert.ruleId === "RULE-WEATHER-001"
    )
  );
});

// ENGINE-TEST-22
test("El motor rechaza parámetros inválidos y conserva los resultados acumulados", () => {
  const scenario = getScenario();

  const invalidOptions = [
    { evaluatedAt: "fecha-invalida" },
    { evaluatedAt: null },
    { plantConfig: null },

    {
      plantConfig: {
        referenceMode: "unknown"
      }
    },

    { soilMaxAgeSeconds: -1 },
    { weatherMaxAgeSeconds: -1 },
    { soilMaxAgeSeconds: Infinity },
    { weatherMaxAgeSeconds: 2.5 }
  ];

  for (const options of invalidOptions) {
    assert.throws(() => {
      analyzeScenario(
        scenario,
        options
      );
    });
  }

  // Verificar todos los resultados acumulados.
  assert.equal(scenarios.length, 12);

  const analyses = scenarios.map(
    (item) => analyzeScenario(item)
  );

  const assessments = analyses.flatMap(
    (item) => item.assessments
  );

  const alerts = analyses.flatMap(
    (item) => item.alerts
  );

  const recommendations = analyses.flatMap(
    (item) => item.recommendations
  );

  assert.equal(assessments.length, 156);
  assert.equal(alerts.length, 17);
  assert.equal(recommendations.length, 14);

  const severityCounts = {
    critical: 0,
    warning: 0,
    info: 0
  };

  const categoryCounts = {
    soil: 0,
    weather: 0,
    station: 0,
    combined: 0
  };

  for (const alert of alerts) {
    severityCounts[alert.severity]++;
    categoryCounts[alert.category]++;
  }

  assert.deepEqual(severityCounts, {
    critical: 0,
    warning: 14,
    info: 3
  });

  assert.deepEqual(categoryCounts, {
    soil: 5,
    weather: 4,
    station: 8,
    combined: 0
  });
});