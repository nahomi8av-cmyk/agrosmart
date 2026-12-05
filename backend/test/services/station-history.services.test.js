import test from "node:test";
import assert from "node:assert/strict";

import {
  createSoilService
} from "../../src/services/soil.service.js";

import {
  createWeatherService
} from "../../src/services/weather.service.js";

import {
  createSoilRepository
} from "../../src/repositories/soil.repository.js";

import {
  createWeatherRepository
} from "../../src/repositories/weather.repository.js";

import {
  createMockProvider
} from "../../src/repositories/providers/mock.provider.js";

import {
  ValidationError
} from "../../src/utils/validators.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const NOW = new Date(
  "2026-12-05T12:00:00.000Z"
);

const STATIONS = [
  {
    stationType: "soil",
    stationId: "soil-01",
    variables: 7,
    createService: createSoilService,
    createRepository: createSoilRepository
  },

  {
    stationType: "weather",
    stationId: "weather-01",
    variables: 6,
    createService: createWeatherService,
    createRepository: createWeatherRepository
  }
];

// ========================================
// REPOSITORIO SIMULADO
// ========================================

function createFixture(
  station,
  {
    source = "supabase",
    latest = null,
    history = {
      records: [],
      truncated: false
    },
    latestError = null,
    historyError = null,
    supportsHistory = true
  } = {}
) {
  const calls = [];

  const repository = {
    source,

    async getLatest() {
      calls.push({
        method: "getLatest"
      });

      if (latestError) {
        throw latestError;
      }

      return latest;
    }
  };

  if (supportsHistory) {
    repository.getHistoryPage =
      async (query) => {
        calls.push({
          method: "getHistoryPage",
          query
        });

        if (historyError) {
          throw historyError;
        }

        return history;
      };
  }

  const service =
    station.createService({
      repository,
      maxAgeSeconds: 600,

      nowFn: () => new Date(NOW)
    });

  return {
    service,
    repository,
    calls
  };
}

// ========================================
// INTERFAZ PÚBLICA
// ========================================

