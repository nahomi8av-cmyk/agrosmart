import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizeSoilReading
} from "../../src/normalizers/soil.normalizer.js";

import {
  SOIL_VARIABLES,
  SOIL_MEASUREMENTS
} from "../../src/config/measurements.config.js";

import {
  createMockProvider
} from "../../src/repositories/providers/mock.provider.js";

import {
  ProviderError
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// DATOS AUXILIARES
// ========================================

function createSupabaseReading(overrides = {}) {
  return {
    id: 41,
    created_at: "2026-12-02T18:56:54.701985+00:00",
    device_id: "SENSOR_02",
    temperatura: 18.3,
    humedad: 29.8,
    ph: 7,
    ec: 605,
    nitrogeno: 43,
    fosforo: 60,
    potasio: 121,
    tiempo_ms: 2041,
    ...overrides
  };
}

function createMockReading() {
  return {
    id: "soil-mock-0001",
    stationId: "soil-01",
    stationType: "soil",
    measuredAt: "2026-12-04T18:00:00.000Z",
    receivedAt: "2026-12-04T18:00:01.000Z",
    source: "mock",

    measurements: {
      soilTemperature: 18.3,
      soilMoisture: 29.8,
      ph: 7,
      electricalConductivity: 0.605,
      nitrogen: 43,
      phosphorus: 60,
      potassium: 121
    },

    units: Object.fromEntries(
      SOIL_VARIABLES.map((variable) => [
        variable,
        SOIL_MEASUREMENTS[variable].unit
      ])
    ),

    quality: Object.fromEntries(
      SOIL_VARIABLES.map((variable) => [
        variable,
        "valid"
      ])
    )
  };
}

function assertReadingError(
  source,
  code = "INVALID_DATA"
) {
  return (error) => {
    assert.ok(error instanceof ProviderError);
    assert.equal(error.code, code);
    assert.equal(error.stationType, "soil");

    if (source !== undefined) {
      assert.equal(error.source, source);
    }

    return true;
  };
}

function assertMeasurement(
  reading,
  variable,
  expectedValue,
  expectedQuality
) {
  assert.equal(
    reading.measurements[variable],
    expectedValue
  );

  assert.equal(
    reading.quality[variable],
    expectedQuality
  );

  assert.equal(
    reading.units[variable],
    SOIL_MEASUREMENTS[variable].unit
  );
}

// ========================================
// ESTRUCTURA GENERAL
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Normaliza un registro completo de ${source}`, () => {
    const original = source === "mock"
      ? createMockReading()
      : createSupabaseReading();

    const reading = normalizeSoilReading(
      original,
      source
    );

    assert.equal(reading.stationId, "soil-01");
    assert.equal(reading.stationType, "soil");
    assert.equal(reading.source, source);

    for (const property of [
      "measurements",
      "units",
      "quality"
    ]) {
      assert.deepEqual(
        Object.keys(reading[property]).sort(),
        [...SOIL_VARIABLES].sort()
      );
    }
  });
}

// ========================================
// REGISTROS DE SUPABASE
// ========================================

test("Construye un identificador estable de Supabase", () => {
  const reading = normalizeSoilReading(
    createSupabaseReading(),
    "supabase"
  );

  assert.equal(reading.id, "soil-supabase-41");
});

test("Acepta identificadores de base de datos representados como texto", () => {
  const reading = normalizeSoilReading(
    createSupabaseReading({
      id: "9223372036854775807"
    }),
    "supabase"
  );

  assert.equal(
    reading.id,
    "soil-supabase-9223372036854775807"
  );
});

test("Utiliza created_at para ambas fechas internas", () => {
  const reading = normalizeSoilReading(
    createSupabaseReading(),
    "supabase"
  );

  assert.equal(
    reading.measuredAt,
    "2026-12-02T18:56:54.701Z"
  );

  assert.equal(
    reading.receivedAt,
    reading.measuredAt
  );
});

const expectedMeasurements = {
  soilTemperature: 18.3,
  soilMoisture: 29.8,
  ph: 7,
  electricalConductivity: 0.605,
  nitrogen: 43,
  phosphorus: 60,
  potassium: 121
};

for (const [variable, value] of Object.entries(
  expectedMeasurements
)) {
  test(`Transforma correctamente ${variable}`, () => {
    const reading = normalizeSoilReading(
      createSupabaseReading(),
      "supabase"
    );

    assertMeasurement(
      reading,
      variable,
      value,
      "valid"
    );
  });
}

test("Conserva los metadatos del dispositivo", () => {
  const reading = normalizeSoilReading(
    createSupabaseReading(),
    "supabase"
  );

  assert.deepEqual(reading.metadata, {
    deviceId: "SENSOR_02",
    uptimeMs: 2041,
    timestampApproximation: true
  });
});

test("Conserva cero como tiempo de funcionamiento válido", () => {
  const reading = normalizeSoilReading(
    createSupabaseReading({ tiempo_ms: 0 }),
    "supabase"
  );

  assert.equal(reading.metadata.uptimeMs, 0);
});

for (const uptime of [
  null,
  undefined,
  -1,
  1.5,
  "2041",
  Number.MAX_SAFE_INTEGER + 1
]) {
  test(`Representa uptime incorrecto ${uptime} como null`, () => {
    const reading = normalizeSoilReading(
      createSupabaseReading({
        tiempo_ms: uptime
      }),
      "supabase"
    );

    assert.equal(reading.metadata.uptimeMs, null);
  });
}

// ========================================
// MEDICIONES FALTANTES
// ========================================

const columnMapping = {
  soilTemperature: "temperatura",
  soilMoisture: "humedad",
  ph: "ph",
  electricalConductivity: "ec",
  nitrogen: "nitrogeno",
  phosphorus: "fosforo",
  potassium: "potasio"
};

for (const [variable, column] of Object.entries(
  columnMapping
)) {
  test(`Identifica ${variable} nula como missing`, () => {
    const original = createSupabaseReading({
      [column]: null
    });

    const reading = normalizeSoilReading(
      original,
      "supabase"
    );

    assertMeasurement(
      reading,
      variable,
      null,
      "missing"
    );
  });

  test(`Identifica ${variable} ausente como missing`, () => {
    const original = createSupabaseReading();

    delete original[column];

    const reading = normalizeSoilReading(
      original,
      "supabase"
    );

    assertMeasurement(
      reading,
      variable,
      null,
      "missing"
    );
  });
}

// ========================================
// MEDICIONES INVÁLIDAS
// ========================================

const invalidMeasurements = [
  ["soilTemperature", "temperatura", -300],
  ["soilMoisture", "humedad", 130],
  ["soilMoisture", "humedad", -1],
  ["ph", "ph", 18],
  ["ph", "ph", -1],
  ["electricalConductivity", "ec", -605],
  ["electricalConductivity", "ec", "605"],
  ["nitrogen", "nitrogeno", -1],
  ["phosphorus", "fosforo", -1],
  ["potassium", "potasio", -1],
  ["nitrogen", "nitrogeno", "43"],
  ["soilTemperature", "temperatura", NaN],
  ["soilMoisture", "humedad", Infinity]
];

for (const [
  variable,
  column,
  value
] of invalidMeasurements) {
  test(`Identifica ${variable} con valor ${value} como invalid`, () => {
    const reading = normalizeSoilReading(
      createSupabaseReading({
        [column]: value
      }),
      "supabase"
    );

    assertMeasurement(
      reading,
      variable,
      null,
      "invalid"
    );
  });
}

test("Una medición inválida no descarta las otras variables", () => {
  const reading = normalizeSoilReading(
    createSupabaseReading({
      humedad: 130
    }),
    "supabase"
  );

  assertMeasurement(
    reading,
    "soilMoisture",
    null,
    "invalid"
  );

  assert.equal(
    Object.values(reading.quality)
      .filter((value) => value === "valid")
      .length,
    6
  );
});

// ========================================
// VALORES CERO
// ========================================

for (const [variable, column] of Object.entries(
  columnMapping
)) {
  test(`Conserva cero en ${variable} de Supabase`, () => {
    const reading = normalizeSoilReading(
      createSupabaseReading({
        [column]: 0
      }),
      "supabase"
    );

    assertMeasurement(
      reading,
      variable,
      0,
      "valid"
    );
  });
}

// ========================================
// REGISTROS MOCK
// ========================================

test("Conserva un registro mock completo", () => {
  const original = createMockReading();

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assert.deepEqual(reading, original);
});

test("Conserva el identificador original de mock", () => {
  const original = createMockReading();

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assert.equal(reading.id, original.id);
});

test("No convierte nuevamente la conductividad eléctrica de mock", () => {
  const reading = normalizeSoilReading(
    createMockReading(),
    "mock"
  );

  assertMeasurement(
    reading,
    "electricalConductivity",
    0.605,
    "valid"
  );
});

test("Conserva fechas independientes de medición y recepción", () => {
  const original = createMockReading();

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assert.equal(
    reading.measuredAt,
    original.measuredAt
  );

  assert.equal(
    reading.receivedAt,
    original.receivedAt
  );
});

test("Acepta receivedAt nulo en un registro mock", () => {
  const original = createMockReading();

  original.receivedAt = null;

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assert.equal(reading.receivedAt, null);
});

test("Conserva la calidad missing de mock", () => {
  const original = createMockReading();

  original.measurements.nitrogen = null;
  original.quality.nitrogen = "missing";

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assertMeasurement(
    reading,
    "nitrogen",
    null,
    "missing"
  );
});

test("Conserva la calidad invalid de mock", () => {
  const original = createMockReading();

  original.measurements.ph = null;
  original.quality.ph = "invalid";

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assertMeasurement(
    reading,
    "ph",
    null,
    "invalid"
  );
});

test("Revalida mediciones incorrectas de mock", () => {
  const original = createMockReading();

  original.measurements.soilMoisture = 130;

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assertMeasurement(
    reading,
    "soilMoisture",
    null,
    "invalid"
  );
});

test("Completa variables ausentes de mock", () => {
  const original = createMockReading();

  delete original.measurements.potassium;
  delete original.quality.potassium;
  delete original.units.potassium;

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assertMeasurement(
    reading,
    "potassium",
    null,
    "missing"
  );
});

test("Identifica unidades incompatibles en mock", () => {
  const original = createMockReading();

  original.units.electricalConductivity = "µS/cm";

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assertMeasurement(
    reading,
    "electricalConductivity",
    null,
    "invalid"
  );
});

test("Identifica unidades ausentes de mediciones existentes", () => {
  const original = createMockReading();

  delete original.units.soilMoisture;

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assertMeasurement(
    reading,
    "soilMoisture",
    null,
    "invalid"
  );
});

test("Normaliza mediciones sin calidad individual especificada", () => {
  const original = createMockReading();

  delete original.quality.soilMoisture;

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assertMeasurement(
    reading,
    "soilMoisture",
    29.8,
    "valid"
  );
});

test("Conserva los valores cero de mock", () => {
  const original = createMockReading();

  original.measurements.nitrogen = 0;

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assertMeasurement(
    reading,
    "nitrogen",
    0,
    "valid"
  );
});

test("Conserva los metadatos originales de mock", () => {
  const original = createMockReading();

  original.metadata = {
    scenario: "test",
    nested: {
      value: 10
    }
  };

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assert.deepEqual(
    reading.metadata,
    original.metadata
  );

  assert.notStrictEqual(
    reading.metadata,
    original.metadata
  );

  assert.notStrictEqual(
    reading.metadata.nested,
    original.metadata.nested
  );
});

// ========================================
// ERRORES ESTRUCTURALES
// ========================================

for (const source of ["mock", "supabase"]) {
  for (const value of [
    null,
    undefined,
    [],
    "record",
    41
  ]) {
    test(`Rechaza registro ${source} de tipo ${String(value)}`, () => {
      assert.throws(
        () => normalizeSoilReading(
          value,
          source
        ),
        assertReadingError(source)
      );
    });
  }
}

test("Rechaza fuentes desconocidas", () => {
  assert.throws(
    () => normalizeSoilReading(
      createMockReading(),
      "unknown"
    ),
    assertReadingError(
      undefined,
      "INVALID_CONFIGURATION"
    )
  );
});

const invalidSupabaseRecords = [
  ["id ausente", { id: undefined }],
  ["id incorrecto", { id: -1 }],
  ["dispositivo incorrecto", { device_id: "SENSOR_01" }],
  ["dispositivo ausente", { device_id: undefined }],
  ["fecha ausente", { created_at: undefined }],
  ["fecha inválida", { created_at: "invalid-date" }],
  ["fecha nula", { created_at: null }]
];

for (const [
  name,
  overrides
] of invalidSupabaseRecords) {
  test(`Rechaza registro Supabase con ${name}`, () => {
    assert.throws(
      () => normalizeSoilReading(
        createSupabaseReading(overrides),
        "supabase"
      ),
      assertReadingError("supabase")
    );
  });
}

const invalidMockRecords = [
  ["id", ""],
  ["stationId", "weather-01"],
  ["stationType", "weather"],
  ["source", "supabase"],
  ["measuredAt", "invalid-date"],
  ["receivedAt", "invalid-date"],
  ["measurements", null],
  ["units", []],
  ["quality", null]
];

for (const [
  property,
  value
] of invalidMockRecords) {
  test(`Rechaza registro mock con ${property} incorrecto`, () => {
    const original = createMockReading();

    original[property] = value;

    assert.throws(
      () => normalizeSoilReading(
        original,
        "mock"
      ),
      assertReadingError("mock")
    );
  });
}

// ========================================
// PROTECCIÓN DE LOS REGISTROS ORIGINALES
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`No modifica el registro original de ${source}`, () => {
    const original = source === "mock"
      ? createMockReading()
      : createSupabaseReading();

    const copy = structuredClone(original);

    normalizeSoilReading(original, source);

    assert.deepEqual(original, copy);
  });
}

test("Modificar una lectura normalizada no altera el registro mock original", () => {
  const original = createMockReading();

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  reading.measurements.soilMoisture = 999;
  reading.quality.ph = "invalid";

  assert.equal(
    original.measurements.soilMoisture,
    29.8
  );

  assert.equal(
    original.quality.ph,
    "valid"
  );
});

// ========================================
// INTEGRACIÓN CON ARCHIVOS MOCK ORIGINALES
// ========================================

test("Normaliza la última medición del proveedor mock real", async () => {
  const provider = await createMockProvider({
    now: new Date("2026-12-04T18:00:00Z")
  });

  const original = await provider.getLatest("soil");

  const reading = normalizeSoilReading(
    original,
    "mock"
  );

  assert.equal(reading.source, "mock");
  assert.equal(reading.stationId, "soil-01");

  assert.equal(
    Object.keys(reading.measurements).length,
    7
  );

  assert.deepEqual(
    reading.measurements,
    original.measurements
  );

  assert.deepEqual(
    reading.quality,
    original.quality
  );
});

test("Normaliza los 2016 registros originales de suelo", async () => {
  const now = new Date("2026-12-04T18:00:00Z");

  const provider = await createMockProvider({
    now
  });

  const records = [];

  // Dividir el historial en consultas de un día
  // para respetar el límite máximo del proveedor.
  for (let day = 0; day < 7; day++) {
    const to = new Date(
      now.getTime() - day * 86400000
    );

    const from = new Date(
      to.getTime() - 86400000
    );

    records.push(
      ...await provider.getHistory("soil", {
        from: from.toISOString(),
        to: to.toISOString(),
        limit: 1000
      })
    );
  }

  assert.equal(records.length, 2016);

  const normalized = records.map((record) =>
    normalizeSoilReading(record, "mock")
  );

  for (const reading of normalized) {
    assert.equal(reading.source, "mock");

    assert.equal(
      Object.keys(reading.measurements).length,
      7
    );

    assert.deepEqual(
      Object.keys(reading.quality).sort(),
      [...SOIL_VARIABLES].sort()
    );

    for (const variable of SOIL_VARIABLES) {
      assert.ok(
        ["valid", "missing", "invalid"].includes(
          reading.quality[variable]
        )
      );

      if (reading.quality[variable] === "valid") {
        assert.ok(
          Number.isFinite(
            reading.measurements[variable]
          )
        );
      } else {
        assert.equal(
          reading.measurements[variable],
          null
        );
      }
    }
  }
});