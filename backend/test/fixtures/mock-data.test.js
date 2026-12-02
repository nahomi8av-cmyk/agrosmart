import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const MOCK_DIRECTORY = new URL(
  "../../../database/mock/",
  import.meta.url
);

const EXPECTED_RECORDS = 2016;
const INTERVAL_MS = 5 * 60 * 1000;

const soilUnits = {
  soilTemperature: "°C",
  soilMoisture: "%",
  ph: null,
  electricalConductivity: "dS/m",
  nitrogen: "mg/kg",
  phosphorus: "mg/kg",
  potassium: "mg/kg"
};

const weatherUnits = {
  airTemperature: "°C",
  airHumidity: "%",
  windSpeed: "km/h",
  windDirection: "°",
  rainfall: "mm",
  luminosity: "lx"
};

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

  assert.ok(scenario, `No existe el escenario ${id}`);

  return scenario;
}

function ageSeconds(measuredAt, evaluatedAt) {
  return (
    Date.parse(evaluatedAt) -
    Date.parse(measuredAt)
  ) / 1000;
}

function validateReading(reading, stationType, units) {
  assert.equal(reading.source, "mock");
  assert.equal(reading.stationType, stationType);
  assert.equal(reading.stationId, `${stationType}-01`);

  assert.equal(typeof reading.id, "string");
  assert.ok(reading.id.length > 0);

  assert.equal(
    new Date(reading.measuredAt).toISOString(),
    reading.measuredAt
  );

  assert.equal(
    new Date(reading.receivedAt).toISOString(),
    reading.receivedAt
  );

  assert.ok(
    Date.parse(reading.receivedAt) >=
      Date.parse(reading.measuredAt)
  );

  assert.deepEqual(reading.units, units);

  const expectedKeys = Object.keys(units).sort();

  assert.deepEqual(
    Object.keys(reading.measurements).sort(),
    expectedKeys
  );

  assert.deepEqual(
    Object.keys(reading.quality).sort(),
    expectedKeys
  );

  for (const variable of expectedKeys) {
    const value = reading.measurements[variable];
    const quality = reading.quality[variable];

    assert.ok(
      ["valid", "missing", "invalid"].includes(quality)
    );

    if (quality === "valid") {
      assert.ok(
        Number.isFinite(value),
        `${reading.id}: ${variable} debe ser numérica`
      );
    } else {
      assert.equal(
        value,
        null,
        `${reading.id}: ${variable} debe ser null`
      );
    }
  }
}

// MOCK-TEST-01
test("El historial de suelo contiene 2016 registros", () => {
  assert.ok(Array.isArray(soilRecords));
  assert.equal(soilRecords.length, EXPECTED_RECORDS);
});

// MOCK-TEST-02
test("El historial meteorológico contiene 2016 registros", () => {
  assert.ok(Array.isArray(weatherRecords));
  assert.equal(weatherRecords.length, EXPECTED_RECORDS);
});

// MOCK-TEST-03
test("Los registros históricos tienen identificadores únicos", () => {
  const records = [...soilRecords, ...weatherRecords];

  const ids = records.map((record) => record.id);

  assert.equal(new Set(ids).size, records.length);
});

// MOCK-TEST-04
test("Todos los registros de suelo respetan el contrato de datos", () => {
  for (const reading of soilRecords) {
    validateReading(reading, "soil", soilUnits);

    assert.ok(
      Object.values(reading.quality).every(
        (quality) => quality === "valid"
      )
    );
  }
});

// MOCK-TEST-05
test("Todos los registros meteorológicos respetan el contrato de datos", () => {
  for (const reading of weatherRecords) {
    validateReading(reading, "weather", weatherUnits);

    assert.ok(
      Object.values(reading.quality).every(
        (quality) => quality === "valid"
      )
    );
  }
});

// MOCK-TEST-06
test("Los historiales están ordenados en intervalos de cinco minutos", () => {
  for (const records of [soilRecords, weatherRecords]) {
    for (let index = 1; index < records.length; index++) {
      const previous = Date.parse(
        records[index - 1].measuredAt
      );

      const current = Date.parse(
        records[index].measuredAt
      );

      assert.equal(current - previous, INTERVAL_MS);
    }
  }
});