for (const station of STATIONS) {
  const prefix = station.stationType;

  for (const source of [
    "mock",
    "supabase"
  ]) {
    test(`${prefix}/${source}: expone ambas operaciones`, () => {
      const { service, calls } =
        createFixture(station, {
          source
        });

      assert.equal(service.source, source);

      assert.equal(
        typeof service.getLatestSnapshot,
        "function"
      );

      assert.equal(
        typeof service.getHistory,
        "function"
      );

      assert.equal(
        Object.isFrozen(service),
        true
      );

      assert.equal(calls.length, 0);
    });
  }

  // ========================================
  // INDEPENDENCIA DE OPERACIONES
  // ========================================

  test(`${prefix}: latest no consulta el historial`, async () => {
    const { service, calls } =
      createFixture(station);

    const result =
      await service.getLatestSnapshot();

    assert.equal(
      result.availability.status,
      "unavailable"
    );

    assert.deepEqual(calls, [
      {
        method: "getLatest"
      }
    ]);
  });

  test(`${prefix}: history no consulta latest`, async () => {
    const { service, calls } =
      createFixture(station);

    const result =
      await service.getHistory();

    assert.equal(
      result.meta.returnedCount,
      0
    );

    assert.deepEqual(calls, [
      {
        method: "getHistoryPage",

        query: {
          from: "2026-12-04T12:00:00.000Z",
          to: NOW.toISOString(),
          limit: 500
        }
      }
    ]);
  });

  test(`${prefix}: mantiene independientes las consultas sucesivas`, async () => {
    const { service, calls } =
      createFixture(station);

    await service.getLatestSnapshot();

    await service.getHistory({
      period: "7d",
      limit: 100
    });

    await service.getLatestSnapshot();

    await service.getHistory({
      period: "30d",
      limit: 1000
    });

    assert.deepEqual(
      calls.map((call) => call.method),

      [
        "getLatest",
        "getHistoryPage",
        "getLatest",
        "getHistoryPage"
      ]
    );

    assert.equal(
      calls[1].query.limit,
      100
    );

    assert.equal(
      calls[3].query.limit,
      1000
    );

    assert.equal(
      calls[1].query.from,
      "2026-11-28T12:00:00.000Z"
    );

    assert.equal(
      calls[3].query.from,
      "2026-11-05T12:00:00.000Z"
    );
  });

  // ========================================
  // DELEGACIÓN DE PARÁMETROS
  // ========================================

  const validCases = [
    [
      {},
      "24h",
      "2026-12-04T12:00:00.000Z",
      500
    ],

    [
      { period: "7d", limit: "100" },
      "7d",
      "2026-11-28T12:00:00.000Z",
      100
    ],

    [
      { period: "30d", limit: 1000 },
      "30d",
      "2026-11-05T12:00:00.000Z",
      1000
    ],

    [
      {
        period: "custom",
        from: "2026-12-04T06:00:00-06:00",
        to: "2026-12-05T06:00:00-06:00",
        limit: "10"
      },
      "custom",
      "2026-12-04T12:00:00.000Z",
      10
    ]
  ];

  for (const [
    query,
    period,
    from,
    limit
  ] of validCases) {
    test(`${prefix}: delega periodo ${period}`, async () => {
      const { service, calls } =
        createFixture(station);

      const result =
        await service.getHistory(query);

      assert.equal(
        result.data.stationType,
        prefix
      );

      assert.equal(
        result.meta.period,
        period
      );

      assert.equal(
        result.meta.from,
        from
      );

      assert.equal(
        result.meta.limit,
        limit
      );

      assert.equal(
        result.meta.generatedAt,
        NOW.toISOString()
      );

      assert.deepEqual(calls, [
        {
          method: "getHistoryPage",

          query: {
            from,
            to: NOW.toISOString(),
            limit
          }
        }
      ]);
    });
  }

  // ========================================
  // PARÁMETROS INCORRECTOS
  // ========================================

  const invalidCases = [
    [
      { period: "invalid" },
      "INVALID_PARAMETER"
    ],

    [
      { limit: 1001 },
      "INVALID_PARAMETER"
    ],

    [
      { period: "custom" },
      "INVALID_PARAMETER"
    ],

    [
      {
        period: "custom",
        from: "invalid",
        to: NOW.toISOString()
      },
      "INVALID_DATE_RANGE"
    ]
  ];

  for (const [query, code] of invalidCases) {
    test(`${prefix}: propaga validación ${JSON.stringify(query)}`, async () => {
      const { service, calls } =
        createFixture(station);

      await assert.rejects(
        () => service.getHistory(query),

        (error) =>
          error instanceof ValidationError &&
          error.code === code
      );

      assert.equal(calls.length, 0);
    });
  }

  // ========================================
  // COMPATIBILIDAD CON REPOSITORIOS ANTERIORES
  // ========================================

  test(`${prefix}: latest funciona sin método histórico`, async () => {
    const { service, calls } =
      createFixture(station, {
        supportsHistory: false
      });

    const result =
      await service.getLatestSnapshot();

    assert.equal(
      result.availability.status,
      "unavailable"
    );

    assert.equal(calls.length, 1);
  });

  test(`${prefix}: rechaza historial cuando el repositorio no lo admite`, async () => {
    const { service, calls } =
      createFixture(station, {
        supportsHistory: false
      });

    await assert.rejects(
      () => service.getHistory(),

      (error) =>
        error instanceof ProviderError &&
        error.code === "INVALID_CONFIGURATION"
    );

    assert.equal(calls.length, 0);
  });

  // ========================================
  // PROPAGACIÓN DE ERRORES HISTÓRICOS
  // ========================================

  for (const code of Object.values(
    PROVIDER_ERROR_CODES
  )) {
    test(`${prefix}: propaga error histórico ${code}`, async () => {
      const expectedError =
        new ProviderError(
          code,
          "Error histórico simulado.",

          {
            stationType: prefix,
            source: "supabase"
          }
        );

      const { service, calls } =
        createFixture(station, {
          historyError: expectedError
        });

      await assert.rejects(
        () => service.getHistory(),

        (error) =>
          error === expectedError
      );

      assert.equal(calls.length, 1);

      assert.equal(
        calls[0].method,
        "getHistoryPage"
      );
    });
  }

  test(`${prefix}: propaga excepción histórica inesperada`, async () => {
    const expectedError =
      new Error("Error inesperado.");

    const { service } =
      createFixture(station, {
        historyError: expectedError
      });

    await assert.rejects(
      () => service.getHistory(),

      (error) =>
        error === expectedError
    );
  });

  // ========================================
  // INDEPENDENCIA DE ERRORES
  // ========================================

  test(`${prefix}: un error histórico no afecta latest`, async () => {
    const expectedError =
      new ProviderError(
        "CONNECTION_ERROR",
        "Error histórico."
      );

    const { service } =
      createFixture(station, {
        historyError: expectedError
      });

    await assert.rejects(
      () => service.getHistory(),

      (error) =>
        error === expectedError
    );

    const snapshot =
      await service.getLatestSnapshot();

    assert.equal(
      snapshot.availability.status,
      "unavailable"
    );
  });

  test(`${prefix}: un error de latest no afecta history`, async () => {
    const { service } =
      createFixture(station, {
        latestError: new ProviderError(
          "CONNECTION_ERROR",
          "Error de última medición."
        )
      });

    const snapshot =
      await service.getLatestSnapshot();

    assert.equal(
      snapshot.availability.status,
      "error"
    );

    const result =
      await service.getHistory();

    assert.equal(
      result.meta.returnedCount,
      0
    );

    assert.equal(
      result.meta.truncated,
      false
    );
  });

  test(`${prefix}: puede consultar después de una validación fallida`, async () => {
    const { service, calls } =
      createFixture(station);

    await assert.rejects(
      () => service.getHistory({
        limit: 1001
      }),

      ValidationError
    );

    const result =
      await service.getHistory({
        limit: 10
      });

    assert.equal(result.meta.limit, 10);
    assert.equal(calls.length, 1);
  });
}

