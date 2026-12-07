import test from "node:test";
import assert from "node:assert/strict";

import {
  createApp
} from "../../src/app.js";

import {
  createDependencies
} from "../../src/config/dependencies.js";

import {
  createMockProvider
} from "../../src/repositories/providers/mock.provider.js";

import {
  createSupabaseProvider
} from "../../src/repositories/providers/supabase.provider.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../../src/repositories/providers/provider.error.js";

import {
  listenTestServer,
  closeTestServer
} from "../helpers/http-server.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const STATIONS = [
  {
    stationType: "soil",
    stationId: "soil-01",
    table: "lecturas_suelo",

    variables: [
      "soilTemperature",
      "soilMoisture",
      "ph",
      "electricalConductivity",
      "nitrogen",
      "phosphorus",
      "potassium"
    ]
  },

  {
    stationType: "weather",
    stationId: "weather-01",
    table: "lecturas_clima",

    variables: [
      "airTemperature",
      "airHumidity",
      "windSpeed",
      "windDirection",
      "rainfall",
      "luminosity"
    ]
  }
];

const FROM =
  "2026-12-04T12:00:00.000Z";

const TO =
  "2026-12-05T12:00:00.000Z";

const DAY_MS = 86400000;

const CUSTOM_QUERY = {
  period: "custom",
  from: FROM,
  to: TO
};

// ========================================
// INICIAR SERVIDOR DE PRUEBAS
// ========================================

async function startTestServer(
  t,
  {
    source = "mock",
    provider = null
  } = {}
) {
  const options = {
    config: {
      dataSource: source,
      soilMaxAgeSeconds: 600,
      weatherMaxAgeSeconds: 600
    }
  };

  if (provider !== null) {
    options.providerFactory =
      async () => provider;
  }

  const dependencies =
    await createDependencies(options);

  const app = createApp({
    soilRoutes: dependencies.soilRoutes,
    weatherRoutes: dependencies.weatherRoutes
  });

  const {
    server,
    baseUrl
  } = await listenTestServer(app);

  t.after(async () => {
    await closeTestServer(server);
  });

  return {
    baseUrl,
    dependencies
  };
}

// ========================================
// SOLICITUDES HTTP
// ========================================

async function request(
  baseUrl,
  path,
  options = {}
) {
  const response = await fetch(
    `${baseUrl}${path}`,

    {
      signal: AbortSignal.timeout(5000),
      ...options
    }
  );

  const body = await response.json();

  return {
    response,
    body
  };
}

function historyPath(
  stationType,
  query = {}
) {
  const parameters =
    new URLSearchParams(query).toString();

  return `/api/v1/${stationType}/history` +
    (parameters ? `?${parameters}` : "");
}

// ========================================
// REGISTROS SUPABASE SIMULADOS
// ========================================

function createSoilRow(overrides = {}) {
  return {
    id: 41,
    created_at: "2026-12-05T11:55:00Z",
    device_id: "SENSOR_02",

    temperatura: 20,
    humedad: 40,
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

    temperatura: 24,
    humedad: 60,

    wind_speed: 10,
    wind_direction: 270,

    rainfall: 2,
    rainfall_last_hour: 5,
    rainfall_last_day: 20,

    luminosidad: 1000,

    ...overrides
  };
}

function createRow(
  stationType,
  overrides = {}
) {
  return stationType === "soil"
    ? createSoilRow(overrides)
    : createWeatherRow(overrides);
}

function createRows(
  stationType,
  count
) {
  return Array.from(
    { length: count },

    (_, index) => createRow(
      stationType,

      {
        id: index + 1,

        created_at: new Date(
          Date.parse(FROM) +
          index * 60000
        ).toISOString()
      }
    )
  );
}

// ========================================
// CLIENTE SUPABASE SIMULADO
// ========================================

function createFakeClient({
  rows = [],
  responseLimit = 1000,
  failAt = null
} = {}) {
  const calls = [];

  let requestCount = 0;

  const client = {
    from(table) {
      const operations = [];

      const query = {};

      for (const method of [
        "select",
        "eq",
        "not",
        "gte",
        "lt",
        "order",
        "limit",
        "range"
      ]) {
        query[method] = (...args) => {
          operations.push({
            method,
            args
          });

          return query;
        };
      }

      query.abortSignal = async () => {
        requestCount++;

        calls.push({
          table,
          operations
        });

        // Simular un fallo de conexión.
        if (requestCount === failAt) {
          return {
            data: null,

            error: {
              message:
                "Información interna de Supabase."
            },

            status: 503
          };
        }

        let selected = structuredClone(rows);

        // Aplicar filtros en la fuente simulada.
        for (const { method, args } of operations) {
          const [column, value, extra] = args;

          if (method === "eq") {
            selected = selected.filter(
              (row) =>
                row[column] === value
            );
          }

          if (
            method === "not" &&
            value === "is" &&
            extra === null
          ) {
            selected = selected.filter(
              (row) =>
                row[column] !== null &&
                row[column] !== undefined
            );
          }

          if (method === "gte") {
            selected = selected.filter(
              (row) =>
                Date.parse(row[column]) >=
                Date.parse(value)
            );
          }

          if (method === "lt") {
            selected = selected.filter(
              (row) =>
                Date.parse(row[column]) <
                Date.parse(value)
            );
          }
        }

        // Aplicar ordenamiento compuesto.
        const orders = operations.filter(
          (operation) =>
            operation.method === "order"
        );

        selected.sort((first, second) => {
          for (const { args } of orders) {
            const [column, options] = args;

            let difference;

            if (column === "created_at") {
              difference =
                Date.parse(first[column]) -
                Date.parse(second[column]);
            } else {
              difference =
                Number(first[column]) -
                Number(second[column]);
            }

            if (difference !== 0) {
              return options.ascending
                ? difference
                : -difference;
            }
          }

          return 0;
        });

        // Aplicar límites y paginación.
        const range = operations.find(
          (operation) =>
            operation.method === "range"
        );

        const limit = operations.find(
          (operation) =>
            operation.method === "limit"
        );

        if (range) {
          const [start, end] = range.args;

          selected = selected.slice(
            start,

            start + Math.min(
              end - start + 1,
              responseLimit
            )
          );
        } else if (limit) {
          selected = selected.slice(
            0,

            Math.min(
              limit.args[0],
              responseLimit
            )
          );
        } else {
          selected = selected.slice(
            0,
            responseLimit
          );
        }

        return {
          data: selected,
          error: null,
          status: 200
        };
      };

      return query;
    }
  };

  return {
    client,
    calls
  };
}