// MOCK-TEST-07
test("Los historiales de ambas estaciones están sincronizados", () => {
  assert.equal(
    soilRecords.length,
    weatherRecords.length
  );

  for (let index = 0; index < soilRecords.length; index++) {
    assert.equal(
      soilRecords[index].measuredAt,
      weatherRecords[index].measuredAt
    );
  }
});

// MOCK-TEST-08
test("Las mediciones históricas tienen valores físicamente admisibles", () => {
  for (const reading of soilRecords) {
    const data = reading.measurements;

    assert.ok(data.soilMoisture >= 0);
    assert.ok(data.soilMoisture <= 100);

    assert.ok(data.ph >= 0 && data.ph <= 14);

    assert.ok(data.electricalConductivity >= 0);
    assert.ok(data.nitrogen >= 0);
    assert.ok(data.phosphorus >= 0);
    assert.ok(data.potassium >= 0);
  }

  for (const reading of weatherRecords) {
    const data = reading.measurements;

    assert.ok(data.airHumidity >= 0);
    assert.ok(data.airHumidity <= 100);

    assert.ok(data.windSpeed >= 0);
    assert.ok(data.windDirection >= 0);
    assert.ok(data.windDirection < 360);

    assert.ok(data.rainfall >= 0);
    assert.ok(data.luminosity >= 0);
  }
});

// MOCK-TEST-09
test("Los acumulados de precipitación son coherentes con el historial", () => {
  for (let index = 0; index < weatherRecords.length; index++) {
    const reading = weatherRecords[index];
    const metadata = reading.metadata;

    const hourRecords = weatherRecords.slice(
      Math.max(0, index - 11),
      index + 1
    );

    const dayRecords = weatherRecords.slice(
      Math.max(0, index - 287),
      index + 1
    );

    const sumRainfall = (records) =>
      Number(
        records.reduce(
          (total, record) =>
            total + record.measurements.rainfall,
          0
        ).toFixed(2)
      );

    assert.equal(metadata.rainfallMode, "interval");
    assert.equal(metadata.rainfallPeriodSeconds, 300);
    assert.equal(metadata.rainfallAccumulationUnit, "mm");

    assert.equal(
      metadata.rainfallLastHour,
      sumRainfall(hourRecords)
    );

    assert.equal(
      metadata.rainfallLastDay,
      sumRainfall(dayRecords)
    );

    assert.equal(
      metadata.rainfallLastHourComplete,
      index + 1 >= 12
    );

    assert.equal(
      metadata.rainfallLastDayComplete,
      index + 1 >= 288
    );
  }
});

// MOCK-TEST-10
test("Existen doce escenarios con identificadores únicos", () => {
  assert.ok(Array.isArray(scenarios));
  assert.equal(scenarios.length, 12);

  const expectedIds = Array.from(
    { length: 12 },
    (_, index) =>
      `MOCK-${String(index + 1).padStart(2, "0")}`
  );

  assert.deepEqual(
    scenarios.map((scenario) => scenario.id).sort(),
    expectedIds
  );
});

// MOCK-TEST-11
test("Las mediciones de los escenarios respetan el contrato de datos", () => {
  for (const scenario of scenarios) {
    assert.ok(Array.isArray(scenario.expectedConditions));

    assert.equal(
      new Date(scenario.evaluatedAt).toISOString(),
      scenario.evaluatedAt
    );

    if (scenario.soil !== null) {
      validateReading(scenario.soil, "soil", soilUnits);

      assert.ok(
        Date.parse(scenario.soil.receivedAt) <=
          Date.parse(scenario.evaluatedAt)
      );
    }

    if (scenario.weather !== null) {
      validateReading(
        scenario.weather,
        "weather",
        weatherUnits
      );

      assert.ok(
        Date.parse(scenario.weather.receivedAt) <=
          Date.parse(scenario.evaluatedAt)
      );
    }
  }
});

// MOCK-TEST-12
test("MOCK-01 contiene mediciones completas y recientes", () => {
  const scenario = getScenario("MOCK-01");

  for (const reading of [scenario.soil, scenario.weather]) {
    assert.ok(
      Object.values(reading.quality).every(
        (quality) => quality === "valid"
      )
    );

    assert.equal(
      ageSeconds(
        reading.measuredAt,
        scenario.evaluatedAt
      ),
      60
    );
  }
});

