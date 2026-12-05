import test from "node:test";
import assert from "node:assert/strict";

import {
  createSupabaseProvider
} from "../../../src/repositories/providers/supabase.provider.js";

import {
  ProviderError
} from "../../../src/repositories/providers/provider.error.js";

import {
  STATIONS_CONFIG
} from "../../../src/config/stations.config.js";

// ========================================
// DATOS AUXILIARES
// ========================================

function createSoilRow(overrides = {}) {
  return {
    id: 41,
    created_at: "2026-12-02T18:56:54.701985+00:00",
    device_id: "SENSOR_02",
    humedad: 29.8,
    temperatura: 18.3,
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
    created_at: "2026-12-05T02:08:20.463087+00:00",
    wind_speed: 0,
    wind_direction: 270,
    rainfall: 0,
    rainfall_last_hour: 0,
    rainfall_last_day: 0,
    temperatura: 24.22,
    humedad: 52.66,
    luminosidad: 0.07,
    ...overrides
  };
}

function successResponse(data) {
  return {
    data,
    error: null,
    status: 200
  };
}

function createFakeClient(response) {
  const calls = [];

  const client = {
    from(table) {
      calls.push({
        method: "from",
        args: [table]
      });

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
    calls.push({ method, args });
    return query;
  };
}

      query.abortSignal = async (signal) => {
        calls.push({
          method: "abortSignal",
          args: [signal]
        });

        if (typeof response === "function") {
          return await response(signal);
        }

        return response;
      };

      return query;
    }
  };

  return { client, calls };
}

function createTestProvider({
  soilResponse = successResponse([
    createSoilRow()
  ]),

  weatherResponse = successResponse([
    createWeatherRow()
  ]),

  timeoutMs = 10000
} = {}) {
  const soil = createFakeClient(soilResponse);
  const weather = createFakeClient(weatherResponse);

  const provider = createSupabaseProvider({
    soilClient: soil.client,
    weatherClient: weather.client,
    timeoutMs
  });

  return { provider, soil, weather };
}

function createHistoryQuery(overrides = {}) {
  return {
    from: "2026-12-01T00:00:00.000Z",
    to: "2026-12-05T00:00:00.000Z",
    limit: 5,
    ...overrides
  };
}

function getCalls(spy, method) {
  return spy.calls.filter(
    (call) => call.method === method
  );
}

function assertProviderError(
  code,
  stationType,
  retryable
) {
  return (error) => {
    assert.ok(error instanceof ProviderError);
    assert.equal(error.code, code);
    assert.equal(error.source, "supabase");

    if (stationType !== undefined) {
      assert.equal(error.stationType, stationType);
    }

    if (retryable !== undefined) {
      assert.equal(error.retryable, retryable);
    }

    return true;
  };
}

// ========================================
// CREACIÓN DEL PROVEEDOR
// ========================================

test("Identifica la fuente como supabase", () => {
  const { provider } = createTestProvider();

  assert.equal(provider.source, "supabase");
});

test("Expone las operaciones de consulta", () => {
  const { provider } = createTestProvider();

  assert.equal(typeof provider.getLatest, "function");
  assert.equal(typeof provider.getHistory, "function");
});

test("El proveedor es inmutable", () => {
  const { provider } = createTestProvider();

  assert.equal(Object.isFrozen(provider), true);
});

test("No realiza consultas al inicializarse", () => {
  const { soil, weather } = createTestProvider();

  assert.equal(soil.calls.length, 0);
  assert.equal(weather.calls.length, 0);
});

test("Rechaza clientes ausentes", () => {
  assert.throws(
    () => createSupabaseProvider(),
    assertProviderError("INVALID_CONFIGURATION")
  );
});

test("Rechaza clientes sin método from", () => {
  assert.throws(
    () => createSupabaseProvider({
      soilClient: {},
      weatherClient: {}
    }),
    assertProviderError("INVALID_CONFIGURATION")
  );
});

test("Rechaza utilizar la misma instancia para ambas estaciones", () => {
  const { client } = createFakeClient(
    successResponse([])
  );

  assert.throws(
    () => createSupabaseProvider({
      soilClient: client,
      weatherClient: client
    }),
    assertProviderError("INVALID_CONFIGURATION")
  );
});

