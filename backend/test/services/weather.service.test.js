import test from "node:test";
import assert from "node:assert/strict";

import {
  createWeatherService
} from "../../src/services/weather.service.js";

import {
  createWeatherRepository
} from "../../src/repositories/weather.repository.js";

import {
  createDataProvider
} from "../../src/repositories/providers/provider.factory.js";

import {
  ProviderError
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const NOW = "2026-12-05T06:00:00.000Z";

const MAX_AGE_SECONDS = 600;

const VARIABLES = [
  "airTemperature",
  "airHumidity",
  "windSpeed",
  "windDirection",
  "rainfall",
  "luminosity"
];

// ========================================
// DATOS AUXILIARES
// ========================================

function createReading(
  ageSeconds = 60,
  overrides = {}
) {
  const measuredAt = new Date(
    Date.parse(NOW) -
    Math.round(ageSeconds * 1000)
  ).toISOString();

  return {
    id: "weather-supabase-670",
    stationId: "weather-01",
    stationType: "weather",

    measuredAt,
    receivedAt: measuredAt,

    source: "supabase",

    measurements: {
      airTemperature: 24.22,
      airHumidity: 52.66,
      windSpeed: 10.3,
      windDirection: 270,
      rainfall: 1.2,
      luminosity: 0.07
    },

    units: {
      airTemperature: "°C",
      airHumidity: "%",
      windSpeed: "km/h",
      windDirection: "°",
      rainfall: "mm",
      luminosity: "lx"
    },

    quality: Object.fromEntries(
      VARIABLES.map((variable) => [
        variable,
        "valid"
      ])
    ),

    metadata: {
      timestampBasis: "received_at",
      measuredAtEstimated: true,
      rainfallMode: "unknown",
      rainfallLastHour: 2.5,
      rainfallLastDay: 8.2,
      rainfallAccumulationUnit: "mm",
      ambiguousZeroVariables: []
    },

    ...overrides
  };
}

function createTestRepository({
  source = "supabase",
  latest = createReading(60, { source }),
  error = null
} = {}) {
  const calls = [];

  const repository = {
    source,

    async getLatest() {
      calls.push("getLatest");

      if (error) {
        throw error;
      }

      return latest;
    }
  };

  return { repository, calls };
}

function createTestService({
  maxAgeSeconds = MAX_AGE_SECONDS,
  nowFn = () => new Date(NOW),
  ...repositoryOptions
} = {}) {
  const {
    repository,
    calls
  } = createTestRepository(
    repositoryOptions
  );

  const service = createWeatherService({
    repository,
    maxAgeSeconds,
    nowFn
  });

  return {
    service,
    repository,
    calls
  };
}

function assertConfigurationError(error) {
  assert.ok(error instanceof ProviderError);

  assert.equal(
    error.code,
    "INVALID_CONFIGURATION"
  );

  assert.equal(
    error.stationType,
    "weather"
  );

  return true;
}

function assertEmptySnapshot(
  snapshot,
  status,
  maxAgeSeconds = MAX_AGE_SECONDS
) {
  assert.equal(snapshot.reading, null);

  assert.deepEqual(
    snapshot.availability,
    {
      stationId: "weather-01",
      status,
      lastMeasuredAt: null,
      checkedAt: NOW,
      ageSeconds: null,
      maxAgeSeconds
    }
  );
}

// ========================================
// CREACIÓN DEL SERVICIO
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Crea el servicio meteorológico en modo ${source}`, () => {
    const { service } = createTestService({
      source
    });

    assert.equal(service.source, source);

    assert.equal(
      typeof service.getLatestSnapshot,
      "function"
    );
  });
}

test("El servicio meteorológico es inmutable", () => {
  const { service } = createTestService();

  assert.equal(
    Object.isFrozen(service),
    true
  );
});

test("No consulta el repositorio durante su creación", () => {
  const { calls } = createTestService();

  assert.equal(calls.length, 0);
});

test("Utiliza 600 segundos como límite predeterminado", async () => {
  const { repository } = createTestRepository();

  const service = createWeatherService({
    repository,

    nowFn: () => new Date(NOW)
  });

  const snapshot =
    await service.getLatestSnapshot();

  assert.equal(
    snapshot.availability.maxAgeSeconds,
    600
  );
});

// ========================================
// CONFIGURACIÓN INCORRECTA
// ========================================

const invalidRepositories = [
  null,
  undefined,
  {},
  { source: "mock" },

  {
    source: "mock",
    getLatest: null
  },

  {
    source: "unknown",
    getLatest: async () => null
  },

  {
    getLatest: async () => null
  }
];

for (const [index, repository] of
  invalidRepositories.entries()
) {
  test(`Rechaza repositorio incorrecto ${index + 1}`, () => {
    assert.throws(
      () => createWeatherService({
        repository
      }),

      assertConfigurationError
    );
  });
}

for (const maxAgeSeconds of [
  null,
  0,
  -1,
  1.5,
  NaN,
  Infinity,
  "600",
  true,
  Number.MAX_SAFE_INTEGER + 1
]) {
  test(`Rechaza límite de antigüedad incorrecto: ${String(maxAgeSeconds)}`, () => {
    const { repository } =
      createTestRepository();

    assert.throws(
      () => createWeatherService({
        repository,
        maxAgeSeconds
      }),

      assertConfigurationError
    );
  });
}

for (const nowFn of [
  null,
  123,
  "invalid",
  {}
]) {
  test(`Rechaza función de tiempo incorrecta: ${String(nowFn)}`, () => {
    const { repository } =
      createTestRepository();

    assert.throws(
      () => createWeatherService({
        repository,
        nowFn
      }),

      assertConfigurationError
    );
  });
}

for (const invalidDate of [
  null,
  undefined,
  "2026-12-05T06:00:00Z",
  123,
  new Date("invalid-date")
]) {
  test(`Rechaza fecha de verificación incorrecta: ${String(invalidDate)}`, async () => {
    const { service } = createTestService({
      nowFn: () => invalidDate
    });

    await assert.rejects(
      () => service.getLatestSnapshot(),
      assertConfigurationError
    );
  });
}

// ========================================
// CONSTRUCCIÓN DEL STATION SNAPSHOT
// ========================================

test("Construye un StationSnapshot meteorológico completo", async () => {
  const reading = createReading(60);

  const { service } = createTestService({
    latest: reading
  });

  const snapshot =
    await service.getLatestSnapshot();

  assert.deepEqual(
    snapshot,
    {
      reading,

      availability: {
        stationId: "weather-01",
        status: "available",
        lastMeasuredAt: reading.measuredAt,
        checkedAt: NOW,
        ageSeconds: 60,
        maxAgeSeconds: 600
      }
    }
  );
});

test("El snapshot contiene exclusivamente reading y availability", async () => {
  const { service } = createTestService();

  const snapshot =
    await service.getLatestSnapshot();

  assert.deepEqual(
    Object.keys(snapshot).sort(),
    ["reading", "availability"].sort()
  );
});

test("Consulta el repositorio una sola vez por snapshot", async () => {
  const {
    service,
    calls
  } = createTestService();

  await service.getLatestSnapshot();

  assert.deepEqual(
    calls,
    ["getLatest"]
  );
});

test("Cada solicitud de snapshot consulta nuevamente el repositorio", async () => {
  const {
    service,
    calls
  } = createTestService();

  await service.getLatestSnapshot();
  await service.getLatestSnapshot();

  assert.deepEqual(
    calls,
    ["getLatest", "getLatest"]
  );
});

// ========================================
// ANTIGÜEDAD Y DISPONIBILIDAD
// ========================================

const ageCases = [
  [0, "available"],
  [0.001, "available"],
  [1, "available"],
  [60, "available"],
  [299, "available"],
  [300, "available"],
  [599, "available"],
  [599.999, "available"],
  [600, "available"],
  [600.001, "stale"],
  [601, "stale"],
  [900, "stale"],
  [1800, "stale"],
  [86400, "stale"]
];

for (const [ageSeconds, status] of ageCases) {
  test(`Determina disponibilidad para una antigüedad de ${ageSeconds} segundos`, async () => {
    const reading = createReading(ageSeconds);

    const { service } = createTestService({
      latest: reading
    });

    const snapshot =
      await service.getLatestSnapshot();

    assert.equal(
      snapshot.availability.status,
      status
    );

    assert.equal(
      snapshot.availability.ageSeconds,
      ageSeconds
    );

    assert.equal(
      snapshot.availability.lastMeasuredAt,
      reading.measuredAt
    );

    assert.deepEqual(
      snapshot.reading,
      reading
    );
  });
}

const configurableAgeCases = [
  [120, 60, "available"],
  [120, 120, "available"],
  [120, 121, "stale"],
  [120, 300, "stale"],
  [900, 600, "available"],
  [900, 900, "available"],
  [900, 901, "stale"],
  [3600, 1800, "available"]
];

for (const [
  maxAgeSeconds,
  ageSeconds,
  expectedStatus
] of configurableAgeCases) {
  test(`Respeta límite ${maxAgeSeconds} con antigüedad ${ageSeconds}`, async () => {
    const { service } = createTestService({
      maxAgeSeconds,

      latest: createReading(ageSeconds)
    });

    const snapshot =
      await service.getLatestSnapshot();

    assert.equal(
      snapshot.availability.maxAgeSeconds,
      maxAgeSeconds
    );

    assert.equal(
      snapshot.availability.status,
      expectedStatus
    );

    assert.equal(
      snapshot.availability.ageSeconds,
      ageSeconds
    );
  });
}

test("Calcula la antigüedad desde measuredAt y no desde receivedAt", async () => {
  const reading = createReading(300, {
    receivedAt: NOW
  });

  const { service } = createTestService({
    latest: reading
  });

  const snapshot =
    await service.getLatestSnapshot();

  assert.equal(
    snapshot.availability.ageSeconds,
    300
  );
});

test("Obtiene checkedAt después de finalizar la consulta", async () => {
  const calls = [];

  const repository = {
    source: "supabase",

    async getLatest() {
      calls.push("repository");

      return createReading(60);
    }
  };

  const service = createWeatherService({
    repository,

    nowFn() {
      calls.push("clock");

      return new Date(NOW);
    }
  });

  await service.getLatestSnapshot();

  assert.deepEqual(
    calls,
    ["repository", "clock"]
  );
});

test("Consulta el reloj una sola vez por snapshot exitoso", async () => {
  let clockCalls = 0;

  const { service } = createTestService({
    nowFn() {
      clockCalls++;

      return new Date(NOW);
    }
  });

  await service.getLatestSnapshot();

  assert.equal(clockCalls, 1);
});

// ========================================
// AUSENCIA DE REGISTROS
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Devuelve unavailable cuando ${source} no contiene registros`, async () => {
    const { service } = createTestService({
      source,
      latest: null
    });

    const snapshot =
      await service.getLatestSnapshot();

    assertEmptySnapshot(
      snapshot,
      "unavailable"
    );
  });
}

