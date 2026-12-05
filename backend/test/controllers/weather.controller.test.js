import test from "node:test";
import assert from "node:assert/strict";

import {
  createWeatherController
} from "../../src/controllers/weather.controller.js";

// ========================================
// DATOS AUXILIARES
// ========================================

const NOW = "2026-12-05T06:00:00.000Z";

function createSnapshot(
  status = "available",
  source = "mock"
) {
  const hasReading = [
    "available",
    "stale"
  ].includes(status);

  const ageSeconds = status === "stale"
    ? 1800
    : 60;

  const measuredAt = new Date(
    Date.parse(NOW) - ageSeconds * 1000
  ).toISOString();

  return {
    reading: hasReading
      ? {
          id: `weather-${source}-670`,
          stationId: "weather-01",
          stationType: "weather",
          measuredAt,
          receivedAt: measuredAt,
          source,

          measurements: {
            airTemperature: 24.22,
            airHumidity: 52.66,
            windSpeed: 10.3,
            windDirection: 270,
            rainfall: 1.2,
            luminosity: 0.07
          },

          units: {
            airTemperature: "°C",
            airHumidity: "%",
            windSpeed: "km/h",
            windDirection: "°",
            rainfall: "mm",
            luminosity: "lx"
          },

          quality: {
            airTemperature: "valid",
            airHumidity: "valid",
            windSpeed: "valid",
            windDirection: "valid",
            rainfall: "valid",
            luminosity: "valid"
          },

          metadata: {
            rainfallMode: "unknown",
            rainfallLastHour: 2.5,
            rainfallLastDay: 8.2,
            rainfallAccumulationUnit: "mm"
          }
        }
      : null,

    availability: {
      stationId: "weather-01",
      status,

      lastMeasuredAt: hasReading
        ? measuredAt
        : null,

      checkedAt: NOW,

      ageSeconds: hasReading
        ? ageSeconds
        : null,

      maxAgeSeconds: 600
    }
  };
}

function createTestService({
  source = "mock",
  snapshot = createSnapshot(
    "available",
    source
  ),
  error = null
} = {}) {
  const calls = [];

  const weatherService = {
    source,

    async getLatestSnapshot() {
      calls.push("getLatestSnapshot");

      if (error) {
        throw error;
      }

      return snapshot;
    }
  };

  return { weatherService, calls };
}

function createHttpContext() {
  const result = {
    statusCode: null,
    body: null,
    nextCalls: []
  };

  const res = {
    status(code) {
      result.statusCode = code;

      return this;
    },

    json(body) {
      result.body = body;

      return this;
    }
  };

  function next(error) {
    result.nextCalls.push(error);
  }

  return {
    req: {},
    res,
    next,
    result
  };
}

async function executeController(options = {}) {
  const {
    weatherService,
    calls
  } = createTestService(options);

  const controller = createWeatherController({
    weatherService
  });

  const context = createHttpContext();

  await controller.getLatest(
    context.req,
    context.res,
    context.next
  );

  return {
    ...context.result,
    calls
  };
}

