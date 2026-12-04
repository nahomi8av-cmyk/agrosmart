import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  classifyStation
} from "../../src/intelligence/classifier.js";

import {
  evaluateStationCompatibility
} from "../../src/intelligence/compatibility.js";

import {
  combinedRules,
  evaluateCombinedRules
} from "../../src/intelligence/rules/combined.rules.js";

import {
  getPlantConfig
} from "../../src/config/plant.config.js";

// =============================================
// FUNCIONES AUXILIARES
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

function createInput(id = "MOCK-01") {
  const scenario = structuredClone(
    scenarios.find((item) => item.id === id)
  );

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
    maxStationTimeSkewSeconds: 300
  };
}

function createContext(input) {
  return {
    assessments: [
      ...classifyStation({
        reading: input.soil,
        stationType: "soil",
        evaluatedAt: input.evaluatedAt,
        maxAgeSeconds: input.soilMaxAgeSeconds,
        plantConfig: input.plantConfig
      }),

      ...classifyStation({
        reading: input.weather,
        stationType: "weather",
        evaluatedAt: input.evaluatedAt,
        maxAgeSeconds: input.weatherMaxAgeSeconds,
        plantConfig: input.plantConfig
      })
    ],

    readings: {
      soil: input.soil,
      weather: input.weather
    },

    plantConfig: input.plantConfig,

    compatibility:
      evaluateStationCompatibility(input),

    evaluatedAt: input.evaluatedAt
  };
}

function evaluate(input) {
  return evaluateCombinedRules(
    createContext(input)
  );
}

function setAge(input, stationType, seconds) {
  const reading = input[stationType];

  reading.measuredAt = new Date(
    Date.parse(input.evaluatedAt) -
      seconds * 1000
  ).toISOString();

  reading.receivedAt = new Date(
    Date.parse(reading.measuredAt) + 3000
  ).toISOString();
}

// =============================================
// REGLAS INDIVIDUALES COMBINADAS
// 6 PRUEBAS PARAMETRIZADAS
// =============================================

const ruleCases = [
  {
    id: "RULE-COMBINED-001",
    soil: { soilMoisture: 24 },
    weather: { airTemperature: 32 },
    critical: { soilMoisture: 10 },
    evidence: ["soilMoisture", "airTemperature"],
    recommendations: [
      "REC-WATERING-001",
      "REC-WEATHER-001"
    ]
  },
  {
    id: "RULE-COMBINED-002",
    soil: { soilMoisture: 75 },
    weather: { rainfall: 2.5 },
    critical: { soilMoisture: 90 },
    evidence: ["soilMoisture", "rainfall"],
    recommendations: [
      "REC-WATERING-002",
      "REC-WEATHER-005"
    ]
  },
  {
    id: "RULE-COMBINED-003",
    soil: { soilMoisture: 24 },
    weather: { windSpeed: 35 },
    critical: { soilMoisture: 10 },
    evidence: ["soilMoisture", "windSpeed"],
    recommendations: [
      "REC-WATERING-001",
      "REC-WEATHER-004"
    ]
  },
  {
    id: "RULE-COMBINED-004",
    soil: { soilMoisture: 24 },
    weather: { airHumidity: 25 },
    critical: { soilMoisture: 10 },
    evidence: ["soilMoisture", "airHumidity"],
    recommendations: [
      "REC-WATERING-001",
      "REC-WEATHER-003"
    ]
  },
  {
    id: "RULE-COMBINED-005",
    soil: { ph: 8.5, nitrogen: 20 },
    weather: {},
    critical: { ph: 9.5 },
    evidence: ["ph", "nitrogen"],
    recommendations: [
      "REC-SOIL-002",
      "REC-NUTRIENTS-001"
    ]
  },
  {
    id: "RULE-COMBINED-006",
    soil: {
      soilMoisture: 24,
      electricalConductivity: 3
    },
    weather: {},
    critical: { electricalConductivity: 4.5 },
    evidence: [
      "electricalConductivity",
      "soilMoisture"
    ],
    recommendations: [
      "REC-SOIL-003",
      "REC-WATERING-001"
    ]
  }
];