// ========================================
// PROVEEDOR SUPABASE REAL CON CLIENTES FAKE
// ========================================

function createSupabaseFixture({
  soilRows = [],
  weatherRows = [],
  soilResponseLimit = 1000,
  weatherResponseLimit = 1000,
  soilFailAt = null,
  weatherFailAt = null
} = {}) {
  const soil = createFakeClient({
    rows: soilRows,
    responseLimit: soilResponseLimit,
    failAt: soilFailAt
  });

  const weather = createFakeClient({
    rows: weatherRows,
    responseLimit: weatherResponseLimit,
    failAt: weatherFailAt
  });

  const provider = createSupabaseProvider({
    soilClient: soil.client,
    weatherClient: weather.client
  });

  return {
    provider,
    soil,
    weather
  };
}

// ========================================
// PROVEEDOR SIMULADO PARA ERRORES
// ========================================

function createErrorProvider({
  error = null,

  result = {
    records: [],
    truncated: false
  }
} = {}) {
  const calls = [];

  const provider = {
    source: "supabase",

    async getLatest(stationType) {
      calls.push({
        method: "getLatest",
        stationType
      });

      return null;
    },

    async getHistory(stationType, query) {
      calls.push({
        method: "getHistory",
        stationType,
        query
      });

      return [];
    },

    async getHistoryPage(stationType, query) {
      calls.push({
        method: "getHistoryPage",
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
// FUNCIONES DE VERIFICACIÓN
// ========================================

function assertSuccess(
  response,
  body,
  station,
  {
    source,
    period,
    limit,
    count,
    truncated
  }
) {
  assert.equal(response.status, 200);
  assert.equal(body.success, true);

  assert.match(
    response.headers.get("content-type"),
    /application\/json/
  );

  assert.deepEqual(
    Object.keys(body).sort(),
    ["success", "data", "meta"].sort()
  );

  assert.deepEqual(
    Object.keys(body.data).sort(),

    [
      "stationType",
      "records",
      "statistics"
    ].sort()
  );

  assert.deepEqual(
    Object.keys(body.meta).sort(),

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

  const { data, meta } = body;

  assert.equal(
    data.stationType,
    station.stationType
  );

  assert.equal(meta.source, source);
  assert.equal(meta.period, period);
  assert.equal(meta.limit, limit);

  assert.equal(meta.returnedCount, count);
  assert.equal(data.records.length, count);

  assert.equal(meta.truncated, truncated);

  assert.equal(
    meta.statisticsScope,
    "returned_records"
  );

  assert.ok(
    data.records.length <= meta.limit
  );

  assert.ok(
    Number.isFinite(
      Date.parse(meta.generatedAt)
    )
  );

  assert.ok(
    Date.parse(meta.from) <
    Date.parse(meta.to)
  );

  // ========================================
  // REGISTROS NORMALIZADOS
  // ========================================

  const ids = new Set();

  let previous = -Infinity;

  for (const record of data.records) {
    assert.equal(
      record.stationType,
      station.stationType
    );

    assert.equal(
      record.stationId,
      station.stationId
    );

    assert.equal(record.source, source);

    assert.equal(
      typeof record.id,
      "string"
    );

    assert.equal(
      ids.has(record.id),
      false
    );

    ids.add(record.id);

    const timestamp =
      Date.parse(record.measuredAt);

    assert.ok(
      timestamp >= Date.parse(meta.from)
    );

    assert.ok(
      timestamp < Date.parse(meta.to)
    );

    assert.ok(timestamp >= previous);

    previous = timestamp;

    for (const property of [
      "measurements",
      "units",
      "quality"
    ]) {
      assert.deepEqual(
        Object.keys(record[property]).sort(),

        [...station.variables].sort()
      );
    }

    for (const variable of station.variables) {
      const quality =
        record.quality[variable];

      assert.ok(
        ["valid", "missing", "invalid"]
          .includes(quality)
      );

      if (quality === "valid") {
        assert.ok(
          Number.isFinite(
            record.measurements[variable]
          )
        );
      } else {
        assert.equal(
          record.measurements[variable],
          null
        );
      }
    }
  }

  // ========================================
  // ESTADÍSTICAS
  // ========================================

  if (count === 0) {
    assert.deepEqual(
      data.statistics,
      []
    );

    return;
  }

  assert.deepEqual(
    data.statistics.map(
      (statistic) => statistic.variable
    ),

    station.variables
  );

  for (const statistic of data.statistics) {
    assert.deepEqual(
      Object.keys(statistic).sort(),

      [
        "variable",
        "unit",
        "min",
        "max",
        "average",
        "validCount",
        "discardedCount"
      ].sort()
    );

    assert.equal(
      statistic.validCount +
      statistic.discardedCount,

      count
    );

    // Calcular de forma independiente
    // los valores utilizables devueltos.
    const values = data.records
      .filter((record) =>
        record.quality[statistic.variable] === "valid"
      )
      .map((record) =>
        record.measurements[statistic.variable]
      );

    assert.equal(
      statistic.validCount,
      values.length
    );

    assert.equal(
      statistic.discardedCount,
      count - values.length
    );

    if (
      statistic.variable === "windDirection" ||
      values.length === 0
    ) {
      assert.equal(statistic.min, null);
      assert.equal(statistic.max, null);
      assert.equal(statistic.average, null);
    } else {
      assert.equal(
        statistic.min,
        Math.min(...values)
      );

      assert.equal(
        statistic.max,
        Math.max(...values)
      );

      const expectedAverage =
        values.reduce(
          (sum, value) => sum + value,
          0
        ) / values.length;

      const tolerance =
        1e-10 * Math.max(
          1,
          Math.abs(expectedAverage)
        );

      assert.ok(
        Math.abs(
          statistic.average -
          expectedAverage
        ) <= tolerance
      );
    }
  }
}

function assertErrorResponse(
  response,
  body,
  status,
  code
) {
  assert.equal(response.status, status);
  assert.equal(body.success, false);

  assert.equal(
    body.error.code,
    code
  );

  assert.equal(
    typeof body.error.message,
    "string"
  );

  assert.ok(
    body.error.message.length > 0
  );

  assert.equal(
    Object.hasOwn(body, "data"),
    false
  );

  assert.equal(
    Object.hasOwn(body, "meta"),
    false
  );

  assert.match(
    response.headers.get("content-type"),
    /application\/json/
  );
}

// ========================================
// 1. INTEGRACIÓN CON MOCK REAL
// ========================================

const mockCases = [
  [{}, "24h", 500, 288, false],

  [
    { period: "24h", limit: 100 },
    "24h", 100, 100, true
  ],

  [
    { period: "24h", limit: 288 },
    "24h", 288, 288, false
  ],

  [
    { period: "24h", limit: 1000 },
    "24h", 1000, 288, false
  ],

  [
    { period: "7d", limit: 100 },
    "7d", 100, 100, true
  ],

  [
    { period: "7d", limit: 500 },
    "7d", 500, 500, true
  ],

  [
    { period: "7d", limit: 1000 },
    "7d", 1000, 1000, true
  ],

  [
    { period: "30d", limit: 500 },
    "30d", 500, 500, true
  ],

  [
    { period: "30d", limit: 1000 },
    "30d", 1000, 1000, true
  ]
];

for (const station of STATIONS) {
  const { stationType } = station;

  for (const [
    query,
    period,
    limit,
    count,
    truncated
  ] of mockCases) {
    test(`${stationType} mock: ${period}, límite ${limit}`, async (t) => {
      const { baseUrl } =
        await startTestServer(t);

      const { response, body } =
        await request(
          baseUrl,
          historyPath(stationType, query)
        );

      assertSuccess(
        response,
        body,
        station,

        {
          source: "mock",
          period,
          limit,
          count,
          truncated
        }
      );

      const durationDays = {
        "24h": 1,
        "7d": 7,
        "30d": 30
      }[period];

      assert.equal(
        Date.parse(body.meta.to) -
        Date.parse(body.meta.from),

        durationDays * DAY_MS
      );
    });
  }

  test(`${stationType} mock: periodo personalizado`, async (t) => {
    const now = new Date();

    const provider =
      await createMockProvider({
        now,
        latestAgeSeconds: 60
      });

    const { baseUrl } =
      await startTestServer(t, {
        provider
      });

    const from = new Date(
      now.getTime() - 3600000
    ).toISOString();

    const to = now.toISOString();

    const { response, body } =
      await request(
        baseUrl,

        historyPath(stationType, {
          period: "custom",
          from,
          to
        })
      );

    assertSuccess(
      response,
      body,
      station,

      {
        source: "mock",
        period: "custom",
        limit: 500,
        count: 12,
        truncated: false
      }
    );

    assert.equal(body.meta.from, from);
    assert.equal(body.meta.to, to);
  });

  test(`${stationType} mock: historial vacío devuelve HTTP 200`, async (t) => {
    const { baseUrl } =
      await startTestServer(t);

    const { response, body } =
      await request(
        baseUrl,

        historyPath(stationType, {
          period: "custom",
          from: "2000-01-01T00:00:00Z",
          to: "2000-01-02T00:00:00Z"
        })
      );

    assertSuccess(
      response,
      body,
      station,

      {
        source: "mock",
        period: "custom",
        limit: 500,
        count: 0,
        truncated: false
      }
    );
  });

  test(`${stationType} mock: última medición coincide con el historial`, async (t) => {
    const { baseUrl } =
      await startTestServer(t);

    const latest = await request(
      baseUrl,
      `/api/v1/${stationType}/latest`
    );

    const history = await request(
      baseUrl,

      historyPath(stationType, {
        limit: 5
      })
    );

    assert.equal(
      latest.response.status,
      200
    );

    assert.equal(
      history.response.status,
      200
    );

    assert.deepEqual(
      history.body.data.records.at(-1),
      latest.body.data.reading
    );
  });
}

// ========================================
// 2. VALIDACIÓN HTTP DE PARÁMETROS
// ========================================

const invalidParameterQueries = [
  "period=year",
  "period=",
  "period=24H",
  "period=24h&period=7d",

  "limit=0",
  "limit=-1",
  "limit=1001",
  "limit=2.5",
  "limit=1e2",
  "limit=abc",
  "limit=",
  "limit=001",
  "limit=10&limit=20",

  "offset=10",
  "source=mock",

  "period=custom",

  "period=custom&from=2026-12-04T12:00:00Z",

  "period=custom&to=2026-12-05T12:00:00Z",

  "from=2026-12-04T12:00:00Z",

  "period=7d&from=2026-12-04T12:00:00Z",

  "period=30d&to=2026-12-05T12:00:00Z",

  "limit%5B%5D=10",

  "period%5Bvalue%5D=24h"
];

const invalidDateQueries = [
  {
    from: "invalid",
    to: TO
  },

  {
    from: FROM,
    to: "invalid"
  },

  {
    from: "2026-12-04T12:00:00",
    to: TO
  },

  {
    from: FROM,
    to: "2026-12-05T12:00:00"
  },

  {
    from: "2026-11-31T12:00:00Z",
    to: TO
  },

  {
    from: "2026-02-29T12:00:00Z",
    to: TO
  },

  {
    from: TO,
    to: FROM
  },

  {
    from: FROM,
    to: FROM
  },

  {
    from: "2026-11-01T12:00:00Z",
    to: TO
  },

  {
    from: "2026-11-05T12:00:00.000Z",
    to: "2026-12-05T12:00:00.001Z"
  },

  {
    from: "2026-12-04T12:00:00+15:00",
    to: TO
  },

  {
    from: "2026-12-04T12:00:00.123456Z",
    to: TO
  }
];

for (const station of STATIONS) {
  const { stationType } = station;

  for (const query of invalidParameterQueries) {
    test(`${stationType}: HTTP 400 ante ${query}`, async (t) => {
      const {
        provider,
        calls
      } = createErrorProvider();

      const { baseUrl } =
        await startTestServer(t, {
          source: "supabase",
          provider
        });

      const { response, body } =
        await request(
          baseUrl,

          `/api/v1/${stationType}/history?${query}`
        );

      assertErrorResponse(
        response,
        body,
        400,
        "INVALID_PARAMETER"
      );

      // No acceder a la fuente de datos.
      assert.equal(calls.length, 0);
    });
  }

  for (const [index, dates] of
    invalidDateQueries.entries()
  ) {
    test(`${stationType}: HTTP 400 por fechas inválidas, caso ${index + 1}`, async (t) => {
      const {
        provider,
        calls
      } = createErrorProvider();

      const { baseUrl } =
        await startTestServer(t, {
          source: "supabase",
          provider
        });

      const { response, body } =
        await request(
          baseUrl,

          historyPath(stationType, {
            period: "custom",
            ...dates
          })
        );

      assertErrorResponse(
        response,
        body,
        400,
        "INVALID_DATE_RANGE"
      );

      assert.equal(calls.length, 0);
    });
  }
}

// ========================================
// 3. PAGINACIÓN SUPABASE
// ========================================

const paginationCases = [
  // Existentes, límite solicitado,
  // límite de respuesta, devueltos,
  // truncamiento y solicitudes.

  [0, 500, 1000, 0, false, 1],
  [288, 500, 1000, 288, false, 2],
  [500, 500, 1000, 500, false, 2],
  [501, 500, 1000, 500, true, 1],
  [1000, 1000, 1000, 1000, false, 2],
  [1001, 1000, 1000, 1000, true, 2],
  [1200, 1000, 200, 1000, true, 6],
  [500, 500, 200, 500, false, 4],
  [1, 1, 1000, 1, false, 2],
  [2, 1, 1000, 1, true, 1]
];

for (const station of STATIONS) {
  const { stationType } = station;

  const otherStation =
    stationType === "soil"
      ? "weather"
      : "soil";

  for (const [
    total,
    limit,
    responseLimit,
    count,
    truncated,
    expectedRequests
  ] of paginationCases) {
    test(`${stationType} Supabase: total=${total}, límite=${limit}, respuesta=${responseLimit}`, async (t) => {
      const fixture =
        createSupabaseFixture({
          [`${stationType}Rows`]:
            createRows(stationType, total),

          [`${stationType}ResponseLimit`]:
            responseLimit
        });

      const { baseUrl } =
        await startTestServer(t, {
          source: "supabase",
          provider: fixture.provider
        });

      const { response, body } =
        await request(
          baseUrl,

          historyPath(stationType, {
            ...CUSTOM_QUERY,
            limit
          })
        );

      assertSuccess(
        response,
        body,
        station,

        {
          source: "supabase",
          period: "custom",
          limit,
          count,
          truncated
        }
      );

      assert.equal(
        fixture[stationType].calls.length,
        expectedRequests
      );

      assert.equal(
        fixture[otherStation].calls.length,
        0
      );

      // Verificar que se conservan
      // los registros más recientes.
      if (count > 0) {
        assert.equal(
          body.data.records.at(-1).id,
          `${stationType}-supabase-${total}`
        );

        assert.equal(
          body.data.records[0].id,

          `${stationType}-supabase-${total - count + 1}`
        );
      }

      // Verificar filtros aplicados
      // en todas las consultas.
      for (const call of fixture[stationType].calls) {
        assert.equal(
          call.table,
          station.table
        );

        const gte = call.operations.find(
          (item) =>
            item.method === "gte"
        );

        const lt = call.operations.find(
          (item) =>
            item.method === "lt"
        );

        const range = call.operations.find(
          (item) =>
            item.method === "range"
        );

        assert.deepEqual(
          gte.args,
          ["created_at", FROM]
        );

        assert.deepEqual(
          lt.args,
          ["created_at", TO]
        );

        assert.ok(range);

        const [start, end] = range.args;

        assert.ok(start >= 0);
        assert.ok(end >= start);

        assert.ok(
          end - start + 1 <= 1000
        );

        assert.ok(end <= limit);
      }
    });
  }
}

// ========================================
// 4. FILTROS TEMPORALES REALES
// ========================================

for (const station of STATIONS) {
  const { stationType } = station;

  test(`${stationType}: inicio inclusivo y final exclusivo`, async (t) => {
    const rows = [
      createRow(stationType, {
        id: 1,

        created_at:
          "2026-12-04T11:59:59.999Z"
      }),

      createRow(stationType, {
        id: 2,
        created_at: FROM
      }),

      createRow(stationType, {
        id: 3,

        created_at:
          "2026-12-05T11:59:59.999Z"
      }),

      createRow(stationType, {
        id: 4,
        created_at: TO
      }),

      createRow(stationType, {
        id: 5,

        created_at:
          "2026-12-05T12:00:00.001Z"
      })
    ];

    const fixture =
      createSupabaseFixture({
        [`${stationType}Rows`]: rows
      });

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider: fixture.provider
      });

    const { response, body } =
      await request(
        baseUrl,

        historyPath(
          stationType,
          CUSTOM_QUERY
        )
      );

    assertSuccess(
      response,
      body,
      station,

      {
        source: "supabase",
        period: "custom",
        limit: 500,
        count: 2,
        truncated: false
      }
    );

    assert.deepEqual(
      body.data.records.map(
        (record) => record.id
      ),

      [
        `${stationType}-supabase-2`,
        `${stationType}-supabase-3`
      ]
    );
  });

  test(`${stationType}: normaliza zonas horarias antes de consultar`, async (t) => {
    const fixture =
      createSupabaseFixture({
        [`${stationType}Rows`]:
          createRows(stationType, 5)
      });

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider: fixture.provider
      });

    const { response, body } =
      await request(
        baseUrl,

        historyPath(stationType, {
          period: "custom",

          from:
            "2026-12-04T06:00:00-06:00",

          to:
            "2026-12-05T13:00:00+01:00"
        })
      );

    assertSuccess(
      response,
      body,
      station,

      {
        source: "supabase",
        period: "custom",
        limit: 500,
        count: 5,
        truncated: false
      }
    );

    assert.equal(body.meta.from, FROM);
    assert.equal(body.meta.to, TO);
  });

  test(`${stationType}: conserva registros con la misma fecha e identificadores distintos`, async (t) => {
    const rows = [1, 3, 2].map(
      (id) =>
        createRow(stationType, {
          id
        })
    );

    const fixture =
      createSupabaseFixture({
        [`${stationType}Rows`]: rows
      });

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider: fixture.provider
      });

    const { response, body } =
      await request(
        baseUrl,

        historyPath(stationType, {
          ...CUSTOM_QUERY,
          limit: 2
        })
      );

    assertSuccess(
      response,
      body,
      station,

      {
        source: "supabase",
        period: "custom",
        limit: 2,
        count: 2,
        truncated: true
      }
    );

    assert.deepEqual(
      body.data.records.map(
        (record) => record.id
      ),

      [
        `${stationType}-supabase-2`,
        `${stationType}-supabase-3`
      ]
    );
  });
}

