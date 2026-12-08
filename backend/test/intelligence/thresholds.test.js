import { test } from "node:test";
import assert from "node:assert/strict";

import {
  demoThresholds,
  validatedThresholds,
  getReference
} from "../../src/intelligence/knowledge/thresholds.js";

import {
  getPlantConfig
} from "../../src/config/plant.config.js";

const baseOptions = {
  stationType: "soil",
  variable: "soilMoisture",
  unit: "%",
  dataSource: "mock",
  plantConfig: getPlantConfig("mock")
};

// KNOWLEDGE-TEST-01
test("La configuración distingue los modos simulado y real", () => {
  const demo = getPlantConfig("mock");
  const real = getPlantConfig("supabase");

  assert.equal(demo.referenceMode, "demo");
  assert.equal(real.referenceMode, "validated");

assert.equal(real.commonName, "Cebolla");
assert.equal(real.scientificName, "Allium cepa");

assert.equal(
  real.measurementCompatibility.airTemperature,
  true
);

  assert.equal(
    demo.stationCompatibility.spatiallyCompatible,
    true
  );

  assert.equal(
    real.stationCompatibility.spatiallyCompatible,
    false
  );

  assert.throws(() => {
    getPlantConfig("unknown");
  });
});

// KNOWLEDGE-TEST-02
test("La base de conocimiento contiene diez referencias de demostración", () => {
  assert.equal(
    Object.keys(demoThresholds.soil).length,
    7
  );

  assert.equal(
    Object.keys(demoThresholds.weather).length,
    3
  );
});

// KNOWLEDGE-TEST-03
test("Las referencias contienen límites numéricos coherentes", () => {
  for (const stationType of ["soil", "weather"]) {
    const references = demoThresholds[stationType];

    for (const [variable, reference] of Object.entries(references)) {
      assert.equal(reference.variable, variable);

      assert.ok(Number.isFinite(reference.min));
      assert.ok(Number.isFinite(reference.max));

      assert.ok(reference.min <= reference.max);

      if (reference.criticalMin !== null) {
        assert.ok(
          Number.isFinite(reference.criticalMin)
        );

        assert.ok(
          reference.criticalMin < reference.min
        );
      }

      if (reference.criticalMax !== null) {
        assert.ok(
          Number.isFinite(reference.criticalMax)
        );

        assert.ok(
          reference.criticalMax > reference.max
        );
      }

      assert.equal(reference.isDemo, true);

      assert.equal(
        reference.measurementBasis,
        "simulated"
      );

      assert.ok(
        typeof reference.source === "string" &&
        reference.source.length > 0
      );
    }
  }
});

// KNOWLEDGE-TEST-04
test("Las referencias y configuraciones están protegidas contra modificaciones", () => {
  assert.ok(Object.isFrozen(demoThresholds));

  for (const stationType of ["soil", "weather"]) {
    assert.ok(
      Object.isFrozen(demoThresholds[stationType])
    );

    for (const reference of Object.values(
      demoThresholds[stationType]
    )) {
      assert.ok(Object.isFrozen(reference));
    }
  }

  const config = getPlantConfig("mock");

  assert.ok(Object.isFrozen(config));

  assert.ok(
    Object.isFrozen(config.stationCompatibility)
  );

  assert.throws(() => {
    demoThresholds.soil.soilMoisture.min = 99;
  }, TypeError);

  assert.equal(
    demoThresholds.soil.soilMoisture.min,
    30
  );
});

// KNOWLEDGE-TEST-05
test("Se obtiene correctamente una referencia compatible", () => {
  const reference = getReference(baseOptions);

  assert.deepEqual(
    reference,
    demoThresholds.soil.soilMoisture
  );

  assert.equal(reference.min, 30);
  assert.equal(reference.max, 60);
  assert.equal(reference.criticalMin, 15);
  assert.equal(reference.criticalMax, 85);
});

// KNOWLEDGE-TEST-06
test("Las referencias rechazan unidades incompatibles", () => {
  assert.equal(
    getReference({
      ...baseOptions,
      unit: "mg/kg"
    }),
    null
  );

  assert.equal(
    getReference({
      ...baseOptions,
      unit: undefined
    }),
    null
  );
});

// KNOWLEDGE-TEST-07
test("El pH utiliza correctamente una unidad nula", () => {
  const reference = getReference({
    ...baseOptions,
    variable: "ph",
    unit: null
  });

  assert.ok(reference);
  assert.equal(reference.variable, "ph");
  assert.equal(reference.unit, null);

  assert.equal(
    getReference({
      ...baseOptions,
      variable: "ph",
      unit: "%"
    }),
    null
  );
});

// KNOWLEDGE-TEST-08
test("Las referencias ficticias no pueden utilizarse con datos reales", () => {
  assert.equal(
    getReference({
      ...baseOptions,
      dataSource: "supabase"
    }),
    null
  );

  assert.equal(
    getReference({
      ...baseOptions,
      dataSource: "supabase",
      plantConfig: getPlantConfig("supabase")
    }),
    null
  );
});

// KNOWLEDGE-TEST-09
test("Las estaciones y variables sin referencias devuelven null", () => {
  const variables = [
    ["windDirection", "°"],
    ["rainfall", "mm"],
    ["luminosity", "lx"]
  ];

  for (const [variable, unit] of variables) {
    assert.equal(
      getReference({
        ...baseOptions,
        stationType: "weather",
        variable,
        unit
      }),
      null
    );
  }

  assert.equal(
    getReference({
      ...baseOptions,
      stationType: "unknown"
    }),
    null
  );

  assert.equal(
    getReference({
      ...baseOptions,
      variable: "unknownVariable"
    }),
    null
  );

  assert.equal(
    getReference({
      ...baseOptions,
      variable: "constructor"
    }),
    null
  );
});

// KNOWLEDGE-TEST-10
test("El sistema solo proporciona referencias reales compatibles", () => {
  assert.equal(
    Object.keys(validatedThresholds.soil).length,
    0
  );

  assert.deepEqual(
    Object.keys(validatedThresholds.weather),
    ["airTemperature"]
  );

  for (const referenceMode of [
    "validated",
    "unavailable",
    "unknown"
  ]) {
    assert.equal(
      getReference({
        ...baseOptions,

        plantConfig: {
          referenceMode
        }
      }),
      null
    );
  }

  assert.equal(
    getReference({
      ...baseOptions,
      plantConfig: null
    }),
    null
  );

  const reference = getReference({
    stationType: "weather",
    variable: "airTemperature",
    unit: "°C",
    dataSource: "supabase",
    plantConfig: getPlantConfig("supabase")
  });

  assert.ok(reference);
  assert.equal(reference.min, 13);
  assert.equal(reference.max, 25);
  assert.equal(reference.isDemo, false);
  assert.equal(reference.criticalMin, null);
  assert.equal(reference.criticalMax, null);
});