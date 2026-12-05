import test from "node:test";
import assert from "node:assert/strict";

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

const UNITS = {
  airTemperature: "°C",
  airHumidity: "%",
  windSpeed: "km/h",
  windDirection: "°",
  rainfall: "mm",
  luminosity: "lx"
};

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

    units: { ...UNITS },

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

function createHistoryQuery(overrides = {}) {
  return {
    from: "2026-12-04T00:00:00.000Z",
    to: "2026-12-06T00:00:00.000Z",
    limit: 5,
    ...overrides
  };
}

function createTestProvider({
  source = "supabase",

  latest = source === "mock"
    ? createMockReading()
    : createRawReading(),

  history = [],
  latestError = null,
  historyError = null
} = {}) {
  const calls = [];

  const provider = {
    source,

    async getLatest(stationType) {
      calls.push({
        method: "getLatest",
        stationType
      });

      if (latestError) {
        throw latestError;
      }

      return latest;
    },

    async getHistory(stationType, query) {
      calls.push({
        method: "getHistory",
        stationType,
        query
      });

      if (historyError) {
        throw historyError;
      }

      return history;
    }
  };

  return { provider, calls };
}

function createTestRepository(options = {}) {
  const {
    provider,
    calls
  } = createTestProvider(options);

  const repository = createWeatherRepository({
    provider
  });

  return {
    repository,
    provider,
    calls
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

function assertNormalizedReading(reading, source) {
  assert.equal(typeof reading.id, "string");
  assert.equal(reading.stationId, "weather-01");
  assert.equal(reading.stationType, "weather");
  assert.equal(reading.source, source);

  assert.deepEqual(
    reading.units,
    UNITS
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
}

// ========================================
// CREACIÓN DEL REPOSITORIO
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Crea el repositorio meteorológico en modo ${source}`, () => {
    const { repository } = createTestRepository({
      source
    });

    assert.equal(repository.source, source);
    assert.equal(typeof repository.getLatest, "function");
    assert.equal(typeof repository.getHistory, "function");
  });
}

test("El repositorio meteorológico es inmutable", () => {
  const { repository } = createTestRepository();

  assert.equal(
    Object.isFrozen(repository),
    true
  );
});

test("No realiza consultas durante la inicialización", () => {
  const { calls } = createTestRepository();

  assert.equal(calls.length, 0);
});

// ========================================
// CONFIGURACIÓN INCORRECTA
// ========================================

const invalidProviders = [
  null,
  undefined,
  {},

  {
    source: "mock"
  },

  {
    source: "mock",
    getLatest: async () => null
  },

  {
    source: "mock",
    getHistory: async () => []
  },

  {
    source: "mock",
    getLatest: null,
    getHistory: async () => []
  },

  {
    source: "mock",
    getLatest: async () => null,
    getHistory: null
  },

  {
    source: "unknown",
    getLatest: async () => null,
    getHistory: async () => []
  },

  {
    getLatest: async () => null,
    getHistory: async () => []
  }
];

for (const [index, provider] of
  invalidProviders.entries()
) {
  test(`Rechaza proveedor meteorológico incorrecto ${index + 1}`, () => {
    assert.throws(
      () => createWeatherRepository({
        provider
      }),

      assertWeatherError(
        "INVALID_CONFIGURATION"
      )
    );
  });
}

// ========================================
// ÚLTIMA MEDICIÓN
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Consulta la última medición meteorológica en ${source}`, async () => {
    const {
      repository,
      calls
    } = createTestRepository({
      source
    });

    const reading = await repository.getLatest();

    assertNormalizedReading(
      reading,
      source
    );

    assert.deepEqual(calls, [
      {
        method: "getLatest",
        stationType: "weather"
      }
    ]);
  });

  test(`Devuelve null cuando ${source} no contiene registros`, async () => {
    const { repository } = createTestRepository({
      source,
      latest: null
    });

    assert.equal(
      await repository.getLatest(),
      null
    );
  });
}

test("Normaliza las seis variables de Supabase", async () => {
  const { repository } = createTestRepository();

  const reading = await repository.getLatest();

  assert.deepEqual(
    reading.measurements,
    {
      airTemperature: 24.22,
      airHumidity: 52.66,
      windSpeed: 10.3,
      windDirection: 270,
      rainfall: 1.2,
      luminosity: 0.07
    }
  );
});

test("Conserva las mediciones originales de mock", async () => {
  const original = createMockReading();

  const { repository } = createTestRepository({
    source: "mock",
    latest: original
  });

  assert.deepEqual(
    await repository.getLatest(),
    original
  );
});

test("Cada consulta solicita nuevamente la última medición", async () => {
  const {
    repository,
    calls
  } = createTestRepository();

  await repository.getLatest();
  await repository.getLatest();

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "weather"
    },
    {
      method: "getLatest",
      stationType: "weather"
    }
  ]);
});

