import test from "node:test";
import assert from "node:assert/strict";
import express from "express";

import {
  createWeatherRoutes
} from "../../src/routes/weather.routes.js";

import {
  listenTestServer,
  closeTestServer
} from "../helpers/http-server.js";

// ========================================
// DATOS AUXILIARES
// ========================================

function createTestController() {
  const calls = [];

  const weatherController = {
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
    weatherController,
    calls
  };
}

function createTestApp(weatherController) {
  const app = express();

  app.use(
    "/api/v1",

    createWeatherRoutes({
      weatherController
    })
  );

  return app;
}

async function startTestServer(t) {
  const {
    weatherController,
    calls
  } = createTestController();

  const app = createTestApp(
    weatherController
  );

  const {
    server,
    baseUrl
  } = await listenTestServer(app);

  t.after(async () => {
    await closeTestServer(server);
  });

  return { baseUrl, calls };
}

// ========================================
// CREACIÓN DEL ROUTER
// ========================================

test("Crea correctamente el router meteorológico", () => {
  const { weatherController } =
    createTestController();

  const router = createWeatherRoutes({
    weatherController
  });

  assert.equal(typeof router, "function");
});

test("No ejecuta el controlador al crear las rutas", () => {
  const {
    weatherController,
    calls
  } = createTestController();

  createWeatherRoutes({
    weatherController
  });

  assert.equal(calls.length, 0);
});

// ========================================
// CONTROLADORES INCORRECTOS
// ========================================

for (const [index, weatherController] of [
  null,
  undefined,
  {},
  { getLatest: null },
  { getLatest: "invalid" },
  { getLatest: 123 }
].entries()) {
  test(`Rechaza controlador meteorológico incorrecto ${index + 1}`, () => {
    assert.throws(
      () => createWeatherRoutes({
        weatherController
      }),

      TypeError
    );
  });
}

// ========================================
// ENDPOINT METEOROLÓGICO
// ========================================

test("Registra GET /api/v1/weather/latest", async (t) => {
  const {
    baseUrl,
    calls
  } = await startTestServer(t);

  const response = await fetch(
    `${baseUrl}/api/v1/weather/latest`,
    {
      signal: AbortSignal.timeout(5000)
    }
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
      path: "/weather/latest"
    }
  ]);
});

// ========================================
// RUTAS NO IMPLEMENTADAS
// ========================================

for (const path of [
  "/weather/latest",
  "/api/v1/weather",
  "/api/v1/weather/unknown",
  "/api/v1/soil/latest",
  "/api/v2/weather/latest",
  "/api/v1/api/v1/weather/latest"
]) {
  test(`No registra la ruta ${path}`, async (t) => {
    const {
      baseUrl,
      calls
    } = await startTestServer(t);

    const response = await fetch(
      `${baseUrl}${path}`,
      {
        signal: AbortSignal.timeout(5000)
      }
    );

    assert.equal(response.status, 404);

    await response.text();

    assert.equal(calls.length, 0);
  });
}

// ========================================
// MÉTODOS NO IMPLEMENTADOS
// ========================================

for (const method of [
  "POST",
  "PUT",
  "PATCH",
  "DELETE"
]) {
  test(`No registra ${method} /weather/latest`, async (t) => {
    const {
      baseUrl,
      calls
    } = await startTestServer(t);

    const response = await fetch(
      `${baseUrl}/api/v1/weather/latest`,

      {
        method,
        signal: AbortSignal.timeout(5000)
      }
    );

    assert.equal(response.status, 404);

    await response.text();

    assert.equal(calls.length, 0);
  });
}

// ========================================
// ENDPOINT HISTÓRICO - AGR-007
// ========================================

test("Registra GET /api/v1/weather/history", async (t) => {
  const {
    baseUrl,
    calls
  } = await startTestServer(t);

  const response = await fetch(
    `${baseUrl}/api/v1/weather/history?period=30d&limit=1000`,

    {
      signal: AbortSignal.timeout(5000)
    }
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
      path: "/weather/history",

      query: {
        period: "30d",
        limit: "1000"
      }
    }
  ]);
});

test("Rechaza controlador meteorológico sin getHistory", () => {
  assert.throws(
    () => createWeatherRoutes({
      weatherController: {
        getLatest() {}
      }
    }),

    TypeError
  );
});