// ========================================
// 5. FILTROS ESPECÍFICOS DE LAS ESTACIONES
// ========================================

test("Suelo: excluye registros de otros dispositivos desde la fuente", async (t) => {
  const fixture =
    createSupabaseFixture({
      soilRows: [
        createSoilRow({
          id: 1
        }),

        createSoilRow({
          id: 2,
          device_id: "OTHER_DEVICE"
        })
      ]
    });

  const { baseUrl } =
    await startTestServer(t, {
      source: "supabase",
      provider: fixture.provider
    });

  const { response, body } =
    await request(
      baseUrl,

      historyPath(
        "soil",
        CUSTOM_QUERY
      )
    );

  assert.equal(response.status, 200);
  assert.equal(body.meta.returnedCount, 1);

  assert.equal(
    body.data.records[0].id,
    "soil-supabase-1"
  );

  for (const call of fixture.soil.calls) {
    assert.ok(
      call.operations.some(
        ({ method, args }) =>
          method === "eq" &&
          args[0] === "device_id" &&
          args[1] === "SENSOR_02"
      )
    );
  }
});

test("Clima: excluye fechas nulas desde la fuente", async (t) => {
  const fixture =
    createSupabaseFixture({
      weatherRows: [
        createWeatherRow({
          id: 1
        }),

        createWeatherRow({
          id: 2,
          created_at: null
        })
      ]
    });

  const { baseUrl } =
    await startTestServer(t, {
      source: "supabase",
      provider: fixture.provider
    });

  const { response, body } =
    await request(
      baseUrl,

      historyPath(
        "weather",
        CUSTOM_QUERY
      )
    );

  assert.equal(response.status, 200);
  assert.equal(body.meta.returnedCount, 1);

  assert.equal(
    body.data.records[0].id,
    "weather-supabase-1"
  );

  for (const call of fixture.weather.calls) {
    assert.ok(
      call.operations.some(
        ({ method, args }) =>
          method === "not" &&
          args[0] === "created_at" &&
          args[1] === "is" &&
          args[2] === null
      )
    );
  }
});

