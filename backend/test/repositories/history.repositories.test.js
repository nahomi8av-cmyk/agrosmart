import test from "node:test";
import assert from "node:assert/strict";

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
  ProviderError
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const NOW = new Date(
  "2026-12-05T12:00:00.000Z"
);

const QUERY = Object.freeze({
  from: "2026-12-04T12:00:00.000Z",
  to: NOW.toISOString(),
  limit: 500
});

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

    wind_speed: 10.3,
    wind_direction: 270,

    rainfall: 1.2,
    rainfall_last_hour: 2.5,
    rainfall_last_day: 8.2,

    luminosidad: 1000,

    ...overrides
  };
}

const STATIONS = [
  {
    stationType: "soil",
    stationId: "soil-01",
    variables: 7,
    createRepository: createSoilRepository,
    createRow: createSoilRow
  },

  {
    stationType: "weather",
    stationId: "weather-01",
    variables: 6,
    createRepository: createWeatherRepository,
    createRow: createWeatherRow
  }
];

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

function assertInvalidData(stationType) {
  return (error) => {
    assert.ok(error instanceof ProviderError);
    assert.equal(error.code, "INVALID_DATA");
    assert.equal(error.stationType, stationType);
    assert.equal(error.source, "supabase");

    return true;
  };
}

// ========================================
// PROVEEDOR MOCK REAL
// ========================================

const mockProvider = await createMockProvider({
  now: NOW,
  latestAgeSeconds: 60
});

const mockCases = [
  [1, 1, 1, true],
  [1, 100, 100, true],
  [1, 287, 287, true],
  [1, 288, 288, false],
  [1, 289, 288, false],
  [1, 500, 288, false],
  [1, 1000, 288, false],
  [7, 500, 500, true],
  [7, 1000, 1000, true],
  [30, 1000, 1000, true]
];

for (const station of STATIONS) {
  const {
    stationType,
    stationId,
    variables,
    createRepository
  } = station;

  for (const [
    days,
    limit,
    expectedCount,
    expectedTruncated
  ] of mockCases) {
    test(`${stationType} mock: ${days} días, límite ${limit}`, async () => {
      const repository = createRepository({
        provider: mockProvider
      });

      const query = {
        from: new Date(
          NOW.getTime() - days * 86400000
        ).toISOString(),

        to: NOW.toISOString(),

        limit
      };

      const result =
        await repository.getHistoryPage(query);

      assert.equal(
        result.records.length,
        expectedCount
      );

      assert.equal(
        result.truncated,
        expectedTruncated
      );

      // Compatibilidad con la operación anterior.
      assert.deepEqual(
        result.records,

        await repository.getHistory(query)
      );

      const ids = new Set();

      let previous = -Infinity;

      for (const reading of result.records) {
        assert.equal(reading.stationId, stationId);
        assert.equal(reading.stationType, stationType);
        assert.equal(reading.source, "mock");

        assert.equal(
          Object.keys(reading.measurements).length,
          variables
        );

        assert.equal(
          Object.keys(reading.units).length,
          variables
        );

        assert.equal(
          Object.keys(reading.quality).length,
          variables
        );

        assert.equal(ids.has(reading.id), false);

        ids.add(reading.id);

        const timestamp = Date.parse(
          reading.measuredAt
        );

        assert.ok(timestamp >= previous);
        assert.ok(timestamp >= Date.parse(query.from));
        assert.ok(timestamp < Date.parse(query.to));

        previous = timestamp;
      }
    });
  }

  test(`${stationType}: devuelve historial mock vacío`, async () => {
    const repository = createRepository({
      provider: mockProvider
    });

    assert.deepEqual(
      await repository.getHistoryPage({
        from: "2000-01-01T00:00:00Z",
        to: "2000-01-02T00:00:00Z",
        limit: 500
      }),

      {
        records: [],
        truncated: false
      }
    );
  });

  test(`${stationType}: devuelve registros mock independientes`, async () => {
    const repository = createRepository({
      provider: mockProvider
    });

    const query = {
      ...QUERY,
      limit: 5
    };

    const first =
      await repository.getHistoryPage(query);

    const second =
      await repository.getHistoryPage(query);

    const original = structuredClone(second);

    const variable = Object.keys(
      first.records[0].measurements
    )[0];

    first.records[0].measurements[variable] = 999;

    assert.deepEqual(second, original);

    assert.deepEqual(
      await repository.getHistoryPage(query),
      original
    );
  });
}

// ========================================
// INTEGRACIÓN CON SUPABASE SIMULADO
// ========================================

