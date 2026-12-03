import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  AssessmentStatus,
  stationVariables,
  classifyValue,
  classifyMeasurement,
  classifyStation
} from "../../src/intelligence/classifier.js";

import {
  demoThresholds
} from "../../src/intelligence/knowledge/thresholds.js";

import {
  getPlantConfig
} from "../../src/config/plant.config.js";

const SCENARIOS_FILE = new URL(
  "../../../database/mock/scenarios.json",
  import.meta.url
);

const scenarios = JSON.parse(
  await readFile(SCENARIOS_FILE, "utf8")
);

const MAX_AGE_SECONDS = 600;

const moistureReference =
  demoThresholds.soil.soilMoisture;

// =============================================
// FUNCIONES AUXILIARES
// =============================================

function getScenario(id) {
  const scenario = scenarios.find(
    (item) => item.id === id
  );

  assert.ok(
    scenario,
    `No existe el escenario ${id}`
  );

  return structuredClone(scenario);
}

function getScenarioPlantConfig(scenario) {
  return {
    ...getPlantConfig("mock"),
    referenceMode: scenario.referenceMode
  };
}

function evaluateVariable(
  scenario,
  stationType,
  variable,
  options = {}
) {
  return classifyMeasurement({
    reading: scenario[stationType],
    stationType,
    variable,
    evaluatedAt: scenario.evaluatedAt,
    maxAgeSeconds: MAX_AGE_SECONDS,
    plantConfig: getScenarioPlantConfig(scenario),
    ...options
  });
}

function evaluateStation(
  scenario,
  stationType,
  options = {}
) {
  return classifyStation({
    reading: scenario[stationType],
    stationType,
    evaluatedAt: scenario.evaluatedAt,
    maxAgeSeconds: MAX_AGE_SECONDS,
    plantConfig: getScenarioPlantConfig(scenario),
    ...options
  });
}

function countStatuses(assessments) {
  const counts = Object.fromEntries(
    Object.values(AssessmentStatus).map(
      (status) => [status, 0]
    )
  );

  for (const assessment of assessments) {
    counts[assessment.status]++;
  }

  return counts;
}

// =============================================
// CLASIFICACIÓN NUMÉRICA
// =============================================

// CLASSIFIER-TEST-01
test("Los valores dentro del rango normal se clasifican correctamente", () => {
  for (const value of [31, 35, 42, 50, 59]) {
    assert.equal(
      classifyValue(value, moistureReference),
      AssessmentStatus.NORMAL
    );
  }
});

// CLASSIFIER-TEST-02
test("Los límites normales son inclusivos", () => {
  assert.equal(
    classifyValue(30, moistureReference),
    AssessmentStatus.NORMAL
  );

  assert.equal(
    classifyValue(60, moistureReference),
    AssessmentStatus.NORMAL
  );
});

// CLASSIFIER-TEST-03
test("Los valores fuera del rango normal generan advertencias", () => {
  for (const value of [16, 24, 29, 61, 75, 84]) {
    assert.equal(
      classifyValue(value, moistureReference),
      AssessmentStatus.WARNING
    );
  }
});

// CLASSIFIER-TEST-04
test("Los límites críticos son inclusivos y tienen prioridad", () => {
  for (const value of [10, 15, 85, 90]) {
    assert.equal(
      classifyValue(value, moistureReference),
      AssessmentStatus.CRITICAL
    );
  }
});

// CLASSIFIER-TEST-05
test("Los límites críticos no definidos no se interpretan como cero", () => {
  const nitrogen =
    demoThresholds.soil.nitrogen;

  const conductivity =
    demoThresholds.soil.electricalConductivity;

  assert.equal(nitrogen.criticalMax, null);
  assert.equal(conductivity.criticalMin, null);

  assert.equal(
    classifyValue(100, nitrogen),
    AssessmentStatus.WARNING
  );

  assert.equal(
    classifyValue(0, conductivity),
    AssessmentStatus.NORMAL
  );

  assert.equal(
    classifyValue(10, nitrogen),
    AssessmentStatus.CRITICAL
  );

  assert.equal(
    classifyValue(4, conductivity),
    AssessmentStatus.CRITICAL
  );
});

// =============================================
// CONTRATO DE SALIDA Y CALIDAD
// =============================================