// ========================================
// 6. ESTADÍSTICAS CON CALIDAD MIXTA
// ========================================

for (const station of STATIONS) {
  const { stationType } = station;

  test(`${stationType}: descarta valores faltantes e inválidos`, async (t) => {
    const rows = [
      20,
      null,
      24,
      "invalid",
      28
    ].map(
      (value, index) =>
        createRow(stationType, {
          id: index + 1,
          temperatura: value
        })
    );

    const fixture =
      createSupabaseFixture({
        [`${stationType}Rows`]: rows
      });

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider: fixture.provider
      });

    const { response, body } =
      await request(
        baseUrl,

        historyPath(
          stationType,
          CUSTOM_QUERY
        )
      );

    assertSuccess(
      response,
      body,
      station,

      {
        source: "supabase",
        period: "custom",
        limit: 500,
        count: 5,
        truncated: false
      }
    );

    const variable =
      stationType === "soil"
        ? "soilTemperature"
        : "airTemperature";

    const statistic =
      body.data.statistics.find(
        (item) =>
          item.variable === variable
      );

    assert.equal(statistic.min, 20);
    assert.equal(statistic.max, 28);

    assert.ok(
      Math.abs(statistic.average - 24) <
      1e-10
    );

    assert.equal(statistic.validCount, 3);
    assert.equal(statistic.discardedCount, 2);
  });

  test(`${stationType}: estadísticas excluyen registros descartados por el límite`, async (t) => {
    const rows = [
      10, 20, 30, 40, 50
    ].map(
      (value, index) =>
        createRow(stationType, {
          id: index + 1,
          temperatura: value
        })
    );

    const fixture =
      createSupabaseFixture({
        [`${stationType}Rows`]: rows
      });

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider: fixture.provider
      });

    const { response, body } =
      await request(
        baseUrl,

        historyPath(stationType, {
          ...CUSTOM_QUERY,
          limit: 2
        })
      );

    assertSuccess(
      response,
      body,
      station,

      {
        source: "supabase",
        period: "custom",
        limit: 2,
        count: 2,
        truncated: true
      }
    );

    const statistic =
      body.data.statistics.find(
        (item) =>
          item.variable === (
            stationType === "soil"
              ? "soilTemperature"
              : "airTemperature"
          )
      );

    assert.equal(statistic.min, 40);
    assert.equal(statistic.max, 50);

    assert.ok(
      Math.abs(statistic.average - 45) <
      1e-10
    );

    assert.equal(statistic.validCount, 2);
    assert.equal(statistic.discardedCount, 0);
  });

  test(`${stationType}: estadísticas null cuando no hay valores utilizables`, async (t) => {
    const rows = [
      null,
      "invalid",
      -300
    ].map(
      (value, index) =>
        createRow(stationType, {
          id: index + 1,
          temperatura: value
        })
    );

    const fixture =
      createSupabaseFixture({
        [`${stationType}Rows`]: rows
      });

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider: fixture.provider
      });

    const { response, body } =
      await request(
        baseUrl,

        historyPath(
          stationType,
          CUSTOM_QUERY
        )
      );

    assert.equal(response.status, 200);

    const statistic =
      body.data.statistics.find(
        (item) =>
          item.variable === (
            stationType === "soil"
              ? "soilTemperature"
              : "airTemperature"
          )
      );

    assert.equal(statistic.min, null);
    assert.equal(statistic.max, null);
    assert.equal(statistic.average, null);

    assert.equal(statistic.validCount, 0);
    assert.equal(statistic.discardedCount, 3);
  });
}

