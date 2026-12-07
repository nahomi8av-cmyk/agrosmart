import test from "node:test";
import assert from "node:assert/strict";

import {
  createDashboardController
} from "../../src/controllers/dashboard.controller.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const NOW =
  "2026-12-06T22:30:00.000Z";

const STATUSES = [
  "available",
  "stale",
  "unavailable",
  "error"
];

// ========================================
// RESULTADOS SIMULADOS
// ========================================

function createSnapshot(
  stationType,
  status,
  source
) {
  const hasReading =
    status === "available" ||
    status === "stale";

  const ageSeconds = hasReading
    ? status === "stale"
      ? 660
      : 60
    : null;

  const measuredAt = hasReading
    ? new Date(
        Date.parse(NOW) -
        ageSeconds * 1000
      ).toISOString()
    : null;

  return {
    reading: hasReading
      ? {
          id: `${stationType}-test-1`,
          stationId: `${stationType}-01`,
          stationType,
          source,
          measuredAt
        }
      : null,

    availability: {
      stationId: `${stationType}-01`,
      status,
      lastMeasuredAt: measuredAt,
      checkedAt: NOW,
      ageSeconds,
      maxAgeSeconds: 600
    }
  };
}

function createResult({
  source = "mock",
  soilStatus = "available",
  weatherStatus = "available"
} = {}) {
  return {
    data: {
      soil: createSnapshot(
        "soil",
        soilStatus,
        source
      ),

      weather: createSnapshot(
        "weather",
        weatherStatus,
        source
      ),

      // Resultado controlado exclusivamente
      // para las pruebas del controlador.
      analysis: {
        evaluatedAt: NOW,
        testResult: true
      }
    },

    meta: {
      source,
      generatedAt: NOW
    }
  };
}

// ========================================
// ENTORNO DE PRUEBAS
// ========================================

function createFixture({
  source = "mock",
  result = createResult({ source }),
  error = null
} = {}) {
  const calls = {
    dashboard: [],
    status: [],
    json: [],
    next: []
  };

  const dashboardService = {
    source,

    async getDashboard(...args) {
      calls.dashboard.push(args);

      if (error) {
        throw error;
      }

      return result;
    }
  };

  const req = {
    method: "GET",
    query: {}
  };

  const res = {
    status(code) {
      calls.status.push(code);

      return this;
    },

    json(body) {
      calls.json.push(body);

      return this;
    }
  };

  function next(receivedError) {
    calls.next.push(receivedError);
  }

  const controller =
    createDashboardController({
      dashboardService
    });

  async function execute() {
    return controller.getDashboard(
      req,
      res,
      next
    );
  }

  return {
    controller,
    dashboardService,
    req,
    res,
    next,
    calls,
    result,
    execute
  };
}

// ========================================
// 1. INTERFAZ PÚBLICA
// ========================================

for (const source of [
  "mock",
  "supabase"
]) {
  test(`${source}: interfaz pública inmutable`, () => {
    const { controller } =
      createFixture({
        source
      });

    assert.equal(
      typeof controller.getDashboard,
      "function"
    );

    assert.equal(
      Object.isFrozen(controller),
      true
    );

    assert.deepEqual(
      Object.keys(controller),
      ["getDashboard"]
    );
  });
}

test("No ejecuta consultas durante su creación", () => {
  const { calls } =
    createFixture();

  assert.equal(
    calls.dashboard.length,
    0
  );
});

// ========================================
// 2. RESPUESTAS EXITOSAS
// ========================================

for (const source of [
  "mock",
  "supabase"
]) {
  for (const soilStatus of STATUSES) {
    for (const weatherStatus of STATUSES) {
      // Este escenario se comprueba
      // en las pruebas de errores.
      if (
        soilStatus === "error" &&
        weatherStatus === "error"
      ) {
        continue;
      }

      test(`${source}: HTTP 200 para ${soilStatus}/${weatherStatus}`, async () => {
        const result =
          createResult({
            source,
            soilStatus,
            weatherStatus
          });

        const {
          calls,
          execute
        } = createFixture({
          source,
          result
        });

        await execute();

        assert.deepEqual(
          calls.status,
          [200]
        );

        assert.equal(
          calls.json.length,
          1
        );

        assert.deepEqual(
          calls.json[0],

          {
            success: true,
            data: result.data,
            meta: result.meta
          }
        );

        // No reconstruir los resultados.
        assert.strictEqual(
          calls.json[0].data,
          result.data
        );

        assert.strictEqual(
          calls.json[0].meta,
          result.meta
        );

        // Ejecutar una única operación.
        assert.deepEqual(
          calls.dashboard,
          [[]]
        );

        assert.equal(
          calls.next.length,
          0
        );
      });
    }
  }
}

// ========================================
// 3. ERRORES DE ACCESO A DATOS
// ========================================

const DATA_SOURCE_CODES = [
  "FILE_NOT_FOUND",
  "INVALID_DATA",
  "AUTH_ERROR",
  "ACCESS_DENIED",
  "CONNECTION_ERROR",
  "TIMEOUT",
  "QUERY_ERROR",
  "RATE_LIMIT"
];