// CLASSIFIER-TEST-06
test("El resultado de clasificación respeta el contrato VariableAssessment", () => {
  const scenario = getScenario("MOCK-02");

  const result = evaluateVariable(
    scenario,
    "soil",
    "soilMoisture"
  );

  assert.deepEqual(result, {
    variable: "soilMoisture",
    stationType: "soil",
    value: 24,
    unit: "%",
    status: "warning",
    measuredAt: scenario.soil.measuredAt,
    reference: {
      min: 30,
      max: 60,
      unit: "%",
      isDemo: true
    },
    message:
      "La humedad del suelo está por debajo del rango de referencia de demostración."
  });
});

// CLASSIFIER-TEST-07
test("Las mediciones faltantes se clasifican como no_data", () => {
  const scenario = getScenario("MOCK-06");

  for (const variable of [
    "nitrogen",
    "phosphorus",
    "potassium"
  ]) {
    const result = evaluateVariable(
      scenario,
      "soil",
      variable
    );

    assert.equal(
      result.status,
      AssessmentStatus.NO_DATA
    );

    assert.equal(result.value, null);
    assert.equal(result.reference, null);
  }
});

// CLASSIFIER-TEST-08
test("La calidad inválida tiene prioridad sobre un valor nulo", () => {
  const scenario = getScenario("MOCK-07");

  const variables = [
    ["soil", "soilMoisture"],
    ["soil", "ph"],
    ["weather", "windDirection"]
  ];

  for (const [stationType, variable] of variables) {
    const result = evaluateVariable(
      scenario,
      stationType,
      variable
    );

    assert.equal(
      result.status,
      AssessmentStatus.INVALID
    );

    assert.equal(result.value, null);
    assert.equal(result.reference, null);
  }
});

// CLASSIFIER-TEST-09
test("El clasificador rechaza valores físicamente inconsistentes", () => {
  const invalidValues = [
    ["soil", "soilMoisture", -1],
    ["soil", "soilMoisture", 101],
    ["soil", "ph", 15],
    ["soil", "electricalConductivity", -1],
    ["soil", "nitrogen", -5],
    ["soil", "phosphorus", -5],
    ["soil", "potassium", -5],
    ["soil", "soilTemperature", -300],
    ["weather", "airTemperature", -300],
    ["weather", "airHumidity", 110],
    ["weather", "windSpeed", -1],
    ["weather", "windDirection", 360],
    ["weather", "rainfall", -1],
    ["weather", "luminosity", -100]
  ];

  for (const [
    stationType,
    variable,
    value
  ] of invalidValues) {
    const scenario = getScenario("MOCK-01");

    scenario[stationType].measurements[variable] =
      value;

    const result = evaluateVariable(
      scenario,
      stationType,
      variable
    );

    assert.equal(
      result.status,
      AssessmentStatus.INVALID,
      `${variable}: ${value}`
    );

    assert.equal(result.value, null);
  }
});

// CLASSIFIER-TEST-10
test("El clasificador rechaza valores no numéricos y calidades desconocidas", () => {
  for (const value of [
    NaN,
    Infinity,
    -Infinity,
    "42",
    true
  ]) {
    const scenario = getScenario("MOCK-01");

    scenario.soil.measurements.soilMoisture =
      value;

    const result = evaluateVariable(
      scenario,
      "soil",
      "soilMoisture"
    );

    assert.equal(
      result.status,
      AssessmentStatus.INVALID
    );

    assert.equal(
      classifyValue(value, moistureReference),
      AssessmentStatus.INVALID
    );
  }

  const scenario = getScenario("MOCK-01");

  scenario.soil.quality.soilMoisture =
    "unknown";

  const result = evaluateVariable(
    scenario,
    "soil",
    "soilMoisture"
  );

  assert.equal(
    result.status,
    AssessmentStatus.INVALID
  );
});

// =============================================
// VALIDACIONES TEMPORALES
// =============================================

// CLASSIFIER-TEST-11
test("Las mediciones desactualizadas conservan su valor sin interpretación agronómica", () => {
  const scenario = getScenario("MOCK-08");

  for (const stationType of ["soil", "weather"]) {
    const results = evaluateStation(
      scenario,
      stationType
    );

    for (const result of results) {
      assert.equal(
        result.status,
        AssessmentStatus.STALE
      );

      assert.equal(
        result.value,
        scenario[stationType].measurements[
          result.variable
        ]
      );

      assert.equal(result.reference, null);
    }
  }
});