test("Conserva el límite personalizado cuando no existen registros", async () => {
  const { service } = createTestService({
    latest: null,
    maxAgeSeconds: 900
  });

  const snapshot =
    await service.getLatestSnapshot();

  assertEmptySnapshot(
    snapshot,
    "unavailable",
    900
  );
});

// ========================================
// CALIDAD INDEPENDIENTE DE DISPONIBILIDAD
// ========================================

for (const quality of [
  "missing",
  "invalid"
]) {
  test(`Una lectura reciente con todas las variables ${quality} continúa disponible`, async () => {
    const reading = createReading(60);

    for (const variable of VARIABLES) {
      reading.measurements[variable] = null;
      reading.quality[variable] = quality;
    }

    const { service } = createTestService({
      latest: reading
    });

    const snapshot =
      await service.getLatestSnapshot();

    assert.equal(
      snapshot.availability.status,
      "available"
    );

    assert.deepEqual(
      snapshot.reading,
      reading
    );
  });
}

test("Conserva las mediciones faltantes e inválidas en una lectura reciente", async () => {
  const reading = createReading(60);

  reading.measurements.airTemperature = null;
  reading.quality.airTemperature = "missing";

  reading.measurements.airHumidity = null;
  reading.quality.airHumidity = "invalid";

  const { service } = createTestService({
    latest: reading
  });

  const snapshot =
    await service.getLatestSnapshot();

  assert.equal(
    snapshot.availability.status,
    "available"
  );

  assert.deepEqual(
    snapshot.reading,
    reading
  );
});

