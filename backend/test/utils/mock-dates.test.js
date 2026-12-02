import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  calculateTimeOffset,
  shiftTimestamp,
  shiftReading,
  shiftHistory,
  findLatestMeasuredAt,
  alignMockHistories,
  alignMockScenario
} from "../../src/utils/mock-dates.js";

const MOCK_DIRECTORY = new URL(
  "../../../database/mock/",
  import.meta.url
);

const FIXED_NOW = "2026-12-15T16:00:00.000Z";

async function readMockFile(filename) {
  const content = await readFile(
    new URL(filename, MOCK_DIRECTORY),
    "utf8"
  );

  return JSON.parse(content);
}

const [soilRecords, weatherRecords, scenarios] =
  await Promise.all([
    readMockFile("soil.json"),
    readMockFile("weather.json"),
    readMockFile("scenarios.json")
  ]);

function getScenario(id) {
  const scenario = scenarios.find(
    (item) => item.id === id
  );

  assert.ok(scenario);

  return scenario;
}

function ageSeconds(measuredAt, evaluatedAt) {
  return (
    Date.parse(evaluatedAt) -
    Date.parse(measuredAt)
  ) / 1000;
}

// DATE-TEST-01
test("Se calcula correctamente el desplazamiento entre fechas", () => {
  const offset = calculateTimeOffset(
    "2026-12-02T14:00:00.000Z",
    "2026-12-02T16:00:00.000Z"
  );

  assert.equal(offset, 2 * 60 * 60 * 1000);
});

// DATE-TEST-02
test("Se desplazan fechas hacia adelante y hacia atrás", () => {
  const timestamp = "2026-12-02T14:00:00.000Z";

  assert.equal(
    shiftTimestamp(timestamp, 60000),
    "2026-12-02T14:01:00.000Z"
  );

  assert.equal(
    shiftTimestamp(timestamp, -60000),
    "2026-12-02T13:59:00.000Z"
  );

  assert.equal(shiftTimestamp(null, 60000), null);
});

// DATE-TEST-03
test("Las utilidades rechazan fechas y desplazamientos inválidos", () => {
  assert.throws(() => {
    calculateTimeOffset(
      "fecha-invalida",
      FIXED_NOW
    );
  });

  assert.throws(() => {
    shiftTimestamp(FIXED_NOW, Infinity);
  });

  assert.throws(() => {
    alignMockHistories({
      soilRecords,
      weatherRecords,
      now: FIXED_NOW,
      latestAgeSeconds: -1
    });
  });
});

// DATE-TEST-04
test("El ajuste de una medición no modifica el registro original", () => {
  const original = soilRecords.at(-1);
  const snapshot = structuredClone(original);

  const shifted = shiftReading(original, 3600000);

  assert.deepEqual(original, snapshot);
  assert.notEqual(shifted, original);

  assert.notEqual(
    shifted.measuredAt,
    original.measuredAt
  );

  assert.deepEqual(
    shifted.measurements,
    original.measurements
  );

  assert.deepEqual(
    shifted.units,
    original.units
  );

  assert.deepEqual(
    shifted.quality,
    original.quality
  );

  assert.deepEqual(
    shifted.metadata,
    original.metadata
  );

  shifted.measurements.soilMoisture = 99;

  assert.deepEqual(original, snapshot);
});

// DATE-TEST-05
test("El ajuste conserva la diferencia entre medición y recepción", () => {
  const original = soilRecords.at(-1);

  const shifted = shiftReading(
    original,
    24 * 60 * 60 * 1000
  );

  const originalDelay =
    Date.parse(original.receivedAt) -
    Date.parse(original.measuredAt);

  const shiftedDelay =
    Date.parse(shifted.receivedAt) -
    Date.parse(shifted.measuredAt);

  assert.equal(originalDelay, shiftedDelay);
  assert.equal(shiftReading(null, 60000), null);
});

// DATE-TEST-06
test("El desplazamiento del historial conserva los intervalos originales", () => {
  const shifted = shiftHistory(
    soilRecords,
    86400000
  );

  assert.equal(shifted.length, soilRecords.length);

  for (let index = 1; index < shifted.length; index++) {
    const difference =
      Date.parse(shifted[index].measuredAt) -
      Date.parse(shifted[index - 1].measuredAt);

    assert.equal(difference, 300000);
  }
});

