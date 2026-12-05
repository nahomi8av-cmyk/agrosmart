import test from "node:test";
import assert from "node:assert/strict";

import {
  createSoilController
} from "../../src/controllers/soil.controller.js";

// ========================================
// DATOS AUXILIARES
// ========================================

const NOW = "2026-12-04T18:00:00.000Z";

function createSnapshot(status = "available") {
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
          id: "soil-mock-0001",
          stationId: "soil-01",
          stationType: "soil",
          source: "mock",
          measuredAt,
          receivedAt: measuredAt,

          measurements: {
            soilMoisture: 29.8
          },

          units: {
            soilMoisture: "%"
          },

          quality: {
            soilMoisture: "valid"
          }
        }
      : null,

    availability: {
      stationId: "soil-01",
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
  snapshot = createSnapshot(),
  error = null
} = {}) {
  const calls = [];

  const soilService = {
    source,

    async getLatestSnapshot() {
      calls.push("getLatestSnapshot");

      if (error) {
        throw error;
      }

      return snapshot;
    }
  };

  return { soilService, calls };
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
    soilService,
    calls
  } = createTestService(options);

  const controller = createSoilController({
    soilService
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
  test(`Crea el controlador en modo ${source}`, () => {
    const { soilService } = createTestService({
      source
    });

    const controller = createSoilController({
      soilService
    });

    assert.equal(
      typeof controller.getLatest,
      "function"
    );
  });
}

test("El controlador es inmutable", () => {
  const { soilService } = createTestService();

  const controller = createSoilController({
    soilService
  });

  assert.equal(
    Object.isFrozen(controller),
    true
  );
});

test("No consulta el servicio durante su inicialización", () => {
  const {
    soilService,
    calls
  } = createTestService();

  createSoilController({ soilService });

  assert.equal(calls.length, 0);
});

// ========================================
// SERVICIOS INVÁLIDOS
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
    async getLatestSnapshot() {}
  }
];

for (const [index, soilService] of invalidServices.entries()) {
  test(`Rechaza servicio inválido ${index + 1}`, () => {
    assert.throws(
      () => createSoilController({
        soilService
      }),
      TypeError
    );
  });
}

// ========================================
// RESPUESTAS EXITOSAS
// ========================================

for (const status of [
  "available",
  "stale",
  "unavailable"
]) {
  test(`Devuelve HTTP 200 para el estado ${status}`, async () => {
    const snapshot = createSnapshot(status);

    const result = await executeController({
      snapshot
    });

    assert.equal(result.statusCode, 200);
    assert.equal(result.body.success, true);

    assert.deepEqual(
      result.body.data,
      snapshot
    );

    assert.equal(
      result.body.data.availability.status,
      status
    );

    assert.equal(result.nextCalls.length, 0);
  });
}

test("Consulta el servicio una sola vez por petición", async () => {
  const result = await executeController();

  assert.deepEqual(
    result.calls,
    ["getLatestSnapshot"]
  );
});

test("Conserva la lectura cuando está desactualizada", async () => {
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
  assert.equal(result.body.success, true);
});

// ========================================
// METADATOS DE RESPUESTA
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Incluye ${source} como fuente de respuesta`, async () => {
    const snapshot = createSnapshot();

    snapshot.reading.source = source;

    const result = await executeController({
      source,
      snapshot
    });

    assert.equal(
      result.body.meta.source,
      source
    );
  });
}

test("Incluye la fuente aunque no existan registros", async () => {
  const result = await executeController({
    source: "supabase",
    snapshot: createSnapshot("unavailable")
  });

  assert.equal(
    result.body.meta.source,
    "supabase"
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

test("La respuesta exitosa tiene la estructura establecida", async () => {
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

// ========================================
// ERRORES DE LA FUENTE DE DATOS
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Devuelve HTTP 503 ante error de ${source}`, async () => {
    const result = await executeController({
      source,
      snapshot: createSnapshot("error")
    });

    assert.equal(result.statusCode, 503);

    assert.deepEqual(result.body, {
      success: false,

      error: {
        code: "DATA_SOURCE_ERROR",
        message:
          "No fue posible obtener las mediciones de la estación de suelo."
      }
    });

    assert.equal(
      result.nextCalls.length,
      0
    );
  });
}

test("No incluye datos internos en una respuesta de error", async () => {
  const snapshot = createSnapshot("error");

  snapshot.internalError = "private-key-example";

  const result = await executeController({
    snapshot
  });

  assert.equal(
    JSON.stringify(result.body)
      .includes("private-key-example"),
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

test("Delega excepciones inesperadas al middleware", async () => {
  const expectedError = new Error(
    "Unexpected error"
  );

  const result = await executeController({
    error: expectedError
  });

  assert.deepEqual(
    result.nextCalls,
    [expectedError]
  );

  assert.equal(result.statusCode, null);
  assert.equal(result.body, null);
});

test("No genera una respuesta exitosa ante un snapshot incorrecto", async () => {
  const result = await executeController({
    snapshot: null
  });

  assert.equal(result.nextCalls.length, 1);

  assert.ok(
    result.nextCalls[0] instanceof TypeError
  );

  assert.equal(result.body, null);
});

test("No modifica el snapshot recibido del servicio", async () => {
  const snapshot = createSnapshot();

  const original = structuredClone(snapshot);

  await executeController({ snapshot });

  assert.deepEqual(snapshot, original);
});