test("No modifica el registro original del proveedor", async () => {
  const original = createRawReading({
    wind_speed: 0,
    rainfall: 0
  });

  const copy = structuredClone(original);

  const { repository } = createTestRepository({
    latest: original
  });

  await repository.getLatest();

  assert.deepEqual(original, copy);
});

// ========================================
// CALIDAD DE LAS MEDICIONES
// ========================================

test("Conserva los ceros válidos de mock", async () => {
  const original = createMockReading();

  for (const variable of VARIABLES) {
    original.measurements[variable] = 0;
  }

  const { repository } = createTestRepository({
    source: "mock",
    latest: original
  });

  const reading = await repository.getLatest();

  for (const variable of VARIABLES) {
    assert.equal(
      reading.measurements[variable],
      0
    );

    assert.equal(
      reading.quality[variable],
      "valid"
    );
  }
});

test("Normaliza los ceros ambiguos de Supabase", async () => {
  const { repository } = createTestRepository({
    latest: createRawReading({
      wind_speed: 0,
      rainfall: 0,
      rainfall_last_hour: 0,
      rainfall_last_day: 0
    })
  });

  const reading = await repository.getLatest();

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
});

test("Normaliza las mediciones faltantes", async () => {
  const { repository } = createTestRepository({
    latest: createRawReading({
      temperatura: null,
      humedad: undefined
    })
  });

  const reading = await repository.getLatest();

  for (const variable of [
    "airTemperature",
    "airHumidity"
  ]) {
    assert.equal(
      reading.measurements[variable],
      null
    );

    assert.equal(
      reading.quality[variable],
      "missing"
    );
  }
});