// DATE-TEST-07
test("Se identifica la fecha más reciente entre ambas estaciones", () => {
  const latest = findLatestMeasuredAt(
    soilRecords,
    weatherRecords
  );

  assert.equal(
    latest,
    "2026-12-02T14:00:00.000Z"
  );

  assert.equal(
    findLatestMeasuredAt([], weatherRecords),
    latest
  );

  assert.equal(
    findLatestMeasuredAt([], []),
    null
  );
});

// DATE-TEST-08
test("Los historiales ajustados mantienen una antigüedad de un minuto", () => {
  const originalSoil = structuredClone(soilRecords);
  const originalWeather = structuredClone(weatherRecords);

  const aligned = alignMockHistories({
    soilRecords,
    weatherRecords,
    now: FIXED_NOW
  });

  assert.equal(
    aligned.soilRecords.length,
    soilRecords.length
  );

  assert.equal(
    aligned.weatherRecords.length,
    weatherRecords.length
  );

  for (const records of [
    aligned.soilRecords,
    aligned.weatherRecords
  ]) {
    const latest = records.at(-1);

    assert.equal(
      ageSeconds(latest.measuredAt, FIXED_NOW),
      60
    );

    assert.ok(
      Date.parse(latest.receivedAt) <=
        Date.parse(FIXED_NOW)
    );
  }

  assert.equal(
    aligned.soilRecords.at(-1).measuredAt,
    aligned.weatherRecords.at(-1).measuredAt
  );

  assert.deepEqual(soilRecords, originalSoil);
  assert.deepEqual(weatherRecords, originalWeather);
});

// DATE-TEST-09
test("El ajuste permite configurar la antigüedad objetivo", () => {
  const aligned = alignMockHistories({
    soilRecords,
    weatherRecords,
    now: FIXED_NOW,
    latestAgeSeconds: 120
  });

  assert.equal(
    ageSeconds(
      aligned.soilRecords.at(-1).measuredAt,
      FIXED_NOW
    ),
    120
  );

  assert.equal(
    ageSeconds(
      aligned.weatherRecords.at(-1).measuredAt,
      FIXED_NOW
    ),
    120
  );
});

// DATE-TEST-10
test("El ajuste admite historiales vacíos", () => {
  const empty = alignMockHistories({
    soilRecords: [],
    weatherRecords: [],
    now: FIXED_NOW
  });

  assert.deepEqual(empty, {
    soilRecords: [],
    weatherRecords: [],
    offsetMs: 0
  });

  const partial = alignMockHistories({
    soilRecords: [],
    weatherRecords,
    now: FIXED_NOW
  });

  assert.deepEqual(partial.soilRecords, []);

  assert.equal(
    ageSeconds(
      partial.weatherRecords.at(-1).measuredAt,
      FIXED_NOW
    ),
    60
  );
});

// DATE-TEST-11
test("El ajuste conserva los escenarios desactualizados y sin registros", () => {
  const stale = alignMockScenario(
    getScenario("MOCK-08"),
    FIXED_NOW
  );

  const unavailable = alignMockScenario(
    getScenario("MOCK-09"),
    FIXED_NOW
  );

  assert.equal(stale.evaluatedAt, FIXED_NOW);

  assert.equal(
    ageSeconds(
      stale.soil.measuredAt,
      stale.evaluatedAt
    ),
    1800
  );

  assert.equal(
    ageSeconds(
      stale.weather.measuredAt,
      stale.evaluatedAt
    ),
    1800
  );

  assert.equal(unavailable.soil, null);

  assert.equal(
    ageSeconds(
      unavailable.weather.measuredAt,
      unavailable.evaluatedAt
    ),
    60
  );
});

// DATE-TEST-12
test("El ajuste conserva la incompatibilidad temporal entre estaciones", () => {
  const original = getScenario("MOCK-11");
  const snapshot = structuredClone(original);

  const shifted = alignMockScenario(
    original,
    FIXED_NOW
  );

  const difference = Math.abs(
    Date.parse(shifted.soil.measuredAt) -
    Date.parse(shifted.weather.measuredAt)
  ) / 1000;

  assert.equal(shifted.evaluatedAt, FIXED_NOW);
  assert.equal(difference, 480);

  assert.equal(
    ageSeconds(
      shifted.soil.measuredAt,
      shifted.evaluatedAt
    ),
    60
  );

  assert.equal(
    ageSeconds(
      shifted.weather.measuredAt,
      shifted.evaluatedAt
    ),
    540
  );

  assert.deepEqual(original, snapshot);

  assert.deepEqual(
    shifted.expectedConditions,
    original.expectedConditions
  );
});