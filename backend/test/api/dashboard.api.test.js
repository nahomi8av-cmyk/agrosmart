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
// ENTORNO DE PRUEBAS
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
      weatherMaxAgeSeconds: 600,
      maxStationTimeSkewSeconds: 300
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
    weatherRoutes: dependencies.weatherRoutes,
    dashboardRoutes: dependencies.dashboardRoutes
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
  path = "/api/v1/dashboard",
  options = {}
) {
  const response = await fetch(
    `${baseUrl}${path}`,
    {
      signal: AbortSignal.timeout(5000),
      ...options
    }
  );

  return {
    response,
    body: await response.json()
  };
}

// ========================================
// PROVEEDOR CONTROLADO
// ========================================

function createProvider({
  soilStatus = "available",
  weatherStatus = "available",
  unexpectedError = false
} = {}) {
  const calls = [];

  const provider = {
    source: "supabase",

    async getLatest(stationType) {
      calls.push(stationType);

      if (unexpectedError) {
        throw new Error(
          "Información interna confidencial."
        );
      }

      const status =
        stationType === "soil"
          ? soilStatus
          : weatherStatus;

      if (status === "unavailable") {
        return null;
      }

      if (status === "error") {
        throw new ProviderError(
          "CONNECTION_ERROR",
          "Error privado del proveedor.",
          {
            source: "supabase",
            stationType
          }
        );
      }

      const ageSeconds =
        status === "stale" ? 3600 : 60;

      const created_at = new Date(
        Date.now() - ageSeconds * 1000
      ).toISOString();

      if (stationType === "soil") {
        return {
          id: 41,
          created_at,
          device_id: "SENSOR_02",
          temperatura: 20,
          humedad: 40,
          ph: 7,
          ec: 605,
          nitrogeno: 43,
          fosforo: 60,
          potasio: 121,
          tiempo_ms: 2041
        };
      }

      return {
        id: 100,
        created_at,
        temperatura: 24,
        humedad: 60,
        wind_speed: 10,
        wind_direction: 180,
        rainfall: 2,
        rainfall_last_hour: 5,
        rainfall_last_day: 10,
        luminosidad: 1000
      };
    },

    async getHistory() {
      assert.fail(
        "No debe consultar historiales."
      );
    },

    async getHistoryPage() {
      assert.fail(
        "No debe consultar historiales paginados."
      );
    }
  };

  return {
    provider,
    calls
  };
}

// ========================================
// 1. INTEGRACIÓN CON MOCK REAL
// ========================================

test("Dashboard completo con mock real", async (t) => {
  const {
    baseUrl,
    dependencies
  } = await startTestServer(t);

  const { response, body } =
    await request(baseUrl);

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.meta.source, "mock");

  assert.deepEqual(
    Object.keys(body.data).sort(),
    ["analysis", "soil", "weather"]
  );

  const {
    soil,
    weather,
    analysis
  } = body.data;

  assert.ok(soil.reading);
  assert.ok(weather.reading);

  assert.equal(
    soil.availability.status,
    "available"
  );

  assert.equal(
    weather.availability.status,
    "available"
  );

  assert.equal(
    analysis.referenceMode,
    "demo"
  );

  assert.equal(
    analysis.assessments.length,
    13
  );

  assert.equal(
    soil.availability.checkedAt,
    analysis.evaluatedAt
  );

  assert.equal(
    weather.availability.checkedAt,
    analysis.evaluatedAt
  );

  // Comprobar que el análisis corresponde
  // a las mediciones devueltas por HTTP.
  const expected =
    dependencies.analysisService.analyze({
      soil,
      weather,
      evaluatedAt: analysis.evaluatedAt
    });

  assert.deepEqual(
    analysis,
    expected
  );
});

// ========================================
// 2. INFORMACIÓN COMPLETA Y PARCIAL
// ========================================

const cases = [
  ["available", "available"],
  ["unavailable", "available"],
  ["available", "unavailable"],
  ["unavailable", "unavailable"],
  ["stale", "available"],
  ["available", "stale"],
  ["error", "available"],
  ["available", "error"],
  ["error", "unavailable"],
  ["unavailable", "error"]
];