test("Una lectura desactualizada conserva su calidad original", async () => {
  const reading = createReading(1800);

  reading.measurements.rainfall = null;
  reading.quality.rainfall = "invalid";

  const { service } = createTestService({
    latest: reading
  });

  const snapshot =
    await service.getLatestSnapshot();

  assert.equal(
    snapshot.availability.status,
    "stale"
  );

  assert.deepEqual(
    snapshot.reading,
    reading
  );
});

test("Conserva los metadatos de ceros ambiguos", async () => {
  const reading = createReading(60);

  reading.measurements.windSpeed = null;
  reading.quality.windSpeed = "invalid";

  reading.metadata.rainfallLastHour = null;

  reading.metadata.ambiguousZeroVariables = [
    "windSpeed",
    "rainfallLastHour"
  ];

  const { service } = createTestService({
    latest: reading
  });

  const snapshot =
    await service.getLatestSnapshot();

  assert.deepEqual(
    snapshot.reading.metadata,
    reading.metadata
  );

  assert.equal(
    snapshot.reading.measurements.windSpeed,
    null
  );
});

test("No modifica los acumulados de precipitación", async () => {
  const { service } = createTestService();

  const snapshot =
    await service.getLatestSnapshot();

  assert.equal(
    snapshot.reading.metadata.rainfallLastHour,
    2.5
  );

  assert.equal(
    snapshot.reading.metadata.rainfallLastDay,
    8.2
  );
});