for (const timeoutMs of [
  0, -1, 1.5, 60001, "10000", NaN
]) {
  test(`Rechaza timeout inválido: ${timeoutMs}`, () => {
    assert.throws(
      () => createTestProvider({ timeoutMs }),
      assertProviderError("INVALID_CONFIGURATION")
    );
  });
}

// ========================================
// SELECCIÓN DE CLIENTES Y TABLAS
// ========================================

test("Consulta suelo utilizando exclusivamente su cliente", async () => {
  const { provider, soil, weather } =
    createTestProvider();

  await provider.getLatest("soil");

  assert.equal(soil.calls.length > 0, true);
  assert.equal(weather.calls.length, 0);

  assert.deepEqual(
    getCalls(soil, "from")[0].args,
    ["lecturas_suelo"]
  );
});

test("Consulta clima utilizando exclusivamente su cliente", async () => {
  const { provider, soil, weather } =
    createTestProvider();

  await provider.getLatest("weather");

  assert.equal(soil.calls.length, 0);
  assert.equal(weather.calls.length > 0, true);

  assert.deepEqual(
    getCalls(weather, "from")[0].args,
    ["lecturas_clima"]
  );
});

test("Selecciona únicamente las columnas configuradas para suelo", async () => {
  const { provider, soil } = createTestProvider();

  await provider.getLatest("soil");

  assert.deepEqual(
    getCalls(soil, "select")[0].args,
    [STATIONS_CONFIG.soil.columns.join(",")]
  );
});

test("Selecciona únicamente las columnas configuradas para clima", async () => {
  const { provider, weather } = createTestProvider();

  await provider.getLatest("weather");

  assert.deepEqual(
    getCalls(weather, "select")[0].args,
    [STATIONS_CONFIG.weather.columns.join(",")]
  );
});

test("Filtra las mediciones del dispositivo SENSOR_02", async () => {
  const { provider, soil } = createTestProvider();

  await provider.getLatest("soil");

  assert.deepEqual(
    getCalls(soil, "eq")[0].args,
    ["device_id", "SENSOR_02"]
  );
});

test("No aplica un filtro de dispositivo a clima", async () => {
  const { provider, weather } = createTestProvider();

  await provider.getLatest("weather");

  assert.equal(
    getCalls(weather, "eq").length,
    0
  );
});

// ========================================
// ÚLTIMAS MEDICIONES
// ========================================

test("Devuelve el registro original de suelo", async () => {
  const { provider } = createTestProvider();

  const reading = await provider.getLatest("soil");

  assert.deepEqual(reading, createSoilRow());
});

test("Devuelve el registro original de clima", async () => {
  const { provider } = createTestProvider();

  const reading = await provider.getLatest("weather");

  assert.deepEqual(reading, createWeatherRow());
});

test("Solicita únicamente un registro para la última medición", async () => {
  const { provider, soil } = createTestProvider();

  await provider.getLatest("soil");

  assert.deepEqual(
    getCalls(soil, "limit")[0].args,
    [1]
  );
});

test("Ordena por fecha descendente y utiliza id como desempate", async () => {
  const { provider, soil } = createTestProvider();

  await provider.getLatest("soil");

  assert.deepEqual(
    getCalls(soil, "order").map(
      (call) => call.args
    ),
    [
      ["created_at", { ascending: false }],
      ["id", { ascending: false }]
    ]
  );
});

test("Devuelve null cuando no existen registros", async () => {
  const { provider } = createTestProvider({
    soilResponse: successResponse([])
  });

  assert.equal(
    await provider.getLatest("soil"),
    null
  );
});

// ========================================
// CONSULTAS HISTÓRICAS
// ========================================

test("Aplica el límite temporal inicial inclusivo", async () => {
  const { provider, soil } = createTestProvider();

  const query = createHistoryQuery();

  await provider.getHistory("soil", query);

  assert.deepEqual(
    getCalls(soil, "gte")[0].args,
    ["created_at", query.from]
  );
});

