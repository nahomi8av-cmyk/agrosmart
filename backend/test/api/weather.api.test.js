import test from "node:test";
import assert from "node:assert/strict";

import {
  createApp
} from "../../src/app.js";

import {
  createDependencies
} from "../../src/config/dependencies.js";

import {
  ProviderError
} from "../../src/repositories/providers/provider.error.js";

import {
  listenTestServer,
  closeTestServer
} from "../helpers/http-server.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const WEATHER_VARIABLES = [
  "airTemperature",
  "airHumidity",
  "windSpeed",
  "windDirection",
  "rainfall",
  "luminosity"
];

const WEATHER_UNITS = {
  airTemperature: "°C",
  airHumidity: "%",
  windSpeed: "km/h",
  windDirection: "°",
  rainfall: "mm",
  luminosity: "lx"
};

const WEATHER_COLUMNS = {
  airTemperature: "temperatura",
  airHumidity: "humedad",
  windSpeed: "wind_speed",
  windDirection: "wind_direction",
  rainfall: "rainfall",
  luminosity: "luminosidad"
};

// ========================================
// DATOS AUXILIARES
// ========================================

function createWeatherRow(
  ageSeconds = 60,
  overrides = {}
) {
  return {
    id: 670,

    created_at: new Date(
      Date.now() - ageSeconds * 1000
    ).toISOString(),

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

function createSoilRow(
  ageSeconds = 60,
  overrides = {}
) {
  return {
    id: 41,

    created_at: new Date(
      Date.now() - ageSeconds * 1000
    ).toISOString(),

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

// ========================================
// PROVEEDOR SIMULADO
// ========================================

function createTestProvider({
  weatherLatest = createWeatherRow(),
  soilLatest = createSoilRow(),

  weatherError = null,
  soilError = null
} = {}) {
  const calls = [];

  const provider = {
    source: "supabase",

    async getLatest(stationType) {
      calls.push({
        method: "getLatest",
        stationType
      });

      if (stationType === "weather") {
        if (weatherError) {
          throw weatherError;
        }

        return weatherLatest;
      }

      if (stationType === "soil") {
        if (soilError) {
          throw soilError;
        }

        return soilLatest;
      }

      throw new Error(
        "Unexpected station type"
      );
    },

    async getHistory(stationType, query) {
      calls.push({
        method: "getHistory",
        stationType,
        query
      });

      return [];
    }
  };

  return { provider, calls };
}

// ========================================
// SERVIDOR DE PRUEBA
// ========================================

async function startTestServer(
  t,
  {
    source = "supabase",
    provider = null,
    soilMaxAgeSeconds = 600,
    weatherMaxAgeSeconds = 600
  } = {}
) {
  const options = {
    config: {
      dataSource: source,
      soilMaxAgeSeconds,
      weatherMaxAgeSeconds
    }
  };

  if (provider !== null) {
    options.providerFactory = async () =>
      provider;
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

async function request(
  baseUrl,
  path = "/api/v1/weather/latest",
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

  return { response, body };
}

async function executeScenario(
  t,
  options = {}
) {
  const {
    provider,
    calls
  } = createTestProvider(options);

  const { baseUrl } = await startTestServer(
    t,

    {
      provider,

      soilMaxAgeSeconds:
        options.soilMaxAgeSeconds ?? 600,

      weatherMaxAgeSeconds:
        options.weatherMaxAgeSeconds ?? 600
    }
  );

  const result = await request(baseUrl);

  return {
    ...result,
    calls,
    baseUrl
  };
}

// ========================================
// FUNCIONES DE VERIFICACIÓN
// ========================================

function assertSuccess(
  response,
  body,
  source,
  status
) {
  assert.equal(response.status, 200);
  assert.equal(body.success, true);

  assert.deepEqual(
    Object.keys(body).sort(),
    ["success", "data", "meta"].sort()
  );

  assert.deepEqual(
    Object.keys(body.data).sort(),
    ["reading", "availability"].sort()
  );

  assert.equal(body.meta.source, source);

  assert.equal(
    body.data.availability.stationId,
    "weather-01"
  );

  assert.equal(
    body.data.availability.status,
    status
  );

  assert.ok(
    Number.isFinite(
      Date.parse(body.meta.generatedAt)
    )
  );
}

function assertNormalizedReading(
  reading,
  source
) {
  assert.ok(reading);

  assert.equal(typeof reading.id, "string");
  assert.equal(reading.stationId, "weather-01");
  assert.equal(reading.stationType, "weather");
  assert.equal(reading.source, source);

  for (const property of [
    "measurements",
    "units",
    "quality"
  ]) {
    assert.deepEqual(
      Object.keys(reading[property]).sort(),
      [...WEATHER_VARIABLES].sort()
    );
  }

  assert.deepEqual(
    reading.units,
    WEATHER_UNITS
  );

  for (const variable of WEATHER_VARIABLES) {
    const quality = reading.quality[variable];

    assert.ok(
      ["valid", "missing", "invalid"]
        .includes(quality)
    );

    if (quality === "valid") {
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

function assertErrorResponse(
  response,
  body,
  status,
  code
) {
  assert.equal(response.status, status);
  assert.equal(body.success, false);
  assert.equal(body.error.code, code);

  assert.equal(
    typeof body.error.message,
    "string"
  );

  assert.equal(
    Object.hasOwn(body, "data"),
    false
  );
}

// ========================================
// INTEGRACIÓN MOCK REAL
// ========================================

test("GET /weather/latest funciona con el proveedor mock real", async (t) => {
  const { baseUrl } = await startTestServer(
    t,

    {
      source: "mock"
    }
  );

  const {
    response,
    body
  } = await request(baseUrl);

  assertSuccess(
    response,
    body,
    "mock",
    "available"
  );

  assertNormalizedReading(
    body.data.reading,
    "mock"
  );

  assert.equal(
    body.data.reading.id,
    "weather-mock-2016"
  );

  assert.ok(
    body.data.availability.ageSeconds >= 60
  );
});

test("Conserva la precipitación cero válida en mock", async (t) => {
  const { baseUrl } = await startTestServer(
    t,

    {
      source: "mock"
    }
  );

  const { body } = await request(baseUrl);

  const { reading } = body.data;

  assert.equal(
    reading.measurements.rainfall,
    0
  );

  assert.equal(
    reading.quality.rainfall,
    "valid"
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
    reading.metadata.rainfallMode,
    "interval"
  );

  assert.equal(
    reading.metadata.rainfallPeriodSeconds,
    300
  );
});

// ========================================
// RESPUESTA SUPABASE SIMULADA
// ========================================

test("Devuelve un StationSnapshot meteorológico completo", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t);

  assertSuccess(
    response,
    body,
    "supabase",
    "available"
  );

  assertNormalizedReading(
    body.data.reading,
    "supabase"
  );

  assert.equal(
    body.data.reading.id,
    "weather-supabase-670"
  );

  assert.deepEqual(
    body.data.reading.measurements,
    {
      airTemperature: 24.22,
      airHumidity: 52.66,
      windSpeed: 10.3,
      windDirection: 270,
      rainfall: 1.2,
      luminosity: 0.07
    }
  );

  assert.ok(
    Object.values(
      body.data.reading.quality
    ).every(
      (quality) => quality === "valid"
    )
  );
});

test("Devuelve el tipo de contenido JSON", async (t) => {
  const { response } =
    await executeScenario(t);

  assert.match(
    response.headers.get("content-type"),
    /application\/json/
  );
});

test("Incluye los metadatos meteorológicos correspondientes", async (t) => {
  const { body } = await executeScenario(t);

  assert.deepEqual(
    body.data.reading.metadata,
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

test("Conserva la fecha original de almacenamiento", async (t) => {
  const weatherLatest = createWeatherRow();

  const { body } = await executeScenario(
    t,
    { weatherLatest }
  );

  assert.equal(
    body.data.reading.measuredAt,
    weatherLatest.created_at
  );

  assert.equal(
    body.data.reading.receivedAt,
    weatherLatest.created_at
  );

  assert.equal(
    body.data.availability.lastMeasuredAt,
    weatherLatest.created_at
  );
});

test("Calcula la antigüedad correctamente", async (t) => {
  const { body } = await executeScenario(t);

  const {
    reading,
    availability
  } = body.data;

  const expectedAge = (
    Date.parse(availability.checkedAt) -
    Date.parse(reading.measuredAt)
  ) / 1000;

  assert.equal(
    availability.ageSeconds,
    expectedAge
  );
});

// ========================================
// DISPONIBILIDAD
// ========================================

for (const [
  ageSeconds,
  maxAgeSeconds,
  expectedStatus
] of [
  [60, 600, "available"],
  [1800, 600, "stale"],
  [300, 120, "stale"],
  [1800, 3600, "available"]
]) {
  test(`Determina ${expectedStatus} con antigüedad ${ageSeconds} y límite ${maxAgeSeconds}`, async (t) => {
    const {
      response,
      body
    } = await executeScenario(t, {
      weatherLatest: createWeatherRow(
        ageSeconds
      ),

      weatherMaxAgeSeconds: maxAgeSeconds
    });

    assertSuccess(
      response,
      body,
      "supabase",
      expectedStatus
    );

    assertNormalizedReading(
      body.data.reading,
      "supabase"
    );

    assert.equal(
      body.data.availability.maxAgeSeconds,
      maxAgeSeconds
    );

    assert.ok(
      body.data.availability.ageSeconds >=
      ageSeconds
    );
  });
}

test("Devuelve HTTP 200 cuando no existen registros meteorológicos", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t, {
    weatherLatest: null
  });

  assertSuccess(
    response,
    body,
    "supabase",
    "unavailable"
  );

  assert.equal(body.data.reading, null);

  assert.equal(
    body.data.availability.ageSeconds,
    null
  );

  assert.equal(
    body.data.availability.lastMeasuredAt,
    null
  );
});

// ========================================
// CALIDAD DE LAS MEDICIONES
// ========================================

for (const variable of WEATHER_VARIABLES) {
  const column = WEATHER_COLUMNS[variable];

  for (const [value, expectedQuality] of [
    [null, "missing"],
    [undefined, "missing"],
    ["10", "invalid"],
    [NaN, "invalid"],
    [Infinity, "invalid"]
  ]) {
    test(`Normaliza ${variable} con ${String(value)} como ${expectedQuality}`, async (t) => {
      const {
        response,
        body
      } = await executeScenario(t, {
        weatherLatest: createWeatherRow(
          60,

          {
            [column]: value
          }
        )
      });

      assertSuccess(
        response,
        body,
        "supabase",
        "available"
      );

      const { reading } = body.data;

      assert.equal(
        reading.measurements[variable],
        null
      );

      assert.equal(
        reading.quality[variable],
        expectedQuality
      );

      assert.equal(
        reading.units[variable],
        WEATHER_UNITS[variable]
      );
    });
  }
}

test("Conserva una lectura reciente sin variables válidas", async (t) => {
  const overrides = Object.fromEntries(
    Object.values(WEATHER_COLUMNS)
      .map((column) => [column, null])
  );

  const {
    response,
    body
  } = await executeScenario(t, {
    weatherLatest: createWeatherRow(
      60,
      overrides
    )
  });

  assertSuccess(
    response,
    body,
    "supabase",
    "available"
  );

  for (const variable of WEATHER_VARIABLES) {
    assert.equal(
      body.data.reading.measurements[variable],
      null
    );

    assert.equal(
      body.data.reading.quality[variable],
      "missing"
    );
  }
});

// ========================================
// CEROS AMBIGUOS
// ========================================

for (const variable of WEATHER_VARIABLES) {
  test(`Identifica cero ambiguo de Supabase en ${variable}`, async (t) => {
    const {
      response,
      body
    } = await executeScenario(t, {
      weatherLatest: createWeatherRow(
        60,

        {
          [WEATHER_COLUMNS[variable]]: 0
        }
      )
    });

    assertSuccess(
      response,
      body,
      "supabase",
      "available"
    );

    const { reading } = body.data;

    assert.equal(
      reading.measurements[variable],
      null
    );

    assert.equal(
      reading.quality[variable],
      "invalid"
    );

    assert.deepEqual(
      reading.metadata.ambiguousZeroVariables,
      [variable]
    );
  });
}

test("Identifica simultáneamente todos los ceros ambiguos", async (t) => {
  const overrides = Object.fromEntries(
    Object.values(WEATHER_COLUMNS)
      .map((column) => [column, 0])
  );

  const { body } = await executeScenario(t, {
    weatherLatest: createWeatherRow(
      60,

      {
        ...overrides,
        rainfall_last_hour: 0,
        rainfall_last_day: 0
      }
    )
  });

  const { reading } = body.data;

  for (const variable of WEATHER_VARIABLES) {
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
    [...reading.metadata.ambiguousZeroVariables].sort(),
    [
      ...WEATHER_VARIABLES,
      "rainfallLastHour",
      "rainfallLastDay"
    ].sort()
  );
});

// ========================================
// DIRECCIÓN DEL VIENTO
// ========================================

for (const [
  direction,
  expectedValue,
  expectedQuality
] of [
  [0, null, "invalid"],
  [90, 90, "valid"],
  [270, 270, "valid"],
  [359.99, 359.99, "valid"],
  [360, 0, "valid"],
  [361, null, "invalid"],
  [-1, null, "invalid"]
]) {
  test(`Procesa dirección meteorológica de ${direction} grados`, async (t) => {
    const { body } = await executeScenario(t, {
      weatherLatest: createWeatherRow(
        60,

        {
          wind_direction: direction
        }
      )
    });

    const { reading } = body.data;

    assert.equal(
      reading.measurements.windDirection,
      expectedValue
    );

    assert.equal(
      reading.quality.windDirection,
      expectedQuality
    );

    assert.equal(
      reading.metadata.ambiguousZeroVariables
        .includes("windDirection"),
      direction === 0
    );
  });
}

// ========================================
// ACUMULADOS DE PRECIPITACIÓN
// ========================================

for (const [column, property] of [
  ["rainfall_last_hour", "rainfallLastHour"],
  ["rainfall_last_day", "rainfallLastDay"]
]) {
  for (const [value, expected] of [
    [2.5, 2.5],
    [100, 100],
    [0, null],
    [-1, null],
    [null, null],
    ["5", null]
  ]) {
    test(`Procesa acumulado ${property} con valor ${String(value)}`, async (t) => {
      const { body } = await executeScenario(t, {
        weatherLatest: createWeatherRow(
          60,

          {
            [column]: value
          }
        )
      });

      const { metadata } = body.data.reading;

      assert.equal(
        metadata[property],
        expected
      );

      assert.equal(
        metadata.ambiguousZeroVariables
          .includes(property),
        value === 0
      );

      assert.equal(
        metadata.rainfallAccumulationUnit,
        "mm"
      );
    });
  }
}

test("No suma ni recalcula los acumulados meteorológicos", async (t) => {
  const { body } = await executeScenario(t, {
    weatherLatest: createWeatherRow(
      60,

      {
        rainfall: 50,
        rainfall_last_hour: 5,
        rainfall_last_day: 12
      }
    )
  });

  const { reading } = body.data;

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

  assert.equal(
    reading.metadata.rainfallMode,
    "unknown"
  );
});

// ========================================
// FECHAS E IDENTIFICADORES INCORRECTOS
// ========================================

for (const [name, overrides] of [
  ["fecha nula", { created_at: null }],
  ["fecha ausente", { created_at: undefined }],
  ["fecha inválida", { created_at: "invalid-date" }],
  ["identificador nulo", { id: null }],
  ["identificador negativo", { id: -1 }],
  ["identificador inválido", { id: "abc" }]
]) {
  test(`Devuelve HTTP 503 ante registro con ${name}`, async (t) => {
    const {
      response,
      body
    } = await executeScenario(t, {
      weatherLatest: createWeatherRow(
        60,
        overrides
      )
    });

    assertErrorResponse(
      response,
      body,
      503,
      "DATA_SOURCE_ERROR"
    );
  });
}

test("Devuelve HTTP 503 ante una medición futura", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t, {
    weatherLatest: createWeatherRow(-60)
  });

  assertErrorResponse(
    response,
    body,
    503,
    "DATA_SOURCE_ERROR"
  );
});

// ========================================
// ERRORES CONTROLADOS
// ========================================

for (const code of [
  "CONNECTION_ERROR",
  "TIMEOUT",
  "AUTH_ERROR",
  "ACCESS_DENIED",
  "RATE_LIMIT",
  "QUERY_ERROR",
  "INVALID_DATA"
]) {
  test(`Devuelve HTTP 503 ante ${code}`, async (t) => {
    const {
      response,
      body
    } = await executeScenario(t, {
      weatherError: new ProviderError(
        code,
        "Error simulado.",

        {
          source: "supabase",
          stationType: "weather"
        }
      )
    });

    assertErrorResponse(
      response,
      body,
      503,
      "DATA_SOURCE_ERROR"
    );
  });
}

test("No expone información privada del proveedor", async (t) => {
  const privateValue =
    "private-api-key-example";

  const {
    response,
    body
  } = await executeScenario(t, {
    weatherError: new ProviderError(
      "AUTH_ERROR",
      `Invalid API key: ${privateValue}`
    )
  });

  assertErrorResponse(
    response,
    body,
    503,
    "DATA_SOURCE_ERROR"
  );

  assert.equal(
    JSON.stringify(body).includes(privateValue),
    false
  );
});

test("No realiza consultas adicionales ante errores meteorológicos", async (t) => {
  const {
    response,
    body,
    calls
  } = await executeScenario(t, {
    weatherError: new ProviderError(
      "CONNECTION_ERROR",
      "Error simulado."
    )
  });

  assertErrorResponse(
    response,
    body,
    503,
    "DATA_SOURCE_ERROR"
  );

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "weather"
    }
  ]);
});

// ========================================
// EXCEPCIONES INESPERADAS
// ========================================

for (const error of [
  new Error("Unexpected private error"),

  new ProviderError(
    "INVALID_CONFIGURATION",
    "Unexpected private error"
  )
]) {
  test(`Controla excepción meteorológica ${error.name}`, async (t) => {
    const {
      response,
      body
    } = await executeScenario(t, {
      weatherError: error
    });

    assertErrorResponse(
      response,
      body,
      500,
      "INTERNAL_ERROR"
    );

    assert.equal(
      JSON.stringify(body)
        .includes("Unexpected private error"),
      false
    );
  });
}

// ========================================
// ALCANCE DE LAS CONSULTAS
// ========================================

test("Consulta exclusivamente la última medición meteorológica", async (t) => {
  const { calls } = await executeScenario(t);

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "weather"
    }
  ]);
});

