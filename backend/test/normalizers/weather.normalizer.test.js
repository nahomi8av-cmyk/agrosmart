import test from "node:test";
import assert from "node:assert/strict";

import { readFile } from "node:fs/promises";

import {
  normalizeWeatherReading
} from "../../src/normalizers/weather.normalizer.js";

import {
  ProviderError
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// DATOS AUXILIARES
// ========================================

const VARIABLES = [
  "airTemperature",
  "airHumidity",
  "windSpeed",
  "windDirection",
  "rainfall",
  "luminosity"
];

const COLUMNS = {
  airTemperature: "temperatura",
  airHumidity: "humedad",
  windSpeed: "wind_speed",
  windDirection: "wind_direction",
  rainfall: "rainfall",
  luminosity: "luminosidad"
};

const EXPECTED_UNITS = {
  airTemperature: "°C",
  airHumidity: "%",
  windSpeed: "km/h",
  windDirection: "°",
  rainfall: "mm",
  luminosity: "lx"
};

const EXPECTED_MEASUREMENTS = {
  airTemperature: 24.22,
  airHumidity: 52.66,
  windSpeed: 10.3,
  windDirection: 270,
  rainfall: 1.2,
  luminosity: 0.07
};

const EXPECTED_TIMESTAMP =
  "2026-12-05T02:08:20.463Z";

function createRawReading(overrides = {}) {
  return {
    id: 670,
    created_at: "2026-12-05T02:08:20.463087+00:00",

    temperatura: 24.22,
    humedad: 52.66,

    wind_speed: 10.3,
    wind_direction: 270,

    rainfall: 1.2,
    rainfall_last_hour: 2.5,
    rainfall_last_day: 8.2,

    luminosidad: 0.07,

    ...overrides
  };
}

function createMockReading(overrides = {}) {
  return {
    id: "weather-mock-0001",
    stationId: "weather-01",
    stationType: "weather",

    measuredAt: "2026-12-02T14:00:00.000Z",
    receivedAt: "2026-12-02T14:00:03.000Z",

    source: "mock",

    measurements: {
      airTemperature: 22.7,
      airHumidity: 70.4,
      windSpeed: 10.3,
      windDirection: 60,
      rainfall: 0,
      luminosity: 37397
    },

    units: {
      ...EXPECTED_UNITS
    },

    quality: Object.fromEntries(
      VARIABLES.map((variable) => [
        variable,
        "valid"
      ])
    ),

    metadata: {
      rainfallMode: "interval",
      rainfallPeriodSeconds: 300,
      rainfallLastHour: 0,
      rainfallLastDay: 0,
      rainfallAccumulationUnit: "mm",
      rainfallLastHourComplete: true,
      rainfallLastDayComplete: true
    },

    ...overrides
  };
}

function assertWeatherError(code, source) {
  return (error) => {
    assert.ok(error instanceof ProviderError);

    assert.equal(error.code, code);
    assert.equal(error.stationType, "weather");

    if (source !== undefined) {
      assert.equal(error.source, source);
    }

    return true;
  };
}

function assertMeasurement(
  reading,
  variable,
  value,
  quality
) {
  assert.equal(
    reading.measurements[variable],
    value
  );

  assert.equal(
    reading.quality[variable],
    quality
  );

  assert.equal(
    reading.units[variable],
    EXPECTED_UNITS[variable]
  );
}

// ========================================
// VALIDACIÓN DE LA FUENTE
// ========================================

for (const source of [
  undefined,
  null,
  "",
  "unknown",
  "SUPABASE",
  "MOCK",
  123
]) {
  test(`Rechaza fuente incorrecta: ${String(source)}`, () => {
    assert.throws(
      () => normalizeWeatherReading(
        createRawReading(),
        source
      ),

      assertWeatherError(
        "INVALID_CONFIGURATION"
      )
    );
  });
}

// ========================================
// VALIDACIÓN DEL REGISTRO
// ========================================

for (const source of ["mock", "supabase"]) {
  for (const record of [
    null,
    undefined,
    [],
    "invalid",
    123,
    true
  ]) {
    test(`Rechaza registro incorrecto ${String(record)} en ${source}`, () => {
      assert.throws(
        () => normalizeWeatherReading(
          record,
          source
        ),

        assertWeatherError(
          "INVALID_DATA",
          source
        )
      );
    });
  }
}

// ========================================
// NORMALIZACIÓN SUPABASE
// ========================================

test("Normaliza un registro meteorológico completo", () => {
  const reading = normalizeWeatherReading(
    createRawReading(),
    "supabase"
  );

  assert.equal(
    reading.id,
    "weather-supabase-670"
  );

  assert.equal(
    reading.stationId,
    "weather-01"
  );

  assert.equal(
    reading.stationType,
    "weather"
  );

  assert.equal(
    reading.source,
    "supabase"
  );

  assert.deepEqual(
    reading.measurements,
    EXPECTED_MEASUREMENTS
  );

  assert.deepEqual(
    reading.units,
    EXPECTED_UNITS
  );

  assert.ok(
    Object.values(reading.quality)
      .every((quality) => quality === "valid")
  );
});

test("Incluye exactamente las seis variables meteorológicas", () => {
  const reading = normalizeWeatherReading(
    createRawReading(),
    "supabase"
  );

  for (const property of [
    "measurements",
    "units",
    "quality"
  ]) {
    assert.deepEqual(
      Object.keys(reading[property]).sort(),
      [...VARIABLES].sort()
    );
  }
});

for (const variable of VARIABLES) {
  test(`Mapea correctamente ${COLUMNS[variable]} a ${variable}`, () => {
    const reading = normalizeWeatherReading(
      createRawReading(),
      "supabase"
    );

    assertMeasurement(
      reading,
      variable,
      EXPECTED_MEASUREMENTS[variable],
      "valid"
    );
  });
}

test("No incluye las columnas originales en la lectura normalizada", () => {
  const reading = normalizeWeatherReading(
    createRawReading(),
    "supabase"
  );

  for (const column of [
    "created_at",
    "temperatura",
    "humedad",
    "wind_speed",
    "wind_direction",
    "rainfall_last_hour",
    "rainfall_last_day",
    "luminosidad"
  ]) {
    assert.equal(
      Object.hasOwn(reading, column),
      false
    );
  }
});

// ========================================
// IDENTIFICADORES SUPABASE
// ========================================

for (const id of [
  1,
  670,
  "670",
  Number.MAX_SAFE_INTEGER,
  "9223372036854775807"
]) {
  test(`Normaliza el identificador ${id} como string`, () => {
    const reading = normalizeWeatherReading(
      createRawReading({ id }),
      "supabase"
    );

    assert.equal(
      reading.id,
      `weather-supabase-${id}`
    );

    assert.equal(typeof reading.id, "string");
  });
}

for (const id of [
  null,
  undefined,
  0,
  -1,
  1.5,
  NaN,
  Infinity,
  Number.MAX_SAFE_INTEGER + 1,
  "",
  "abc",
  "-1",
  "0",
  "1.5",
  true,
  {}
]) {
  test(`Rechaza identificador Supabase incorrecto: ${String(id)}`, () => {
    assert.throws(
      () => normalizeWeatherReading(
        createRawReading({ id }),
        "supabase"
      ),

      assertWeatherError(
        "INVALID_DATA",
        "supabase"
      )
    );
  });
}

// ========================================
// FECHAS SUPABASE
// ========================================

test("Utiliza created_at como aproximación de measuredAt y receivedAt", () => {
  const reading = normalizeWeatherReading(
    createRawReading(),
    "supabase"
  );

  assert.equal(
    reading.measuredAt,
    EXPECTED_TIMESTAMP
  );

  assert.equal(
    reading.receivedAt,
    EXPECTED_TIMESTAMP
  );

  assert.equal(
    reading.metadata.timestampBasis,
    "received_at"
  );

  assert.equal(
    reading.metadata.measuredAtEstimated,
    true
  );
});

test("Normaliza fechas con desplazamiento horario a UTC", () => {
  const reading = normalizeWeatherReading(
    createRawReading({
      created_at: "2026-12-04T20:08:20.463-06:00"
    }),

    "supabase"
  );

  assert.equal(
    reading.measuredAt,
    EXPECTED_TIMESTAMP
  );

  assert.equal(
    reading.receivedAt,
    EXPECTED_TIMESTAMP
  );
});

for (const created_at of [
  null,
  undefined,
  "",
  " ",
  "invalid-date",
  "2026-12-05",
  "2026-12-05T02:08:20",
  "2026-13-05T02:08:20Z",
  123456,
  true,
  {}
]) {
  test(`Rechaza fecha Supabase incorrecta: ${String(created_at)}`, () => {
    assert.throws(
      () => normalizeWeatherReading(
        createRawReading({ created_at }),
        "supabase"
      ),

      assertWeatherError(
        "INVALID_DATA",
        "supabase"
      )
    );
  });
}

test("No sustituye una fecha antigua por la fecha actual", () => {
  const timestamp =
    "2020-01-01T00:00:00.000Z";

  const reading = normalizeWeatherReading(
    createRawReading({
      created_at: timestamp
    }),

    "supabase"
  );

  assert.equal(
    reading.measuredAt,
    timestamp
  );

  assert.equal(
    reading.receivedAt,
    timestamp
  );
});

// ========================================
// MEDICIONES FALTANTES E INVÁLIDAS
// ========================================

for (const variable of VARIABLES) {
  const column = COLUMNS[variable];

  for (const value of [null, undefined]) {
    test(`Normaliza ${variable} faltante: ${String(value)}`, () => {
      const reading = normalizeWeatherReading(
        createRawReading({
          [column]: value
        }),

        "supabase"
      );

      assertMeasurement(
        reading,
        variable,
        null,
        "missing"
      );

      assert.equal(
        reading.metadata.ambiguousZeroVariables
          .includes(variable),
        false
      );
    });
  }

  for (const value of [
    NaN,
    Infinity,
    -Infinity,
    "10",
    "0",
    "",
    true,
    false,
    [],
    {}
  ]) {
    test(`Rechaza ${variable} con valor incorrecto ${typeof value}:${String(value)}`, () => {
      const reading = normalizeWeatherReading(
        createRawReading({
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

  test(`Conserva las otras variables cuando ${variable} es inválida`, () => {
    const reading = normalizeWeatherReading(
      createRawReading({
        [column]: "invalid"
      }),

      "supabase"
    );

    for (const otherVariable of VARIABLES) {
      if (otherVariable === variable) {
        continue;
      }

      assertMeasurement(
        reading,
        otherVariable,
        EXPECTED_MEASUREMENTS[otherVariable],
        "valid"
      );
    }
  });
}

// ========================================
// LÍMITES TÉCNICOS
// ========================================

const boundaryCases = [
  // Temperatura ambiental.
  ["airTemperature", -273.16, null, "invalid"],
  ["airTemperature", -273.15, -273.15, "valid"],
  ["airTemperature", -10, -10, "valid"],
  ["airTemperature", 45, 45, "valid"],

  // Humedad ambiental.
  ["airHumidity", -0.01, null, "invalid"],
  ["airHumidity", 0.01, 0.01, "valid"],
  ["airHumidity", 50, 50, "valid"],
  ["airHumidity", 100, 100, "valid"],
  ["airHumidity", 100.01, null, "invalid"],

  // Velocidad del viento.
  ["windSpeed", -0.01, null, "invalid"],
  ["windSpeed", 0.01, 0.01, "valid"],
  ["windSpeed", 50, 50, "valid"],

  // Dirección del viento.
  ["windDirection", -1, null, "invalid"],
  ["windDirection", 0.01, 0.01, "valid"],
  ["windDirection", 90, 90, "valid"],
  ["windDirection", 180, 180, "valid"],
  ["windDirection", 270, 270, "valid"],
  ["windDirection", 359.99, 359.99, "valid"],
  ["windDirection", 360, 0, "valid"],
  ["windDirection", 360.01, null, "invalid"],

  // Precipitación.
  ["rainfall", -0.01, null, "invalid"],
  ["rainfall", 0.01, 0.01, "valid"],
  ["rainfall", 100, 100, "valid"],

  // Luminosidad.
  ["luminosity", -0.01, null, "invalid"],
  ["luminosity", 0.01, 0.01, "valid"],
  ["luminosity", 100000, 100000, "valid"]
];

for (const [
  variable,
  original,
  expected,
  quality
] of boundaryCases) {
  test(`Valida límite de ${variable}: ${original}`, () => {
    const reading = normalizeWeatherReading(
      createRawReading({
        [COLUMNS[variable]]: original
      }),

      "supabase"
    );

    assertMeasurement(
      reading,
      variable,
      expected,
      quality
    );
  });
}

// ========================================
// CEROS AMBIGUOS DE SUPABASE
// ========================================

for (const variable of VARIABLES) {
  for (const zero of [0, -0]) {
    test(`Identifica cero ambiguo en ${variable}: ${Object.is(zero, -0) ? "-0" : "0"}`, () => {
      const reading = normalizeWeatherReading(
        createRawReading({
          [COLUMNS[variable]]: zero
        }),

        "supabase"
      );

      assertMeasurement(
        reading,
        variable,
        null,
        "invalid"
      );

      assert.deepEqual(
        reading.metadata.ambiguousZeroVariables,
        [variable]
      );
    });
  }
}

test("Identifica todas las variables cuando contienen ceros ambiguos", () => {
  const overrides = Object.fromEntries(
    Object.values(COLUMNS)
      .map((column) => [column, 0])
  );

  const reading = normalizeWeatherReading(
    createRawReading(overrides),
    "supabase"
  );

  for (const variable of VARIABLES) {
    assertMeasurement(
      reading,
      variable,
      null,
      "invalid"
    );
  }

  assert.deepEqual(
    [...reading.metadata.ambiguousZeroVariables].sort(),
    [...VARIABLES].sort()
  );
});

test("Conserva una lista vacía cuando no existen ceros ambiguos", () => {
  const reading = normalizeWeatherReading(
    createRawReading(),
    "supabase"
  );

  assert.deepEqual(
    reading.metadata.ambiguousZeroVariables,
    []
  );
});

test("No confunde una dirección convertida de 360 grados con un cero ambiguo", () => {
  const reading = normalizeWeatherReading(
    createRawReading({
      wind_direction: 360
    }),

    "supabase"
  );

  assertMeasurement(
    reading,
    "windDirection",
    0,
    "valid"
  );

  assert.equal(
    reading.metadata.ambiguousZeroVariables
      .includes("windDirection"),
    false
  );
});

// ========================================
// ACUMULADOS DE PRECIPITACIÓN
// ========================================

test("Conserva los acumulados de precipitación originales", () => {
  const reading = normalizeWeatherReading(
    createRawReading(),
    "supabase"
  );

  assert.equal(
    reading.metadata.rainfallLastHour,
    2.5
  );

  assert.equal(
    reading.metadata.rainfallLastDay,
    8.2
  );

  assert.equal(
    reading.metadata.rainfallAccumulationUnit,
    "mm"
  );
});

test("Identifica el modo de precipitación real como unknown", () => {
  const reading = normalizeWeatherReading(
    createRawReading(),
    "supabase"
  );

  assert.equal(
    reading.metadata.rainfallMode,
    "unknown"
  );
});

test("No establece un intervalo de precipitación sin confirmación", () => {
  const reading = normalizeWeatherReading(
    createRawReading(),
    "supabase"
  );

  assert.equal(
    Object.hasOwn(
      reading.metadata,
      "rainfallPeriodSeconds"
    ),
    false
  );
});

test("No calcula nuevamente los acumulados de precipitación", () => {
  const reading = normalizeWeatherReading(
    createRawReading({
      rainfall: 50,
      rainfall_last_hour: 5,
      rainfall_last_day: 12
    }),

    "supabase"
  );

  assert.equal(
    reading.measurements.rainfall,
    50
  );

  assert.equal(
    reading.metadata.rainfallLastHour,
    5
  );

  assert.equal(
    reading.metadata.rainfallLastDay,
    12
  );
});

const accumulationColumns = {
  rainfallLastHour: "rainfall_last_hour",
  rainfallLastDay: "rainfall_last_day"
};

for (const [variable, column] of Object.entries(
  accumulationColumns
)) {
  for (const value of [0.01, 2.5, 100]) {
    test(`Conserva acumulado ${variable}: ${value}`, () => {
      const reading = normalizeWeatherReading(
        createRawReading({
          [column]: value
        }),

        "supabase"
      );

      assert.equal(
        reading.metadata[variable],
        value
      );
    });
  }

  for (const value of [0, -0]) {
    test(`Identifica cero ambiguo en ${variable}: ${Object.is(value, -0) ? "-0" : "0"}`, () => {
      const reading = normalizeWeatherReading(
        createRawReading({
          [column]: value
        }),

        "supabase"
      );

      assert.equal(
        reading.metadata[variable],
        null
      );

      assert.deepEqual(
        reading.metadata.ambiguousZeroVariables,
        [variable]
      );
    });
  }

  for (const value of [
    null,
    undefined,
    -1,
    -0.01,
    NaN,
    Infinity,
    -Infinity,
    "2.5",
    "0",
    true,
    false,
    {},
    []
  ]) {
    test(`Normaliza acumulado incorrecto ${variable}: ${typeof value}:${String(value)}`, () => {
      const reading = normalizeWeatherReading(
        createRawReading({
          [column]: value
        }),

        "supabase"
      );

      assert.equal(
        reading.metadata[variable],
        null
      );

      assert.equal(
        reading.metadata.ambiguousZeroVariables
          .includes(variable),
        false
      );
    });
  }
}

test("Identifica simultáneamente ceros ambiguos en mediciones y acumulados", () => {
  const reading = normalizeWeatherReading(
    createRawReading({
      wind_speed: 0,
      rainfall: 0,
      rainfall_last_hour: 0,
      rainfall_last_day: 0
    }),

    "supabase"
  );

  assert.deepEqual(
    reading.metadata.ambiguousZeroVariables,
    [
      "windSpeed",
      "rainfall",
      "rainfallLastHour",
      "rainfallLastDay"
    ]
  );

  assert.equal(
    reading.metadata.rainfallLastHour,
    null
  );

  assert.equal(
    reading.metadata.rainfallLastDay,
    null
  );
});

test("Los acumulados no se incluyen como variables principales", () => {
  const reading = normalizeWeatherReading(
    createRawReading(),
    "supabase"
  );

  for (const property of [
    "measurements",
    "units",
    "quality"
  ]) {
    for (const variable of [
      "rainfallLastHour",
      "rainfallLastDay"
    ]) {
      assert.equal(
        Object.hasOwn(
          reading[property],
          variable
        ),
        false
      );
    }
  }
});

// ========================================
// NORMALIZACIÓN MOCK
// ========================================

test("Conserva un registro mock válido", () => {
  const original = createMockReading();

  const reading = normalizeWeatherReading(
    original,
    "mock"
  );

  assert.deepEqual(reading, original);
});

test("Conserva el identificador original de mock", () => {
  const reading = normalizeWeatherReading(
    createMockReading({
      id: "weather-mock-custom"
    }),

    "mock"
  );

  assert.equal(
    reading.id,
    "weather-mock-custom"
  );
});

test("Conserva fechas diferentes de medición y recepción", () => {
  const original = createMockReading();

  const reading = normalizeWeatherReading(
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

  assert.notEqual(
    reading.measuredAt,
    reading.receivedAt
  );
});

test("Permite receivedAt nulo en registros mock", () => {
  const reading = normalizeWeatherReading(
    createMockReading({
      receivedAt: null
    }),

    "mock"
  );

  assert.equal(reading.receivedAt, null);
});

test("Conserva los metadatos de precipitación mock", () => {
  const original = createMockReading();

  const reading = normalizeWeatherReading(
    original,
    "mock"
  );

  assert.deepEqual(
    reading.metadata,
    original.metadata
  );
});

test("No incorpora automáticamente metadatos exclusivos de Supabase en mock", () => {
  const reading = normalizeWeatherReading(
    createMockReading(),
    "mock"
  );

  for (const property of [
    "timestampBasis",
    "measuredAtEstimated",
    "ambiguousZeroVariables"
  ]) {
    assert.equal(
      Object.hasOwn(
        reading.metadata,
        property
      ),
      false
    );
  }
});

// ========================================
// CEROS VÁLIDOS DE MOCK
// ========================================

for (const variable of VARIABLES) {
  test(`Conserva cero válido en mock para ${variable}`, () => {
    const original = createMockReading();

    original.measurements[variable] = 0;
    original.quality[variable] = "valid";

    const reading = normalizeWeatherReading(
      original,
      "mock"
    );

    assertMeasurement(
      reading,
      variable,
      0,
      "valid"
    );
  });
}

test("Conserva los seis ceros válidos simultáneamente en mock", () => {
  const original = createMockReading();

  for (const variable of VARIABLES) {
    original.measurements[variable] = 0;
    original.quality[variable] = "valid";
  }

  const reading = normalizeWeatherReading(
    original,
    "mock"
  );

  for (const variable of VARIABLES) {
    assertMeasurement(
      reading,
      variable,
      0,
      "valid"
    );
  }
});

test("Conserva los acumulados mock iguales a cero", () => {
  const reading = normalizeWeatherReading(
    createMockReading(),
    "mock"
  );

  assert.equal(
    reading.metadata.rainfallLastHour,
    0
  );

  assert.equal(
    reading.metadata.rainfallLastDay,
    0
  );

  assert.equal(
    reading.metadata.rainfallLastHourComplete,
    true
  );

  assert.equal(
    reading.metadata.rainfallLastDayComplete,
    true
  );
});

// ========================================
// CALIDAD DE LOS REGISTROS MOCK
// ========================================

for (const variable of VARIABLES) {
  for (const quality of ["missing", "invalid"]) {
    test(`Respeta calidad original ${quality} para ${variable}`, () => {
      const original = createMockReading();

      original.quality[variable] = quality;

      const reading = normalizeWeatherReading(
        original,
        "mock"
      );

      assertMeasurement(
        reading,
        variable,
        null,
        quality
      );
    });
  }

  test(`Identifica valores mock nulos en ${variable}`, () => {
    const original = createMockReading();

    original.measurements[variable] = null;

    const reading = normalizeWeatherReading(
      original,
      "mock"
    );

    assertMeasurement(
      reading,
      variable,
      null,
      "missing"
    );
  });

  test(`Identifica calidad desconocida en ${variable}`, () => {
    const original = createMockReading();

    original.quality[variable] = "unknown";

    const reading = normalizeWeatherReading(
      original,
      "mock"
    );

    assertMeasurement(
      reading,
      variable,
      null,
      "invalid"
    );
  });

  test(`Rechaza unidades incompatibles para ${variable}`, () => {
    const original = createMockReading();

    original.units[variable] = "incorrect-unit";

    const reading = normalizeWeatherReading(
      original,
      "mock"
    );

    assertMeasurement(
      reading,
      variable,
      null,
      "invalid"
    );
  });

  test(`Rechaza unidades ausentes para ${variable}`, () => {
    const original = createMockReading();

    delete original.units[variable];

    const reading = normalizeWeatherReading(
      original,
      "mock"
    );

    assertMeasurement(
      reading,
      variable,
      null,
      "invalid"
    );
  });
}

test("Normaliza una dirección mock de 360 grados", () => {
  const original = createMockReading();

  original.measurements.windDirection = 360;

  const reading = normalizeWeatherReading(
    original,
    "mock"
  );

  assertMeasurement(
    reading,
    "windDirection",
    0,
    "valid"
  );
});

test("No convierte una dirección mock inválida en válida", () => {
  const original = createMockReading();

  original.measurements.windDirection = 360;
  original.quality.windDirection = "invalid";

  const reading = normalizeWeatherReading(
    original,
    "mock"
  );

  assertMeasurement(
    reading,
    "windDirection",
    null,
    "invalid"
  );
});

// ========================================
// ESTRUCTURA DE LOS REGISTROS MOCK
// ========================================

const invalidMockStructures = [
  { id: null },
  { id: 123 },
  { id: "" },
  { id: " " },

  { stationId: "soil-01" },
  { stationId: null },

  { stationType: "soil" },
  { stationType: undefined },

  { source: "supabase" },
  { source: undefined },

  { measurements: null },
  { measurements: [] },
  { measurements: "invalid" },

  { units: null },
  { units: [] },

  { quality: null },
  { quality: [] },

  { measuredAt: null },
  { measuredAt: "invalid-date" },

  { receivedAt: "invalid-date" },
  { receivedAt: undefined }
];

for (const [index, overrides] of
  invalidMockStructures.entries()
) {
  test(`Rechaza estructura mock incorrecta ${index + 1}`, () => {
    assert.throws(
      () => normalizeWeatherReading(
        createMockReading(overrides),
        "mock"
      ),

      assertWeatherError(
        "INVALID_DATA",
        "mock"
      )
    );
  });
}

test("Permite registros mock sin metadata", () => {
  const original = createMockReading();

  delete original.metadata;

  const reading = normalizeWeatherReading(
    original,
    "mock"
  );

  assert.equal(
    Object.hasOwn(reading, "metadata"),
    false
  );
});

// ========================================
// INTEGRIDAD DE LOS REGISTROS
// ========================================

test("No modifica el registro original de Supabase", () => {
  const original = createRawReading({
    wind_speed: 0,
    wind_direction: 360,
    rainfall: 0
  });

  const copy = structuredClone(original);

  normalizeWeatherReading(
    original,
    "supabase"
  );

  assert.deepEqual(original, copy);
});

test("No modifica el registro original de mock", () => {
  const original = createMockReading();

  const copy = structuredClone(original);

  normalizeWeatherReading(
    original,
    "mock"
  );

  assert.deepEqual(original, copy);
});

test("Los metadatos mock normalizados son independientes del original", () => {
  const original = createMockReading();

  const reading = normalizeWeatherReading(
    original,
    "mock"
  );

  reading.metadata.rainfallLastHour = 100;

  assert.equal(
    original.metadata.rainfallLastHour,
    0
  );
});

test("Las mediciones normalizadas son independientes del registro mock original", () => {
  const original = createMockReading();

  const reading = normalizeWeatherReading(
    original,
    "mock"
  );

  reading.measurements.airTemperature = 100;

  assert.equal(
    original.measurements.airTemperature,
    22.7
  );
});

test("Cada normalización genera metadatos independientes", () => {
  const original = createRawReading({
    rainfall: 0
  });

  const first = normalizeWeatherReading(
    original,
    "supabase"
  );

  const second = normalizeWeatherReading(
    original,
    "supabase"
  );

  first.metadata.ambiguousZeroVariables.push(
    "airTemperature"
  );

  assert.deepEqual(
    second.metadata.ambiguousZeroVariables,
    ["rainfall"]
  );
});

// ========================================
// INTEGRACIÓN CON DATOS MOCK ORIGINALES
// ========================================

test("Normaliza los 2016 registros meteorológicos originales sin perder información", async () => {
  const file = new URL(
    "../../../database/mock/weather.json",
    import.meta.url
  );

  const content = await readFile(
    file,
    "utf8"
  );

  const records = JSON.parse(content);

  assert.equal(records.length, 2016);

  for (const original of records) {
    const reading = normalizeWeatherReading(
      original,
      "mock"
    );

    assert.equal(
      reading.id,
      original.id
    );

    assert.equal(
      reading.stationId,
      "weather-01"
    );

    assert.equal(
      reading.stationType,
      "weather"
    );

    assert.equal(
      reading.source,
      "mock"
    );

    assert.deepEqual(
      reading.units,
      EXPECTED_UNITS
    );

    assert.deepEqual(
      reading.measurements,
      original.measurements
    );

    assert.deepEqual(
      reading.quality,
      original.quality
    );

    assert.deepEqual(
      reading.metadata,
      original.metadata
    );

    assert.equal(
      reading.measuredAt,
      new Date(
        original.measuredAt
      ).toISOString()
    );

    assert.equal(
      reading.receivedAt,
      original.receivedAt === null
        ? null
        : new Date(
            original.receivedAt
          ).toISOString()
    );

    for (const variable of VARIABLES) {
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