test("Aplica el límite temporal final exclusivo", async () => {
  const { provider, soil } = createTestProvider();

  const query = createHistoryQuery();

  await provider.getHistory("soil", query);

  assert.deepEqual(
    getCalls(soil, "lt")[0].args,
    ["created_at", query.to]
  );
});

test("Respeta el límite solicitado del historial", async () => {
  const { provider, soil } = createTestProvider();

  await provider.getHistory(
    "soil",
    createHistoryQuery({ limit: 1000 })
  );

  assert.deepEqual(
    getCalls(soil, "limit")[0].args,
    [1000]
  );
});

test("Recupera primero los registros históricos más recientes", async () => {
  const { provider, soil } = createTestProvider();

  await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  assert.deepEqual(
    getCalls(soil, "order").map(
      (call) => call.args
    ),
    [
      ["created_at", { ascending: false }],
      ["id", { ascending: false }]
    ]
  );
});

test("Devuelve el historial en orden ascendente", async () => {
  const { provider } = createTestProvider({
    soilResponse: successResponse([
      createSoilRow({ id: 41 }),
      createSoilRow({ id: 40 }),
      createSoilRow({ id: 39 })
    ])
  });

  const records = await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  assert.deepEqual(
    records.map((record) => record.id),
    [39, 40, 41]
  );
});

test("No modifica el arreglo original devuelto por Supabase", async () => {
  const original = [
    createSoilRow({ id: 41 }),
    createSoilRow({ id: 40 })
  ];

  const { provider } = createTestProvider({
    soilResponse: successResponse(original)
  });

  await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  assert.deepEqual(
    original.map((record) => record.id),
    [41, 40]
  );
});

test("Devuelve historial vacío cuando no hay coincidencias", async () => {
  const { provider } = createTestProvider({
    soilResponse: successResponse([])
  });

  assert.deepEqual(
    await provider.getHistory(
      "soil",
      createHistoryQuery()
    ),
    []
  );
});

test("Conserva el filtro de dispositivo en consultas históricas", async () => {
  const { provider, soil } = createTestProvider();

  await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  assert.deepEqual(
    getCalls(soil, "eq")[0].args,
    ["device_id", "SENSOR_02"]
  );
});

// ========================================
// VALIDACIÓN ANTES DE CONSULTAR
// ========================================

test("Rechaza estaciones inválidas sin realizar consultas", async () => {
  const { provider, soil, weather } =
    createTestProvider();

  await assert.rejects(
    () => provider.getLatest("unknown"),
    assertProviderError("INVALID_STATION")
  );

  assert.equal(soil.calls.length, 0);
  assert.equal(weather.calls.length, 0);
});

test("Rechaza límites inválidos antes de consultar Supabase", async () => {
  const { provider, soil } = createTestProvider();

  await assert.rejects(
    () => provider.getHistory(
      "soil",
      createHistoryQuery({ limit: 1001 })
    ),
    assertProviderError("INVALID_QUERY", "soil")
  );

  assert.equal(soil.calls.length, 0);
});

test("Rechaza fechas incorrectas antes de consultar Supabase", async () => {
  const { provider, weather } = createTestProvider();

  await assert.rejects(
    () => provider.getHistory(
      "weather",
      createHistoryQuery({ from: "invalid" })
    ),
    assertProviderError("INVALID_QUERY", "weather")
  );

  assert.equal(weather.calls.length, 0);
});

// ========================================
// MANEJO DE ERRORES
// ========================================

const errorCases = [
  {
    status: 401,
    code: "AUTH_ERROR",
    retryable: false
  },
  {
    status: 403,
    code: "ACCESS_DENIED",
    retryable: false
  },
  {
    status: 429,
    code: "RATE_LIMIT",
    retryable: true
  },
  {
    status: 503,
    code: "CONNECTION_ERROR",
    retryable: true
  },
  {
    status: 504,
    code: "TIMEOUT",
    retryable: true
  },
  {
    status: 400,
    code: "QUERY_ERROR",
    retryable: false
  },
  {
    status: 500,
    code: "QUERY_ERROR",
    retryable: true
  }
];