test("Normaliza las mediciones inválidas", async () => {
  const { repository } = createTestRepository({
    latest: createRawReading({
      humedad: 130,
      wind_direction: 361,
      luminosidad: -10
    })
  });

  const reading = await repository.getLatest();

  for (const variable of [
    "airHumidity",
    "windDirection",
    "luminosity"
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
});

test("Conserva los metadatos meteorológicos de Supabase", async () => {
  const { repository } = createTestRepository();

  const reading = await repository.getLatest();

  assert.deepEqual(
    reading.metadata,
    {
      timestampBasis: "received_at",
      measuredAtEstimated: true,
      rainfallMode: "unknown",
      rainfallLastHour: 2.5,
      rainfallLastDay: 8.2,
      rainfallAccumulationUnit: "mm",
      ambiguousZeroVariables: []
    }
  );
});

test("No sustituye las fechas antiguas por fechas actuales", async () => {
  const timestamp =
    "2020-01-01T00:00:00.000Z";

  const { repository } = createTestRepository({
    latest: createRawReading({
      created_at: timestamp
    })
  });

  const reading = await repository.getLatest();

  assert.equal(reading.measuredAt, timestamp);
  assert.equal(reading.receivedAt, timestamp);
});

// ========================================
// CONSULTAS HISTÓRICAS
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Delega los parámetros históricos al proveedor ${source}`, async () => {
    const {
      repository,
      calls
    } = createTestRepository({
      source
    });

    const query = createHistoryQuery({
      limit: 100
    });

    await repository.getHistory(query);

    assert.deepEqual(calls, [
      {
        method: "getHistory",
        stationType: "weather",
        query
      }
    ]);
  });

  test(`Devuelve historial vacío en ${source}`, async () => {
    const { repository } = createTestRepository({
      source,
      history: []
    });

    assert.deepEqual(
      await repository.getHistory(
        createHistoryQuery()
      ),
      []
    );
  });
}

test("Normaliza todos los registros históricos de Supabase", async () => {
  const { repository } = createTestRepository({
    history: [
      createRawReading({ id: 668 }),
      createRawReading({ id: 669 }),
      createRawReading({ id: 670 })
    ]
  });

  const records = await repository.getHistory(
    createHistoryQuery()
  );

  assert.equal(records.length, 3);

  for (const record of records) {
    assertNormalizedReading(
      record,
      "supabase"
    );
  }

  assert.deepEqual(
    records.map((record) => record.id),
    [
      "weather-supabase-668",
      "weather-supabase-669",
      "weather-supabase-670"
    ]
  );
});

test("Conserva el orden cronológico entregado por el proveedor", async () => {
  const { repository } = createTestRepository({
    history: [
      createRawReading({
        id: 668,
        created_at: "2026-12-05T01:58:20Z"
      }),

      createRawReading({
        id: 669,
        created_at: "2026-12-05T02:03:20Z"
      }),

      createRawReading({
        id: 670,
        created_at: "2026-12-05T02:08:20Z"
      })
    ]
  });

  const records = await repository.getHistory(
    createHistoryQuery()
  );

  assert.deepEqual(
    records.map((record) => record.measuredAt),
    [
      "2026-12-05T01:58:20.000Z",
      "2026-12-05T02:03:20.000Z",
      "2026-12-05T02:08:20.000Z"
    ]
  );
});

test("Normaliza individualmente los ceros ambiguos del historial", async () => {
  const { repository } = createTestRepository({
    history: [
      createRawReading({
        id: 669,
        rainfall: 0
      }),

      createRawReading({
        id: 670,
        rainfall: 2.5
      })
    ]
  });

  const [first, second] =
    await repository.getHistory(
      createHistoryQuery()
    );

  assert.equal(
    first.measurements.rainfall,
    null
  );

  assert.equal(
    first.quality.rainfall,
    "invalid"
  );

  assert.equal(
    second.measurements.rainfall,
    2.5
  );

  assert.equal(
    second.quality.rainfall,
    "valid"
  );
});

test("No recalcula los acumulados del historial meteorológico", async () => {
  const { repository } = createTestRepository({
    history: [
      createRawReading({
        id: 669,
        rainfall_last_hour: 2,
        rainfall_last_day: 5
      }),

      createRawReading({
        id: 670,
        rainfall_last_hour: 2,
        rainfall_last_day: 5
      })
    ]
  });

  const records = await repository.getHistory(
    createHistoryQuery()
  );

  assert.deepEqual(
    records.map(
      (record) => record.metadata.rainfallLastHour
    ),
    [2, 2]
  );

  assert.deepEqual(
    records.map(
      (record) => record.metadata.rainfallLastDay
    ),
    [5, 5]
  );
});

test("No modifica el historial original", async () => {
  const history = [
    createRawReading({ id: 669 }),
    createRawReading({ id: 670 })
  ];

  const copy = structuredClone(history);

  const { repository } = createTestRepository({
    history
  });

  await repository.getHistory(
    createHistoryQuery()
  );

  assert.deepEqual(history, copy);
});

// ========================================
// RESPUESTAS ESTRUCTURALMENTE INCORRECTAS
// ========================================

for (const history of [
  null,
  undefined,
  {},
  "invalid",
  123,
  true
]) {
  test(`Rechaza historial incorrecto: ${String(history)}`, async () => {
    const { provider } = createTestProvider();

    provider.getHistory = async () => history;

    const repository = createWeatherRepository({
      provider
    });

    await assert.rejects(
      () => repository.getHistory(
        createHistoryQuery()
      ),

      assertWeatherError(
        "INVALID_DATA",
        "supabase"
      )
    );
  });
}

for (const created_at of [
  null,
  undefined,
  "invalid-date"
]) {
  test(`Rechaza última medición sin fecha confiable: ${String(created_at)}`, async () => {
    const { repository } = createTestRepository({
      latest: createRawReading({
        created_at
      })
    });

    await assert.rejects(
      () => repository.getLatest(),

      assertWeatherError(
        "INVALID_DATA",
        "supabase"
      )
    );
  });
}

test("Rechaza una respuesta undefined del proveedor", async () => {
  const { provider } = createTestProvider();

  provider.getLatest = async () => undefined;

  const repository = createWeatherRepository({
    provider
  });

  await assert.rejects(
    () => repository.getLatest(),

    assertWeatherError(
      "INVALID_DATA",
      "supabase"
    )
  );
});

test("Rechaza el historial cuando contiene un registro sin fecha confiable", async () => {
  const { repository } = createTestRepository({
    history: [
      createRawReading({ id: 669 }),

      createRawReading({
        id: 670,
        created_at: null
      })
    ]
  });

  await assert.rejects(
    () => repository.getHistory(
      createHistoryQuery()
    ),

    assertWeatherError(
      "INVALID_DATA",
      "supabase"
    )
  );
});

// ========================================
// PROPAGACIÓN DE ERRORES
// ========================================

for (const code of [
  "CONNECTION_ERROR",
  "TIMEOUT",
  "AUTH_ERROR",
  "ACCESS_DENIED",
  "RATE_LIMIT",
  "QUERY_ERROR",
  "INVALID_DATA",
  "INVALID_CONFIGURATION"
]) {
  test(`Propaga ${code} en la última medición`, async () => {
    const expectedError = new ProviderError(
      code,
      "Error simulado.",
      {
        source: "supabase",
        stationType: "weather"
      }
    );

    const { repository } = createTestRepository({
      latestError: expectedError
    });

    await assert.rejects(
      () => repository.getLatest(),
      (error) => error === expectedError
    );
  });
}

for (const code of [
  "INVALID_QUERY",
  "CONNECTION_ERROR",
  "TIMEOUT",
  "ACCESS_DENIED",
  "INVALID_DATA"
]) {
  test(`Propaga ${code} en consultas históricas`, async () => {
    const expectedError = new ProviderError(
      code,
      "Error simulado.",
      {
        source: "supabase",
        stationType: "weather"
      }
    );

    const { repository } = createTestRepository({
      historyError: expectedError
    });

    await assert.rejects(
      () => repository.getHistory(
        createHistoryQuery()
      ),

      (error) => error === expectedError
    );
  });
}

test("Propaga excepciones inesperadas del proveedor", async () => {
  const expectedError = new Error(
    "Unexpected error"
  );

  const { repository } = createTestRepository({
    latestError: expectedError
  });

  await assert.rejects(
    () => repository.getLatest(),
    (error) => error === expectedError
  );
});

test("No consulta el historial como alternativa ante un error", async () => {
  const {
    repository,
    calls
  } = createTestRepository({
    latestError: new ProviderError(
      "CONNECTION_ERROR",
      "Error simulado."
    )
  });

  await assert.rejects(
    () => repository.getLatest()
  );

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "weather"
    }
  ]);
});

// ========================================
// INTEGRACIÓN CON EL PROVEEDOR MOCK REAL
// ========================================

async function createRealMockRepository() {
  const provider = await createDataProvider({
    config: {
      dataSource: "mock"
    }
  });

  return createWeatherRepository({
    provider
  });
}

test("Recupera la última medición del proveedor mock real", async () => {
  const repository =
    await createRealMockRepository();

  const reading = await repository.getLatest();

  assertNormalizedReading(
    reading,
    "mock"
  );

  assert.equal(
    reading.id,
    "weather-mock-2016"
  );

  assert.equal(
    reading.measurements.rainfall,
    0
  );

  assert.equal(
    reading.quality.rainfall,
    "valid"
  );
});

test("Recupera 288 registros meteorológicos en un periodo de 24 horas", async () => {
  const repository =
    await createRealMockRepository();

  const latest = await repository.getLatest();

  const end = Date.parse(latest.measuredAt) + 1;

  const records = await repository.getHistory({
    from: new Date(
      end - 86400000
    ).toISOString(),

    to: new Date(end).toISOString(),

    limit: 1000
  });

  assert.equal(records.length, 288);

  for (const record of records) {
    assertNormalizedReading(
      record,
      "mock"
    );
  }

  assert.equal(
    records.at(-1).id,
    latest.id
  );
});

test("Respeta el límite histórico con el proveedor mock real", async () => {
  const repository =
    await createRealMockRepository();

  const latest = await repository.getLatest();

  const end = Date.parse(latest.measuredAt) + 1;

  const records = await repository.getHistory({
    from: new Date(
      end - 86400000
    ).toISOString(),

    to: new Date(end).toISOString(),

    limit: 5
  });

  assert.equal(records.length, 5);

  assert.equal(
    records.at(-1).id,
    latest.id
  );

  for (let index = 1; index < records.length; index++) {
    assert.ok(
      Date.parse(records[index].measuredAt) >=
      Date.parse(records[index - 1].measuredAt)
    );
  }
});

test("Devuelve historial vacío para un periodo sin datos mock", async () => {
  const repository =
    await createRealMockRepository();

  const records = await repository.getHistory({
    from: "2000-01-01T00:00:00.000Z",
    to: "2000-01-02T00:00:00.000Z",
    limit: 5
  });

  assert.deepEqual(records, []);
});