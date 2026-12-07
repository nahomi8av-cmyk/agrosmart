import test from "node:test";
import assert from "node:assert/strict";

import express from "express";

import {
  createDashboardRoutes
} from "../../src/routes/dashboard.routes.js";

import {
  listenTestServer,
  closeTestServer
} from "../helpers/http-server.js";

// ========================================
// ENTORNO DE PRUEBAS
// ========================================

async function startTestServer(t) {
  const calls = [];

  const dashboardController = {
    getDashboard(req, res) {
      calls.push({
        method: req.method,
        path: req.path,
        query: { ...req.query }
      });

      return res.status(200).json({
        success: true,
        handler: "getDashboard"
      });
    }
  };

  const router =
    createDashboardRoutes({
      dashboardController
    });

  const app = express();

  app.use(
    "/api/v1",
    router
  );

  // Respuesta para rutas no registradas.
  app.use((req, res) => {
    return res.status(404).json({
      success: false,

      error: {
        code: "ROUTE_NOT_FOUND",

        message:
          "La ruta solicitada no existe."
      }
    });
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
    calls
  };
}

// ========================================
// 1. CREACIÓN DEL ROUTER
// ========================================

test("Crea un router de Express válido", () => {
  const router =
    createDashboardRoutes({
      dashboardController: {
        getDashboard() {}
      }
    });

  assert.equal(
    typeof router,
    "function"
  );

  assert.equal(
    typeof router.get,
    "function"
  );

  assert.equal(
    typeof router.use,
    "function"
  );
});

test("No ejecuta el controlador durante la creación", () => {
  let calls = 0;

  createDashboardRoutes({
    dashboardController: {
      getDashboard() {
        calls++;
      }
    }
  });

  assert.equal(
    calls,
    0
  );
});

// ========================================
// 2. VALIDACIÓN DEL CONTROLADOR
// ========================================

for (const [
  name,
  dashboardController
] of [
  ["ausente", undefined],
  ["nulo", null],
  ["vacío", {}],

  ["booleano", true],

  ["cadena", "invalid"],

  [
    "método nulo",
    {
      getDashboard: null
    }
  ],

  [
    "método booleano",
    {
      getDashboard: true
    }
  ],

  [
    "método como cadena",
    {
      getDashboard: "invalid"
    }
  ],

  [
    "método diferente",
    {
      getLatest() {}
    }
  ]
]) {
  test(`Rechaza controlador ${name}`, () => {
    assert.throws(
      () => createDashboardRoutes({
        dashboardController
      }),

      {
        name: "TypeError",

        message:
          "El controlador del dashboard no es válido."
      }
    );
  });
}

test("Rechaza la creación sin configuración", () => {
  assert.throws(
    () => createDashboardRoutes(),

    TypeError
  );
});

// ========================================
// 3. REGISTRO DEL ENDPOINT
// ========================================

test("Registra GET /api/v1/dashboard", async (t) => {
  const {
    baseUrl,
    calls
  } = await startTestServer(t);

  const response = await fetch(
    `${baseUrl}/api/v1/dashboard`
  );

  const body =
    await response.json();

  assert.equal(
    response.status,
    200
  );

  assert.deepEqual(
    body,

    {
      success: true,
      handler: "getDashboard"
    }
  );

  assert.deepEqual(
    calls,

    [
      {
        method: "GET",
        path: "/dashboard",
        query: {}
      }
    ]
  );
});

// ========================================
// 4. PARÁMETROS DE CONSULTA
// ========================================

test("Transmite la solicitud al controlador sin modificar sus parámetros", async (t) => {
  const {
    baseUrl,
    calls
  } = await startTestServer(t);

  const response = await fetch(
    `${baseUrl}/api/v1/dashboard?period=7d&limit=100`
  );

  assert.equal(
    response.status,
    200
  );

  await response.json();

  assert.deepEqual(
    calls,

    [
      {
        method: "GET",
        path: "/dashboard",

        query: {
          period: "7d",
          limit: "100"
        }
      }
    ]
  );
});

// ========================================
// 5. RUTAS NO REGISTRADAS
// ========================================

for (const path of [
  "/dashboard",
  "/api/v2/dashboard",
  "/api/v1/dashboard/latest",
  "/api/v1/dashboard/history",
  "/api/v1/dashboard/unknown",
  "/api/v1/api/v1/dashboard",
  "/api/v1/soil/latest",
  "/api/v1/weather/latest",
  "/api/v1/analysis",
  "/api/v1/alerts"
]) {
  test(`No registra la ruta ${path}`, async (t) => {
    const {
      baseUrl,
      calls
    } = await startTestServer(t);

    const response = await fetch(
      `${baseUrl}${path}`
    );

    const body =
      await response.json();

    assert.equal(
      response.status,
      404
    );

    assert.equal(
      body.success,
      false
    );

    assert.equal(
      body.error.code,
      "ROUTE_NOT_FOUND"
    );

    assert.equal(
      calls.length,
      0
    );
  });
}

// ========================================
// 6. MÉTODOS NO IMPLEMENTADOS
// ========================================

for (const method of [
  "POST",
  "PUT",
  "PATCH",
  "DELETE"
]) {
  test(`No registra ${method} /api/v1/dashboard`, async (t) => {
    const {
      baseUrl,
      calls
    } = await startTestServer(t);

    const response = await fetch(
      `${baseUrl}/api/v1/dashboard`,

      {
        method
      }
    );

    const body =
      await response.json();

    assert.equal(
      response.status,
      404
    );

    assert.equal(
      body.success,
      false
    );

    assert.equal(
      body.error.code,
      "ROUTE_NOT_FOUND"
    );

    assert.equal(
      calls.length,
      0
    );
  });
}

// ========================================
// 7. SOLICITUDES INDEPENDIENTES
// ========================================

test("Ejecuta el controlador una vez por cada solicitud", async (t) => {
  const {
    baseUrl,
    calls
  } = await startTestServer(t);

  for (let index = 0; index < 3; index++) {
    const response = await fetch(
      `${baseUrl}/api/v1/dashboard`
    );

    assert.equal(
      response.status,
      200
    );

    await response.json();
  }

  assert.equal(
    calls.length,
    3
  );

  for (const call of calls) {
    assert.equal(
      call.method,
      "GET"
    );

    assert.equal(
      call.path,
      "/dashboard"
    );
  }
});

test("Admite solicitudes concurrentes al dashboard", async (t) => {
  const {
    baseUrl,
    calls
  } = await startTestServer(t);

  const responses = await Promise.all([
    fetch(`${baseUrl}/api/v1/dashboard`),
    fetch(`${baseUrl}/api/v1/dashboard`),
    fetch(`${baseUrl}/api/v1/dashboard`)
  ]);

  for (const response of responses) {
    assert.equal(
      response.status,
      200
    );

    const body =
      await response.json();

    assert.equal(
      body.handler,
      "getDashboard"
    );
  }

  assert.equal(
    calls.length,
    3
  );
});

// ========================================
// 8. COMPORTAMIENTO DE EXPRESS
// ========================================

test("Express admite HEAD para la ruta GET", async (t) => {
  const {
    baseUrl,
    calls
  } = await startTestServer(t);

  const response = await fetch(
    `${baseUrl}/api/v1/dashboard`,

    {
      method: "HEAD"
    }
  );

  assert.equal(
    response.status,
    200
  );

  assert.equal(
    await response.text(),
    ""
  );

  assert.equal(
    calls.length,
    1
  );

  assert.equal(
    calls[0].method,
    "HEAD"
  );
});

test("Express informa los métodos disponibles mediante OPTIONS", async (t) => {
  const {
    baseUrl,
    calls
  } = await startTestServer(t);

  const response = await fetch(
    `${baseUrl}/api/v1/dashboard`,

    {
      method: "OPTIONS"
    }
  );

  assert.equal(
    response.status,
    200
  );

  const allowedMethods =
    response.headers
      .get("allow")
      ?.split(",")
      .map((method) => method.trim());

  assert.ok(
    allowedMethods.includes("GET")
  );

  assert.ok(
    allowedMethods.includes("HEAD")
  );

  assert.equal(
    allowedMethods.includes("POST"),
    false
  );

  await response.text();

  assert.equal(
    calls.length,
    0
  );
});