for (const station of STATIONS) {
  const {
    stationType,
    stationId,
    variables,
    createRepository,
    createRow
  } = station;

  for (const truncated of [false, true]) {
    test(`${stationType}: normaliza Supabase, truncated=${truncated}`, async () => {
      const rows = [
        createRow({
          id: 1,
          created_at: "2026-12-05T11:50:00Z"
        }),

        createRow({
          id: 2,
          created_at: "2026-12-05T11:55:00Z"
        })
      ];

      const { provider, calls } =
        createTestProvider({
          result: {
            records: rows,
            truncated
          }
        });

      const repository =
        createRepository({ provider });

      const query = {
        ...QUERY,
        limit: 2
      };

      const result =
        await repository.getHistoryPage(query);

      assert.equal(result.truncated, truncated);
      assert.equal(result.records.length, 2);

      for (const [index, reading] of
        result.records.entries()
      ) {
        assert.equal(
          reading.id,
          `${stationType}-supabase-${index + 1}`
        );

        assert.equal(reading.stationId, stationId);
        assert.equal(reading.source, "supabase");

        assert.equal(
          Object.keys(reading.measurements).length,
          variables
        );

        assert.equal(
          reading.measuredAt,
          new Date(rows[index].created_at).toISOString()
        );
      }

      assert.deepEqual(calls, [
        {
          stationType,
          query
        }
      ]);
    });
  }

  test(`${stationType}: devuelve historial Supabase vacío`, async () => {
    const { provider } = createTestProvider();

    const repository =
      createRepository({ provider });

    assert.deepEqual(
      await repository.getHistoryPage(QUERY),

      {
        records: [],
        truncated: false
      }
    );
  });

  // ========================================
  // REGISTROS ESTRUCTURALMENTE INCORRECTOS
  // ========================================

  const invalidRows = [
    ["registro nulo", null],
    ["registro como arreglo", []],
    ["objeto vacío", {}],
    ["identificador cero", createRow({ id: 0 })],
    ["identificador negativo", createRow({ id: -1 })],
    ["identificador incorrecto", createRow({ id: "abc" })],
    ["fecha nula", createRow({ created_at: null })],
    ["fecha incorrecta", createRow({ created_at: "invalid" })],

    [
      "fecha fuera del intervalo",

      createRow({
        created_at: "2020-01-01T00:00:00Z"
      })
    ]
  ];

  for (const [name, row] of invalidRows) {
    test(`${stationType}: rechaza ${name}`, async () => {
      const { provider } =
        createTestProvider({
          result: {
            records: [row],
            truncated: false
          }
        });

      const repository =
        createRepository({ provider });

      await assert.rejects(
        () => repository.getHistoryPage(QUERY),
        assertInvalidData(stationType)
      );
    });
  }

  test(`${stationType}: rechaza identificadores duplicados`, async () => {
    const { provider } =
      createTestProvider({
        result: {
          records: [
            createRow({ id: 10 }),
            createRow({ id: "10" })
          ],

          truncated: false
        }
      });

    const repository =
      createRepository({ provider });

    await assert.rejects(
      () => repository.getHistoryPage(QUERY),
      assertInvalidData(stationType)
    );
  });

  test(`${stationType}: propaga errores de conexión`, async () => {
    const error = new ProviderError(
      "CONNECTION_ERROR",
      "Error simulado."
    );

    const { provider } =
      createTestProvider({ error });

    const repository =
      createRepository({ provider });

    await assert.rejects(
      () => repository.getHistoryPage(QUERY),

      (receivedError) =>
        receivedError === error
    );
  });

  test(`${stationType}: conserva métodos anteriores`, async () => {
    const { provider } = createTestProvider();

    delete provider.getHistoryPage;

    const repository =
      createRepository({ provider });

    assert.equal(
      await repository.getLatest(),
      null
    );

    assert.deepEqual(
      await repository.getHistory(QUERY),
      []
    );

    await assert.rejects(
      () => repository.getHistoryPage(QUERY),

      (error) =>
        error instanceof ProviderError &&
        error.code === "INVALID_CONFIGURATION"
    );
  });
}

// ========================================
// NORMALIZACIÓN ESPECÍFICA DE SUELO
// ========================================

for (const [rawValue, normalizedValue] of [
  [0, 0],
  [1000, 1],
  [605, 0.605],
  [2500, 2.5]
]) {
  test(`Suelo histórico: convierte EC ${rawValue} a ${normalizedValue}`, async () => {
    const { provider } = createTestProvider({
      result: {
        records: [
          createSoilRow({
            ec: rawValue
          })
        ],

        truncated: false
      }
    });

    const repository =
      createSoilRepository({ provider });

    const result =
      await repository.getHistoryPage(QUERY);

    const reading = result.records[0];

    assert.equal(
      reading.measurements.electricalConductivity,
      normalizedValue
    );

    assert.equal(
      reading.units.electricalConductivity,
      "dS/m"
    );

    assert.equal(
      reading.quality.electricalConductivity,
      "valid"
    );
  });
}