// CLASSIFIER-TEST-12
test("Una medición con exactamente 600 segundos de antigüedad permanece vigente", () => {
  const scenario = getScenario("MOCK-01");

  scenario.soil.measuredAt = new Date(
    Date.parse(scenario.evaluatedAt) - 600000
  ).toISOString();

  const recent = evaluateVariable(
    scenario,
    "soil",
    "soilMoisture"
  );

  assert.equal(
    recent.status,
    AssessmentStatus.NORMAL
  );

  scenario.soil.measuredAt = new Date(
    Date.parse(scenario.evaluatedAt) - 601000
  ).toISOString();

  const stale = evaluateVariable(
    scenario,
    "soil",
    "soilMoisture"
  );

  assert.equal(
    stale.status,
    AssessmentStatus.STALE
  );
});

// CLASSIFIER-TEST-13
test("Las fechas de medición inválidas o futuras se rechazan", () => {
  const scenario = getScenario("MOCK-01");

  const future = new Date(
    Date.parse(scenario.evaluatedAt) + 60000
  ).toISOString();

  for (const measuredAt of [
    "fecha-invalida",
    null,
    future
  ]) {
    scenario.soil.measuredAt = measuredAt;

    const result = evaluateVariable(
      scenario,
      "soil",
      "soilMoisture"
    );

    assert.equal(
      result.status,
      AssessmentStatus.INVALID
    );
  }

  assert.throws(() => {
    evaluateVariable(
      scenario,
      "soil",
      "soilMoisture",
      {
        evaluatedAt: "fecha-invalida"
      }
    );
  });

  assert.throws(() => {
    evaluateVariable(
      scenario,
      "soil",
      "soilMoisture",
      {
        maxAgeSeconds: -1
      }
    );
  });
});

// =============================================
// COMPATIBILIDAD DE REFERENCIAS
// =============================================

// CLASSIFIER-TEST-14
test("Las variables sin referencias conservan sus valores originales", () => {
  const scenario = getScenario("MOCK-01");

  for (const variable of [
    "windDirection",
    "rainfall",
    "luminosity"
  ]) {
    const result = evaluateVariable(
      scenario,
      "weather",
      variable
    );

    assert.equal(
      result.status,
      AssessmentStatus.NO_REFERENCE
    );

    assert.equal(
      result.value,
      scenario.weather.measurements[variable]
    );

    assert.equal(result.reference, null);
  }

  assert.equal(
    classifyValue(42, null),
    AssessmentStatus.NO_REFERENCE
  );

  const rainfall = evaluateVariable(
    scenario,
    "weather",
    "rainfall"
  );

  assert.equal(rainfall.value, 0);
});

// CLASSIFIER-TEST-15
test("Las unidades incompatibles impiden aplicar referencias", () => {
  const scenario = getScenario("MOCK-01");

  scenario.soil.units.soilMoisture = "mg/kg";

  const result = evaluateVariable(
    scenario,
    "soil",
    "soilMoisture"
  );

  assert.equal(
    result.status,
    AssessmentStatus.NO_REFERENCE
  );

  assert.equal(result.reference, null);

  // No confundir una unidad ausente con
  // la unidad nula intencional del pH.
  delete scenario.soil.units.ph;

  const ph = evaluateVariable(
    scenario,
    "soil",
    "ph"
  );

  assert.equal(
    ph.status,
    AssessmentStatus.NO_REFERENCE
  );
});

// CLASSIFIER-TEST-16
test("Las mediciones reales no pueden clasificarse mediante referencias ficticias", () => {
  const scenario = getScenario("MOCK-01");

  scenario.soil.source = "supabase";

  const result = evaluateVariable(
    scenario,
    "soil",
    "soilMoisture",
    {
      plantConfig: getPlantConfig("mock")
    }
  );

  assert.equal(
    result.status,
    AssessmentStatus.NO_REFERENCE
  );

  assert.equal(result.reference, null);

  const realResult = evaluateVariable(
    scenario,
    "soil",
    "soilMoisture",
    {
      plantConfig: getPlantConfig("supabase")
    }
  );

  assert.equal(
    realResult.status,
    AssessmentStatus.NO_REFERENCE
  );
});