test("Realiza una consulta nueva por cada solicitud", async (t) => {
  const {
    provider,
    calls
  } = createTestProvider();

  const { baseUrl } = await startTestServer(
    t,
    { provider }
  );

  await request(baseUrl);
  await request(baseUrl);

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

// ========================================
// INDEPENDENCIA ENTRE ESTACIONES
// ========================================

test("Ambas estaciones funcionan dentro de una misma instancia de Express", async (t) => {
  const { baseUrl } = await startTestServer(
    t,

    {
      source: "mock"
    }
  );

  const [soil, weather] = await Promise.all([
    request(
      baseUrl,
      "/api/v1/soil/latest"
    ),

    request(baseUrl)
  ]);

  assert.equal(soil.response.status, 200);
  assert.equal(weather.response.status, 200);

  assert.equal(
    soil.body.data.reading.stationId,
    "soil-01"
  );

  assert.equal(
    weather.body.data.reading.stationId,
    "weather-01"
  );

  assert.equal(
    Object.keys(
      soil.body.data.reading.measurements
    ).length,
    7
  );

  assert.equal(
    Object.keys(
      weather.body.data.reading.measurements
    ).length,
    6
  );
});

test("Ambas estaciones consultan únicamente sus propios registros", async (t) => {
  const {
    provider,
    calls
  } = createTestProvider();

  const { baseUrl } = await startTestServer(
    t,
    { provider }
  );

  const soil = await request(
    baseUrl,
    "/api/v1/soil/latest"
  );

  const weather = await request(baseUrl);

  assert.equal(
    soil.body.data.reading.id,
    "soil-supabase-41"
  );

  assert.equal(
    weather.body.data.reading.id,
    "weather-supabase-670"
  );

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "soil"
    },
    {
      method: "getLatest",
      stationType: "weather"
    }
  ]);
});

