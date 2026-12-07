import test from "node:test";
import assert from "node:assert/strict";

import * as api from "../../../frontend/js/core/api.js";

import * as fmt from "../../../frontend/js/core/formatters.js";

import {
  createPolling
} from "../../../frontend/js/core/polling.js";

import {
  API_CONFIG,
  REFRESH_CONFIG
} from "../../../frontend/js/core/config.js";

// ========================================
// RESPUESTAS HTTP SIMULADAS
// ========================================

function mockFetch(t, handler) {
  t.mock.method(
    globalThis,
    "fetch",
    handler
  );
}

function jsonResponse(
  payload,
  status = 200,
  headers = {}
) {
  return new Response(
    JSON.stringify(payload),

    {
      status,

      headers: {
        "Content-Type": "application/json",
        ...headers
      }
    }
  );
}

// ========================================
// 1. CONFIGURACIÓN
// ========================================

test("Utiliza rutas relativas y configuración centralizada", () => {
  assert.equal(
    API_CONFIG.basePath,
    "/api/v1"
  );

  assert.equal(
    REFRESH_CONFIG.intervalMs,
    60000
  );
});

// ========================================
// 2. RESPUESTAS EXITOSAS
// ========================================

test("Conserva data y meta de la respuesta", async (t) => {
  const payload = {
    success: true,

    data: {
      records: []
    },

    meta: {
      source: "mock",
      truncated: true,
      returnedCount: 0
    }
  };

  mockFetch(t, async () =>
    jsonResponse(payload)
  );

  const result =
    await api.getDashboard();

  assert.deepEqual(
    result,
    payload
  );
});

// ========================================
// 3. OPERACIONES DE LA API
// ========================================

const operations = [
  [
    "getHealth",
    () => api.getHealth(),
    "/api/v1/health"
  ],

  [
    "getDashboard",
    () => api.getDashboard(),
    "/api/v1/dashboard"
  ],

  [
    "getLatestSoil",
    () => api.getLatestSoil(),
    "/api/v1/soil/latest"
  ],

  [
    "getSoilHistory",
    () => api.getSoilHistory({
      period: "7d",
      limit: 1000
    }),
    "/api/v1/soil/history?period=7d&limit=1000"
  ],

  [
    "getLatestWeather",
    () => api.getLatestWeather(),
    "/api/v1/weather/latest"
  ],

  [
    "getWeatherHistory",
    () => api.getWeatherHistory({
      period: "24h",
      limit: 5
    }),
    "/api/v1/weather/history?period=24h&limit=5"
  ],

  [
    "getAnalysis",
    () => api.getAnalysis(),
    "/api/v1/analysis"
  ],

  [
    "getAlerts",
    () => api.getAlerts({
      severity: "warning",
      category: "soil"
    }),
    "/api/v1/alerts?severity=warning&category=soil"
  ],

  [
    "getDailyReport",
    () => api.getDailyReport(),
    "/api/v1/reports/daily"
  ]
];

for (const [
  name,
  operation,
  expectedUrl
] of operations) {
  test(`Utiliza la ruta correcta: ${name}`, async (t) => {
    let calls = 0;

    mockFetch(t, async (url, options) => {
      calls++;

      assert.equal(url, expectedUrl);
      assert.equal(options.method, "GET");
      assert.equal(options.cache, "no-store");

      return jsonResponse({
        success: true,
        data: {}
      });
    });

    await operation();

    assert.equal(calls, 1);
  });
}

test("Envía preguntas e historial mediante POST", async (t) => {
  const message =
    "¿Cómo está mi planta?";

  const history = [
    {
      role: "user",
      content: "Hola"
    }
  ];

  mockFetch(t, async (url, options) => {
    assert.equal(
      url,
      "/api/v1/chat"
    );

    assert.equal(
      options.method,
      "POST"
    );

    assert.deepEqual(
      JSON.parse(options.body),
      {
        message,
        history
      }
    );

    return jsonResponse({
      success: true,
      data: {
        answer: "Respuesta simulada."
      }
    });
  });

  await api.sendChatMessage(
    message,
    history
  );
});

test("Solicita el envío de reportes sin destinatarios externos", async (t) => {
  mockFetch(t, async (url, options) => {
    assert.equal(
      url,
      "/api/v1/reports/send"
    );

    assert.equal(
      options.method,
      "POST"
    );

    assert.deepEqual(
      JSON.parse(options.body),
      {
        reportType: "daily"
      }
    );

    return jsonResponse({
      success: true,
      data: {
        deliveryStatus: "accepted"
      }
    });
  });

  await api.sendDailyReport();
});