for (const source of [
  "mock",
  "supabase"
]) {
  for (const code of DATA_SOURCE_CODES) {
    test(`${source}: HTTP 503 ante ${code}`, async () => {
      const error = new ProviderError(
        code,
        "Detalle privado del proveedor.",

        {
          source
        }
      );

      const {
        calls,
        execute
      } = createFixture({
        source,
        error
      });

      await execute();

      assert.deepEqual(
        calls.status,
        [503]
      );

      assert.deepEqual(
        calls.json,

        [
          {
            success: false,

            error: {
              code: "DATA_SOURCE_ERROR",

              message:
                "No fue posible obtener la información del dashboard."
            }
          }
        ]
      );

      // No exponer información interna.
      assert.equal(
        JSON.stringify(calls.json)
          .includes(
            "Detalle privado del proveedor."
          ),

        false
      );

      assert.deepEqual(
        calls.dashboard,
        [[]]
      );

      assert.equal(
        calls.next.length,
        0
      );
    });
  }
}

// ========================================
// 4. ERRORES INTERNOS DEL PROVEEDOR
// ========================================

const INTERNAL_CODES = [
  PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
  PROVIDER_ERROR_CODES.INVALID_QUERY,
  PROVIDER_ERROR_CODES.INVALID_STATION
];

for (const source of [
  "mock",
  "supabase"
]) {
  for (const code of INTERNAL_CODES) {
    test(`${source}: delega ${code} al middleware`, async () => {
      const error = new ProviderError(
        code,
        "Error interno del proveedor.",

        {
          source
        }
      );

      const {
        calls,
        execute
      } = createFixture({
        source,
        error
      });

      await execute();

      assert.equal(
        calls.next.length,
        1
      );

      assert.strictEqual(
        calls.next[0],
        error
      );

      assert.deepEqual(
        calls.status,
        []
      );

      assert.deepEqual(
        calls.json,
        []
      );

      assert.deepEqual(
        calls.dashboard,
        [[]]
      );
    });
  }
}

// ========================================
// 5. EXCEPCIONES INESPERADAS
// ========================================

for (const source of [
  "mock",
  "supabase"
]) {
  for (const error of [
    new Error(
      "Error inesperado."
    ),

    new TypeError(
      "Configuración incorrecta."
    ),

    new RangeError(
      "Referencia temporal incorrecta."
    )
  ]) {
    test(`${source}: delega ${error.name} al middleware`, async () => {
      const {
        calls,
        execute
      } = createFixture({
        source,
        error
      });

      await execute();

      assert.equal(
        calls.next.length,
        1
      );

      assert.strictEqual(
        calls.next[0],
        error
      );

      assert.deepEqual(
        calls.status,
        []
      );

      assert.deepEqual(
        calls.json,
        []
      );

      assert.deepEqual(
        calls.dashboard,
        [[]]
      );
    });
  }
}

// ========================================
// 6. CONFIGURACIÓN INCORRECTA
// ========================================

for (const [
  name,
  dashboardService
] of [
  ["ausente", undefined],
  ["nulo", null],
  ["vacío", {}],

  [
    "sin método",

    {
      source: "mock"
    }
  ],

  [
    "método incorrecto",

    {
      source: "mock",
      getDashboard: true
    }
  ],

  [
    "fuente ausente",

    {
      getDashboard() {}
    }
  ],

  [
    "fuente desconocida",

    {
      source: "unknown",
      getDashboard() {}
    }
  ],

  [
    "fuente nula",

    {
      source: null,
      getDashboard() {}
    }
  ],

  [
    "fuente incorrecta",

    {
      source: 123,
      getDashboard() {}
    }
  ],

  [
    "fuente con mayúsculas",

    {
      source: "MOCK",
      getDashboard() {}
    }
  ]
]) {
  test(`Rechaza servicio ${name}`, () => {
    assert.throws(
      () => createDashboardController({
        dashboardService
      }),

      {
        name: "TypeError",

        message:
          "El servicio del dashboard no es válido."
      }
    );
  });
}

// ========================================
// 7. INDEPENDENCIA DE LAS SOLICITUDES
// ========================================

test("No modifica el resultado del servicio", async () => {
  const {
    result,
    execute
  } = createFixture();

  const original =
    structuredClone(result);

  await execute();

  assert.deepEqual(
    result,
    original
  );
});

test("Realiza una nueva consulta por cada solicitud", async () => {
  const {
    calls,
    execute
  } = createFixture();

  await execute();
  await execute();
  await execute();

  assert.deepEqual(
    calls.dashboard,
    [[], [], []]
  );

  assert.deepEqual(
    calls.status,
    [200, 200, 200]
  );

  assert.equal(
    calls.json.length,
    3
  );

  assert.equal(
    calls.next.length,
    0
  );
});

test("No transmite parámetros de consulta al servicio", async () => {
  const {
    req,
    calls,
    execute
  } = createFixture();

  req.query = {
    period: "7d",
    limit: "1000",
    source: "supabase"
  };

  await execute();

  assert.deepEqual(
    calls.dashboard,
    [[]]
  );

  assert.deepEqual(
    calls.status,
    [200]
  );
});

test("Devuelve el resultado de la función de respuesta", async () => {
  const {
    res,
    execute
  } = createFixture();

  const result = await execute();

  assert.strictEqual(
    result,
    res
  );
});