// ========================================
// 7. NORMALIZACIÓN ESPECÍFICA
// ========================================

test("Suelo: estadísticas utilizan EC normalizada a dS/m", async (t) => {
  const fixture =
    createSupabaseFixture({
      soilRows: [
        createSoilRow({
          id: 1,
          ec: 500
        }),

        createSoilRow({
          id: 2,
          ec: 1500
        })
      ]
    });

  const { baseUrl } =
    await startTestServer(t, {
      source: "supabase",
      provider: fixture.provider
    });

  const { response, body } =
    await request(
      baseUrl,

      historyPath(
        "soil",
        CUSTOM_QUERY
      )
    );

  assert.equal(response.status, 200);

  const statistic =
    body.data.statistics.find(
      (item) =>
        item.variable ===
          "electricalConductivity"
    );

  assert.equal(statistic.unit, "dS/m");
  assert.equal(statistic.min, 0.5);
  assert.equal(statistic.max, 1.5);

  assert.ok(
    Math.abs(statistic.average - 1) <
    1e-10
  );
});

test("Clima: no calcula promedio aritmético de dirección del viento", async (t) => {
  const fixture =
    createSupabaseFixture({
      weatherRows: [
        350, 10, 360, 0
      ].map(
        (value, index) =>
          createWeatherRow({
            id: index + 1,
            wind_direction: value
          })
      )
    });

  const { baseUrl } =
    await startTestServer(t, {
      source: "supabase",
      provider: fixture.provider
    });

  const { response, body } =
    await request(
      baseUrl,

      historyPath(
        "weather",
        CUSTOM_QUERY
      )
    );

  assert.equal(response.status, 200);

  const statistic =
    body.data.statistics.find(
      (item) =>
        item.variable === "windDirection"
    );

  assert.equal(statistic.min, null);
  assert.equal(statistic.max, null);
  assert.equal(statistic.average, null);

  assert.equal(statistic.validCount, 3);
  assert.equal(statistic.discardedCount, 1);

  assert.equal(
    body.data.records[2]
      .measurements.windDirection,
    0
  );

  assert.equal(
    body.data.records[3]
      .measurements.windDirection,
    null
  );
});

