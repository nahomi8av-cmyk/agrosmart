import test from "node:test";
import assert from "node:assert/strict";

import { createApp } from "../../src/app.js";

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
// DATOS AUXILIARES
// ========================================

const SOIL_VARIABLES = [
  "soilTemperature",
  "soilMoisture",
  "ph",
  "electricalConductivity",
  "nitrogen",
  "phosphorus",
  "potassium"
];

const EXPECTED_UNITS = {
  soilTemperature: "°C",
  soilMoisture: "%",
  ph: null,
  electricalConductivity: "dS/m",
  nitrogen: "mg/kg",
  phosphorus: "mg/kg",
  potassium: "mg/kg"
};

function createRawReading(
  ageSeconds = 60,
  overrides = {}
) {
  return {
    id: 41,
    device_id: "SENSOR_02",

    created_at: new Date(
      Date.now() - ageSeconds * 1000
    ).toISOString(),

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

function createTestProvider({
  latest = createRawReading(),
  error = null
} = {}) {
  const calls = [];

  const provider = {
    source: "supabase",

    async getLatest(stationType) {
      calls.push({
        method: "getLatest",
        stationType
      });

      if (error) {
        throw error;
      }

      return latest;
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
// SERVIDOR HTTP DE PRUEBA
// ========================================

async function startTestServer(
  t,
  {
    source = "supabase",
    provider = null,
    maxAgeSeconds = 600
  } = {}
) {
  const options = {
    config: {
      dataSource: source,
      soilMaxAgeSeconds: maxAgeSeconds,
      weatherMaxAgeSeconds: 600
    }
  };

  if (provider !== null) {
    options.providerFactory = async () =>
      provider;
  }

  const dependencies =
    await createDependencies(options);

  const app = createApp({
    soilRoutes: dependencies.soilRoutes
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

async function requestLatest(baseUrl) {
  const response = await fetch(
    `${baseUrl}/api/v1/soil/latest`,
    {
      signal: AbortSignal.timeout(5000)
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

      maxAgeSeconds:
        options.maxAgeSeconds ?? 600
    }
  );

  const result = await requestLatest(
    baseUrl
  );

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
  source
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

  assert.ok(
    Number.isFinite(
      Date.parse(body.meta.generatedAt)
    )
  );

  assert.equal(
    body.data.availability.stationId,
    "soil-01"
  );
}

function assertNormalizedReading(
  reading,
  source
) {
  assert.ok(reading);

  assert.equal(typeof reading.id, "string");
  assert.equal(reading.stationId, "soil-01");
  assert.equal(reading.stationType, "soil");
  assert.equal(reading.source, source);

  for (const key of [
    "measurements",
    "units",
    "quality"
  ]) {
    assert.deepEqual(
      Object.keys(reading[key]).sort(),
      [...SOIL_VARIABLES].sort()
    );
  }

  assert.deepEqual(
    reading.units,
    EXPECTED_UNITS
  );

  for (const variable of SOIL_VARIABLES) {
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
// INTEGRACIÓN CON MOCK REAL
// ========================================

test("GET /soil/latest funciona con el proveedor mock real", async (t) => {
  const { baseUrl } = await startTestServer(
    t,
    {
      source: "mock"
    }
  );

  const {
    response,
    body
  } = await requestLatest(baseUrl);

  assertSuccess(response, body, "mock");

  assertNormalizedReading(
    body.data.reading,
    "mock"
  );

  assert.equal(
    body.data.availability.status,
    "available"
  );

  assert.equal(
    body.data.availability.maxAgeSeconds,
    600
  );

  assert.ok(
    body.data.availability.ageSeconds >= 60
  );
});

// ========================================
// REGISTROS SUPABASE SIMULADOS
// ========================================

test("Devuelve un StationSnapshot completo de Supabase", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t);

  assertSuccess(
    response,
    body,
    "supabase"
  );

  assertNormalizedReading(
    body.data.reading,
    "supabase"
  );

  assert.equal(
    body.data.reading.id,
    "soil-supabase-41"
  );

  assert.deepEqual(
    body.data.reading.measurements,
    {
      soilTemperature: 18.3,
      soilMoisture: 29.8,
      ph: 7,
      electricalConductivity: 0.605,
      nitrogen: 43,
      phosphorus: 60,
      potassium: 121
    }
  );

  assert.equal(
    body.data.availability.status,
    "available"
  );
});

test("Devuelve el tipo de contenido JSON", async (t) => {
  const { response } = await executeScenario(t);

  assert.match(
    response.headers.get("content-type"),
    /application\/json/
  );
});

test("Conserva los metadatos del dispositivo", async (t) => {
  const { body } = await executeScenario(t);

  assert.deepEqual(
    body.data.reading.metadata,
    {
      deviceId: "SENSOR_02",
      uptimeMs: 2041,
      timestampApproximation: true
    }
  );
});

test("Conserva las fechas del registro original", async (t) => {
  const latest = createRawReading(60);

  const { body } = await executeScenario(
    t,
    { latest }
  );

  assert.equal(
    body.data.reading.measuredAt,
    latest.created_at
  );

  assert.equal(
    body.data.reading.receivedAt,
    latest.created_at
  );

  assert.equal(
    body.data.availability.lastMeasuredAt,
    latest.created_at
  );
});

test("Calcula la antigüedad de manera consistente", async (t) => {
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
// MEDICIONES DESACTUALIZADAS
// ========================================

test("Devuelve HTTP 200 cuando una medición está desactualizada", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t, {
    latest: createRawReading(1800)
  });

  assertSuccess(
    response,
    body,
    "supabase"
  );

  assert.equal(
    body.data.availability.status,
    "stale"
  );

  assert.ok(
    body.data.availability.ageSeconds >= 1800
  );

  assertNormalizedReading(
    body.data.reading,
    "supabase"
  );

  assert.equal(
    body.data.reading.measurements.electricalConductivity,
    0.605
  );
});

test("Respeta un límite de antigüedad menor al predeterminado", async (t) => {
  const { body } = await executeScenario(
    t,
    {
      latest: createRawReading(300),
      maxAgeSeconds: 120
    }
  );

  assert.equal(
    body.data.availability.status,
    "stale"
  );

  assert.equal(
    body.data.availability.maxAgeSeconds,
    120
  );
});

test("Respeta un límite de antigüedad mayor al predeterminado", async (t) => {
  const { body } = await executeScenario(
    t,
    {
      latest: createRawReading(1800),
      maxAgeSeconds: 3600
    }
  );

  assert.equal(
    body.data.availability.status,
    "available"
  );

  assert.equal(
    body.data.availability.maxAgeSeconds,
    3600
  );
});

// ========================================
// MEDICIONES FALTANTES
// ========================================

test("Devuelve valores faltantes como null y missing", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t, {
    latest: createRawReading(60, {
      nitrogeno: null,
      fosforo: null,
      potasio: undefined
    })
  });

  assertSuccess(
    response,
    body,
    "supabase"
  );

  const reading = body.data.reading;

  assertNormalizedReading(
    reading,
    "supabase"
  );

  for (const variable of [
    "nitrogen",
    "phosphorus",
    "potassium"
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

  assert.equal(
    body.data.availability.status,
    "available"
  );
});

// ========================================
// MEDICIONES INVÁLIDAS
// ========================================

test("Devuelve valores inválidos como null e invalid", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t, {
    latest: createRawReading(60, {
      humedad: 130,
      ph: 18,
      ec: -605
    })
  });

  assertSuccess(
    response,
    body,
    "supabase"
  );

  const reading = body.data.reading;

  for (const variable of [
    "soilMoisture",
    "ph",
    "electricalConductivity"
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
    body.data.availability.status,
    "available"
  );

  assert.equal(
    reading.measurements.soilTemperature,
    18.3
  );
});

test("No convierte cadenas numéricas en mediciones válidas", async (t) => {
  const { body } = await executeScenario(
    t,
    {
      latest: createRawReading(60, {
        humedad: "29.8",
        ec: "605"
      })
    }
  );

  for (const variable of [
    "soilMoisture",
    "electricalConductivity"
  ]) {
    assert.equal(
      body.data.reading.measurements[variable],
      null
    );

    assert.equal(
      body.data.reading.quality[variable],
      "invalid"
    );
  }
});

// ========================================
// MEDICIONES CON VALOR CERO
// ========================================

test("Conserva todos los valores cero técnicamente válidos", async (t) => {
  const { body } = await executeScenario(
    t,
    {
      latest: createRawReading(60, {
        temperatura: 0,
        humedad: 0,
        ph: 0,
        ec: 0,
        nitrogeno: 0,
        fosforo: 0,
        potasio: 0
      })
    }
  );

  for (const variable of SOIL_VARIABLES) {
    assert.equal(
      body.data.reading.measurements[variable],
      0
    );

    assert.equal(
      body.data.reading.quality[variable],
      "valid"
    );
  }
});

test("Conserva una lectura reciente sin mediciones válidas", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t, {
    latest: createRawReading(60, {
      temperatura: null,
      humedad: null,
      ph: null,
      ec: null,
      nitrogeno: null,
      fosforo: null,
      potasio: null
    })
  });

  assertSuccess(
    response,
    body,
    "supabase"
  );

  assert.equal(
    body.data.availability.status,
    "available"
  );

  assert.ok(
    Object.values(body.data.reading.quality)
      .every((quality) => quality === "missing")
  );
});

// ========================================
// AUSENCIA DE REGISTROS
// ========================================

test("Devuelve HTTP 200 y unavailable cuando no existen registros", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t, {
    latest: null
  });

  assertSuccess(
    response,
    body,
    "supabase"
  );

  assert.equal(body.data.reading, null);

  assert.deepEqual(
    body.data.availability,
    {
      stationId: "soil-01",
      status: "unavailable",
      lastMeasuredAt: null,

      checkedAt:
        body.data.availability.checkedAt,

      ageSeconds: null,
      maxAgeSeconds: 600
    }
  );

  assert.ok(
    Number.isFinite(
      Date.parse(
        body.data.availability.checkedAt
      )
    )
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
      error: new ProviderError(
        code,
        "Error interno del proveedor.",
        {
          source: "supabase",
          stationType: "soil"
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

test("No expone mensajes privados del proveedor", async (t) => {
  const privateValue =
    "private-api-key-example";

  const {
    response,
    body
  } = await executeScenario(t, {
    error: new ProviderError(
      "AUTH_ERROR",
      `Invalid API key: ${privateValue}`,
      {
        source: "supabase",
        stationType: "soil"
      }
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

test("No sustituye datos reales por mock ante un error", async (t) => {
  const {
    response,
    body,
    calls
  } = await executeScenario(t, {
    error: new ProviderError(
      "CONNECTION_ERROR",
      "Error simulado.",
      {
        source: "supabase",
        stationType: "soil"
      }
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
      stationType: "soil"
    }
  ]);
});

// ========================================
// REGISTROS INCORRECTOS
// ========================================

const invalidRecords = [
  {
    name: "fecha inválida",
    overrides: {
      created_at: "invalid-date"
    }
  },

  {
    name: "fecha ausente",
    overrides: {
      created_at: undefined
    }
  },

  {
    name: "fecha nula",
    overrides: {
      created_at: null
    }
  },

  {
    name: "dispositivo incorrecto",
    overrides: {
      device_id: "SENSOR_01"
    }
  },

  {
    name: "identificador incorrecto",
    overrides: {
      id: -1
    }
  }
];

for (const item of invalidRecords) {
  test(`Devuelve HTTP 503 ante registro con ${item.name}`, async (t) => {
    const {
      response,
      body
    } = await executeScenario(t, {
      latest: createRawReading(
        60,
        item.overrides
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

test("Devuelve HTTP 503 ante una fecha de medición futura", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t, {
    latest: createRawReading(-60)
  });

  assertErrorResponse(
    response,
    body,
    503,
    "DATA_SOURCE_ERROR"
  );
});

// ========================================
// ERRORES INESPERADOS
// ========================================

test("El middleware global controla excepciones inesperadas", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t, {
    error: new Error(
      "Unexpected private error"
    )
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

test("El middleware global controla errores de configuración", async (t) => {
  const {
    response,
    body
  } = await executeScenario(t, {
    error: new ProviderError(
      "INVALID_CONFIGURATION",
      "Configuración incorrecta."
    )
  });

  assertErrorResponse(
    response,
    body,
    500,
    "INTERNAL_ERROR"
  );
});

// ========================================
// ALCANCE DE LA CONSULTA
// ========================================

test("Consulta exclusivamente la última medición de suelo", async (t) => {
  const { calls } = await executeScenario(t);

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "soil"
    }
  ]);
});

test("Una nueva petición realiza una nueva consulta", async (t) => {
  const {
    provider,
    calls
  } = createTestProvider();

  const { baseUrl } = await startTestServer(
    t,
    { provider }
  );

  await requestLatest(baseUrl);
  await requestLatest(baseUrl);

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "soil"
    },
    {
      method: "getLatest",
      stationType: "soil"
    }
  ]);
});

// ========================================
// RUTAS FUERA DEL ALCANCE DE AGR-005
// ========================================

for (const path of [
  "/api/v1/soil/history",
  "/api/v1/weather/latest",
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

    const response = await fetch(
      `${baseUrl}${path}`
    );

    const body = await response.json();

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
// REGRESIÓN DE FUNCIONALIDADES EXISTENTES
// ========================================

test("El endpoint de salud continúa disponible", async (t) => {
  const { baseUrl } = await startTestServer(
    t,
    {
      source: "mock"
    }
  );

  const response = await fetch(
    `${baseUrl}/api/v1/health`
  );

  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.status, "ok");
});

test("El frontend continúa disponible", async (t) => {
  const { baseUrl } = await startTestServer(
    t,
    {
      source: "mock"
    }
  );

  const response = await fetch(
    baseUrl
  );

  assert.equal(response.status, 200);

  assert.match(
    response.headers.get("content-type"),
    /text\/html/
  );

  const html = await response.text();

  assert.match(html, /AgroSmart/i);
});