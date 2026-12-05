import test from "node:test";
import assert from "node:assert/strict";

import {
  MEASUREMENT_QUALITY,
  MEASUREMENTS_CONFIG,
  SOIL_MEASUREMENTS,
  WEATHER_MEASUREMENTS,
  SOIL_VARIABLES,
  WEATHER_VARIABLES
} from "../../src/config/measurements.config.js";

// ========================================
// ESTADOS DE CALIDAD
// ========================================

test("Define los tres estados de calidad permitidos", () => {
  assert.deepEqual(MEASUREMENT_QUALITY, {
    VALID: "valid",
    MISSING: "missing",
    INVALID: "invalid"
  });
});

test("Los estados de calidad son inmutables", () => {
  assert.equal(
    Object.isFrozen(MEASUREMENT_QUALITY),
    true
  );
});

// ========================================
// VARIABLES DE SUELO
// ========================================

const expectedSoilVariables = [
  "soilTemperature",
  "soilMoisture",
  "ph",
  "electricalConductivity",
  "nitrogen",
  "phosphorus",
  "potassium"
];

test("Define las siete variables de suelo", () => {
  assert.deepEqual(
    SOIL_VARIABLES,
    expectedSoilVariables
  );
});

const expectedSoilConfig = {
  soilTemperature: {
    unit: "°C",
    min: -273.15,
    max: null
  },

  soilMoisture: {
    unit: "%",
    min: 0,
    max: 100
  },

  ph: {
    unit: null,
    min: 0,
    max: 14
  },

  electricalConductivity: {
    unit: "dS/m",
    min: 0,
    max: null
  },

  nitrogen: {
    unit: "mg/kg",
    min: 0,
    max: null
  },

  phosphorus: {
    unit: "mg/kg",
    min: 0,
    max: null
  },

  potassium: {
    unit: "mg/kg",
    min: 0,
    max: null
  }
};

for (const [variable, expected] of Object.entries(
  expectedSoilConfig
)) {
  test(`Define correctamente la configuración de ${variable}`, () => {
    assert.deepEqual(
      SOIL_MEASUREMENTS[variable],
      expected
    );
  });

  test(`La configuración de ${variable} es inmutable`, () => {
    assert.equal(
      Object.isFrozen(SOIL_MEASUREMENTS[variable]),
      true
    );
  });
}

// ========================================
// VARIABLES METEOROLÓGICAS
// ========================================

test("Define las seis variables meteorológicas", () => {
  assert.deepEqual(
    WEATHER_VARIABLES,
    [
      "airTemperature",
      "airHumidity",
      "windSpeed",
      "windDirection",
      "rainfall",
      "luminosity"
    ]
  );
});

test("Define la dirección del viento con límite superior exclusivo", () => {
  assert.deepEqual(
    WEATHER_MEASUREMENTS.windDirection,
    {
      unit: "°",
      min: 0,
      max: 360,
      maxExclusive: true
    }
  );
});

test("La configuración de cada variable meteorológica es inmutable", () => {
  for (const config of Object.values(
    WEATHER_MEASUREMENTS
  )) {
    assert.equal(Object.isFrozen(config), true);
  }
});

// ========================================
// CONFIGURACIÓN GENERAL
// ========================================

test("Agrupa correctamente las configuraciones por estación", () => {
  assert.strictEqual(
    MEASUREMENTS_CONFIG.soil,
    SOIL_MEASUREMENTS
  );

  assert.strictEqual(
    MEASUREMENTS_CONFIG.weather,
    WEATHER_MEASUREMENTS
  );
});

test("Las configuraciones generales son inmutables", () => {
  for (const config of [
    MEASUREMENTS_CONFIG,
    SOIL_MEASUREMENTS,
    WEATHER_MEASUREMENTS
  ]) {
    assert.equal(Object.isFrozen(config), true);
  }
});

test("Las listas de variables son inmutables", () => {
  assert.equal(
    Object.isFrozen(SOIL_VARIABLES),
    true
  );

  assert.equal(
    Object.isFrozen(WEATHER_VARIABLES),
    true
  );
});

test("No existen variables repetidas entre las estaciones", () => {
  const variables = [
    ...SOIL_VARIABLES,
    ...WEATHER_VARIABLES
  ];

  assert.equal(variables.length, 13);

  assert.equal(
    new Set(variables).size,
    13
  );
});