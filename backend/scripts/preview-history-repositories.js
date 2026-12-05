import assert from "node:assert/strict";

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
  ProviderError
} from "../src/repositories/providers/provider.error.js";

import {
  validateHistoryParameters
} from "../src/utils/validators.js";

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
// REGISTROS SUPABASE SIMULADOS
// ========================================

function createSoilRow(overrides = {}) {
  return {
    id: 41,

    created_at: "2026-12-05T11:55:00Z",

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

function createWeatherRow(overrides = {}) {
  return {
    id: 670,

    created_at: "2026-12-05T11:55:00Z",

    temperatura: 24.22,
    humedad: 52.66,

    wind_speed: 0,
    wind_direction: 270,

    rainfall: 0,
    rainfall_last_hour: 0,
    rainfall_last_day: 0,

    luminosidad: 0.07,

    ...overrides
  };
}

// ========================================
// PROVEEDOR SIMULADO
// ========================================

function createTestProvider({
  result = {
    records: [],
    truncated: false
  },

  error = null
} = {}) {
  const calls = [];

  const provider = {
    source: "supabase",

    async getLatest() {
      return null;
    },

    async getHistory() {
      return [];
    },

    async getHistoryPage(stationType, query) {
      calls.push({
        stationType,
        query
      });

      if (error) {
        throw error;
      }

      return result;
    }
  };

  return {
    provider,
    calls
  };
}

// ========================================
// FUNCIONES AUXILIARES
// ========================================

function createQuery(overrides = {}) {
  const {
    from,
    to,
    limit
  } = validateHistoryParameters(
    {
      period: "24h",
      ...overrides
    },

    { now: NOW }
  );

  return {
    from,
    to,
    limit
  };
}

function assertProviderError(
  code,
  stationType
) {
  return (error) => {
    assert.ok(
      error instanceof ProviderError
    );

    assert.equal(error.code, code);

    assert.equal(
      error.stationType,
      stationType
    );

    return true;
  };
}

// ========================================
// PROGRAMA PRINCIPAL
// ========================================

async function main() {
  const results = [];

  let passed = 0;
  let failed = 0;

  async function execute(
    scenario,
    fn
  ) {
    try {
      const details = await fn();

      passed++;

      results.push({
        escenario: scenario,
        resultado: "CORRECTO",
        detalles: details ?? "-"
      });
    } catch (error) {
      failed++;

      console.error(scenario);
      console.error(error.message);

      results.push({
        escenario: scenario,
        resultado: "INCORRECTO",
        detalles: error.message
      });
    }
  }

  // ========================================
  // PROVEEDOR MOCK REAL
  // ========================================

  const mockProvider = await createMockProvider({
    now: NOW,

    latestAgeSeconds: 60
  });

  const mockCases = [
    ["24h", 500, 288, false],
    ["24h", 288, 288, false],
    ["24h", 287, 287, true],
    ["7d", 500, 500, true],
    ["30d", 1000, 1000, true]
  ];

  for (const station of STATIONS) {
    const repository =
      station.createRepository({
        provider: mockProvider
      });

    for (const [
      period,
      limit,
      expectedCount,
      expectedTruncated
    ] of mockCases) {
      await execute(
        `${station.stationType} mock - ${period}, límite ${limit}`,

        async () => {
          const query = createQuery({
            period,
            limit
          });

          const result =
            await repository.getHistoryPage(
              query
            );

          assert.equal(
            result.records.length,
            expectedCount
          );

          assert.equal(
            result.truncated,
            expectedTruncated
          );

          for (const reading of result.records) {
            assert.equal(
              reading.stationId,
              station.stationId
            );

            assert.equal(
              reading.source,
              "mock"
            );

            assert.equal(
              Object.keys(
                reading.measurements
              ).length,

              station.variables
            );
          }

          // Comprobar compatibilidad con
          // el método histórico anterior.
          assert.deepEqual(
            result.records,

            await repository.getHistory(
              query
            )
          );

          return (
            `${result.records.length} registros; ` +
            `truncated=${result.truncated}`
          );
        }
      );
    }

    await execute(
      `${station.stationType} mock - Periodo vacío`,

      async () => {
        const result =
          await repository.getHistoryPage({
            from: "2000-01-01T00:00:00Z",
            to: "2000-01-02T00:00:00Z",
            limit: 500
          });

        assert.deepEqual(
          result,
          {
            records: [],
            truncated: false
          }
        );

        return "0 registros";
      }
    );
  }

  // ========================================
  // NORMALIZACIÓN DE SUELO
  // ========================================

  await execute(
    "Suelo Supabase - Normalización",

    async () => {
      const { provider } = createTestProvider({
        result: {
          records: [
            createSoilRow()
          ],

          truncated: false
        }
      });

      const repository =
        createSoilRepository({
          provider
        });

      const result =
        await repository.getHistoryPage(
          createQuery()
        );

      const reading = result.records[0];

      assert.equal(
        reading.id,
        "soil-supabase-41"
      );

      assert.equal(
        reading.measurements
          .electricalConductivity,

        0.605
      );

      assert.equal(
        reading.units.electricalConductivity,
        "dS/m"
      );

      return "EC: 605 µS/cm → 0.605 dS/m";
    }
  );

  // ========================================
  // NORMALIZACIÓN METEOROLÓGICA
  // ========================================

  await execute(
    "Clima Supabase - Ceros ambiguos",

    async () => {
      const { provider } = createTestProvider({
        result: {
          records: [
            createWeatherRow()
          ],

          truncated: false
        }
      });

      const repository =
        createWeatherRepository({
          provider
        });

      const result =
        await repository.getHistoryPage(
          createQuery()
        );

      const reading = result.records[0];

      assert.equal(
        reading.id,
        "weather-supabase-670"
      );

      assert.equal(
        reading.measurements.windSpeed,
        null
      );

      assert.equal(
        reading.quality.windSpeed,
        "invalid"
      );

      assert.equal(
        reading.measurements.rainfall,
        null
      );

      assert.equal(
        reading.quality.rainfall,
        "invalid"
      );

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

      return "Ceros ambiguos conservados";
    }
  );

  // ========================================
  // VALIDACIÓN DE INTEGRIDAD
  // ========================================

  const invalidCases = [
    {
      name: "Respuesta nula",

      result: null
    },

    {
      name: "Registros incorrectos",

      result: {
        records: null,
        truncated: false
      }
    },

    {
      name: "Truncamiento incorrecto",

      result: {
        records: [],
        truncated: "false"
      }
    },

    {
      name: "Truncamiento inconsistente",

      result: {
        records: [],
        truncated: true
      }
    },

    {
      name: "Identificadores duplicados",

      result: {
        records: [
          createWeatherRow(),
          createWeatherRow()
        ],

        truncated: false
      }
    },

    {
      name: "Fecha nula",

      result: {
        records: [
          createWeatherRow({
            created_at: null
          })
        ],

        truncated: false
      }
    },

    {
      name: "Registro anterior al periodo",

      result: {
        records: [
          createWeatherRow({
            created_at:
              "2020-01-01T00:00:00Z"
          })
        ],

        truncated: false
      }
    },

    {
      name: "Fecha final exclusiva",

      result: {
        records: [
          createWeatherRow({
            created_at: NOW.toISOString()
          })
        ],

        truncated: false
      }
    },

    {
      name: "Orden cronológico incorrecto",

      result: {
        records: [
          createWeatherRow({
            id: 670
          }),

          createWeatherRow({
            id: 669,

            created_at:
              "2026-12-05T11:50:00Z"
          })
        ],

        truncated: false
      }
    },

    {
      name: "Límite excedido",

      query: createQuery({
        limit: 1
      }),

      result: {
        records: [
          createWeatherRow({
            id: 669
          }),

          createWeatherRow({
            id: 670
          })
        ],

        truncated: true
      }
    }
  ];

  for (const scenario of invalidCases) {
    await execute(
      scenario.name,

      async () => {
        const { provider } =
          createTestProvider({
            result: scenario.result
          });

        const repository =
          createWeatherRepository({
            provider
          });

        await assert.rejects(
          () => repository.getHistoryPage(
            scenario.query ?? createQuery()
          ),

          assertProviderError(
            "INVALID_DATA",
            "weather"
          )
        );

        return "INVALID_DATA";
      }
    );
  }

  // ========================================
  // CASOS ADICIONALES
  // ========================================

  await execute(
    "Registros diferentes con la misma fecha",

    async () => {
      const { provider } = createTestProvider({
        result: {
          records: [
            createWeatherRow({
              id: 669
            }),

            createWeatherRow({
              id: 670
            })
          ],

          truncated: false
        }
      });

      const repository =
        createWeatherRepository({
          provider
        });

      const result =
        await repository.getHistoryPage(
          createQuery()
        );

      assert.equal(
        result.records.length,
        2
      );

      assert.notEqual(
        result.records[0].id,
        result.records[1].id
      );

      return "Ambos registros válidos";
    }
  );

  await execute(
    "Fecha inicial inclusiva",

    async () => {
      const query = createQuery();

      const { provider } = createTestProvider({
        result: {
          records: [
            createWeatherRow({
              created_at: query.from
            })
          ],

          truncated: false
        }
      });

      const repository =
        createWeatherRepository({
          provider
        });

      const result =
        await repository.getHistoryPage(
          query
        );

      assert.equal(
        result.records.length,
        1
      );

      assert.equal(
        result.records[0].measuredAt,
        query.from
      );

      return "Registro incluido";
    }
  );

  await execute(
    "Propagación de errores del proveedor",

    async () => {
      const expectedError = new ProviderError(
        "CONNECTION_ERROR",

        "Error de conexión simulado.",

        {
          source: "supabase",
          stationType: "weather"
        }
      );

      const {
        provider,
        calls
      } = createTestProvider({
        error: expectedError
      });

      const repository =
        createWeatherRepository({
          provider
        });

      await assert.rejects(
        () => repository.getHistoryPage(
          createQuery()
        ),

        (error) =>
          error === expectedError
      );

      assert.equal(calls.length, 1);

      return "CONNECTION_ERROR";
    }
  );

  await execute(
    "Proveedor sin soporte de paginación",

    async () => {
      const { provider } =
        createTestProvider();

      delete provider.getHistoryPage;

      const repository =
        createWeatherRepository({
          provider
        });

      // La operación anterior sigue funcionando.
      assert.equal(
        await repository.getLatest(),
        null
      );

      await assert.rejects(
        () => repository.getHistoryPage(
          createQuery()
        ),

        assertProviderError(
          "INVALID_CONFIGURATION",
          "weather"
        )
      );

      return "Compatibilidad conservada";
    }
  );

  await execute(
    "Consulta inválida sin acceder al proveedor",

    async () => {
      const {
        provider,
        calls
      } = createTestProvider();

      const repository =
        createWeatherRepository({
          provider
        });

      await assert.rejects(
        () => repository.getHistoryPage({
          ...createQuery(),
          limit: 1001
        }),

        assertProviderError(
          "INVALID_QUERY",
          "weather"
        )
      );

      assert.equal(calls.length, 0);

      return "0 consultas al proveedor";
    }
  );

  // ========================================
  // RESUMEN
  // ========================================

  console.log("\n========================================");
  console.log("RESUMEN DE REPOSITORIOS HISTÓRICOS");
  console.log("========================================");

  console.table(results);

  console.log("Escenarios:", results.length);
  console.log("Correctos:", passed);
  console.log("Incorrectos:", failed);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);

  process.exitCode = 1;
});