for (const item of ruleCases) {
  test(`${item.id} genera inferencias con severidad y evidencias correctas`, () => {
    for (const severity of ["warning", "critical"]) {
      const input = createInput();

      Object.assign(
        input.soil.measurements,
        item.soil
      );

      Object.assign(
        input.weather.measurements,
        item.weather
      );

      if (severity === "critical") {
        Object.assign(
          input.soil.measurements,
          item.critical
        );
      }

      if (input.weather.measurements.rainfall > 0) {
        const rainfall =
          input.weather.measurements.rainfall;

        input.weather.metadata.rainfallLastHour =
          rainfall;

        input.weather.metadata.rainfallLastDay =
          rainfall;
      }

      const context = createContext(input);

      const snapshot = structuredClone(context);

      const alerts =
        evaluateCombinedRules(context);

      assert.equal(alerts.length, 1);

      const alert = alerts[0];

      const rule = combinedRules.find(
        (rule) => rule.id === item.id
      );

      const scopeId = rule.requiresStationCompatibility
        ? "soil-01:weather-01"
        : "soil-01";

      assert.equal(alert.id, `${item.id}:${scopeId}`);
      assert.equal(alert.ruleId, item.id);
      assert.equal(alert.category, "combined");
      assert.equal(alert.severity, severity);
      assert.equal(alert.evaluatedAt, input.evaluatedAt);

      assert.deepEqual(
        alert.evidence.map((entry) => entry.variable),
        item.evidence
      );

      assert.deepEqual(
        alert.recommendationIds,
        item.recommendations
      );

      assert.ok(
        alert.description.includes(
          "referencias sintéticas"
        )
      );

      for (const evidence of alert.evidence) {
        const assessment = context.assessments.find(
          (entry) =>
            entry.variable === evidence.variable &&
            entry.stationType === evidence.stationType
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

      assert.deepEqual(context, snapshot);

      assert.deepEqual(
        alerts,
        evaluateCombinedRules(context)
      );
    }
  });
}

// =============================================
// ESCENARIOS Y RESTRICCIONES
// =============================================

// COMBINED-TEST-07
test("Los doce escenarios originales generan únicamente las dos inferencias combinadas previstas", () => {
  let total = 0;

  const expected = {
    "MOCK-04": ["RULE-COMBINED-001"],
    "MOCK-05": ["RULE-COMBINED-002"]
  };

  for (const scenario of scenarios) {
    const alerts = evaluate(
      createInput(scenario.id)
    );

    assert.deepEqual(
      alerts.map((alert) => alert.ruleId),
      expected[scenario.id] ?? [],
      scenario.id
    );

    total += alerts.length;
  }

  assert.equal(total, 2);
});

// COMBINED-TEST-08
test("Las reglas entre estaciones requieren compatibilidad espacial, temporal y de fuente", () => {
  const modifications = [
    (input) => {
      input.plantConfig.stationCompatibility = {
        spatiallyCompatible: false
      };
    },

    (input) => {
      setAge(input, "weather", 540);
    },

    (input) => {
      input.weather.source = "supabase";
    },

    (input) => {
      input.weather = null;
    }
  ];

  // Comprobar las cuatro reglas entre estaciones.
  for (const item of ruleCases.slice(0, 4)) {
    for (const modify of modifications) {
      const input = createInput();

      Object.assign(
        input.soil.measurements,
        item.soil
      );

      Object.assign(
        input.weather.measurements,
        item.weather
      );

      modify(input);

      assert.deepEqual(
        evaluate(input),
        [],
        item.id
      );
    }
  }
});

// COMBINED-TEST-09
test("Las reglas combinadas respetan el límite temporal configurable", () => {
  const input = createInput("MOCK-11");

  assert.deepEqual(evaluate(input), []);

  input.maxStationTimeSkewSeconds = 480;

  const alerts = evaluate(input);

  assert.equal(alerts.length, 1);

  assert.equal(
    alerts[0].ruleId,
    "RULE-COMBINED-001"
  );
});

// COMBINED-TEST-10
test("Las mediciones inválidas, faltantes, antiguas o con unidades incompatibles bloquean inferencias", () => {
  const modifications = [
    (input) => {
      input.soil.measurements.soilMoisture = null;
      input.soil.quality.soilMoisture = "invalid";
    },

    (input) => {
      input.weather.measurements.airTemperature = null;
      input.weather.quality.airTemperature = "missing";
    },

    (input) => {
      setAge(input, "weather", 1800);
    },

    (input) => {
      input.weather.units.airTemperature = "F";
    },

    (input) => {
      input.plantConfig.referenceMode = "unavailable";
    }
  ];

  for (const modify of modifications) {
    const input = createInput("MOCK-04");

    modify(input);

    assert.deepEqual(evaluate(input), []);
  }
});

// COMBINED-TEST-11
test("La inferencia de precipitación requiere un evento válido y temporalmente conocido", () => {
  const modifications = [
    (input) => {
      input.weather.measurements.rainfall = 0;
    },

    (input) => {
      input.weather.measurements.rainfall = -1;
    },

    (input) => {
      input.weather.measurements.rainfall = null;
      input.weather.quality.rainfall = "invalid";
    },

    (input) => {
      input.weather.metadata.rainfallMode = "unknown";
    },

    (input) => {
      input.weather.metadata.rainfallMode = "cumulative";
    },

    (input) => {
      input.weather.metadata.rainfallPeriodSeconds = 0;
    },

    (input) => {
      input.weather.units.rainfall = "cm";
    },

    (input) => {
      delete input.weather.metadata;
    }
  ];

  for (const modify of modifications) {
    const input = createInput("MOCK-05");

    modify(input);

    assert.deepEqual(evaluate(input), []);
  }
});

// COMBINED-TEST-12
test("Las condiciones aisladas no generan inferencias combinadas", () => {
  for (const item of ruleCases) {
    const input = createInput();

    // Solamente aplicar el primer antecedente.
    const [variable, value] =
      Object.entries(item.soil)[0];

    input.soil.measurements[variable] = value;

    assert.deepEqual(evaluate(input), [], item.id);
  }
});

// =============================================
// REGLAS DE UNA MISMA ESTACIÓN
// =============================================

// COMBINED-TEST-13
test("Las inferencias de suelo no dependen de la disponibilidad meteorológica", () => {
  for (const item of ruleCases.slice(4)) {
    const input = createInput();

    Object.assign(
      input.soil.measurements,
      item.soil
    );

    input.weather = null;

    const alerts = evaluate(input);

    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].ruleId, item.id);
    assert.equal(alerts[0].id, `${item.id}:soil-01`);
  }
});