test("Conserva la identificación de fechas estimadas", async () => {
  const { service } = createTestService();

  const snapshot =
    await service.getLatestSnapshot();

  assert.equal(
    snapshot.reading.metadata.timestampBasis,
    "received_at"
  );

  assert.equal(
    snapshot.reading.metadata.measuredAtEstimated,
    true
  );

  assert.equal(
    snapshot.reading.metadata.rainfallMode,
    "unknown"
  );
});

test("No modifica la lectura recibida del repositorio", async () => {
  const reading = createReading();

  const copy = structuredClone(reading);

  const { service } = createTestService({
    latest: reading
  });

  await service.getLatestSnapshot();

  assert.deepEqual(reading, copy);
});

// ========================================
// LECTURAS INCORRECTAS
// ========================================

const invalidReadings = [
  {
    name: "undefined",
    reading: undefined
  },

  {
    name: "arreglo",
    reading: []
  },

  {
    name: "cadena",
    reading: "invalid"
  },

  {
    name: "objeto vacío",
    reading: {}
  },

  {
    name: "estación incorrecta",
    reading: createReading(60, {
      stationId: "soil-01"
    })
  },

  {
    name: "fecha nula",
    reading: createReading(60, {
      measuredAt: null
    })
  },

  {
    name: "fecha inexistente",
    reading: createReading(60, {
      measuredAt: undefined
    })
  },

  {
    name: "fecha inválida",
    reading: createReading(60, {
      measuredAt: "invalid-date"
    })
  }
];