test("Suelo histórico: rechaza registros de otro dispositivo", async () => {
  const { provider } = createTestProvider({
    result: {
      records: [
        createSoilRow({
          device_id: "OTHER_DEVICE"
        })
      ],

      truncated: false
    }
  });

  const repository =
    createSoilRepository({ provider });

  await assert.rejects(
    () => repository.getHistoryPage(QUERY),
    assertInvalidData("soil")
  );
});

// ========================================
// CEROS AMBIGUOS METEOROLÓGICOS
// ========================================

const weatherZeroCases = [
  ["temperatura", "airTemperature"],
  ["humedad", "airHumidity"],
  ["wind_speed", "windSpeed"],
  ["wind_direction", "windDirection"],
  ["rainfall", "rainfall"],
  ["luminosidad", "luminosity"]
];

for (const [column, variable] of weatherZeroCases) {
  test(`Clima histórico: identifica cero ambiguo de ${variable}`, async () => {
    const { provider } = createTestProvider({
      result: {
        records: [
          createWeatherRow({
            [column]: 0
          })
        ],

        truncated: false
      }
    });

    const repository =
      createWeatherRepository({ provider });

    const result =
      await repository.getHistoryPage(QUERY);

    const reading = result.records[0];

    assert.equal(
      reading.measurements[variable],
      null
    );

    assert.equal(
      reading.quality[variable],
      "invalid"
    );

    assert.ok(
      reading.metadata.ambiguousZeroVariables
        .includes(variable)
    );
  });
}

// ========================================
// DIRECCIÓN DEL VIENTO
// ========================================

test("Clima histórico: convierte 360 grados a cero válido", async () => {
  const { provider } = createTestProvider({
    result: {
      records: [
        createWeatherRow({
          wind_direction: 360
        })
      ],

      truncated: false
    }
  });

  const repository =
    createWeatherRepository({ provider });

  const result =
    await repository.getHistoryPage(QUERY);

  const reading = result.records[0];

  assert.equal(
    reading.measurements.windDirection,
    0
  );

  assert.equal(
    reading.quality.windDirection,
    "valid"
  );

  assert.equal(
    reading.metadata.ambiguousZeroVariables
      .includes("windDirection"),

    false
  );
});

// ========================================
// PRECIPITACIÓN Y METADATOS
// ========================================

for (const [lastHour, lastDay] of [
  [2.5, 8.2],
  [1, 10],
  [0.1, 0.5]
]) {
  test(`Clima histórico: conserva acumulados ${lastHour}/${lastDay}`, async () => {
    const { provider } = createTestProvider({
      result: {
        records: [
          createWeatherRow({
            rainfall_last_hour: lastHour,
            rainfall_last_day: lastDay
          })
        ],

        truncated: false
      }
    });

    const repository =
      createWeatherRepository({ provider });

    const result =
      await repository.getHistoryPage(QUERY);

    const metadata =
      result.records[0].metadata;

    assert.equal(
      metadata.rainfallLastHour,
      lastHour
    );

    assert.equal(
      metadata.rainfallLastDay,
      lastDay
    );

    assert.equal(
      metadata.rainfallAccumulationUnit,
      "mm"
    );

    assert.equal(
      metadata.rainfallMode,
      "unknown"
    );

    assert.equal(
      metadata.timestampBasis,
      "received_at"
    );

    assert.equal(
      metadata.measuredAtEstimated,
      true
    );
  });
}

test("Clima histórico: identifica acumulados con cero ambiguo", async () => {
  const { provider } = createTestProvider({
    result: {
      records: [
        createWeatherRow({
          rainfall_last_hour: 0,
          rainfall_last_day: 0
        })
      ],

      truncated: false
    }
  });

  const repository =
    createWeatherRepository({ provider });

  const result =
    await repository.getHistoryPage(QUERY);

  const metadata =
    result.records[0].metadata;

  assert.equal(metadata.rainfallLastHour, null);
  assert.equal(metadata.rainfallLastDay, null);

  assert.ok(
    metadata.ambiguousZeroVariables
      .includes("rainfallLastHour")
  );

  assert.ok(
    metadata.ambiguousZeroVariables
      .includes("rainfallLastDay")
  );
});