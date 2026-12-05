import test from "node:test";
import assert from "node:assert/strict";
import express from "express";

import {
  createSoilRoutes
} from "../../src/routes/soil.routes.js";

import {
  listenTestServer,
  closeTestServer
} from "../helpers/http-server.js";

// ========================================
// DATOS AUXILIARES
// ========================================

function createTestController() {
  const calls = [];

  const soilController = {
  getLatest(req, res) {
    calls.push({
      method: req.method,
      path: req.path
    });

    return res.status(200).json({
      success: true,
      handler: "getLatest"
    });
  },

  getHistory(req, res) {
    calls.push({
      method: req.method,
      path: req.path,
      query: { ...req.query }
    });

    return res.status(200).json({
      success: true,
      handler: "getHistory"
    });
  }
};

  return {
    soilController,
    calls
  };
}

async function withServer(t, app) {
  const {
    server,
    baseUrl
  } = await listenTestServer(app);

  t.after(async () => {
    await closeTestServer(server);
  });

  return baseUrl;
}

function createTestApp(soilController) {
  const app = express();

  const router = createSoilRoutes({
    soilController
  });

  app.use("/api/v1", router);

  return app;
}

// ========================================
// CREACIÓN DEL ROUTER
// ========================================

test("Crea correctamente el router de suelo", () => {
  const { soilController } =
    createTestController();

  const router = createSoilRoutes({
    soilController
  });

  assert.equal(typeof router, "function");
});

test("No ejecuta el controlador durante la creación del router", () => {
  const {
    soilController,
    calls
  } = createTestController();

  createSoilRoutes({
    soilController
  });

  assert.equal(calls.length, 0);
});

// ========================================
// CONTROLADORES INVÁLIDOS
// ========================================

for (const soilController of [
  null,
  undefined,
  {},
  { getLatest: null },
  { getLatest: "invalid" },
  { getLatest: 123 }
]) {
  test(`Rechaza controlador inválido ${String(soilController)}`, () => {
    assert.throws(
      () => createSoilRoutes({
        soilController
      }),
      TypeError
    );
  });
}

// ========================================
// ENDPOINT DE ÚLTIMA MEDICIÓN
// ========================================

test("Registra GET /api/v1/soil/latest", async (t) => {
  const {
    soilController,
    calls
  } = createTestController();

  const app = createTestApp(
    soilController
  );

  const baseUrl = await withServer(t, app);

  const response = await fetch(
    `${baseUrl}/api/v1/soil/latest`
  );

  assert.equal(response.status, 200);

  assert.deepEqual(
    await response.json(),
    {
      success: true,
      handler: "getLatest"
    }
  );

  assert.deepEqual(calls, [
    {
      method: "GET",
      path: "/soil/latest"
    }
  ]);
});

// ========================================
// RUTAS NO IMPLEMENTADAS
// ========================================

for (const path of [
  "/soil/latest",
  "/api/v1/weather/latest",
  "/api/v1/soil",
  "/api/v1/soil/unknown",
  "/api/v2/soil/latest"
]) {
  test(`No registra la ruta ${path}`, async (t) => {
    const {
      soilController,
      calls
    } = createTestController();

    const app = createTestApp(
      soilController
    );

    const baseUrl = await withServer(t, app);

    const response = await fetch(
      `${baseUrl}${path}`
    );

    assert.equal(response.status, 404);

    await response.text();

    assert.equal(calls.length, 0);
  });
}

// ========================================
// MÉTODOS HTTP NO IMPLEMENTADOS
// ========================================

for (const method of [
  "POST",
  "PUT",
  "PATCH",
  "DELETE"
]) {
  test(`No registra ${method} /soil/latest`, async (t) => {
    const {
      soilController,
      calls
    } = createTestController();

    const app = createTestApp(
      soilController
    );

    const baseUrl = await withServer(t, app);

    const response = await fetch(
      `${baseUrl}/api/v1/soil/latest`,
      { method }
    );

    assert.equal(response.status, 404);

    await response.text();

    assert.equal(calls.length, 0);
  });
}

// ========================================
// ENDPOINT HISTÓRICO - AGR-007
// ========================================

test("Registra GET /api/v1/soil/history", async (t) => {
  const {
    soilController,
    calls
  } = createTestController();

  const app = createTestApp(
    soilController
  );

  const baseUrl = await withServer(
    t,
    app
  );

  const response = await fetch(
    `${baseUrl}/api/v1/soil/history?period=7d&limit=100`
  );

  assert.equal(response.status, 200);

  assert.deepEqual(
    await response.json(),
    {
      success: true,
      handler: "getHistory"
    }
  );

  assert.deepEqual(calls, [
    {
      method: "GET",
      path: "/soil/history",

      query: {
        period: "7d",
        limit: "100"
      }
    }
  ]);
});

test("Rechaza controlador de suelo sin getHistory", () => {
  assert.throws(
    () => createSoilRoutes({
      soilController: {
        getLatest() {}
      }
    }),

    TypeError
  );
});