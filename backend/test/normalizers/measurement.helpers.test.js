import test from "node:test";
import assert from "node:assert/strict";

import {
  isObject,
  isValidMeasurement,
  normalizeMeasurement
} from "../../src/normalizers/measurement.helpers.js";

import {
  SOIL_MEASUREMENTS,
  WEATHER_MEASUREMENTS
} from "../../src/config/measurements.config.js";

// ========================================
// VALIDACIÓN DE OBJETOS
// ========================================

test("Identifica objetos válidos", () => {
  assert.equal(isObject({}), true);
  assert.equal(isObject({ value: 10 }), true);
});

for (const value of [
  null,
  undefined,
  [],
  "texto",
  10,
  true
]) {
  test(`Rechaza como objeto el valor ${String(value)}`, () => {
    assert.equal(isObject(value), false);
  });
}

// ========================================
// LÍMITES TÉCNICOS
// ========================================

const validCases = [
  ["soilTemperature", -273.15],
  ["soilTemperature", -10],
  ["soilTemperature", 0],
  ["soilTemperature", 25],

  ["soilMoisture", 0],
  ["soilMoisture", 50],
  ["soilMoisture", 100],

  ["ph", 0],
  ["ph", 7],
  ["ph", 14],

  ["electricalConductivity", 0],
  ["electricalConductivity", 0.605],

  ["nitrogen", 0],
  ["nitrogen", 43],

  ["phosphorus", 0],
  ["phosphorus", 60],

  ["potassium", 0],
  ["potassium", 121]
];

for (const [variable, value] of validCases) {
  test(`Acepta ${variable} con valor ${value}`, () => {
    assert.equal(
      isValidMeasurement(
        value,
        SOIL_MEASUREMENTS[variable]
      ),
      true
    );
  });
}

const invalidCases = [
  ["soilTemperature", -273.151],

  ["soilMoisture", -0.001],
  ["soilMoisture", 100.001],

  ["ph", -0.001],
  ["ph", 14.001],

  ["electricalConductivity", -1],

  ["nitrogen", -1],
  ["phosphorus", -1],
  ["potassium", -1]
];

for (const [variable, value] of invalidCases) {
  test(`Rechaza ${variable} con valor ${value}`, () => {
    assert.equal(
      isValidMeasurement(
        value,
        SOIL_MEASUREMENTS[variable]
      ),
      false
    );
  });
}

// ========================================
// LÍMITE SUPERIOR EXCLUSIVO
// ========================================

for (const value of [0, 180, 359.999]) {
  test(`Acepta dirección del viento de ${value} grados`, () => {
    assert.equal(
      isValidMeasurement(
        value,
        WEATHER_MEASUREMENTS.windDirection
      ),
      true
    );
  });
}

for (const value of [-1, 360, 361]) {
  test(`Rechaza dirección del viento de ${value} grados`, () => {
    assert.equal(
      isValidMeasurement(
        value,
        WEATHER_MEASUREMENTS.windDirection
      ),
      false
    );
  });
}

// ========================================
// VALORES FALTANTES
// ========================================

for (const value of [null, undefined]) {
  test(`Normaliza ${value} como medición faltante`, () => {
    const result = normalizeMeasurement(
      value,
      SOIL_MEASUREMENTS.nitrogen
    );

    assert.deepEqual(result, {
      value: null,
      quality: "missing"
    });
  });
}

// ========================================
// TIPOS DE DATOS INVÁLIDOS
// ========================================

const invalidValues = [
  { name: "cadena numérica", value: "29.8" },
  { name: "cadena vacía", value: "" },
  { name: "cadena cero", value: "0" },
  { name: "booleano verdadero", value: true },
  { name: "booleano falso", value: false },
  { name: "NaN", value: NaN },
  { name: "Infinity", value: Infinity },
  { name: "Infinity negativo", value: -Infinity },
  { name: "objeto", value: {} },
  { name: "arreglo", value: [29.8] }
];

for (const item of invalidValues) {
  test(`Rechaza una medición de tipo ${item.name}`, () => {
    const result = normalizeMeasurement(
      item.value,
      SOIL_MEASUREMENTS.soilMoisture
    );

    assert.deepEqual(result, {
      value: null,
      quality: "invalid"
    });
  });
}

// ========================================
// CONSERVACIÓN DE VALORES VÁLIDOS
// ========================================