test("Clima: conserva acumulados sin generar sumas históricas", async (t) => {
  const fixture =
    createSupabaseFixture({
      weatherRows: [
        2, 4, 6
      ].map(
        (value, index) =>
          createWeatherRow({
            id: index + 1,
            rainfall: value,
            rainfall_last_hour: 20,
            rainfall_last_day: 100
          })
      )
    });

  const { baseUrl } =
    await startTestServer(t, {
      source: "supabase",
      provider: fixture.provider
    });

  const { response, body } =
    await request(
      baseUrl,

      historyPath(
        "weather",
        CUSTOM_QUERY
      )
    );

  assert.equal(response.status, 200);

  const statistic =
    body.data.statistics.find(
      (item) =>
        item.variable === "rainfall"
    );

  assert.equal(statistic.min, 2);
  assert.equal(statistic.max, 6);

  assert.ok(
    Math.abs(statistic.average - 4) <
    1e-10
  );

  assert.equal(
    Object.hasOwn(statistic, "sum"),
    false
  );

  assert.equal(
    Object.hasOwn(statistic, "total"),
    false
  );

  assert.equal(
    body.data.statistics.some(
      (item) =>
        item.variable === "rainfallLastHour" ||
        item.variable === "rainfallLastDay"
    ),

    false
  );

  for (const record of body.data.records) {
    assert.equal(
      record.metadata.rainfallLastHour,
      20
    );

    assert.equal(
      record.metadata.rainfallLastDay,
      100
    );

    assert.equal(
      record.metadata.rainfallMode,
      "unknown"
    );
  }
});