// ========================================
// CREACIÓN DEL CONTROLADOR
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Crea el controlador meteorológico en modo ${source}`, () => {
    const { weatherService } =
      createTestService({ source });

    const controller = createWeatherController({
      weatherService
    });

    assert.equal(
      typeof controller.getLatest,
      "function"
    );
  });
}

test("El controlador meteorológico es inmutable", () => {
  const { weatherService } =
    createTestService();

  const controller = createWeatherController({
    weatherService
  });

  assert.equal(
    Object.isFrozen(controller),
    true
  );
});

test("No consulta el servicio durante su inicialización", () => {
  const {
    weatherService,
    calls
  } = createTestService();

  createWeatherController({
    weatherService
  });

  assert.equal(calls.length, 0);
});

// ========================================
// CONFIGURACIÓN INCORRECTA
// ========================================

const invalidServices = [
  null,
  undefined,
  {},
  { source: "mock" },

  {
    source: "mock",
    getLatestSnapshot: null
  },

  {
    source: "unknown",
    getLatestSnapshot: async () => null
  }
];

for (const [index, weatherService] of
  invalidServices.entries()
) {
  test(`Rechaza servicio meteorológico incorrecto ${index + 1}`, () => {
    assert.throws(
      () => createWeatherController({
        weatherService
      }),

      TypeError
    );
  });
}

// ========================================
// RESPUESTAS EXITOSAS
// ========================================

for (const source of ["mock", "supabase"]) {
  for (const status of [
    "available",
    "stale",
    "unavailable"
  ]) {
    test(`Devuelve HTTP 200 para ${status} en ${source}`, async () => {
      const snapshot = createSnapshot(
        status,
        source
      );

      const result = await executeController({
        source,
        snapshot
      });

      assert.equal(result.statusCode, 200);
      assert.equal(result.body.success, true);

      assert.deepEqual(
        result.body.data,
        snapshot
      );

      assert.equal(
        result.body.meta.source,
        source
      );

      assert.equal(
        result.nextCalls.length,
        0
      );
    });
  }
}

test("Consulta el servicio una sola vez por petición", async () => {
  const result = await executeController();

  assert.deepEqual(
    result.calls,
    ["getLatestSnapshot"]
  );
});

test("Conserva la lectura meteorológica desactualizada", async () => {
  const snapshot = createSnapshot("stale");

  const result = await executeController({
    snapshot
  });

  assert.deepEqual(
    result.body.data.reading,
    snapshot.reading
  );

  assert.equal(
    result.body.data.availability.ageSeconds,
    1800
  );
});

test("Devuelve reading null cuando no existen registros", async () => {
  const result = await executeController({
    snapshot: createSnapshot("unavailable")
  });

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.data.reading, null);
});

test("Respeta la estructura de respuesta exitosa", async () => {
  const result = await executeController();

  assert.deepEqual(
    Object.keys(result.body).sort(),
    ["success", "data", "meta"].sort()
  );

  assert.deepEqual(
    Object.keys(result.body.meta).sort(),
    ["source", "generatedAt"].sort()
  );
});

test("Incluye generatedAt como fecha UTC válida", async () => {
  const before = Date.now();

  const result = await executeController();

  const after = Date.now();

  const generatedAt =
    result.body.meta.generatedAt;

  const timestamp = Date.parse(generatedAt);

  assert.ok(Number.isFinite(timestamp));
  assert.ok(timestamp >= before);
  assert.ok(timestamp <= after);

  assert.equal(
    new Date(timestamp).toISOString(),
    generatedAt
  );
});

// ========================================
// CONSERVACIÓN DE DATOS METEOROLÓGICOS
// ========================================

test("Conserva los ceros ambiguos normalizados", async () => {
  const snapshot = createSnapshot(
    "available",
    "supabase"
  );

  snapshot.reading.measurements.windSpeed = null;
  snapshot.reading.quality.windSpeed = "invalid";

  snapshot.reading.metadata.ambiguousZeroVariables = [
    "windSpeed"
  ];

  const result = await executeController({
    source: "supabase",
    snapshot
  });

  const { reading } = result.body.data;

  assert.equal(
    reading.measurements.windSpeed,
    null
  );

  assert.equal(
    reading.quality.windSpeed,
    "invalid"
  );

  assert.deepEqual(
    reading.metadata.ambiguousZeroVariables,
    ["windSpeed"]
  );
});

test("Conserva los acumulados de precipitación", async () => {
  const result = await executeController();

  const { metadata } =
    result.body.data.reading;

  assert.equal(metadata.rainfallLastHour, 2.5);
  assert.equal(metadata.rainfallLastDay, 8.2);
  assert.equal(metadata.rainfallAccumulationUnit, "mm");
});

test("No modifica el snapshot del servicio", async () => {
  const snapshot = createSnapshot();

  const original = structuredClone(snapshot);

  await executeController({ snapshot });

  assert.deepEqual(snapshot, original);
});

// ========================================
// ERRORES CONTROLADOS
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Devuelve HTTP 503 ante error de ${source}`, async () => {
    const result = await executeController({
      source,

      snapshot: createSnapshot(
        "error",
        source
      )
    });

    assert.equal(result.statusCode, 503);

    assert.deepEqual(
      result.body,
      {
        success: false,

        error: {
          code: "DATA_SOURCE_ERROR",
          message:
            "No fue posible obtener las mediciones de la estación meteorológica."
        }
      }
    );

    assert.equal(
      result.nextCalls.length,
      0
    );
  });
}

test("No expone información interna ante errores", async () => {
  const snapshot = createSnapshot("error");

  snapshot.internalError =
    "private-api-key-example";

  const result = await executeController({
    snapshot
  });

  assert.equal(
    JSON.stringify(result.body)
      .includes("private-api-key-example"),
    false
  );

  assert.equal(
    Object.hasOwn(result.body, "data"),
    false
  );
});

// ========================================
// EXCEPCIONES INESPERADAS
// ========================================

for (const error of [
  new Error("Unexpected error"),
  new TypeError("Unexpected type error")
]) {
  test(`Delega ${error.name} al middleware global`, async () => {
    const result = await executeController({
      error
    });

    assert.deepEqual(
      result.nextCalls,
      [error]
    );

    assert.equal(result.statusCode, null);
    assert.equal(result.body, null);
  });
}

test("Delega snapshots incorrectos al middleware", async () => {
  const result = await executeController({
    snapshot: null
  });

  assert.equal(result.nextCalls.length, 1);

  assert.ok(
    result.nextCalls[0] instanceof TypeError
  );

  assert.equal(result.body, null);
});