import assert from "node:assert/strict";

import {
  createHistoryService
} from "../src/services/history.service.js";

import {
  createMockProvider
} from "../src/repositories/providers/mock.provider.js";

import {
  createSoilRepository
} from "../src/repositories/soil.repository.js";

import {
  createWeatherRepository
} from "../src/repositories/weather.repository.js";

import {
  calculateStatistics
} from "../src/services/statistics.service.js";

import {
  ValidationError
} from "../src/utils/validators.js";

import {
  ProviderError
} from "../src/repositories/providers/provider.error.js";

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
    createRepository: createSoilRepository
  },

  {
    stationType: "weather",
    stationId: "weather-01",
    variables: 6,
    createRepository: createWeatherRepository
  }
];

// ========================================
// REPOSITORIO SIMULADO
// ========================================

function createTestRepository({
  source = "supabase",

  result = {
    records: [],
    truncated: false
  },

  error = null
} = {}) {
  const calls = [];

  const repository = {
    source,

    async getHistoryPage(query) {
      calls.push(query);

      if (error) {
        throw error;
      }

      return result;
    }
  };

  return {
    repository,
    calls
  };
}

// ========================================
// VALIDAR RESULTADO HISTÓRICO
// ========================================

function assertHistoryResult(
  result,
  {
    stationType,
    source,
    period,
    limit,
    count,
    truncated
  }
) {
  const {
    data,
    meta
  } = result;

  assert.deepEqual(
    Object.keys(result).sort(),

    ["data", "meta"].sort()
  );

  assert.deepEqual(
    Object.keys(data).sort(),

    [
      "stationType",
      "records",
      "statistics"
    ].sort()
  );

  assert.deepEqual(
    Object.keys(meta).sort(),

    [
      "source",
      "generatedAt",
      "period",
      "from",
      "to",
      "limit",
      "returnedCount",
      "truncated",
      "statisticsScope"
    ].sort()
  );

  assert.equal(
    data.stationType,
    stationType
  );

  assert.equal(
    data.records.length,
    count
  );

  assert.equal(
    meta.source,
    source
  );

  assert.equal(
    meta.period,
    period
  );

  assert.equal(
    meta.limit,
    limit
  );

  assert.equal(
    meta.returnedCount,
    count
  );

  assert.equal(
    meta.truncated,
    truncated
  );

  assert.equal(
    meta.statisticsScope,
    "returned_records"
  );

  assert.ok(
    Date.parse(meta.from) <
    Date.parse(meta.to)
  );

  assert.equal(
    meta.generatedAt,
    NOW.toISOString()
  );

  // Verificar alcance de estadísticas.
  assert.deepEqual(
    data.statistics,

    calculateStatistics({
      stationType,

      records: data.records
    })
  );

  for (const statistic of data.statistics) {
    assert.equal(
      statistic.validCount +
      statistic.discardedCount,

      count
    );
  }

  // Verificar pertenencia al intervalo.
  for (const record of data.records) {
    const timestamp = Date.parse(
      record.measuredAt
    );

    assert.ok(
      timestamp >= Date.parse(meta.from)
    );

    assert.ok(
      timestamp < Date.parse(meta.to)
    );

    assert.equal(
      record.stationType,
      stationType
    );

    assert.equal(
      record.source,
      source
    );
  }

  // Verificar orden cronológico.
  for (
    let index = 1;
    index < data.records.length;
    index++
  ) {
    assert.ok(
      Date.parse(
        data.records[index].measuredAt
      ) >=

      Date.parse(
        data.records[index - 1].measuredAt
      )
    );
  }
}

// ========================================
// PROGRAMA PRINCIPAL
// ========================================