test("Clima: excluye ceros ambiguos de Supabase de las estadísticas", async (t) => {
  const fixture =
    createSupabaseFixture({
      weatherRows: [
        createWeatherRow({
          wind_speed: 0,
          rainfall: 0,
          rainfall_last_hour: 0,
          rainfall_last_day: 0,
          luminosidad: 0
        })
      ]
    });

  const { baseUrl } =
    await startTestServer(t, {
      source: "supabase",
      provider: fixture.provider
    });

  const { response, body } =
    await request(
      baseUrl,

      historyPath(
        "weather",
        CUSTOM_QUERY
      )
    );

  assert.equal(response.status, 200);

  for (const variable of [
    "windSpeed",
    "rainfall",
    "luminosity"
  ]) {
    const statistic =
      body.data.statistics.find(
        (item) =>
          item.variable === variable
      );

    assert.equal(statistic.validCount, 0);
    assert.equal(statistic.discardedCount, 1);

    assert.equal(statistic.min, null);
    assert.equal(statistic.max, null);
    assert.equal(statistic.average, null);
  }

  assert.deepEqual(
    body.data.records[0]
      .metadata.ambiguousZeroVariables,

    [
      "windSpeed",
      "rainfall",
      "luminosity",
      "rainfallLastHour",
      "rainfallLastDay"
    ]
  );
});

test("Clima mock: conserva un cero válido de precipitación", async (t) => {
  const { baseUrl } =
    await startTestServer(t);

  const { response, body } =
    await request(
      baseUrl,

      historyPath("weather", {
        limit: 1
      })
    );

  assert.equal(response.status, 200);

  const statistic =
    body.data.statistics.find(
      (item) =>
        item.variable === "rainfall"
    );

  assert.equal(statistic.min, 0);
  assert.equal(statistic.max, 0);
  assert.equal(statistic.average, 0);
  assert.equal(statistic.validCount, 1);
  assert.equal(statistic.discardedCount, 0);
});

// ========================================
// 8. ERRORES DURANTE LA PAGINACIÓN
// ========================================

for (const station of STATIONS) {
  const { stationType } = station;

  for (const failAt of [1, 2]) {
    test(`${stationType}: fallo de Supabase en página ${failAt}`, async (t) => {
      const fixture =
        createSupabaseFixture({
          [`${stationType}Rows`]:
            createRows(stationType, 20),

          [`${stationType}ResponseLimit`]:
            5,

          [`${stationType}FailAt`]:
            failAt
        });

      const { baseUrl } =
        await startTestServer(t, {
          source: "supabase",
          provider: fixture.provider
        });

      const { response, body } =
        await request(
          baseUrl,

          historyPath(stationType, {
            ...CUSTOM_QUERY,
            limit: 10
          })
        );

      assertErrorResponse(
        response,
        body,
        503,
        "DATA_SOURCE_ERROR"
      );

      assert.equal(
        fixture[stationType].calls.length,
        failAt
      );

      assert.equal(
        JSON.stringify(body).includes(
          "Información interna de Supabase"
        ),

        false
      );
    });
  }

  test(`${stationType}: rechaza duplicados con HTTP 503`, async (t) => {
    const fixture =
      createSupabaseFixture({
        [`${stationType}Rows`]: [
          createRow(stationType, {
            id: 1
          }),

          createRow(stationType, {
            id: 1
          })
        ]
      });

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider: fixture.provider
      });

    const { response, body } =
      await request(
        baseUrl,

        historyPath(
          stationType,
          CUSTOM_QUERY
        )
      );

    assertErrorResponse(
      response,
      body,
      503,
      "DATA_SOURCE_ERROR"
    );
  });
}

// ========================================
// 9. ERRORES CONTROLADOS E INTERNOS
// ========================================

const internalCodes = [
  "INVALID_CONFIGURATION",
  "INVALID_QUERY",
  "INVALID_STATION"
];