// CLASSIFIER-TEST-17
test("El clasificador rechaza estaciones, fuentes y variables inconsistentes", () => {
  const scenario = getScenario("MOCK-01");

  scenario.soil.stationType = "weather";

  assert.equal(
    evaluateVariable(
      scenario,
      "soil",
      "soilMoisture"
    ).status,
    AssessmentStatus.INVALID
  );

  scenario.soil.stationType = "soil";
  scenario.soil.source = "unknown";

  assert.equal(
    evaluateVariable(
      scenario,
      "soil",
      "soilMoisture"
    ).status,
    AssessmentStatus.INVALID
  );

  assert.throws(() => {
    evaluateVariable(
      scenario,
      "soil",
      "airTemperature"
    );
  });

  assert.throws(() => {
    evaluateStation(
      scenario,
      "unknown"
    );
  });
});

// =============================================
// CLASIFICACIÓN DE ESTACIONES
// =============================================

// CLASSIFIER-TEST-18
test("Una estación sin registros devuelve todas sus variables como no_data", () => {
  const scenario = getScenario("MOCK-09");

  for (const stationType of ["soil", "weather"]) {
    const results = evaluateStation(
      scenario,
      stationType,
      {
        reading: null
      }
    );

    assert.deepEqual(
      results.map((item) => item.variable),
      stationVariables[stationType]
    );

    for (const result of results) {
      assert.equal(
        result.status,
        AssessmentStatus.NO_DATA
      );

      assert.equal(result.value, null);
      assert.equal(result.measuredAt, null);
      assert.equal(result.reference, null);
    }
  }
});

// CLASSIFIER-TEST-19
test("La clasificación es reproducible y no modifica las mediciones originales", () => {
  const scenario = getScenario("MOCK-04");

  const snapshot = structuredClone(scenario);

  const first = evaluateStation(
    scenario,
    "soil"
  );

  const second = evaluateStation(
    scenario,
    "soil"
  );

  assert.deepEqual(first, second);
  assert.deepEqual(scenario, snapshot);

  assert.equal(first.length, 7);

  assert.equal(
    evaluateStation(scenario, "weather").length,
    6
  );

  const moisture = first.find(
    (item) => item.variable === "soilMoisture"
  );

  moisture.reference.min = 99;

  assert.equal(
    demoThresholds.soil.soilMoisture.min,
    30
  );
});

// =============================================
// ESCENARIOS COMPLETOS
// =============================================

// CLASSIFIER-TEST-20
test("Los doce escenarios producen las 156 clasificaciones esperadas", () => {
  // Orden de las columnas:
  // normal, warning, critical, no_data,
  // stale, invalid, no_reference.
  const expected = {
    "MOCK-01": [10, 0, 0, 0, 0, 0, 3],
    "MOCK-02": [9, 1, 0, 0, 0, 0, 3],
    "MOCK-03": [9, 1, 0, 0, 0, 0, 3],
    "MOCK-04": [8, 2, 0, 0, 0, 0, 3],
    "MOCK-05": [8, 2, 0, 0, 0, 0, 3],
    "MOCK-06": [7, 0, 0, 3, 0, 0, 3],
    "MOCK-07": [8, 0, 0, 0, 0, 3, 2],
    "MOCK-08": [0, 0, 0, 0, 13, 0, 0],
    "MOCK-09": [3, 0, 0, 7, 0, 0, 3],
    "MOCK-10": [10, 0, 0, 0, 0, 0, 3],
    "MOCK-11": [8, 2, 0, 0, 0, 0, 3],
    "MOCK-12": [0, 0, 0, 0, 0, 0, 13]
  };

  const statuses = [
    "normal",
    "warning",
    "critical",
    "no_data",
    "stale",
    "invalid",
    "no_reference"
  ];

  const allAssessments = [];

  assert.equal(scenarios.length, 12);

  for (const scenario of scenarios) {
    const soil = evaluateStation(
      scenario,
      "soil"
    );

    const weather = evaluateStation(
      scenario,
      "weather"
    );

    const results = [...soil, ...weather];

    assert.equal(soil.length, 7);
    assert.equal(weather.length, 6);
    assert.equal(results.length, 13);

    const counts = countStatuses(results);

    const actual = statuses.map(
      (status) => counts[status]
    );

    assert.deepEqual(
      actual,
      expected[scenario.id],
      `Clasificación incorrecta en ${scenario.id}`
    );

    allAssessments.push(...results);
  }

  assert.equal(allAssessments.length, 156);

  assert.deepEqual(
    countStatuses(allAssessments),
    {
      normal: 80,
      warning: 8,
      critical: 0,
      no_data: 10,
      stale: 13,
      invalid: 3,
      no_reference: 42
    }
  );
});