// ========================================
// 4. MANEJO DE ERRORES HTTP
// ========================================

for (const [status, code] of [
  [400, "INVALID_PARAMETER"],
  [403, "FORBIDDEN"],
  [429, "CHAT_RATE_LIMIT"],
  [502, "EMAIL_SEND_ERROR"],
  [503, "DATA_SOURCE_ERROR"]
]) {
  test(`Procesa HTTP ${status} y ${code}`, async (t) => {
    mockFetch(t, async () =>
      jsonResponse({
        success: false,

        error: {
          code,
          message: "Error simulado."
        }
      }, status)
    );

    await assert.rejects(
      () => api.getDashboard(),

      (error) => {
        assert.ok(
          error instanceof api.ApiError
        );

        assert.equal(error.code, code);
        assert.equal(error.status, status);
        assert.ok(error.message.length > 0);

        return true;
      }
    );
  });
}

test("Conserva el tiempo de espera de un límite HTTP 429", async (t) => {
  mockFetch(t, async () =>
    jsonResponse({
      success: false,

      error: {
        code: "EMAIL_RATE_LIMIT"
      },

      meta: {
        retryAfterSeconds: 30
      }
    }, 429)
  );

  await assert.rejects(
    () => api.sendDailyReport(),

    {
      code: "EMAIL_RATE_LIMIT",
      retryAfterSeconds: 30
    }
  );
});

test("Obtiene Retry-After desde el encabezado HTTP", async (t) => {
  mockFetch(t, async () =>
    jsonResponse({
      success: false,

      error: {
        code: "CHAT_RATE_LIMIT"
      }
    }, 429, {
      "Retry-After": "45"
    })
  );

  await assert.rejects(
    () => api.sendChatMessage("Hola"),

    {
      code: "CHAT_RATE_LIMIT",
      retryAfterSeconds: 45
    }
  );
});

// ========================================
// 5. RESPUESTAS INVÁLIDAS
// ========================================

test("Detecta respuestas JSON inválidas", async (t) => {
  mockFetch(t, async () =>
    new Response(
      "<html>Error</html>",
      { status: 200 }
    )
  );

  await assert.rejects(
    () => api.getDashboard(),

    {
      code: "INVALID_RESPONSE"
    }
  );
});

for (const payload of [
  null,
  {},
  { success: false },
  { success: true }
]) {
  test(`Rechaza contrato inválido: ${JSON.stringify(payload)}`, async (t) => {
    mockFetch(t, async () =>
      jsonResponse(payload)
    );

    await assert.rejects(
      () => api.getDashboard(),

      {
        code: "INVALID_RESPONSE"
      }
    );
  });
}

// ========================================
// 6. RED, CANCELACIÓN Y TIMEOUT
// ========================================

test("Detecta errores de conexión", async (t) => {
  mockFetch(t, async () => {
    throw new TypeError(
      "Failed to fetch"
    );
  });

  await assert.rejects(
    () => api.getDashboard(),

    {
      code: "NETWORK_ERROR"
    }
  );
});

function waitForAbort(signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }

    signal.addEventListener(
      "abort",

      () => reject(signal.reason),

      { once: true }
    );
  });
}

test("Permite cancelar solicitudes pendientes", async (t) => {
  mockFetch(t, async (url, options) =>
    waitForAbort(options.signal)
  );

  const controller =
    new AbortController();

  const pending =
    api.getDashboard({
      signal: controller.signal
    });

  controller.abort();

  await assert.rejects(
    pending,

    {
      code: "REQUEST_ABORTED"
    }
  );
});

test("Detecta el tiempo máximo de espera", async (t) => {
  mockFetch(t, async (url, options) =>
    waitForAbort(options.signal)
  );

  // Mantener activo el proceso mientras se
  // ejecuta AbortSignal.timeout().
  const keepAlive = setTimeout(
    () => {},
    1000
  );

  try {
    await assert.rejects(
      () => api.requestApi("/health", {
        timeoutMs: 20
      }),

      {
        code: "REQUEST_TIMEOUT"
      }
    );
  } finally {
    clearTimeout(keepAlive);
  }
});

// ========================================
// 7. FORMATEADORES
// ========================================