// COMBINED-TEST-14
test("La inferencia nutricional selecciona únicamente nutrientes bajos", () => {
  const input = createInput();

  input.soil.measurements.ph = 8.5;
  input.soil.measurements.nitrogen = 20;
  input.soil.measurements.phosphorus = 10;
  input.soil.measurements.potassium = 60;

  const alerts = evaluate(input);

  assert.equal(alerts.length, 1);

  assert.equal(
    alerts[0].ruleId,
    "RULE-COMBINED-005"
  );

  assert.deepEqual(
    alerts[0].evidence.map((entry) => entry.variable),
    ["ph", "nitrogen", "phosphorus", "potassium"]
  );

  assert.deepEqual(
    alerts[0].recommendationIds,
    [
      "REC-SOIL-002",
      "REC-NUTRIENTS-001",
      "REC-NUTRIENTS-002",
      "REC-NUTRIENTS-003"
    ]
  );

  // Excluir el nitrógeno elevado.
  input.soil.measurements.nitrogen = 100;

  // Excluir el fósforo faltante.
  input.soil.measurements.phosphorus = null;
  input.soil.quality.phosphorus = "missing";

  const reduced = evaluate(input);

  assert.equal(reduced.length, 1);

  assert.deepEqual(
    reduced[0].evidence.map((entry) => entry.variable),
    ["ph", "potassium"]
  );

  assert.deepEqual(
    reduced[0].recommendationIds,
    [
      "REC-SOIL-002",
      "REC-NUTRIENTS-003"
    ]
  );
});

// COMBINED-TEST-15
test("Las reglas de suelo necesitan mediciones vigentes y referencias aplicables", () => {
  for (const item of ruleCases.slice(4)) {
    const input = createInput();

    Object.assign(
      input.soil.measurements,
      item.soil
    );

    const stale = structuredClone(input);
    setAge(stale, "soil", 1800);

    assert.deepEqual(evaluate(stale), []);

    input.plantConfig.referenceMode = "unavailable";

    assert.deepEqual(evaluate(input), []);
  }
});

// COMBINED-TEST-16
test("Cinco reglas combinadas pueden activarse simultáneamente", () => {
  const input = createInput();

  Object.assign(input.soil.measurements, {
    soilMoisture: 10,
    ph: 8.5,
    electricalConductivity: 3,
    nitrogen: 20
  });

  Object.assign(input.weather.measurements, {
    airTemperature: 32,
    windSpeed: 35,
    airHumidity: 25
  });

  const alerts = evaluate(input);

  assert.deepEqual(
    alerts.map((alert) => alert.ruleId),
    [
      "RULE-COMBINED-001",
      "RULE-COMBINED-003",
      "RULE-COMBINED-004",
      "RULE-COMBINED-005",
      "RULE-COMBINED-006"
    ]
  );

  assert.equal(
    alerts.filter(
      (alert) => alert.severity === "critical"
    ).length,
    4
  );

  assert.equal(
    alerts.filter(
      (alert) => alert.severity === "warning"
    ).length,
    1
  );
});