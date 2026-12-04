import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  classifyStation
} from "../../src/intelligence/classifier.js";

import {
  getPlantConfig
} from "../../src/config/plant.config.js";

import {
  soilRules,
  evaluateSoilRules
} from "../../src/intelligence/rules/soil.rules.js";

import {
  weatherRules,
  evaluateWeatherRules
} from "../../src/intelligence/rules/weather.rules.js";

import {
  stationRules,
  evaluateStationRules
} from "../../src/intelligence/rules/station.rules.js";

import {
  getRecommendationTemplate
} from "../../src/intelligence/recommendations.js";

import {
  evaluateStationCompatibility
} from "../../src/intelligence/compatibility.js";

import {
  combinedRules,
  evaluateCombinedRules
} from "../../src/intelligence/rules/combined.rules.js";

import {
  recommendationCatalog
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

function createContext(scenario) {
  const plantConfig = {
    ...getPlantConfig("mock"),
    referenceMode: scenario.referenceMode
  };

  const assessments = [
    ...classifyStation({
      reading: scenario.soil,
      stationType: "soil",
      evaluatedAt: scenario.evaluatedAt,
      maxAgeSeconds: 600,
      plantConfig
    }),

    ...classifyStation({
      reading: scenario.weather,
      stationType: "weather",
      evaluatedAt: scenario.evaluatedAt,
      maxAgeSeconds: 600,
      plantConfig
    })
  ];

  const compatibility = evaluateStationCompatibility({
  soil: scenario.soil,
  weather: scenario.weather,
  evaluatedAt: scenario.evaluatedAt,
  plantConfig,
  soilMaxAgeSeconds: 600,
  weatherMaxAgeSeconds: 600,
  maxStationTimeSkewSeconds: 300
});

  return {
    assessments,

    readings: {
      soil: scenario.soil,
      weather: scenario.weather
    },

    plantConfig,
    compatibility,
    evaluatedAt: scenario.evaluatedAt
  };
}

// Verificar la estructura de una alerta.
function assertAlert(alert, context) {
  assert.deepEqual(
    Object.keys(alert).sort(),
    [
      "id",
      "ruleId",
      "severity",
      "category",
      "title",
      "description",
      "evidence",
      "recommendationIds",
      "evaluatedAt"
    ].sort()
  );

  assert.ok(
    ["info", "warning", "critical"]
      .includes(alert.severity)
  );

  assert.ok(
    ["soil", "weather", "station", "combined"]
      .includes(alert.category)
  );

  assert.ok(alert.title.trim().length > 0);

  assert.ok(
    alert.description.trim().length > 0
  );

  assert.equal(
    alert.evaluatedAt,
    context.evaluatedAt
  );

  assert.ok(Array.isArray(alert.evidence));

  assert.ok(
    alert.recommendationIds.length > 0
  );

  for (const id of alert.recommendationIds) {
    assert.ok(getRecommendationTemplate(id));
  }

  // Verificar que cada evidencia procede
  // de una evaluación existente.
  for (const evidence of alert.evidence) {
    const assessment = context.assessments.find(
      (item) =>
        item.variable === evidence.variable &&
        item.stationType === evidence.stationType
    );

    assert.ok(assessment);

    assert.deepEqual(evidence, {
      variable: assessment.variable,
      stationType: assessment.stationType,
      value: assessment.value,
      unit: assessment.unit,
      measuredAt: assessment.measuredAt,
      reference: assessment.reference
    });
  }
}

// =============================================
// REGLAS INDIVIDUALES DEL SUELO
// 10 PRUEBAS
// =============================================

const soilCases = [
  [
    "RULE-SOIL-001",
    "soilMoisture",
    24,
    15,
    "REC-WATERING-001"
  ],
  [
    "RULE-SOIL-002",
    "soilMoisture",
    75,
    85,
    "REC-WATERING-002"
  ],
  [
    "RULE-SOIL-003",
    "soilTemperature",
    15,
    10,
    "REC-SOIL-001"
  ],
  [
    "RULE-SOIL-004",
    "soilTemperature",
    32,
    38,
    "REC-SOIL-001"
  ],
  [
    "RULE-SOIL-005",
    "ph",
    5,
    4.5,
    "REC-SOIL-002"
  ],
  [
    "RULE-SOIL-006",
    "ph",
    8.5,
    9,
    "REC-SOIL-002"
  ],
  [
    "RULE-SOIL-007",
    "electricalConductivity",
    3,
    4,
    "REC-SOIL-003"
  ],
  [
    "RULE-SOIL-008",
    "nitrogen",
    20,
    10,
    "REC-NUTRIENTS-001"
  ],
  [
    "RULE-SOIL-009",
    "phosphorus",
    10,
    5,
    "REC-NUTRIENTS-002"
  ],
  [
    "RULE-SOIL-010",
    "potassium",
    60,
    40,
    "REC-NUTRIENTS-003"
  ]
];

for (const [
  ruleId,
  variable,
  warningValue,
  criticalValue,
  recommendationId
] of soilCases) {
  test(`${ruleId} genera advertencias y condiciones críticas correctamente`, () => {
    for (const [value, severity] of [
      [warningValue, "warning"],
      [criticalValue, "critical"]
    ]) {
      const scenario = getScenario();

      scenario.soil.measurements[variable] =
        value;

      const context = createContext(scenario);

      const alerts = evaluateSoilRules(context);

      assert.equal(alerts.length, 1);

      const alert = alerts[0];

      assertAlert(alert, context);

      assert.equal(alert.ruleId, ruleId);

      assert.equal(
        alert.id,
        `${ruleId}:soil-01`
      );

      assert.equal(alert.category, "soil");
      assert.equal(alert.severity, severity);

      assert.deepEqual(
        alert.recommendationIds,
        [recommendationId]
      );

      assert.equal(alert.evidence.length, 1);

      assert.equal(
        alert.evidence[0].variable,
        variable
      );

      assert.equal(
        alert.evidence[0].value,
        value
      );

      assert.equal(
        alert.evidence[0].reference.isDemo,
        true
      );
    }
  });
}

// =============================================
// REGLAS METEOROLÓGICAS POR REFERENCIA
// 5 PRUEBAS
// =============================================

const weatherCases = [
  [
    "RULE-WEATHER-001",
    "airTemperature",
    32,
    40,
    "REC-WEATHER-001"
  ],
  [
    "RULE-WEATHER-002",
    "airTemperature",
    12,
    5,
    "REC-WEATHER-002"
  ],
  [
    "RULE-WEATHER-003",
    "airHumidity",
    25,
    15,
    "REC-WEATHER-003"
  ],
  [
    "RULE-WEATHER-004",
    "airHumidity",
    90,
    95,
    "REC-WEATHER-003"
  ],
  [
    "RULE-WEATHER-005",
    "windSpeed",
    35,
    50,
    "REC-WEATHER-004"
  ]
];

for (const [
  ruleId,
  variable,
  warningValue,
  criticalValue,
  recommendationId
] of weatherCases) {
  test(`${ruleId} interpreta correctamente las condiciones meteorológicas`, () => {
    for (const [value, severity] of [
      [warningValue, "warning"],
      [criticalValue, "critical"]
    ]) {
      const scenario = getScenario();

      scenario.weather.measurements[variable] =
        value;

      const context = createContext(scenario);

      const alerts = evaluateWeatherRules(
        context
      );

      assert.equal(alerts.length, 1);

      const alert = alerts[0];

      assertAlert(alert, context);

      assert.equal(alert.ruleId, ruleId);

      assert.equal(
        alert.id,
        `${ruleId}:weather-01`
      );

      assert.equal(alert.category, "weather");
      assert.equal(alert.severity, severity);

      assert.deepEqual(
        alert.recommendationIds,
        [recommendationId]
      );

      assert.equal(alert.evidence.length, 1);

      assert.equal(
        alert.evidence[0].variable,
        variable
      );

      assert.equal(
        alert.evidence[0].value,
        value
      );
    }
  });
}

// =============================================
// REGLA DE PRECIPITACIÓN
// 2 PRUEBAS
// =============================================

test("RULE-WEATHER-006 detecta precipitación válida sin referencia agronómica", () => {
  const scenario = getScenario("MOCK-05");

  const context = createContext(scenario);

  const alerts = evaluateWeatherRules(context);

  const alert = alerts.find(
    (item) =>
      item.ruleId === "RULE-WEATHER-006"
  );

  assert.ok(alert);

  assertAlert(alert, context);

  assert.equal(alert.severity, "info");

  assert.equal(alert.category, "weather");

  assert.equal(alert.evidence.length, 1);

  assert.equal(
    alert.evidence[0].value,
    2.5
  );

  assert.equal(
    alert.evidence[0].reference,
    null
  );

  assert.equal(
    alert.evidence[0].unit,
    "mm"
  );

  assert.deepEqual(
    alert.recommendationIds,
    ["REC-WEATHER-005"]
  );
});

test("RULE-WEATHER-006 rechaza precipitaciones no utilizables o ambiguas", () => {
  const modifications = [
    (scenario) => {
      scenario.weather.measurements.rainfall = 0;
    },

    (scenario) => {
      scenario.weather.measurements.rainfall = -1;
    },

    (scenario) => {
      scenario.weather.measurements.rainfall = null;
      scenario.weather.quality.rainfall = "invalid";
    },

    (scenario) => {
      scenario.weather.measurements.rainfall = null;
      scenario.weather.quality.rainfall = "missing";
    },

    (scenario) => {
      scenario.weather.measuredAt = new Date(
        Date.parse(scenario.evaluatedAt) -
          1800000
      ).toISOString();
    },

    (scenario) => {
      scenario.weather.metadata.rainfallMode =
        "unknown";
    },

    (scenario) => {
      scenario.weather.metadata.rainfallMode =
        "cumulative";
    },

    (scenario) => {
      scenario.weather.units.rainfall = "cm";
    },

    (scenario) => {
      scenario.weather.metadata.rainfallPeriodSeconds = 0;
    },

    (scenario) => {
      delete scenario.weather.metadata;
    }
  ];

  for (const modify of modifications) {
    const scenario = getScenario("MOCK-05");

    modify(scenario);

    const alerts = evaluateWeatherRules(
      createContext(scenario)
    );

    assert.ok(
      !alerts.some(
        (alert) =>
          alert.ruleId === "RULE-WEATHER-006"
      )
    );
  }
});

// =============================================
// REGLAS TÉCNICAS DE ESTACIONES
// 5 PRUEBAS
// =============================================

const stationCases = [
  {
    scenario: "MOCK-09",
    ruleId: "RULE-STATION-001",
    severity: "warning",
    evidenceCounts: [0],
    recommendationId: "REC-MONITORING-001"
  },
  {
    scenario: "MOCK-08",
    ruleId: "RULE-STATION-002",
    severity: "warning",
    evidenceCounts: [7, 6],
    recommendationId: "REC-MONITORING-002"
  },
  {
    scenario: "MOCK-07",
    ruleId: "RULE-STATION-003",
    severity: "warning",
    evidenceCounts: [2, 1],
    recommendationId: "REC-MONITORING-003"
  },
  {
    scenario: "MOCK-06",
    ruleId: "RULE-STATION-004",
    severity: "warning",
    evidenceCounts: [3],
    recommendationId: "REC-MONITORING-004"
  },
  {
  scenario: "MOCK-11",
  ruleId: "RULE-STATION-005",
  severity: "warning",
  evidenceCounts: [2],
  recommendationId: "REC-MONITORING-006"
},
  {
    scenario: "MOCK-12",
    ruleId: "RULE-STATION-006",
    severity: "info",
    evidenceCounts: [7, 3],
    recommendationId: "REC-MONITORING-005"
  }
  
];

for (const item of stationCases) {
  test(`${item.ruleId} identifica y agrupa las condiciones técnicas`, () => {
    const scenario = getScenario(
      item.scenario
    );

    const context = createContext(scenario);

    const alerts = evaluateStationRules(
      context
    );

    assert.equal(
      alerts.length,
      item.evidenceCounts.length
    );

    assert.deepEqual(
      alerts.map(
        (alert) => alert.evidence.length
      ),
      item.evidenceCounts
    );

    for (const alert of alerts) {
      assertAlert(alert, context);

      assert.equal(
        alert.ruleId,
        item.ruleId
      );

      assert.equal(
        alert.severity,
        item.severity
      );

      assert.equal(
        alert.category,
        "station"
      );

      assert.deepEqual(
        alert.recommendationIds,
        [item.recommendationId]
      );
    }
  });
}

// =============================================
// VERIFICACIONES ADICIONALES
// 3 PRUEBAS
// =============================================

test("Las veintiocho reglas tienen identificadores únicos, recomendaciones registradas y no generan alertas en condiciones normales", () => {
  const rules = [
    ...soilRules,
    ...weatherRules,
    ...stationRules,
    ...combinedRules
  ];

  assert.equal(soilRules.length, 10);
  assert.equal(weatherRules.length, 6);
  assert.equal(stationRules.length, 6);
  assert.equal(combinedRules.length, 6);

  assert.equal(rules.length, 28);

  assert.equal(
    new Set(
      rules.map((rule) => rule.id)
    ).size,
    28
  );

  const usedRecommendationIds = new Set();

  for (const rule of rules) {
    assert.equal(typeof rule.when, "function");
    assert.equal(typeof rule.then, "function");

    for (const id of rule.recommendationIds) {
      assert.ok(
        getRecommendationTemplate(id),
        `${rule.id}: recomendación no registrada ${id}`
      );

      usedRecommendationIds.add(id);
    }
  }

  // Comprobar la cobertura completa del catálogo.
  const registeredIds = Object.keys(
    recommendationCatalog
  );

  assert.equal(registeredIds.length, 19);
  assert.equal(usedRecommendationIds.size, 19);

  assert.deepEqual(
    [...usedRecommendationIds].sort(),
    [...registeredIds].sort()
  );

  const context = createContext(
    getScenario()
  );

  assert.deepEqual(
    evaluateSoilRules(context),
    []
  );

  assert.deepEqual(
    evaluateWeatherRules(context),
    []
  );

  assert.deepEqual(
    evaluateStationRules(context),
    []
  );

  assert.deepEqual(
    evaluateCombinedRules(context),
    []
  );
});

test("Las reglas técnicas agrupan problemas repetidos y conservan problemas diferentes", () => {
  const scenario = getScenario();

  for (const variable of [
    "soilMoisture",
    "ph"
  ]) {
    scenario.soil.measurements[variable] =
      null;

    scenario.soil.quality[variable] =
      "invalid";
  }

  scenario.soil.measurements.nitrogen =
    null;

  scenario.soil.quality.nitrogen =
    "missing";

  const alerts = evaluateStationRules(
    createContext(scenario)
  );

  assert.deepEqual(
    alerts.map((alert) => alert.id),
    [
      "RULE-STATION-003:soil-01",
      "RULE-STATION-004:soil-01"
    ]
  );

  assert.equal(
    alerts[0].evidence.length,
    2
  );

  assert.equal(
    alerts[1].evidence.length,
    1
  );
});

test("Las reglas agronómicas no utilizan mediciones inválidas, faltantes, antiguas o sin referencias", () => {
  for (const id of [
    "MOCK-06",
    "MOCK-07",
    "MOCK-08",
    "MOCK-09",
    "MOCK-12"
  ]) {
    const context = createContext(
      getScenario(id)
    );

    assert.deepEqual(
      evaluateSoilRules(context),
      []
    );

    assert.deepEqual(
      evaluateWeatherRules(context),
      []
    );
  }

  // Un valor crítico desactualizado tampoco
  // debe activar una alerta agronómica.
  const scenario = getScenario("MOCK-08");

  scenario.soil.measurements.soilMoisture =
    10;

  scenario.weather.measurements.airTemperature =
    42;

  const context = createContext(scenario);

  assert.deepEqual(
    evaluateSoilRules(context),
    []
  );

  assert.deepEqual(
    evaluateWeatherRules(context),
    []
  );
});