test("Distingue valores faltantes de cero", () => {
  assert.equal(
    fmt.formatMeasurement(null, "mm"),
    "—"
  );

  assert.equal(
    fmt.formatMeasurement(0, "mm"),
    "0 mm"
  );

  assert.equal(
    fmt.formatMeasurement(NaN, "mm"),
    "—"
  );
});

test("Formatea números y unidades", () => {
  assert.equal(
    fmt.formatMeasurement(23.987, "°C"),
    "23.99 °C"
  );

  assert.equal(
    fmt.formatMeasurement(6.48),
    "6.48"
  );
});

test("Presenta fechas en la zona horaria de México", () => {
  const date = fmt.formatDateTime(
    "2026-12-07T03:00:00Z"
  );

  assert.match(
    date,
    /6 dic/i
  );

  assert.match(
    date,
    /9:00/
  );
});

test("Conserva la indicación de fecha estimada", () => {
  for (const metadata of [
    { measuredAtEstimated: true },
    { timestampApproximation: true }
  ]) {
    const result =
      fmt.formatMeasurementDate({
        measuredAt:
          "2026-12-07T03:00:00Z",

        metadata
      });

    assert.match(
      result,
      /estimada/
    );
  }
});

test("Maneja fechas faltantes e inválidas", () => {
  assert.equal(
    fmt.formatDateTime(null),
    "—"
  );

  assert.equal(
    fmt.formatDateTime("invalid"),
    "—"
  );
});

test("Formatea la antigüedad de las mediciones", () => {
  assert.equal(
    fmt.formatAge(30),
    "Hace menos de un minuto"
  );

  assert.equal(
    fmt.formatAge(300),
    "Hace 5 minutos"
  );

  assert.equal(
    fmt.formatAge(7200),
    "Hace 2 horas"
  );

  assert.equal(
    fmt.formatAge(86400),
    "Hace 1 día"
  );

  assert.equal(
    fmt.formatAge(null),
    "—"
  );
});

test("Convierte grados a puntos cardinales", () => {
  for (const [degrees, expected] of [
    [0, "N"],
    [45, "NE"],
    [90, "E"],
    [135, "SE"],
    [180, "S"],
    [225, "SO"],
    [270, "O"],
    [315, "NO"],
    [359, "N"],
    [null, "—"]
  ]) {
    assert.equal(
      fmt.formatWindDirection(degrees),
      expected
    );
  }
});

// ========================================
// 8. ACTUALIZACIÓN PERIÓDICA
// ========================================

test("Evita temporizadores y consultas simultáneas", async (t) => {
  let calls = 0;

  let resolveTask;

  const pending = new Promise(
    (resolve) => {
      resolveTask = resolve;
    }
  );

  const polling = createPolling({
    intervalMs: 60000,

    async task() {
      calls++;

      await pending;
    }
  });

  t.after(() => {
    polling.stop();
    resolveTask();
  });

  assert.equal(
    polling.start(),
    true
  );

  assert.equal(
    polling.start(),
    false
  );

  assert.equal(
    polling.isRunning(),
    true
  );

  assert.equal(
    await polling.refresh(),
    false
  );

  assert.equal(calls, 1);

  polling.stop();
  resolveTask();

  await pending;
  await Promise.resolve();

  assert.equal(
    polling.isActive(),
    false
  );
});

test("Cancela una consulta al detener la actualización", async () => {
  let taskSignal;

  const polling = createPolling({
    async task({ signal }) {
      taskSignal = signal;

      await waitForAbort(signal);
    }
  });

  polling.start();

  assert.equal(
    taskSignal.aborted,
    false
  );

  polling.stop();

  assert.equal(
    taskSignal.aborted,
    true
  );
});

test("Permite actualizar manualmente sin duplicar solicitudes", async (t) => {
  let calls = 0;

  const polling = createPolling({
    intervalMs: 60000,

    async task() {
      calls++;
    }
  });

  t.after(() => polling.stop());

  polling.start({
    immediate: false
  });

  assert.equal(calls, 0);

  assert.equal(
    await polling.refresh(),
    true
  );

  assert.equal(calls, 1);

  polling.stop();
});

test("Comunica errores de las actualizaciones", async (t) => {
  let receivedError = null;

  const polling = createPolling({
    async task() {
      throw new Error(
        "Error simulado."
      );
    },

    onError(error) {
      receivedError = error;
    }
  });

  t.after(() => polling.stop());

  polling.start({
    immediate: false
  });

  assert.equal(
    await polling.refresh(),
    false
  );

  assert.equal(
    receivedError.message,
    "Error simulado."
  );
});