for (const item of errorCases) {
  test(`Controla errores HTTP ${item.status}`, async () => {
    const { provider } = createTestProvider({
      soilResponse: {
        data: null,
        error: { message: "Internal error" },
        status: item.status
      }
    });

    await assert.rejects(
      () => provider.getLatest("soil"),
      assertProviderError(
        item.code,
        "soil",
        item.retryable
      )
    );
  });
}

test("Controla errores de permisos de PostgreSQL", async () => {
  const { provider } = createTestProvider({
    weatherResponse: {
      data: null,
      error: { code: "42501" },
      status: 403
    }
  });

  await assert.rejects(
    () => provider.getLatest("weather"),
    assertProviderError(
      "ACCESS_DENIED",
      "weather",
      false
    )
  );
});

test("Controla excepciones de conexión", async () => {
  const { provider } = createTestProvider({
    soilResponse() {
      throw new TypeError("fetch failed");
    }
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError(
      "CONNECTION_ERROR",
      "soil",
      true
    )
  );
});

test("Rechaza respuestas que no contienen un arreglo", async () => {
  const { provider } = createTestProvider({
    soilResponse: successResponse({})
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError("INVALID_DATA", "soil")
  );
});

test("Rechaza respuestas exitosas con data nulo", async () => {
  const { provider } = createTestProvider({
    soilResponse: successResponse(null)
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError("INVALID_DATA", "soil")
  );
});

test("No expone información interna de Supabase", async () => {
  const sensitiveValue = "private-api-key-example";

  const { provider } = createTestProvider({
    soilResponse: {
      data: null,

      error: {
        message: `Invalid key: ${sensitiveValue}`
      },

      status: 401
    }
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    (error) => {
      assert.equal(error.code, "AUTH_ERROR");

      assert.equal(
        error.message.includes(sensitiveValue),
        false
      );

      return true;
    }
  );
});

// ========================================
// TIMEOUT
// ========================================

test("Envía una señal de cancelación al constructor de consultas", async () => {
  const { provider, soil } = createTestProvider();

  await provider.getLatest("soil");

  const signal =
    getCalls(soil, "abortSignal")[0].args[0];

  assert.ok(signal instanceof AbortSignal);
});

test("Clasifica correctamente una consulta cancelada por timeout", async () => {
  const { provider } = createTestProvider({
    timeoutMs: 10,

    soilResponse(signal) {
      return new Promise((resolve) => {
        const keepAlive = setTimeout(() => {
          resolve(successResponse([]));
        }, 1000);

        signal.addEventListener("abort", () => {
          clearTimeout(keepAlive);

          resolve({
            data: null,
            error: { message: "Aborted" },
            status: 0
          });
        }, { once: true });
      });
    }
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError(
      "TIMEOUT",
      "soil",
      true
    )
  );
});

// ========================================
// INDEPENDENCIA ENTRE ESTACIONES
// ========================================

test("Un fallo de suelo no impide consultar clima", async () => {
  const { provider } = createTestProvider({
    soilResponse: {
      data: null,
      error: { message: "Connection failed" },
      status: 503
    }
  });

  const results = await Promise.allSettled([
    provider.getLatest("soil"),
    provider.getLatest("weather")
  ]);

  assert.equal(results[0].status, "rejected");
  assert.equal(
    results[0].reason.code,
    "CONNECTION_ERROR"
  );

  assert.equal(results[1].status, "fulfilled");
  assert.deepEqual(
    results[1].value,
    createWeatherRow()
  );
});

test("Un fallo de clima no impide consultar suelo", async () => {
  const { provider } = createTestProvider({
    weatherResponse: {
      data: null,
      error: { message: "Access denied" },
      status: 403
    }
  });

  const results = await Promise.allSettled([
    provider.getLatest("soil"),
    provider.getLatest("weather")
  ]);

  assert.equal(results[0].status, "fulfilled");
  assert.deepEqual(
    results[0].value,
    createSoilRow()
  );

  assert.equal(results[1].status, "rejected");
  assert.equal(results[1].reason.code, "ACCESS_DENIED");
});

test("No sustituye un error de Supabase por registros simulados", async () => {
  const { provider } = createTestProvider({
    soilResponse: {
      data: null,
      error: { message: "Unavailable" },
      status: 503
    }
  });

  await assert.rejects(
    () => provider.getLatest("soil"),
    assertProviderError(
      "CONNECTION_ERROR",
      "soil"
    )
  );
});

// ========================================
// CONSERVACIÓN DE LOS DATOS ORIGINALES
// ========================================

test("Conserva la conductividad eléctrica en su unidad original", async () => {
  const { provider } = createTestProvider();

  const reading = await provider.getLatest("soil");

  assert.equal(reading.ec, 605);
  assert.equal(reading.electricalConductivity, undefined);
});

test("Conserva las mediciones originales con valor cero", async () => {
  const { provider } = createTestProvider();

  const reading = await provider.getLatest("weather");

  assert.equal(reading.wind_speed, 0);
  assert.equal(reading.rainfall, 0);
});

test("Conserva las mediciones nulas", async () => {
  const { provider } = createTestProvider({
    weatherResponse: successResponse([
      createWeatherRow({
        temperatura: null
      })
    ])
  });

  const reading = await provider.getLatest("weather");

  assert.equal(reading.temperatura, null);
});

test("Conserva las columnas adicionales de precipitación", async () => {
  const { provider } = createTestProvider({
    weatherResponse: successResponse([
      createWeatherRow({
        rainfall: 2,
        rainfall_last_hour: 5,
        rainfall_last_day: 12
      })
    ])
  });

  const reading = await provider.getLatest("weather");

  assert.equal(reading.rainfall, 2);
  assert.equal(reading.rainfall_last_hour, 5);
  assert.equal(reading.rainfall_last_day, 12);
});

test("El proveedor no realiza operaciones de escritura", async () => {
  const { provider, soil, weather } =
    createTestProvider();

  await provider.getLatest("soil");

  await provider.getHistory(
    "weather",
    createHistoryQuery()
  );

  const allowedMethods = new Set([
  "from",
  "select",
  "eq",
  "not",
  "gte",
  "lt",
  "order",
  "limit",
  "abortSignal",
  "range"
]);

  for (const call of [
    ...soil.calls,
    ...weather.calls
  ]) {
    assert.ok(
      allowedMethods.has(call.method)
    );
  }
});

// ========================================
// FILTRADO TEMPORAL METEOROLÓGICO - AGR-006
// ========================================

test("Excluye fechas nulas al consultar la última medición meteorológica", async () => {
  const { provider, weather } =
    createTestProvider();

  await provider.getLatest("weather");

  assert.deepEqual(
    getCalls(weather, "not"),
    [
      {
        method: "not",
        args: ["created_at", "is", null]
      }
    ]
  );
});

test("Excluye fechas nulas en consultas históricas meteorológicas", async () => {
  const { provider, weather } =
    createTestProvider();

  await provider.getHistory(
    "weather",
    createHistoryQuery()
  );

  assert.deepEqual(
    getCalls(weather, "not"),
    [
      {
        method: "not",
        args: ["created_at", "is", null]
      }
    ]
  );
});

test("No aplica el filtro de fechas nulas a la última medición de suelo", async () => {
  const { provider, soil } =
    createTestProvider();

  await provider.getLatest("soil");

  assert.equal(
    getCalls(soil, "not").length,
    0
  );
});

test("No aplica el filtro de fechas nulas al historial de suelo", async () => {
  const { provider, soil } =
    createTestProvider();

  await provider.getHistory(
    "soil",
    createHistoryQuery()
  );

  assert.equal(
    getCalls(soil, "not").length,
    0
  );
});

test("Aplica el filtro meteorológico antes del límite de registros", async () => {
  const { provider, weather } =
    createTestProvider();

  await provider.getLatest("weather");

  const methods = weather.calls.map(
    (call) => call.method
  );

  const filterIndex = methods.indexOf("not");
  const limitIndex = methods.indexOf("limit");

  assert.ok(filterIndex >= 0);
  assert.ok(limitIndex >= 0);
  assert.ok(filterIndex < limitIndex);
});

// ========================================
// OPTIMIZACIÓN DE CONSULTAS METEOROLÓGICAS
// ========================================

test("Solicita únicamente un registro para la última medición meteorológica", async () => {
  const { provider, weather } =
    createTestProvider();

  await provider.getLatest("weather");

  assert.deepEqual(
    getCalls(weather, "limit")[0].args,
    [1]
  );
});

test("Ordena clima por fecha descendente e id como desempate", async () => {
  const { provider, weather } =
    createTestProvider();

  await provider.getLatest("weather");

  assert.deepEqual(
    getCalls(weather, "order").map(
      (call) => call.args
    ),
    [
      ["created_at", { ascending: false }],
      ["id", { ascending: false }]
    ]
  );
});

test("Aplica los límites temporales y de registros al historial meteorológico", async () => {
  const { provider, weather, soil } =
    createTestProvider();

  const query = createHistoryQuery({
    limit: 100
  });

  await provider.getHistory(
    "weather",
    query
  );

  assert.deepEqual(
    getCalls(weather, "gte")[0].args,
    ["created_at", query.from]
  );

  assert.deepEqual(
    getCalls(weather, "lt")[0].args,
    ["created_at", query.to]
  );

  assert.deepEqual(
    getCalls(weather, "limit")[0].args,
    [100]
  );

  assert.equal(soil.calls.length, 0);
});

test("Devuelve null cuando no existen registros meteorológicos con fecha", async () => {
  const { provider } = createTestProvider({
    weatherResponse: successResponse([])
  });

  assert.equal(
    await provider.getLatest("weather"),
    null
  );
});

test("Devuelve historial meteorológico vacío cuando no hay coincidencias", async () => {
  const { provider } = createTestProvider({
    weatherResponse: successResponse([])
  });

  assert.deepEqual(
    await provider.getHistory(
      "weather",
      createHistoryQuery()
    ),
    []
  );
});

test("Devuelve el historial meteorológico en orden ascendente", async () => {
  const { provider } = createTestProvider({
    weatherResponse: successResponse([
      createWeatherRow({
        id: 670,
        created_at: "2026-12-05T02:08:20Z"
      }),

      createWeatherRow({
        id: 669,
        created_at: "2026-12-05T02:03:20Z"
      }),

      createWeatherRow({
        id: 668,
        created_at: "2026-12-05T01:58:20Z"
      })
    ])
  });

  const records = await provider.getHistory(
    "weather",
    createHistoryQuery({
      to: "2026-12-06T00:00:00.000Z"
    })
  );

  assert.deepEqual(
    records.map((record) => record.id),
    [668, 669, 670]
  );
});

// ========================================
// PAGINACIÓN HISTÓRICA - AGR-007
// ========================================

function createPaginatedRows(count) {
  return Array.from(
    { length: count },

    (_, index) => createWeatherRow({
      id: count - index,

      created_at: new Date(
        Date.parse("2026-12-04T23:00:00Z") -
        index * 60000
      ).toISOString()
    })
  );
}

function createPaginatedProvider(
  totalRecords,
  responseLimit = 1000
) {
  const rows = createPaginatedRows(
    totalRecords
  );

  let offset = 0;

  // El cliente simulado registra range().
  // Las respuestas reproducen el límite
  // efectivo de la fuente de datos.
  const fixture = createTestProvider({
    weatherResponse: () => {
      const ranges = getCalls(
        fixture.weather,
        "range"
      );

      const [start, end] =
        ranges.at(-1).args;

      assert.equal(start, offset);

      const pageSize = Math.min(
        end - start + 1,
        responseLimit
      );

      const page = rows.slice(
        start,
        start + pageSize
      );

      offset += page.length;

      return successResponse(page);
    }
  });

  return fixture;
}

test("Expone getHistoryPage", () => {
  const { provider } = createTestProvider();

  assert.equal(
    typeof provider.getHistoryPage,
    "function"
  );
});

const paginationCases = [
  // Total, límite solicitado,
  // límite de respuesta, devueltos,
  // truncamiento y número de consultas.

  [0, 500, 1000, 0, false, 1],
  [288, 500, 1000, 288, false, 2],
  [500, 500, 1000, 500, false, 2],
  [501, 500, 1000, 500, true, 1],
  [2016, 500, 1000, 500, true, 1],
  [1000, 1000, 1000, 1000, false, 2],
  [1001, 1000, 1000, 1000, true, 2],
  [2016, 1000, 200, 1000, true, 6],
  [500, 500, 200, 500, false, 4],
  [1, 1, 1000, 1, false, 2],
  [2, 1, 1000, 1, true, 1]
];

for (const [
  total,
  limit,
  responseLimit,
  expectedCount,
  expectedTruncated,
  expectedQueries
] of paginationCases) {
  test(`Detecta truncamiento: total=${total}, límite=${limit}, respuesta=${responseLimit}`, async () => {
    const {
      provider,
      weather,
      soil
    } = createPaginatedProvider(
      total,
      responseLimit
    );

    const result =
      await provider.getHistoryPage(
        "weather",

        createHistoryQuery({
          limit
        })
      );

    assert.equal(
      result.records.length,
      expectedCount
    );

    assert.equal(
      result.truncated,
      expectedTruncated
    );

    assert.equal(
      getCalls(weather, "range").length,
      expectedQueries
    );

    assert.equal(
      soil.calls.length,
      0
    );

    // Verificar orden cronológico.
    for (
      let index = 1;
      index < result.records.length;
      index++
    ) {
      assert.ok(
        Date.parse(
          result.records[index].created_at
        ) >=
        Date.parse(
          result.records[index - 1].created_at
        )
      );
    }

    // La lectura más reciente se conserva.
    if (expectedCount > 0) {
      assert.equal(
        result.records.at(-1).id,
        total
      );

      assert.equal(
        result.records[0].id,
        total - expectedCount + 1
      );
    }
  });
}

test("Solicita únicamente un registro adicional con límite 500", async () => {
  const {
    provider,
    weather
  } = createPaginatedProvider(2016);

  await provider.getHistoryPage(
    "weather",

    createHistoryQuery({
      limit: 500
    })
  );

  assert.deepEqual(
    getCalls(weather, "range")
      .map((call) => call.args),

    [[0, 500]]
  );
});

test("Divide la recuperación de 1001 registros en dos consultas", async () => {
  const {
    provider,
    weather
  } = createPaginatedProvider(2016);

  await provider.getHistoryPage(
    "weather",

    createHistoryQuery({
      limit: 1000
    })
  );

  assert.deepEqual(
    getCalls(weather, "range")
      .map((call) => call.args),

    [
      [0, 999],
      [1000, 1000]
    ]
  );
});

test("Conserva los filtros temporales en todas las páginas", async () => {
  const {
    provider,
    weather
  } = createPaginatedProvider(
    2016,
    200
  );

  const query = createHistoryQuery({
    limit: 500
  });

  await provider.getHistoryPage(
    "weather",
    query
  );

  for (const call of getCalls(
    weather,
    "gte"
  )) {
    assert.deepEqual(
      call.args,
      ["created_at", query.from]
    );
  }

  for (const call of getCalls(
    weather,
    "lt"
  )) {
    assert.deepEqual(
      call.args,
      ["created_at", query.to]
    );
  }

  assert.equal(
    getCalls(weather, "gte").length,
    3
  );

  assert.equal(
    getCalls(weather, "lt").length,
    3
  );
});

test("Conserva el filtro de fechas nulas de clima", async () => {
  const {
    provider,
    weather
  } = createPaginatedProvider(2016);

  await provider.getHistoryPage(
    "weather",
    createHistoryQuery()
  );

  assert.deepEqual(
    getCalls(weather, "not")[0].args,

    ["created_at", "is", null]
  );
});

test("Conserva el filtro del dispositivo de suelo", async () => {
  let calls = 0;

  const {
    provider,
    soil,
    weather
  } = createTestProvider({
    soilResponse: () => {
      calls++;

      return successResponse(
        calls === 1
          ? [createSoilRow()]
          : []
      );
    }
  });

  const result =
    await provider.getHistoryPage(
      "soil",
      createHistoryQuery()
    );

  assert.equal(
    result.records.length,
    1
  );

  assert.equal(
    result.truncated,
    false
  );

  assert.deepEqual(
    getCalls(soil, "eq")
      .map((call) => call.args),

    [
      ["device_id", "SENSOR_02"],
      ["device_id", "SENSOR_02"]
    ]
  );

  assert.equal(
    weather.calls.length,
    0
  );
});

test("Rechaza registros duplicados dentro de una página", async () => {
  const row = createWeatherRow();

  const { provider } = createTestProvider({
    weatherResponse: successResponse([
      row,
      { ...row }
    ])
  });

  await assert.rejects(
    () => provider.getHistoryPage(
      "weather",
      createHistoryQuery()
    ),

    assertProviderError(
      "INVALID_DATA",
      "weather"
    )
  );
});

test("Rechaza duplicados entre páginas", async () => {
  const row = createWeatherRow();

  const { provider } = createTestProvider({
    weatherResponse: () =>
      successResponse([row])
  });

  await assert.rejects(
    () => provider.getHistoryPage(
      "weather",
      createHistoryQuery()
    ),

    assertProviderError(
      "INVALID_DATA",
      "weather"
    )
  );
});

test("Identifica como duplicados identificadores numéricos y string equivalentes", async () => {
  const { provider } = createTestProvider({
    weatherResponse: successResponse([
      createWeatherRow({ id: 670 }),
      createWeatherRow({ id: "670" })
    ])
  });

  await assert.rejects(
    () => provider.getHistoryPage(
      "weather",
      createHistoryQuery()
    ),

    assertProviderError(
      "INVALID_DATA",
      "weather"
    )
  );
});

test("Rechaza registros históricos sin fecha", async () => {
  const { provider } = createTestProvider({
    weatherResponse: successResponse([
      createWeatherRow({
        created_at: null
      })
    ])
  });

  await assert.rejects(
    () => provider.getHistoryPage(
      "weather",
      createHistoryQuery()
    ),

    assertProviderError(
      "INVALID_DATA",
      "weather"
    )
  );
});

test("Rechaza registros fuera del periodo solicitado", async () => {
  const { provider } = createTestProvider({
    weatherResponse: successResponse([
      createWeatherRow({
        created_at: "2020-01-01T00:00:00Z"
      })
    ])
  });

  await assert.rejects(
    () => provider.getHistoryPage(
      "weather",
      createHistoryQuery()
    ),

    assertProviderError(
      "INVALID_DATA",
      "weather"
    )
  );
});

test("Rechaza respuestas superiores al tamaño solicitado", async () => {
  const { provider } = createTestProvider({
    weatherResponse: successResponse(
      createPaginatedRows(3)
    )
  });

  await assert.rejects(
    () => provider.getHistoryPage(
      "weather",

      createHistoryQuery({
        limit: 1
      })
    ),

    assertProviderError(
      "INVALID_DATA",
      "weather"
    )
  );
});

test("Mantiene el máximo público de 1000 registros", async () => {
  const {
    provider,
    weather
  } = createTestProvider();

  await assert.rejects(
    () => provider.getHistoryPage(
      "weather",

      createHistoryQuery({
        limit: 1001
      })
    ),

    assertProviderError(
      "INVALID_QUERY",
      "weather"
    )
  );

  assert.equal(
    weather.calls.length,
    0
  );
});

test("Propaga errores ocurridos durante la segunda página", async () => {
  let calls = 0;

  const { provider } = createTestProvider({
    weatherResponse: () => {
      calls++;

      if (calls === 1) {
        return successResponse([
          createWeatherRow({
            created_at: "2026-12-04T23:00:00.000Z"
          })
        ]);
      }

      return {
        data: null,

        error: {
          message: "Connection error"
        },

        status: 503
      };
    }
  });

  await assert.rejects(
    () => provider.getHistoryPage(
      "weather",
      createHistoryQuery()
    ),

    assertProviderError(
      "CONNECTION_ERROR",
      "weather"
    )
  );

  assert.equal(calls, 2);
});