for (const item of invalidReadings) {
  test(`Devuelve error ante lectura incorrecta: ${item.name}`, async () => {
    const { repository } = createTestRepository();

    repository.getLatest = async () =>
      item.reading;

    const service = createWeatherService({
      repository,

      nowFn: () => new Date(NOW)
    });

    const snapshot =
      await service.getLatestSnapshot();

    assertEmptySnapshot(
      snapshot,
      "error"
    );
  });
}

for (const ageSeconds of [
  -0.001,
  -1,
  -60,
  -1800
]) {
  test(`Rechaza medición futura con antigüedad ${ageSeconds}`, async () => {
    const { service } = createTestService({
      latest: createReading(ageSeconds)
    });

    const snapshot =
      await service.getLatestSnapshot();

    assertEmptySnapshot(
      snapshot,
      "error"
    );
  });
}

// ========================================
// ERRORES CONTROLADOS DEL PROVEEDOR
// ========================================

for (const code of [
  "CONNECTION_ERROR",
  "TIMEOUT",
  "AUTH_ERROR",
  "ACCESS_DENIED",
  "RATE_LIMIT",
  "QUERY_ERROR",
  "INVALID_DATA",
  "FILE_NOT_FOUND"
]) {
  test(`Convierte ${code} en disponibilidad error`, async () => {
    const { service } = createTestService({
      error: new ProviderError(
        code,
        "Error simulado.",
        {
          source: "supabase",
          stationType: "weather"
        }
      )
    });

    const snapshot =
      await service.getLatestSnapshot();

    assertEmptySnapshot(
      snapshot,
      "error"
    );
  });
}

test("Conserva el límite de antigüedad ante errores", async () => {
  const { service } = createTestService({
    maxAgeSeconds: 1200,

    error: new ProviderError(
      "CONNECTION_ERROR",
      "Error simulado."
    )
  });

  const snapshot =
    await service.getLatestSnapshot();

  assertEmptySnapshot(
    snapshot,
    "error",
    1200
  );
});

test("No expone información interna del proveedor", async () => {
  const privateValue =
    "private-api-key-example";

  const { service } = createTestService({
    error: new ProviderError(
      "AUTH_ERROR",
      `Invalid key: ${privateValue}`
    )
  });

  const snapshot =
    await service.getLatestSnapshot();

  assert.equal(
    JSON.stringify(snapshot)
      .includes(privateValue),
    false
  );
});

test("No realiza consultas adicionales ante errores", async () => {
  const {
    service,
    calls
  } = createTestService({
    error: new ProviderError(
      "CONNECTION_ERROR",
      "Error simulado."
    )
  });

  await service.getLatestSnapshot();

  assert.deepEqual(
    calls,
    ["getLatest"]
  );
});

// ========================================
// EXCEPCIONES NO CONTROLADAS
// ========================================

test("Propaga errores de configuración del proveedor", async () => {
  const expectedError = new ProviderError(
    "INVALID_CONFIGURATION",
    "Configuración incorrecta."
  );

  const { service } = createTestService({
    error: expectedError
  });

  await assert.rejects(
    () => service.getLatestSnapshot(),
    (error) => error === expectedError
  );
});

for (const expectedError of [
  new Error("Unexpected error"),
  new TypeError("Unexpected type error"),
  new RangeError("Unexpected range error")
]) {
  test(`Propaga excepción del repositorio: ${expectedError.name}`, async () => {
    const { service } = createTestService({
      error: expectedError
    });

    await assert.rejects(
      () => service.getLatestSnapshot(),
      (error) => error === expectedError
    );
  });
}

test("Propaga excepciones inesperadas del reloj", async () => {
  const expectedError = new Error(
    "Clock error"
  );

  const { service } = createTestService({
    nowFn() {
      throw expectedError;
    }
  });

  await assert.rejects(
    () => service.getLatestSnapshot(),
    (error) => error === expectedError
  );
});

// ========================================
// INTEGRACIÓN CON EL REPOSITORIO REAL
// ========================================