test("Conserva una medición válida", () => {
  assert.deepEqual(
    normalizeMeasurement(
      29.8,
      SOIL_MEASUREMENTS.soilMoisture
    ),
    {
      value: 29.8,
      quality: "valid"
    }
  );
});

for (const variable of Object.keys(
  SOIL_MEASUREMENTS
)) {
  test(`Conserva cero como valor válido de ${variable}`, () => {
    assert.deepEqual(
      normalizeMeasurement(
        0,
        SOIL_MEASUREMENTS[variable]
      ),
      {
        value: 0,
        quality: "valid"
      }
    );
  });
}

// ========================================
// CALIDAD ORIGINAL
// ========================================

test("Conserva la calidad invalid aunque el valor sea null", () => {
  assert.deepEqual(
    normalizeMeasurement(
      null,
      SOIL_MEASUREMENTS.ph,
      { originalQuality: "invalid" }
    ),
    {
      value: null,
      quality: "invalid"
    }
  );
});

test("Respeta una medición previamente marcada como inválida", () => {
  assert.deepEqual(
    normalizeMeasurement(
      7,
      SOIL_MEASUREMENTS.ph,
      { originalQuality: "invalid" }
    ),
    {
      value: null,
      quality: "invalid"
    }
  );
});

test("Conserva la calidad missing", () => {
  assert.deepEqual(
    normalizeMeasurement(
      null,
      SOIL_MEASUREMENTS.ph,
      { originalQuality: "missing" }
    ),
    {
      value: null,
      quality: "missing"
    }
  );
});

test("Respeta una medición previamente marcada como faltante", () => {
  assert.deepEqual(
    normalizeMeasurement(
      7,
      SOIL_MEASUREMENTS.ph,
      { originalQuality: "missing" }
    ),
    {
      value: null,
      quality: "missing"
    }
  );
});

test("Revalida una medición originalmente válida", () => {
  assert.deepEqual(
    normalizeMeasurement(
      130,
      SOIL_MEASUREMENTS.soilMoisture,
      { originalQuality: "valid" }
    ),
    {
      value: null,
      quality: "invalid"
    }
  );
});

test("Identifica valores nulos originalmente marcados como válidos", () => {
  assert.deepEqual(
    normalizeMeasurement(
      null,
      SOIL_MEASUREMENTS.ph,
      { originalQuality: "valid" }
    ),
    {
      value: null,
      quality: "missing"
    }
  );
});

for (const originalQuality of [
  "unknown",
  "",
  null,
  true
]) {
  test(`Rechaza calidad desconocida ${originalQuality}`, () => {
    assert.deepEqual(
      normalizeMeasurement(
        7,
        SOIL_MEASUREMENTS.ph,
        { originalQuality }
      ),
      {
        value: null,
        quality: "invalid"
      }
    );
  });
}

// ========================================
// VALIDACIÓN DE UNIDADES
// ========================================

test("Acepta una unidad compatible", () => {
  assert.deepEqual(
    normalizeMeasurement(
      0.605,
      SOIL_MEASUREMENTS.electricalConductivity,
      { originalUnit: "dS/m" }
    ),
    {
      value: 0.605,
      quality: "valid"
    }
  );
});

test("Rechaza una unidad incompatible", () => {
  assert.deepEqual(
    normalizeMeasurement(
      605,
      SOIL_MEASUREMENTS.electricalConductivity,
      { originalUnit: "µS/cm" }
    ),
    {
      value: null,
      quality: "invalid"
    }
  );
});

test("Acepta null como unidad del pH", () => {
  assert.deepEqual(
    normalizeMeasurement(
      7,
      SOIL_MEASUREMENTS.ph,
      { originalUnit: null }
    ),
    {
      value: 7,
      quality: "valid"
    }
  );
});

test("Rechaza una unidad incorrecta para pH", () => {
  assert.deepEqual(
    normalizeMeasurement(
      7,
      SOIL_MEASUREMENTS.ph,
      { originalUnit: "%" }
    ),
    {
      value: null,
      quality: "invalid"
    }
  );
});

test("Rechaza una medición válida cuya unidad está ausente", () => {
  assert.deepEqual(
    normalizeMeasurement(
      29.8,
      SOIL_MEASUREMENTS.soilMoisture,
      { originalUnit: Symbol("missing-unit") }
    ),
    {
      value: null,
      quality: "invalid"
    }
  );
});