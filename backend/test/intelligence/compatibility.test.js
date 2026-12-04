import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  evaluateStationCompatibility
} from "../../src/intelligence/compatibility.js";

import {
  getPlantConfig
} from "../../src/config/plant.config.js";

// =============================================
// CONFIGURACIÓN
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
// ESCENARIOS ORIGINALES
// =============================================

// COMPATIBILITY-TEST-01
test("Los doce escenarios conservan sus resultados de compatibilidad", () => {
  const incompatibleIds = [
    "MOCK-08",
    "MOCK-09",
    "MOCK-11"
  ];

  let compatibleCount = 0;

  for (const scenario of scenarios) {
    const input = createInput(scenario.id);

    const snapshot = structuredClone(input);

    const result =
      evaluateStationCompatibility(input);

    assert.equal(
      result.canCombine,
      !incompatibleIds.includes(scenario.id),
      scenario.id
    );

    assert.deepEqual(input, snapshot);

    assert.deepEqual(
      result,
      evaluateStationCompatibility(input)
    );

    if (result.canCombine) {
      compatibleCount++;
    }
  }

  assert.equal(scenarios.length, 12);
  assert.equal(compatibleCount, 9);
});

// COMPATIBILITY-TEST-02
test("Las estaciones sincronizadas cumplen todos los criterios", () => {
  const result =
    evaluateStationCompatibility(createInput());

  assert.deepEqual(result, {
    spatiallyCompatible: true,
    temporallyCompatible: true,
    sourcesCompatible: true,
    soilAvailable: true,
    weatherAvailable: true,
    soilFresh: true,
    weatherFresh: true,
    timeSkewSeconds: 0,
    maxTimeSkewSeconds: 300,
    canCombine: true,
    reasons: []
  });
});

// =============================================
// COMPATIBILIDAD TEMPORAL
// =============================================

// COMPATIBILITY-TEST-03
test("El límite de desfase temporal es inclusivo", () => {
  for (const [skew, expected] of [
    [0, true],
    [299, true],
    [300, true],
    [301, false],
    [480, false]
  ]) {
    const input = createInput();

    setAge(input, "soil", 60);
    setAge(input, "weather", 60 + skew);

    const result =
      evaluateStationCompatibility(input);

    assert.equal(result.timeSkewSeconds, skew);

    assert.equal(
      result.temporallyCompatible,
      expected
    );

    assert.equal(result.canCombine, expected);

    assert.equal(
      result.reasons.includes("time_skew_exceeded"),
      !expected
    );
  }
});

// COMPATIBILITY-TEST-04
test("El desfase temporal es independiente del orden de las mediciones", () => {
  const input = createInput();

  setAge(input, "soil", 360);
  setAge(input, "weather", 60);

  const result =
    evaluateStationCompatibility(input);

  assert.equal(result.timeSkewSeconds, 300);
  assert.equal(result.canCombine, true);
});

// COMPATIBILITY-TEST-05
test("El desfase máximo puede configurarse independientemente", () => {
  const input = createInput("MOCK-11");

  for (const [limit, expected] of [
    [300, false],
    [479, false],
    [480, true],
    [600, true]
  ]) {
    const result =
      evaluateStationCompatibility({
        ...input,
        maxStationTimeSkewSeconds: limit
      });

    assert.equal(result.timeSkewSeconds, 480);
    assert.equal(result.maxTimeSkewSeconds, limit);
    assert.equal(result.canCombine, expected);
  }
});

// COMPATIBILITY-TEST-06
test("Las mediciones sincronizadas también deben encontrarse vigentes", () => {
  const input = createInput();

  setAge(input, "soil", 1800);
  setAge(input, "weather", 1800);

  const result =
    evaluateStationCompatibility(input);

  assert.equal(result.timeSkewSeconds, 0);
  assert.equal(result.temporallyCompatible, true);

  assert.equal(result.soilFresh, false);
  assert.equal(result.weatherFresh, false);
  assert.equal(result.canCombine, false);

  assert.ok(result.reasons.includes("soil_stale"));
  assert.ok(result.reasons.includes("weather_stale"));
});