// MOCK-TEST-13
test("MOCK-02 y MOCK-03 contienen valores fuera de referencia de prueba", () => {
  const lowMoisture = getScenario("MOCK-02");
  const highPh = getScenario("MOCK-03");

  assert.equal(
    lowMoisture.soil.measurements.soilMoisture,
    24
  );

  assert.equal(
    highPh.soil.measurements.ph,
    8.5
  );

  assert.equal(
    lowMoisture.soil.quality.soilMoisture,
    "valid"
  );

  assert.equal(highPh.soil.quality.ph, "valid");
});

// MOCK-TEST-14
test("MOCK-04 y MOCK-05 contienen condiciones combinadas", () => {
  const heat = getScenario("MOCK-04");
  const rain = getScenario("MOCK-05");

  assert.equal(
    heat.soil.measurements.soilMoisture,
    24
  );

  assert.equal(
    heat.weather.measurements.airTemperature,
    32
  );

  assert.equal(
    rain.soil.measurements.soilMoisture,
    75
  );

  assert.equal(
    rain.weather.measurements.rainfall,
    2.5
  );

  for (const scenario of [heat, rain]) {
    assert.equal(
      scenario.soil.measuredAt,
      scenario.weather.measuredAt
    );
  }
});

// MOCK-TEST-15
test("MOCK-06 y MOCK-07 distinguen mediciones faltantes e inválidas", () => {
  const missing = getScenario("MOCK-06");
  const invalid = getScenario("MOCK-07");

  for (const variable of [
    "nitrogen",
    "phosphorus",
    "potassium"
  ]) {
    assert.equal(
      missing.soil.measurements[variable],
      null
    );

    assert.equal(
      missing.soil.quality[variable],
      "missing"
    );
  }

  for (const variable of ["soilMoisture", "ph"]) {
    assert.equal(
      invalid.soil.measurements[variable],
      null
    );

    assert.equal(
      invalid.soil.quality[variable],
      "invalid"
    );
  }

  assert.equal(
    invalid.weather.measurements.windDirection,
    null
  );

  assert.equal(
    invalid.weather.quality.windDirection,
    "invalid"
  );
});

// MOCK-TEST-16
test("MOCK-08 y MOCK-09 representan datos antiguos y estaciones sin registros", () => {
  const stale = getScenario("MOCK-08");
  const unavailable = getScenario("MOCK-09");

  for (const reading of [stale.soil, stale.weather]) {
    assert.equal(
      ageSeconds(
        reading.measuredAt,
        stale.evaluatedAt
      ),
      1800
    );
  }

  assert.equal(unavailable.soil, null);
  assert.ok(unavailable.weather);
});

// MOCK-TEST-17
test("MOCK-10 contiene referencias correctas al historial", () => {
  const scenario = getScenario("MOCK-10");

  assert.equal(
    scenario.history.soilFile,
    "soil.json"
  );

  assert.equal(
    scenario.history.weatherFile,
    "weather.json"
  );

  assert.equal(
    scenario.history.expectedSoilRecords,
    soilRecords.length
  );

  assert.equal(
    scenario.history.expectedWeatherRecords,
    weatherRecords.length
  );

  assert.equal(
    scenario.history.intervalSeconds,
    300
  );
});

// MOCK-TEST-18
test("MOCK-11 y MOCK-12 representan incompatibilidad temporal y ausencia de referencias", () => {
  const skew = getScenario("MOCK-11");
  const noReference = getScenario("MOCK-12");

  const difference = Math.abs(
    Date.parse(skew.soil.measuredAt) -
    Date.parse(skew.weather.measuredAt)
  ) / 1000;

  assert.equal(difference, 480);

  assert.equal(
    ageSeconds(
      skew.soil.measuredAt,
      skew.evaluatedAt
    ),
    60
  );

  assert.equal(
    ageSeconds(
      skew.weather.measuredAt,
      skew.evaluatedAt
    ),
    540
  );

  assert.equal(
    noReference.referenceMode,
    "unavailable"
  );

  for (const reading of [
    noReference.soil,
    noReference.weather
  ]) {
    assert.ok(
      Object.values(reading.quality).every(
        (quality) => quality === "valid"
      )
    );
  }
});