for (const [
  soilStatus,
  weatherStatus
] of cases) {
  test(`Dashboard: ${soilStatus}/${weatherStatus}`, async (t) => {
    const {
      provider,
      calls
    } = createProvider({
      soilStatus,
      weatherStatus
    });

    const { baseUrl } =
      await startTestServer(t, {
        source: "supabase",
        provider
      });

    const { response, body } =
      await request(baseUrl);

    assert.equal(response.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.meta.source, "supabase");

    const {
      soil,
      weather,
      analysis
    } = body.data;

    assert.equal(
      soil.availability.status,
      soilStatus
    );

    assert.equal(
      weather.availability.status,
      weatherStatus
    );

    assert.equal(
  analysis.referenceMode,

  soil.reading !== null ||
  weather.reading !== null

    ? "validated"

    : "unavailable"
);

    assert.equal(
      analysis.assessments.length,
      13
    );

    for (const snapshot of [
      soil,
      weather
    ]) {
      if (
        snapshot.availability.status === "error" ||
        snapshot.availability.status === "unavailable"
      ) {
        assert.equal(
          snapshot.reading,
          null
        );
      } else {
        assert.ok(snapshot.reading);
      }

      assert.equal(
        snapshot.availability.checkedAt,
        analysis.evaluatedAt
      );
    }

    if (
      soil.reading === null &&
      weather.reading === null
    ) {
      assert.equal(
        analysis.overallStatus,
        "insufficient_data"
      );
    }

    const expectedErrors = [
      soilStatus,
      weatherStatus
    ].filter(
      (status) => status === "error"
    ).length;

    assert.equal(
      analysis.alerts.filter(
        (alert) =>
          alert.ruleId === "RULE-STATION-007"
      ).length,

      expectedErrors
    );

    // Una única consulta por estación.
    assert.deepEqual(
      calls,
      ["soil", "weather"]
    );
  });
}

// ========================================
// 3. FALLO DE AMBAS ESTACIONES
// ========================================

test("Devuelve HTTP 503 cuando ambas estaciones fallan", async (t) => {
  const {
    provider,
    calls
  } = createProvider({
    soilStatus: "error",
    weatherStatus: "error"
  });

  const { baseUrl } =
    await startTestServer(t, {
      source: "supabase",
      provider
    });

  const { response, body } =
    await request(baseUrl);

  assert.equal(response.status, 503);
  assert.equal(body.success, false);

  assert.equal(
    body.error.code,
    "DATA_SOURCE_ERROR"
  );

  assert.equal(
    Object.hasOwn(body, "data"),
    false
  );

  assert.equal(
    JSON.stringify(body).includes(
      "Error privado del proveedor."
    ),
    false
  );

  assert.deepEqual(
    calls,
    ["soil", "weather"]
  );
});

// ========================================
// 4. ERROR INTERNO
// ========================================

test("Devuelve HTTP 500 sin exponer información interna", async (t) => {
  const { provider } =
    createProvider({
      unexpectedError: true
    });

  const { baseUrl } =
    await startTestServer(t, {
      source: "supabase",
      provider
    });

  const { response, body } =
    await request(baseUrl);

  assert.equal(response.status, 500);
  assert.equal(body.success, false);

  assert.equal(
    body.error.code,
    "INTERNAL_ERROR"
  );

  assert.equal(
    JSON.stringify(body).includes(
      "Información interna confidencial."
    ),
    false
  );
});

// ========================================
// 5. SOLICITUDES CONCURRENTES
// ========================================

test("Cada solicitud consulta ambas estaciones una sola vez", async (t) => {
  const {
    provider,
    calls
  } = createProvider();

  const { baseUrl } =
    await startTestServer(t, {
      source: "supabase",
      provider
    });

  const results = await Promise.all([
    request(baseUrl),
    request(baseUrl),
    request(baseUrl)
  ]);

  for (const { response, body } of results) {
    assert.equal(response.status, 200);
    assert.equal(body.success, true);
  }

  assert.equal(
    calls.filter(
      (station) => station === "soil"
    ).length,
    3
  );

  assert.equal(
    calls.filter(
      (station) => station === "weather"
    ).length,
    3
  );
});

// ========================================
// 6. COMPATIBILIDAD DE ENDPOINTS
// ========================================

for (const path of [
  "/api/v1/health",
  "/api/v1/soil/latest",
  "/api/v1/weather/latest",
  "/api/v1/soil/history?limit=5",
  "/api/v1/weather/history?limit=5"
]) {
  test(`Conserva el endpoint ${path}`, async (t) => {
    const { baseUrl } =
      await startTestServer(t);

    const { response, body } =
      await request(baseUrl, path);

    assert.equal(response.status, 200);
    assert.equal(body.success, true);
  });
}

test("No admite POST en el dashboard", async (t) => {
  const { baseUrl } =
    await startTestServer(t);

  const { response, body } =
    await request(
      baseUrl,
      "/api/v1/dashboard",
      { method: "POST" }
    );

  assert.equal(response.status, 404);

  assert.equal(
    body.error.code,
    "ROUTE_NOT_FOUND"
  );
});