test("Un error de suelo no impide consultar clima", async (t) => {
  const { provider } = createTestProvider({
    soilError: new ProviderError(
      "CONNECTION_ERROR",
      "Error de suelo."
    )
  });

  const { baseUrl } = await startTestServer(
    t,
    { provider }
  );

  const [soil, weather] = await Promise.all([
    request(
      baseUrl,
      "/api/v1/soil/latest"
    ),

    request(baseUrl)
  ]);

  assertErrorResponse(
    soil.response,
    soil.body,
    503,
    "DATA_SOURCE_ERROR"
  );

  assertSuccess(
    weather.response,
    weather.body,
    "supabase",
    "available"
  );
});

test("Un error meteorológico no impide consultar suelo", async (t) => {
  const { provider } = createTestProvider({
    weatherError: new ProviderError(
      "CONNECTION_ERROR",
      "Error meteorológico."
    )
  });

  const { baseUrl } = await startTestServer(
    t,
    { provider }
  );

  const [soil, weather] = await Promise.all([
    request(
      baseUrl,
      "/api/v1/soil/latest"
    ),

    request(baseUrl)
  ]);

  assert.equal(soil.response.status, 200);
  assert.equal(soil.body.success, true);

  assertErrorResponse(
    weather.response,
    weather.body,
    503,
    "DATA_SOURCE_ERROR"
  );
});