// ========================================
// INTEGRACIÓN CON PROVEEDOR MOCK REAL
// ========================================

const mockProvider =
  await createMockProvider({
    now: NOW,
    latestAgeSeconds: 60
  });

const mockCases = [
  ["24h", 500, 288, false],
  ["24h", 288, 288, false],
  ["24h", 100, 100, true],
  ["7d", 500, 500, true],
  ["7d", 1000, 1000, true],
  ["30d", 1000, 1000, true]
];

for (const station of STATIONS) {
  const repository =
    station.createRepository({
      provider: mockProvider
    });

  const service =
    station.createService({
      repository,
      maxAgeSeconds: 600,

      nowFn: () => new Date(NOW)
    });

  for (const [
    period,
    limit,
    count,
    truncated
  ] of mockCases) {
    test(`${station.stationType} mock: ${period}, límite ${limit}`, async () => {
      const result =
        await service.getHistory({
          period,
          limit
        });

      assert.equal(
        result.data.stationType,
        station.stationType
      );

      assert.equal(
        result.data.records.length,
        count
      );

      assert.equal(
        result.data.statistics.length,
        station.variables
      );

      assert.equal(
        result.meta.returnedCount,
        count
      );

      assert.equal(
        result.meta.truncated,
        truncated
      );

      assert.equal(
        result.meta.source,
        "mock"
      );

      assert.equal(
        result.meta.statisticsScope,
        "returned_records"
      );

      for (const statistic of result.data.statistics) {
        assert.equal(
          statistic.validCount +
          statistic.discardedCount,

          count
        );
      }
    });
  }

  test(`${station.stationType}: conserva la última medición en el historial`, async () => {
    const snapshot =
      await service.getLatestSnapshot();

    const history =
      await service.getHistory({
        limit: 5
      });

    assert.equal(
      snapshot.availability.status,
      "available"
    );

    assert.equal(
      snapshot.availability.ageSeconds,
      60
    );

    assert.deepEqual(
      history.data.records.at(-1),
      snapshot.reading
    );
  });

  test(`${station.stationType}: periodo personalizado vacío`, async () => {
    const result =
      await service.getHistory({
        period: "custom",
        from: "2000-01-01T00:00:00Z",
        to: "2000-01-02T00:00:00Z"
      });

    assert.deepEqual(
      result.data.records,
      []
    );

    assert.deepEqual(
      result.data.statistics,
      []
    );

    assert.equal(
      result.meta.returnedCount,
      0
    );

    assert.equal(
      result.meta.truncated,
      false
    );
  });

  test(`${station.stationType}: consultas históricas concurrentes`, async () => {
    const [first, second] =
      await Promise.all([
        service.getHistory({
          period: "24h",
          limit: 100
        }),

        service.getHistory({
          period: "7d",
          limit: 500
        })
      ]);

    assert.equal(first.meta.period, "24h");
    assert.equal(first.meta.returnedCount, 100);

    assert.equal(second.meta.period, "7d");
    assert.equal(second.meta.returnedCount, 500);
  });
}

// ========================================
// CONSULTA SIMULTÁNEA ENTRE ESTACIONES
// ========================================

test("Ambas estaciones conservan historiales independientes", async () => {
  const soil = STATIONS[0];
  const weather = STATIONS[1];

  const soilService =
    soil.createService({
      repository: soil.createRepository({
        provider: mockProvider
      }),

      nowFn: () => new Date(NOW)
    });

  const weatherService =
    weather.createService({
      repository: weather.createRepository({
        provider: mockProvider
      }),

      nowFn: () => new Date(NOW)
    });

  const [soilHistory, weatherHistory] =
    await Promise.all([
      soilService.getHistory({
        period: "24h",
        limit: 500
      }),

      weatherService.getHistory({
        period: "7d",
        limit: 100
      })
    ]);

  assert.equal(
    soilHistory.data.stationType,
    "soil"
  );

  assert.equal(
    weatherHistory.data.stationType,
    "weather"
  );

  assert.equal(
    soilHistory.data.records.length,
    288
  );

  assert.equal(
    weatherHistory.data.records.length,
    100
  );

  assert.equal(
    soilHistory.meta.truncated,
    false
  );

  assert.equal(
    weatherHistory.meta.truncated,
    true
  );
});