function createRawReading(overrides = {}) {
  return {
    id: 670,
    created_at: "2026-12-05T05:59:00.000Z",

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

function createIntegratedService(rawReading) {
  const provider = {
    source: "supabase",

    async getLatest(stationType) {
      assert.equal(
        stationType,
        "weather"
      );

      return rawReading;
    },

    async getHistory() {
      return [];
    }
  };

  const repository = createWeatherRepository({
    provider
  });

  return createWeatherService({
    repository,

    nowFn: () => new Date(NOW)
  });
}

test("Integra el repositorio y normalizador meteorológico", async () => {
  const service = createIntegratedService(
    createRawReading()
  );

  const snapshot =
    await service.getLatestSnapshot();

  assert.equal(
    snapshot.reading.id,
    "weather-supabase-670"
  );

  assert.equal(
    snapshot.reading.measurements.airTemperature,
    24.22
  );

  assert.equal(
    snapshot.availability.status,
    "available"
  );

  assert.equal(
    snapshot.availability.ageSeconds,
    60
  );
});

test("Integra correctamente la política de ceros ambiguos", async () => {
  const service = createIntegratedService(
    createRawReading({
      wind_speed: 0,
      rainfall: 0,
      rainfall_last_hour: 0,
      rainfall_last_day: 0
    })
  );

  const snapshot =
    await service.getLatestSnapshot();

  const { reading } = snapshot;

  for (const variable of [
    "windSpeed",
    "rainfall"
  ]) {
    assert.equal(
      reading.measurements[variable],
      null
    );

    assert.equal(
      reading.quality[variable],
      "invalid"
    );
  }

  assert.equal(
    reading.metadata.rainfallLastHour,
    null
  );

  assert.equal(
    reading.metadata.rainfallLastDay,
    null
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
    snapshot.availability.status,
    "available"
  );
});

test("Integra la conversión de dirección de 360 grados", async () => {
  const service = createIntegratedService(
    createRawReading({
      wind_direction: 360
    })
  );

  const snapshot =
    await service.getLatestSnapshot();

  assert.equal(
    snapshot.reading.measurements.windDirection,
    0
  );

  assert.equal(
    snapshot.reading.quality.windDirection,
    "valid"
  );
});

test("Controla registros Supabase sin fecha confiable", async () => {
  const service = createIntegratedService(
    createRawReading({
      created_at: null
    })
  );

  const snapshot =
    await service.getLatestSnapshot();

  assertEmptySnapshot(
    snapshot,
    "error"
  );
});

test("Integra correctamente la ausencia de registros", async () => {
  const service = createIntegratedService(null);

  const snapshot =
    await service.getLatestSnapshot();

  assertEmptySnapshot(
    snapshot,
    "unavailable"
  );
});

// ========================================
// INTEGRACIÓN CON EL PROVEEDOR MOCK REAL
// ========================================

test("Construye un snapshot con el proveedor mock real", async () => {
  const provider = await createDataProvider({
    config: {
      dataSource: "mock"
    },

    mockOptions: {
      now: new Date(NOW),
      latestAgeSeconds: 60
    }
  });

  const repository = createWeatherRepository({
    provider
  });

  const service = createWeatherService({
    repository,

    nowFn: () => new Date(NOW)
  });

  const snapshot =
    await service.getLatestSnapshot();

  assert.equal(service.source, "mock");

  assert.equal(
    snapshot.reading.id,
    "weather-mock-2016"
  );

  assert.equal(
    snapshot.reading.source,
    "mock"
  );

  assert.equal(
    snapshot.availability.status,
    "available"
  );

  assert.equal(
    snapshot.availability.ageSeconds,
    60
  );

  assert.equal(
    Object.keys(
      snapshot.reading.measurements
    ).length,
    6
  );

  assert.equal(
    snapshot.reading.measurements.rainfall,
    0
  );

  assert.equal(
    snapshot.reading.quality.rainfall,
    "valid"
  );

  assert.equal(
    snapshot.reading.metadata.rainfallMode,
    "interval"
  );

  assert.equal(
    snapshot.reading.metadata.rainfallPeriodSeconds,
    300
  );
});