test("La ausencia de registros meteorológicos no afecta a suelo", async (t) => {
  const { provider } = createTestProvider({
    weatherLatest: null
  });

  const { baseUrl } = await startTestServer(
    t,
    { provider }
  );

  const [soil, weather] = await Promise.all([
    request(
      baseUrl,
      "/api/v1/soil/latest"
    ),

    request(baseUrl)
  ]);

  assert.equal(soil.response.status, 200);

  assert.equal(
    soil.body.data.availability.status,
    "available"
  );

  assertSuccess(
    weather.response,
    weather.body,
    "supabase",
    "unavailable"
  );
});

test("Cada estación mantiene su límite independiente de antigüedad", async (t) => {
  const { provider } = createTestProvider({
    soilLatest: createSoilRow(300),
    weatherLatest: createWeatherRow(300)
  });

  const { baseUrl } = await startTestServer(
    t,

    {
      provider,
      soilMaxAgeSeconds: 120,
      weatherMaxAgeSeconds: 600
    }
  );

  const [soil, weather] = await Promise.all([
    request(
      baseUrl,
      "/api/v1/soil/latest"
    ),

    request(baseUrl)
  ]);

  assert.equal(
    soil.body.data.availability.status,
    "stale"
  );

  assert.equal(
    weather.body.data.availability.status,
    "available"
  );

  assert.equal(
    soil.body.data.availability.maxAgeSeconds,
    120
  );

  assert.equal(
    weather.body.data.availability.maxAgeSeconds,
    600
  );
});

