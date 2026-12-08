import test from "node:test";
import assert from "node:assert/strict";

import {
  readFile
} from "node:fs/promises";

import {
  getPlantConfig
} from "../../src/config/plant.config.js";

import {
  getReference
} from "../../src/intelligence/knowledge/thresholds.js";

import {
  onionAgronomicKnowledge
} from "../../src/intelligence/knowledge/onion.references.js";

import {
  analyzeMeasurements
} from "../../src/intelligence/engine.js";

// ========================================
// DATOS DE PRUEBA
// ========================================

const scenarios = JSON.parse(
  await readFile(
    new URL(
      "../../../database/mock/scenarios.json",
      import.meta.url
    ),
    "utf8"
  )
);

const normalScenario = scenarios.find(
  (scenario) => scenario.id === "MOCK-01"
);

assert.ok(normalScenario);

const realConfig =
  getPlantConfig("supabase");

const referenceOptions = {
  stationType: "weather",
  variable: "airTemperature",
  unit: "°C",
  dataSource: "supabase",
  plantConfig: realConfig
};

function analyzeTemperature(
  temperature,
  {
    source = "supabase",
    stale = false,
    plantConfig = realConfig,
    invalid = false
  } = {}
) {
  const soil = structuredClone(
    normalScenario.soil
  );

  const weather = structuredClone(
    normalScenario.weather
  );

  soil.source = source;
  weather.source = source;

  weather.measurements.airTemperature =
    temperature;

  weather.quality.airTemperature =
    invalid ? "invalid" : "valid";

  if (stale) {
    weather.measuredAt = new Date(
      Date.parse(normalScenario.evaluatedAt) -
      3600000
    ).toISOString();

    weather.receivedAt =
      weather.measuredAt;
  }

  return analyzeMeasurements({
    soil,
    weather,
    evaluatedAt: normalScenario.evaluatedAt,
    plantConfig,
    soilMaxAgeSeconds: 600,
    weatherMaxAgeSeconds: 600,
    maxStationTimeSkewSeconds: 300
  });
}

function findTemperature(result) {
  return result.assessments.find(
    (item) =>
      item.variable === "airTemperature"
  );
}

// ========================================
// 1. CONFIGURACIÓN DE LA PLANTA
// ========================================

test("Identifica la cebolla y las condiciones reales de cultivo", () => {
  assert.equal(
    realConfig.scientificName,
    "Allium cepa"
  );

  assert.equal(
    realConfig.container.hasDrainage,
    false
  );

  assert.equal(
    realConfig.soilSensor.insertionDepthCm,
    5
  );

  assert.equal(
    realConfig.stationCompatibility.spatiallyCompatible,
    false
  );

  assert.equal(
    onionAgronomicKnowledge
      .cultivation.requiresGoodDrainage,

    true
  );
});

// ========================================
// 2. COMPATIBILIDAD DE REFERENCIAS
// ========================================

test("Proporciona una referencia real para la temperatura ambiental", () => {
  const reference =
    getReference(referenceOptions);

  assert.equal(reference.min, 13);
  assert.equal(reference.max, 25);
  assert.equal(reference.isDemo, false);
  assert.equal(reference.criticalMin, null);
  assert.equal(reference.criticalMax, null);

  assert.ok(reference.sourceUrl);
});

test("No aplica referencias reales a datos simulados", () => {
  assert.equal(
    getReference({
      ...referenceOptions,
      dataSource: "mock"
    }),

    null
  );
});

test("No aplica referencias de cebolla a especies diferentes", () => {
  assert.equal(
    getReference({
      ...referenceOptions,

      plantConfig: {
        ...realConfig,
        scientificName: "Solanum lycopersicum"
      }
    }),

    null
  );
});

test("Rechaza unidades incompatibles", () => {
  assert.equal(
    getReference({
      ...referenceOptions,
      unit: "°F"
    }),

    null
  );
});

test("Requiere compatibilidad explícita de la medición", () => {
  assert.equal(
    getReference({
      ...referenceOptions,

      plantConfig: {
        ...realConfig,
        measurementCompatibility: {}
      }
    }),

    null
  );
});

test("No convierte la humedad ambiental orientativa en un umbral", () => {
  assert.equal(
    getReference({
      ...referenceOptions,
      variable: "airHumidity",
      unit: "%"
    }),

    null
  );
});

test("No aplica referencias de pH sin validar el método de medición", () => {
  assert.equal(
    getReference({
      ...referenceOptions,
      stationType: "soil",
      variable: "ph",
      unit: null
    }),

    null
  );
});

// ========================================
// 3. CLASIFICACIÓN DE TEMPERATURA
// ========================================

for (const temperature of [
  13,
  20,
  24.68,
  25
]) {
  test(`Clasifica ${temperature} °C dentro del intervalo orientativo`, () => {
    const result =
      analyzeTemperature(temperature);

    const assessment =
      findTemperature(result);

    assert.equal(
      result.referenceMode,
      "validated"
    );

    assert.equal(
      assessment.status,
      "normal"
    );

    assert.equal(
      assessment.reference.isDemo,
      false
    );

    assert.match(
      assessment.message,
      /cebolla/
    );
  });
}

for (const temperature of [
  12,
  26,
  35
]) {
  test(`Genera advertencia sin inventar límites críticos para ${temperature} °C`, () => {
    const result =
      analyzeTemperature(temperature);

    const assessment =
      findTemperature(result);

    assert.equal(
      assessment.status,
      "warning"
    );

    assert.equal(
      result.overallStatus,
      "attention"
    );
  });
}

// ========================================
// 4. CALIDAD Y ANTIGÜEDAD
// ========================================

test("No clasifica como normal una temperatura desactualizada", () => {
  const result = analyzeTemperature(
    20,
    { stale: true }
  );

  assert.equal(
    findTemperature(result).status,
    "stale"
  );
});

test("No clasifica como normal una temperatura inválida", () => {
  const result = analyzeTemperature(
    20,
    { invalid: true }
  );

  assert.equal(
    findTemperature(result).status,
    "invalid"
  );
});

// ========================================
// 5. REFERENCIAS PARCIALES
// ========================================

test("Una temperatura normal no garantiza el estado general de la cebolla", () => {
  const result =
    analyzeTemperature(20);

  assert.equal(
    findTemperature(result).status,
    "normal"
  );

  assert.equal(
    result.overallStatus,
    "insufficient_data"
  );

  assert.ok(
    result.assessments.some(
      (item) =>
        item.status === "no_reference"
    )
  );
});

test("Conserva las trece evaluaciones del motor inteligente", () => {
  const result =
    analyzeTemperature(20);

  assert.equal(
    result.assessments.length,
    13
  );
});

test("No habilita referencias reales para una consulta sin mediciones", () => {
  const result = analyzeMeasurements({
    soil: null,
    weather: null,

    evaluatedAt:
      normalScenario.evaluatedAt,

    plantConfig: realConfig,

    soilMaxAgeSeconds: 600,
    weatherMaxAgeSeconds: 600,
    maxStationTimeSkewSeconds: 300
  });

  assert.equal(
    result.referenceMode,
    "unavailable"
  );

  assert.equal(
    result.overallStatus,
    "insufficient_data"
  );
});

// ========================================
// 6. MODO SIMULADO
// ========================================

test("Conserva las referencias de demostración en modo mock", () => {
  const result = analyzeTemperature(
    22,

    {
      source: "mock",
      plantConfig: getPlantConfig("mock")
    }
  );

  assert.equal(
    result.referenceMode,
    "demo"
  );

  assert.equal(
    findTemperature(result)
      .reference.isDemo,

    true
  );
});