// COMPATIBILITY-TEST-07
test("Los límites de antigüedad son inclusivos e independientes", () => {
  const input = createInput();

  setAge(input, "soil", 600);
  setAge(input, "weather", 600);

  assert.equal(
    evaluateStationCompatibility(input).canCombine,
    true
  );

  input.weatherMaxAgeSeconds = 599;

  const result =
    evaluateStationCompatibility(input);

  assert.equal(result.soilFresh, true);
  assert.equal(result.weatherFresh, false);
  assert.equal(result.canCombine, false);
});

// =============================================
// COMPATIBILIDAD ESPACIAL Y DE FUENTES
// =============================================

// COMPATIBILITY-TEST-08
test("La compatibilidad espacial debe estar confirmada explícitamente", () => {
  for (const stationCompatibility of [
    { spatiallyCompatible: false },
    { spatiallyCompatible: "true" },
    {},
    null
  ]) {
    const input = createInput();

    input.plantConfig.stationCompatibility =
      stationCompatibility;

    const result =
      evaluateStationCompatibility(input);

    assert.equal(result.spatiallyCompatible, false);
    assert.equal(result.canCombine, false);

    assert.ok(
      result.reasons.includes("spatial_incompatible")
    );
  }
});

// COMPATIBILITY-TEST-09
test("Las fuentes diferentes o desconocidas no pueden combinarse", () => {
  for (const [soilSource, weatherSource] of [
    ["mock", "supabase"],
    ["supabase", "mock"],
    ["unknown", "unknown"]
  ]) {
    const input = createInput();

    input.soil.source = soilSource;
    input.weather.source = weatherSource;

    const result =
      evaluateStationCompatibility(input);

    assert.equal(result.sourcesCompatible, false);
    assert.equal(result.canCombine, false);

    assert.ok(
      result.reasons.includes("source_incompatible")
    );
  }
});

// COMPATIBILITY-TEST-10
test("La ausencia de estaciones impide inferencias conjuntas", () => {
  for (const stationType of ["soil", "weather"]) {
    const input = createInput();

    input[stationType] = null;

    const result =
      evaluateStationCompatibility(input);

    assert.equal(
      result[`${stationType}Available`],
      false
    );

    assert.equal(result.timeSkewSeconds, null);
    assert.equal(result.canCombine, false);

    assert.ok(
      result.reasons.includes(
        `${stationType}_unavailable`
      )
    );

    assert.ok(
      !result.reasons.includes("source_incompatible")
    );
  }
});

// =============================================
// FECHAS Y CONFIGURACIÓN
// =============================================

// COMPATIBILITY-TEST-11
test("Las fechas futuras o inválidas impiden relacionar mediciones", () => {
  for (const stationType of ["soil", "weather"]) {
    for (const measuredAt of [
      "invalid-date",
      null,
      "2026-12-03T14:00:00.000Z"
    ]) {
      const input = createInput();

      input[stationType].measuredAt = measuredAt;

      const result =
        evaluateStationCompatibility(input);

      assert.equal(result.canCombine, false);
      assert.equal(result.timeSkewSeconds, null);

      assert.ok(
        result.reasons.includes(
          `${stationType}_invalid_timestamp`
        )
      );
    }
  }
});

// COMPATIBILITY-TEST-12
test("La compatibilidad rechaza configuraciones temporales inválidas", () => {
  const input = createInput();

  for (const options of [
    { evaluatedAt: null },
    { evaluatedAt: "invalid-date" },
    { soilMaxAgeSeconds: -1 },
    { weatherMaxAgeSeconds: Infinity },
    { maxStationTimeSkewSeconds: -1 },
    { maxStationTimeSkewSeconds: 2.5 },
    { maxStationTimeSkewSeconds: "300" },
    { maxStationTimeSkewSeconds: null }
  ]) {
    assert.throws(() => {
      evaluateStationCompatibility({
        ...input,
        ...options
      });
    });
  }
});