test("La política de ceros ambiguos meteorológicos no modifica la política de suelo", async (t) => {
  const { provider } = createTestProvider({
    soilLatest: createSoilRow(
      60,

      {
        humedad: 0
      }
    ),

    weatherLatest: createWeatherRow(
      60,

      {
        humedad: 0
      }
    )
  });

  const { baseUrl } = await startTestServer(
    t,
    { provider }
  );

  const [soil, weather] = await Promise.all([
    request(
      baseUrl,
      "/api/v1/soil/latest"
    ),

    request(baseUrl)
  ]);

  assert.equal(
    soil.body.data.reading.measurements.soilMoisture,
    0
  );

  assert.equal(
    soil.body.data.reading.quality.soilMoisture,
    "valid"
  );

  assert.equal(
    weather.body.data.reading.measurements.airHumidity,
    null
  );

  assert.equal(
    weather.body.data.reading.quality.airHumidity,
    "invalid"
  );
});

// ========================================
// RUTAS FUERA DEL ALCANCE
// ========================================

for (const path of [
  "/api/v1/weather/history",
  "/api/v1/soil/history",
  "/api/v1/dashboard"
]) {
  test(`Mantiene HTTP 404 para ${path}`, async (t) => {
    const {
      provider,
      calls
    } = createTestProvider();

    const { baseUrl } = await startTestServer(
      t,
      { provider }
    );

    const {
      response,
      body
    } = await request(
      baseUrl,
      path
    );

    assertErrorResponse(
      response,
      body,
      404,
      "ROUTE_NOT_FOUND"
    );

    assert.equal(calls.length, 0);
  });
}