async function main() {
  const results = [];

  async function execute(name, fn) {
    try {
      const details = await fn();

      results.push({
        escenario: name,
        resultado: "CORRECTO",
        detalles: details ?? "-"
      });
    } catch (error) {
      console.error(name);
      console.error(error.message);

      results.push({
        escenario: name,
        resultado: "INCORRECTO",
        detalles: error.message
      });
    }
  }

  // ========================================
  // INTEGRACIÓN CON MOCK REAL
  // ========================================

  const provider = await createMockProvider({
    now: NOW,

    latestAgeSeconds: 60
  });

  const mockCases = [
    {
      name: "Parámetros predeterminados",

      query: {},

      period: "24h",
      limit: 500,
      count: 288,
      truncated: false
    },

    {
      name: "24 horas",

      query: {
        period: "24h",
        limit: "100"
      },

      period: "24h",
      limit: 100,
      count: 100,
      truncated: true
    },

    {
      name: "7 días",

      query: {
        period: "7d"
      },

      period: "7d",
      limit: 500,
      count: 500,
      truncated: true
    },

    {
      name: "30 días",

      query: {
        period: "30d",
        limit: "1000"
      },

      period: "30d",
      limit: 1000,
      count: 1000,
      truncated: true
    },

    {
      name: "Periodo personalizado",

      query: {
        period: "custom",
        from: "2026-12-05T11:00:00Z",
        to: "2026-12-05T12:00:00Z"
      },

      period: "custom",
      limit: 500,
      count: 12,
      truncated: false
    },

    {
      name: "Periodo vacío",

      query: {
        period: "custom",
        from: "2000-01-01T00:00:00Z",
        to: "2000-01-02T00:00:00Z"
      },

      period: "custom",
      limit: 500,
      count: 0,
      truncated: false
    }
  ];

  for (const station of STATIONS) {
    const repository =
      station.createRepository({
        provider
      });

    const historyService =
      createHistoryService({
        stationType: station.stationType,
        repository,

        nowFn: () => new Date(NOW)
      });

    for (const scenario of mockCases) {
      await execute(
        `${station.stationType} - ${scenario.name}`,

        async () => {
          const result =
            await historyService.getHistory(
              scenario.query
            );

          assertHistoryResult(
            result,

            {
              stationType:
                station.stationType,

              source: "mock",

              period: scenario.period,

              limit: scenario.limit,

              count: scenario.count,

              truncated:
                scenario.truncated
            }
          );

          const expectedStatistics =
            scenario.count === 0
              ? 0
              : station.variables;

          assert.equal(
            result.data.statistics.length,

            expectedStatistics
          );

          // Mostrar un ejemplo completo
          // de metadatos y estadísticas.
          if (
            scenario.name ===
            "Parámetros predeterminados"
          ) {
            console.log(
              `\n=== HISTORIAL ${station.stationType.toUpperCase()} ===`
            );

            console.dir(result.meta);

            console.table(
              result.data.statistics
            );
          }

          return (
            `${result.meta.returnedCount} registros; ` +
            `truncated=${result.meta.truncated}`
          );
        }
      );
    }
  }

  // ========================================
  // VALIDACIÓN SIN CONSULTAS
  // ========================================

  const invalidQueries = [
    [
      "Periodo incorrecto",
      { period: "year" },
      "INVALID_PARAMETER"
    ],

    [
      "Límite superior al máximo",
      { limit: "1001" },
      "INVALID_PARAMETER"
    ],

    [
      "Parámetros incompatibles",

      {
        period: "7d",
        from: "2026-12-01T00:00:00Z"
      },

      "INVALID_PARAMETER"
    ],

    [
      "Fecha incorrecta",

      {
        period: "custom",
        from: "invalid-date",
        to: NOW.toISOString()
      },

      "INVALID_DATE_RANGE"
    ],

    [
      "Periodo superior a 30 días",

      {
        period: "custom",
        from: "2026-10-01T00:00:00Z",
        to: NOW.toISOString()
      },

      "INVALID_DATE_RANGE"
    ]
  ];

  for (const [
    name,
    query,
    code
  ] of invalidQueries) {
    await execute(name, async () => {
      const {
        repository,
        calls
      } = createTestRepository();

      const service = createHistoryService({
        stationType: "weather",
        repository,

        nowFn: () => new Date(NOW)
      });

      await assert.rejects(
        () => service.getHistory(query),

        (error) => {
          assert.ok(
            error instanceof ValidationError
          );

          assert.equal(
            error.code,
            code
          );

          return true;
        }
      );

      assert.equal(calls.length, 0);

      return `${code}; 0 consultas`;
    });
  }

  // ========================================
  // DELEGACIÓN DE PARÁMETROS
  // ========================================

  await execute(
    "Delega parámetros normalizados una sola vez",

    async () => {
      const {
        repository,
        calls
      } = createTestRepository();

      const service = createHistoryService({
        stationType: "weather",
        repository,

        nowFn: () => new Date(NOW)
      });

      await service.getHistory({
        period: "7d",
        limit: "1000"
      });

      assert.deepEqual(
        calls,

        [
          {
            from:
              "2026-11-28T12:00:00.000Z",

            to:
              "2026-12-05T12:00:00.000Z",

            limit: 1000
          }
        ]
      );

      return "1 llamada al repositorio";
    }
  );

  // ========================================
  // PROPAGACIÓN DE ERRORES
  // ========================================

  for (const code of [
    "CONNECTION_ERROR",
    "INVALID_DATA",
    "INVALID_CONFIGURATION"
  ]) {
    await execute(
      `Propaga ${code}`,

      async () => {
        const expectedError =
          new ProviderError(
            code,
            "Error simulado.",

            {
              source: "supabase",
              stationType: "weather"
            }
          );

        const {
          repository,
          calls
        } = createTestRepository({
          error: expectedError
        });

        const service =
          createHistoryService({
            stationType: "weather",
            repository,

            nowFn: () => new Date(NOW)
          });

        await assert.rejects(
          () => service.getHistory(),

          (error) =>
            error === expectedError
        );

        assert.equal(calls.length, 1);

        return code;
      }
    );
  }

  // ========================================
  // RESPUESTAS INCORRECTAS
  // ========================================

  const invalidResults = [
    ["Respuesta nula", null],

    [
      "Registros incorrectos",

      {
        records: null,
        truncated: false
      }
    ],

    [
      "Truncamiento incorrecto",

      {
        records: [],
        truncated: "false"
      }
    ],

    [
      "Truncamiento inconsistente",

      {
        records: [],
        truncated: true
      }
    ]
  ];

  for (const [
    name,
    result
  ] of invalidResults) {
    await execute(name, async () => {
      const {
        repository
      } = createTestRepository({
        result
      });

      const service =
        createHistoryService({
          stationType: "weather",
          repository,

          nowFn: () => new Date(NOW)
        });

      await assert.rejects(
        () => service.getHistory(),

        (error) =>
          error instanceof ProviderError &&
          error.code === "INVALID_DATA"
      );

      return "INVALID_DATA";
    });
  }

  // ========================================
  // FECHA DE GENERACIÓN
  // ========================================

  await execute(
    "Diferencia la fecha de solicitud y generación",

    async () => {
      const dates = [
        new Date(
          "2026-12-05T12:00:00.000Z"
        ),

        new Date(
          "2026-12-05T12:00:02.000Z"
        )
      ];

      let clockCalls = 0;

      const {
        repository
      } = createTestRepository();

      const service =
        createHistoryService({
          stationType: "weather",
          repository,

          nowFn: () =>
            dates[clockCalls++]
        });

      const result =
        await service.getHistory();

      assert.equal(
        result.meta.to,
        "2026-12-05T12:00:00.000Z"
      );

      assert.equal(
        result.meta.generatedAt,
        "2026-12-05T12:00:02.000Z"
      );

      assert.equal(clockCalls, 2);

      return "Intervalo fijo; generación posterior";
    }
  );

  // ========================================
  // CONFIGURACIÓN INCORRECTA
  // ========================================

  await execute(
    "Rechaza una estación incorrecta",

    () => {
      const {
        repository
      } = createTestRepository();

      assert.throws(
        () => createHistoryService({
          stationType: "unknown",
          repository
        }),

        (error) =>
          error instanceof ProviderError &&
          error.code ===
            "INVALID_CONFIGURATION"
      );
    }
  );

  await execute(
    "Rechaza un repositorio sin getHistoryPage",

    () => {
      assert.throws(
        () => createHistoryService({
          stationType: "soil",

          repository: {
            source: "mock"
          }
        }),

        (error) =>
          error instanceof ProviderError &&
          error.code ===
            "INVALID_CONFIGURATION"
      );
    }
  );

  await execute(
    "El servicio es inmutable",

    () => {
      const {
        repository
      } = createTestRepository();

      const service =
        createHistoryService({
          stationType: "soil",
          repository
        });

      assert.equal(
        Object.isFrozen(service),
        true
      );
    }
  );

  // ========================================
  // RESUMEN
  // ========================================

  const passed = results.filter(
    (item) =>
      item.resultado === "CORRECTO"
  ).length;

  const failed =
    results.length - passed;

  console.log(
    "\n========================================"
  );

  console.log(
    "RESUMEN DEL SERVICIO HISTÓRICO"
  );

  console.log(
    "========================================"
  );

  console.table(results);

  console.log(
    "Escenarios:",
    results.length
  );

  console.log(
    "Correctos:",
    passed
  );

  console.log(
    "Incorrectos:",
    failed
  );

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);

  process.exitCode = 1;
});