for (const station of STATIONS) {
  const { stationType } = station;

  for (const code of Object.values(
    PROVIDER_ERROR_CODES
  )) {
    test(`${stationType}: respuesta HTTP ante ${code}`, async (t) => {
      const { provider, calls } =
        createErrorProvider({
          error: new ProviderError(
            code,
            "Detalle interno confidencial."
          )
        });

      const { baseUrl } =
        await startTestServer(t, {
          source: "supabase",
          provider
        });

      const { response, body } =
        await request(
          baseUrl,

          historyPath(stationType)
        );

      const internal =
        internalCodes.includes(code);

      assertErrorResponse(
        response,
        body,

        internal ? 500 : 503,

        internal
          ? "INTERNAL_ERROR"
          : "DATA_SOURCE_ERROR"
      );

      assert.equal(
        JSON.stringify(body).includes(
          "Detalle interno confidencial"
        ),

        false
      );

      assert.equal(calls.length, 1);
    });
  }

  test(`${stationType}: excepción inesperada devuelve HTTP 500`, async (t) => {
    const { provider } =
      createErrorProvider({
        error: new Error(
          "Detalle interno inesperado."
        )
      });

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider
      });

    const { response, body } =
      await request(
        baseUrl,

        historyPath(stationType)
      );

    assertErrorResponse(
      response,
      body,
      500,
      "INTERNAL_ERROR"
    );

    assert.equal(
      JSON.stringify(body).includes(
        "Detalle interno inesperado"
      ),

      false
    );
  });

  for (const [name, result] of [
    ["respuesta nula", null],

    [
      "registros incorrectos",
      {
        records: null,
        truncated: false
      }
    ],

    [
      "truncamiento incorrecto",
      {
        records: [],
        truncated: "false"
      }
    ],

    [
      "truncamiento inconsistente",
      {
        records: [],
        truncated: true
      }
    ],

    [
      "registro sin fecha",
      {
        records: [
          createRow(stationType, {
            created_at: null
          })
        ],

        truncated: false
      }
    ]
  ]) {
    test(`${stationType}: HTTP 503 ante ${name}`, async (t) => {
      const { provider } =
        createErrorProvider({
          result
        });

      const { baseUrl } =
        await startTestServer(t, {
          source: "supabase",
          provider
        });

      const { response, body } =
        await request(
          baseUrl,

          historyPath(
            stationType,
            CUSTOM_QUERY
          )
        );

      assertErrorResponse(
        response,
        body,
        503,
        "DATA_SOURCE_ERROR"
      );
    });
  }
}

// ========================================
// 10. INDEPENDENCIA ENTRE ESTACIONES
// ========================================

for (const station of STATIONS) {
  const { stationType } = station;

  const otherStation =
    stationType === "soil"
      ? "weather"
      : "soil";

  test(`Un fallo histórico de ${stationType} no afecta ${otherStation}`, async (t) => {
    const fixture =
      createSupabaseFixture({
        soilRows: createRows("soil", 5),

        weatherRows:
          createRows("weather", 5),

        [`${stationType}FailAt`]: 1
      });

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider: fixture.provider
      });

    const [failed, successful] =
      await Promise.all([
        request(
          baseUrl,

          historyPath(
            stationType,
            CUSTOM_QUERY
          )
        ),

        request(
          baseUrl,

          historyPath(
            otherStation,
            CUSTOM_QUERY
          )
        )
      ]);

    assertErrorResponse(
      failed.response,
      failed.body,
      503,
      "DATA_SOURCE_ERROR"
    );

    assert.equal(
      successful.response.status,
      200
    );

    assert.equal(
      successful.body.data.stationType,
      otherStation
    );

    assert.equal(
      successful.body.meta.returnedCount,
      5
    );
  });
}

// ========================================
// 11. INDEPENDENCIA DE OPERACIONES
// ========================================

for (const station of STATIONS) {
  const { stationType } = station;

  test(`${stationType}: latest no recupera historiales`, async (t) => {
    const { provider, calls } =
      createErrorProvider();

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider
      });

    const { response } =
      await request(
        baseUrl,
        `/api/v1/${stationType}/latest`
      );

    assert.equal(response.status, 200);

    assert.deepEqual(calls, [
      {
        method: "getLatest",
        stationType
      }
    ]);
  });

  test(`${stationType}: history no recupera latest`, async (t) => {
    const { provider, calls } =
      createErrorProvider();

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider
      });

    const { response } =
      await request(
        baseUrl,

        historyPath(
          stationType,
          CUSTOM_QUERY
        )
      );

    assert.equal(response.status, 200);

    assert.deepEqual(calls, [
      {
        method: "getHistoryPage",
        stationType,

        query: {
          from: FROM,
          to: TO,
          limit: 500
        }
      }
    ]);
  });

  test(`${stationType}: permite consultas históricas concurrentes`, async (t) => {
    const { baseUrl } =
      await startTestServer(t);

    const [first, second] =
      await Promise.all([
        request(
          baseUrl,

          historyPath(stationType, {
            period: "24h",
            limit: 100
          })
        ),

        request(
          baseUrl,

          historyPath(stationType, {
            period: "7d",
            limit: 500
          })
        )
      ]);

    assert.equal(first.response.status, 200);
    assert.equal(second.response.status, 200);

    assert.equal(
      first.body.meta.period,
      "24h"
    );

    assert.equal(
      first.body.meta.returnedCount,
      100
    );

    assert.equal(
      second.body.meta.period,
      "7d"
    );

    assert.equal(
      second.body.meta.returnedCount,
      500
    );
  });
}

// ========================================
// 12. COMPATIBILIDAD DE RUTAS
// ========================================

test("El endpoint de salud continúa disponible", async (t) => {
  const { baseUrl } =
    await startTestServer(t);

  const { response, body } =
    await request(
      baseUrl,
      "/api/v1/health"
    );

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.status, "ok");
});

for (const station of STATIONS) {
  for (const method of [
    "POST",
    "PUT",
    "PATCH",
    "DELETE"
  ]) {
    test(`${station.stationType}: no admite ${method} en history`, async (t) => {
      const { baseUrl } =
        await startTestServer(t);

      const { response, body } =
        await request(
          baseUrl,

          historyPath(
            station.stationType
          ),

          { method }
        );

      assertErrorResponse(
        response,
        body,
        404,
        "ROUTE_NOT_FOUND"
      );
    });
  }
}

test("El dashboard devuelve HTTP 404 cuando su router no está registrado", async (t) => {
  const { baseUrl } =
    await startTestServer(t);

  const { response, body } =
    await request(
      baseUrl,
      "/api/v1/dashboard"
    );

  assertErrorResponse(
    response,
    body,
    404,
    "ROUTE_NOT_FOUND"
  );
});