for (const method of [
  "POST",
  "PUT",
  "PATCH",
  "DELETE"
]) {
  test(`No permite ${method} en el endpoint meteorológico`, async (t) => {
    const {
      provider,
      calls
    } = createTestProvider();

    const { baseUrl } = await startTestServer(
      t,
      { provider }
    );

    const {
      response,
      body
    } = await request(
      baseUrl,
      "/api/v1/weather/latest",
      { method }
    );

    assertErrorResponse(
      response,
      body,
      404,
      "ROUTE_NOT_FOUND"
    );

    assert.equal(calls.length, 0);
  });
}

// ========================================
// REGRESIÓN DE FUNCIONALIDADES
// ========================================

test("El endpoint de salud continúa funcionando con ambas estaciones", async (t) => {
  const { baseUrl } = await startTestServer(
    t,

    {
      source: "mock"
    }
  );

  const {
    response,
    body
  } = await request(
    baseUrl,
    "/api/v1/health"
  );

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.status, "ok");
});

test("El frontend continúa disponible después de integrar clima", async (t) => {
  const { baseUrl } = await startTestServer(
    t,

    {
      source: "mock"
    }
  );

  const response = await fetch(
    baseUrl,

    {
      signal: AbortSignal.timeout(5000)
    }
  );

  assert.equal(response.status, 200);

  assert.match(
    response.headers.get("content-type"),
    /text\/html/
  );

  assert.match(
    await response.text(),
    /AgroSmart/i
  );
});