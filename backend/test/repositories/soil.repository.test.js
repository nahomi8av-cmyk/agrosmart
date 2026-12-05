import test from "node:test";
import assert from "node:assert/strict";

import {
  createSoilRepository
} from "../../src/repositories/soil.repository.js";

import {
  createMockProvider
} from "../../src/repositories/providers/mock.provider.js";

import {
  normalizeSoilReading
} from "../../src/normalizers/soil.normalizer.js";

import {
  ProviderError
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// DATOS AUXILIARES
// ========================================

const NOW = new Date("2026-12-04T18:00:00Z");

function createSupabaseReading(overrides = {}) {
  return {
    id: 41,
    created_at: "2026-12-04T17:59:00Z",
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

function createMockReading(overrides = {}) {
  const normalized = normalizeSoilReading(
    createSupabaseReading(),
    "supabase"
  );

  const { metadata, ...reading } = normalized;

  return {
    ...reading,
    id: "soil-mock-0001",
    source: "mock",
    ...overrides
  };
}

function createTestProvider({
  source = "supabase",
  latest = createSupabaseReading(),
  history = [],
  latestError = null,
  historyError = null
} = {}) {
  const calls = {
    latest: [],
    history: []
  };

  const provider = {
    source,

    async getLatest(stationType) {
      calls.latest.push(stationType);

      if (latestError) {
        throw latestError;
      }

      return latest;
    },

    async getHistory(stationType, query) {
      calls.history.push({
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

function createHistoryQuery(overrides = {}) {
  return {
    from: "2026-12-03T18:00:00Z",
    to: "2026-12-04T18:00:00Z",
    limit: 5,
    ...overrides
  };
}

function assertProviderError(code, source) {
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

// ========================================
// CREACIÓN DEL REPOSITORIO
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Crea el repositorio en modo ${source}`, () => {
    const { provider } = createTestProvider({
      source
    });

    const repository = createSoilRepository({
      provider
    });

    assert.equal(repository.source, source);
    assert.equal(typeof repository.getLatest, "function");
    assert.equal(typeof repository.getHistory, "function");
  });
}

test("El repositorio es inmutable", () => {
  const { provider } = createTestProvider();

  const repository = createSoilRepository({
    provider
  });

  assert.equal(Object.isFrozen(repository), true);
});

test("No consulta el proveedor durante la inicialización", () => {
  const { provider, calls } = createTestProvider();

  createSoilRepository({ provider });

  assert.equal(calls.latest.length, 0);
  assert.equal(calls.history.length, 0);
});

// ========================================
// PROVEEDORES INVÁLIDOS
// ========================================

const invalidProviders = [
  null,
  undefined,
  {},
  { source: "unknown" },

  {
    source: "mock",
    async getLatest() {}
  },

  {
    source: "mock",
    async getHistory() {}
  },

  {
    source: "unknown",
    async getLatest() {},
    async getHistory() {}
  }
];

for (const [index, provider] of invalidProviders.entries()) {
  test(`Rechaza proveedor inválido ${index + 1}`, () => {
    assert.throws(
      () => createSoilRepository({ provider }),
      assertProviderError("INVALID_CONFIGURATION")
    );
  });
}

// ========================================
// ÚLTIMA MEDICIÓN
// ========================================

test("Consulta exclusivamente la estación de suelo", async () => {
  const { provider, calls } = createTestProvider();

  const repository = createSoilRepository({
    provider
  });

  await repository.getLatest();

  assert.deepEqual(calls.latest, ["soil"]);
  assert.equal(calls.history.length, 0);
});

test("Normaliza la última medición de Supabase", async () => {
  const original = createSupabaseReading();

  const { provider } = createTestProvider({
    latest: original
  });

  const repository = createSoilRepository({
    provider
  });

  const reading = await repository.getLatest();

  assert.deepEqual(
    reading,
    normalizeSoilReading(original, "supabase")
  );

  assert.equal(
    reading.measurements.electricalConductivity,
    0.605
  );

  assert.equal(reading.stationId, "soil-01");
  assert.equal(reading.source, "supabase");
});

test("Conserva la última medición mock normalizada", async () => {
  const original = createMockReading();

  const { provider } = createTestProvider({
    source: "mock",
    latest: original
  });

  const repository = createSoilRepository({
    provider
  });

  const reading = await repository.getLatest();

  assert.deepEqual(reading, original);
});

test("Devuelve null cuando no existen mediciones", async () => {
  const { provider } = createTestProvider({
    latest: null
  });

  const repository = createSoilRepository({
    provider
  });

  assert.equal(
    await repository.getLatest(),
    null
  );
});

test("Normaliza correctamente mediciones faltantes", async () => {
  const { provider } = createTestProvider({
    latest: createSupabaseReading({
      nitrogeno: null
    })
  });

  const repository = createSoilRepository({
    provider
  });

  const reading = await repository.getLatest();

  assert.equal(reading.measurements.nitrogen, null);
  assert.equal(reading.quality.nitrogen, "missing");
});

test("Normaliza correctamente mediciones inválidas", async () => {
  const { provider } = createTestProvider({
    latest: createSupabaseReading({
      humedad: 130
    })
  });

  const repository = createSoilRepository({
    provider
  });

  const reading = await repository.getLatest();

  assert.equal(reading.measurements.soilMoisture, null);
  assert.equal(reading.quality.soilMoisture, "invalid");
});

test("Conserva cero como medición válida", async () => {
  const { provider } = createTestProvider({
    latest: createSupabaseReading({
      humedad: 0,
      nitrogeno: 0,
      ec: 0
    })
  });

  const repository = createSoilRepository({
    provider
  });

  const reading = await repository.getLatest();

  for (const variable of [
    "soilMoisture",
    "nitrogen",
    "electricalConductivity"
  ]) {
    assert.equal(reading.measurements[variable], 0);
    assert.equal(reading.quality[variable], "valid");
  }
});

test("No modifica el registro original del proveedor", async () => {
  const original = createSupabaseReading();
  const copy = structuredClone(original);

  const { provider } = createTestProvider({
    latest: original
  });

  const repository = createSoilRepository({
    provider
  });

  await repository.getLatest();

  assert.deepEqual(original, copy);
});

// ========================================
// HISTORIAL
// ========================================

test("Transmite los parámetros históricos al proveedor", async () => {
  const { provider, calls } = createTestProvider();

  const repository = createSoilRepository({
    provider
  });

  const query = createHistoryQuery();

  await repository.getHistory(query);

  assert.deepEqual(calls.history, [
    {
      stationType: "soil",
      query
    }
  ]);
});

test("Normaliza todos los registros históricos de Supabase", async () => {
  const original = [
    createSupabaseReading({
      id: 39,
      created_at: "2026-12-04T17:49:00Z"
    }),

    createSupabaseReading({
      id: 40,
      created_at: "2026-12-04T17:54:00Z"
    }),

    createSupabaseReading({
      id: 41,
      created_at: "2026-12-04T17:59:00Z"
    })
  ];

  const { provider } = createTestProvider({
    history: original
  });

  const repository = createSoilRepository({
    provider
  });

  const records = await repository.getHistory(
    createHistoryQuery()
  );

  assert.deepEqual(
    records,
    original.map((record) =>
      normalizeSoilReading(record, "supabase")
    )
  );
});

test("Normaliza los registros históricos mock", async () => {
  const original = [
    createMockReading({
      id: "soil-mock-0001"
    }),

    createMockReading({
      id: "soil-mock-0002"
    })
  ];

  const { provider } = createTestProvider({
    source: "mock",
    history: original
  });

  const repository = createSoilRepository({
    provider
  });

  const records = await repository.getHistory(
    createHistoryQuery()
  );

  assert.deepEqual(records, original);
});

test("Conserva el orden cronológico del proveedor", async () => {
  const { provider } = createTestProvider({
    history: [
      createSupabaseReading({
        id: 39,
        created_at: "2026-12-04T17:49:00Z"
      }),

      createSupabaseReading({
        id: 40,
        created_at: "2026-12-04T17:54:00Z"
      }),

      createSupabaseReading({
        id: 41,
        created_at: "2026-12-04T17:59:00Z"
      })
    ]
  });

  const repository = createSoilRepository({
    provider
  });

  const records = await repository.getHistory(
    createHistoryQuery()
  );

  assert.deepEqual(
    records.map((record) => record.id),
    [
      "soil-supabase-39",
      "soil-supabase-40",
      "soil-supabase-41"
    ]
  );
});

test("Devuelve un arreglo vacío cuando no hay historial", async () => {
  const { provider } = createTestProvider({
    history: []
  });

  const repository = createSoilRepository({
    provider
  });

  assert.deepEqual(
    await repository.getHistory(
      createHistoryQuery()
    ),
    []
  );
});

for (const history of [null, {}, "invalid", 123]) {
  test(`Rechaza historial con estructura ${String(history)}`, async () => {
    const { provider } = createTestProvider({
      history
    });

    const repository = createSoilRepository({
      provider
    });

    await assert.rejects(
      () => repository.getHistory(
        createHistoryQuery()
      ),
      assertProviderError(
        "INVALID_DATA",
        "supabase"
      )
    );
  });
}

test("Rechaza un historial con registros estructuralmente incorrectos", async () => {
  const { provider } = createTestProvider({
    history: [
      createSupabaseReading(),
      createSupabaseReading({
        id: 42,
        created_at: "invalid-date"
      })
    ]
  });

  const repository = createSoilRepository({
    provider
  });

  await assert.rejects(
    () => repository.getHistory(
      createHistoryQuery()
    ),
    assertProviderError(
      "INVALID_DATA",
      "supabase"
    )
  );
});

// ========================================
// MANEJO DE ERRORES
// ========================================

test("Propaga errores de conexión de la última medición", async () => {
  const expectedError = new ProviderError(
    "CONNECTION_ERROR",
    "Error simulado.",
    {
      source: "supabase",
      stationType: "soil",
      retryable: true
    }
  );

  const { provider } = createTestProvider({
    latestError: expectedError
  });

  const repository = createSoilRepository({
    provider
  });

  await assert.rejects(
    () => repository.getLatest(),
    (error) => error === expectedError
  );
});

test("Propaga errores durante una consulta histórica", async () => {
  const expectedError = new ProviderError(
    "TIMEOUT",
    "Tiempo de espera agotado.",
    {
      source: "supabase",
      stationType: "soil",
      retryable: true
    }
  );

  const { provider } = createTestProvider({
    historyError: expectedError
  });

  const repository = createSoilRepository({
    provider
  });

  await assert.rejects(
    () => repository.getHistory(
      createHistoryQuery()
    ),
    (error) => error === expectedError
  );
});

test("Propaga errores estructurales del normalizador", async () => {
  const { provider } = createTestProvider({
    latest: createSupabaseReading({
      device_id: "SENSOR_01"
    })
  });

  const repository = createSoilRepository({
    provider
  });

  await assert.rejects(
    () => repository.getLatest(),
    assertProviderError(
      "INVALID_DATA",
      "supabase"
    )
  );
});

test("No oculta excepciones inesperadas", async () => {
  const expectedError = new Error(
    "Unexpected error"
  );

  const { provider } = createTestProvider({
    latestError: expectedError
  });

  const repository = createSoilRepository({
    provider
  });

  await assert.rejects(
    () => repository.getLatest(),
    (error) => error === expectedError
  );
});

// ========================================
// INTEGRACIÓN CON EL PROVEEDOR MOCK REAL
// ========================================

test("Consulta la última medición del proveedor mock real", async () => {
  const provider = await createMockProvider({
    now: NOW
  });

  const repository = createSoilRepository({
    provider
  });

  const reading = await repository.getLatest();

  assert.equal(reading.source, "mock");
  assert.equal(reading.stationId, "soil-01");

  assert.equal(
    Object.keys(reading.measurements).length,
    7
  );

  assert.equal(
    Date.parse(reading.measuredAt),
    NOW.getTime() - 60000
  );
});

test("Consulta 288 mediciones mock de las últimas 24 horas", async () => {
  const provider = await createMockProvider({
    now: NOW
  });

  const repository = createSoilRepository({
    provider
  });

  const records = await repository.getHistory(
    createHistoryQuery({ limit: 1000 })
  );

  assert.equal(records.length, 288);

  for (const record of records) {
    assert.equal(record.source, "mock");
    assert.equal(record.stationType, "soil");
  }
});

test("Respeta el límite de registros del proveedor mock", async () => {
  const provider = await createMockProvider({
    now: NOW
  });

  const repository = createSoilRepository({
    provider
  });

  const records = await repository.getHistory(
    createHistoryQuery({ limit: 5 })
  );

  assert.equal(records.length, 5);
});

test("Mantiene el orden cronológico del historial mock real", async () => {
  const provider = await createMockProvider({
    now: NOW
  });

  const repository = createSoilRepository({
    provider
  });

  const records = await repository.getHistory(
    createHistoryQuery({ limit: 100 })
  );

  for (let index = 1; index < records.length; index++) {
    assert.ok(
      Date.parse(records[index].measuredAt) >=
      Date.parse(records[index - 1].measuredAt)
    );
  }
});

test("Propaga la validación de parámetros del proveedor mock", async () => {
  const provider = await createMockProvider({
    now: NOW
  });

  const repository = createSoilRepository({
    provider
  });

  await assert.rejects(
    () => repository.getHistory(
      createHistoryQuery({ limit: 0 })
    ),
    assertProviderError(
      "INVALID_QUERY",
      "mock"
    )
  );
});