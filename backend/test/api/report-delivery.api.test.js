import test from "node:test";
import assert from "node:assert/strict";

import { createApp } from "../../src/app.js";

import {
  createDependencies
} from "../../src/config/dependencies.js";

import {
  createEmailService
} from "../../src/services/email.service.js";

import {
  createReportDeliveryService
} from "../../src/services/report-delivery.service.js";

import {
  buildDailyReportEmail
} from "../../src/templates/daily-report.template.js";

import {
  createDailyReportJob
} from "../../src/jobs/daily-report.job.js";

import {
  createReportController
} from "../../src/controllers/report.controller.js";

import {
  createReportRoutes
} from "../../src/routes/report.routes.js";

import {
  listenTestServer,
  closeTestServer
} from "../helpers/http-server.js";

// ========================================
// CONFIGURACIÓN DE PRUEBAS
// ========================================

const EMAIL_CONFIG = {
  enabled: true,
  user: "sender@example.com",
  appPassword: "test-password",
  recipient: "recipient@example.com"
};

const logger = {
  info() {},
  error() {}
};

async function createFixture() {
  const dependencies = await createDependencies({
    config: {
      dataSource: "mock",
      nodeEnv: "development",
      soilMaxAgeSeconds: 600,
      weatherMaxAgeSeconds: 600,
      maxStationTimeSkewSeconds: 300,

      ai: {
        enabled: false
      },

      email: {
        enabled: false
      },

      dailyReport: {
        enabled: false
      }
    }
  });

  const report =
    await dependencies.reportService.generateDailyReport();

  return {
    dependencies,
    report
  };
}

// ========================================
// TRANSPORTE SIMULADO
// ========================================

function createTestEmailService({
  config = {},
  sendMail = null
} = {}) {
  const messages = [];

  const service = createEmailService({
    ...EMAIL_CONFIG,
    ...config,

    transportFactory() {
      return {
        async sendMail(message) {
          messages.push(message);

          if (sendMail) {
            return sendMail(message);
          }

          return {
            accepted: [
              EMAIL_CONFIG.recipient
            ],
            rejected: []
          };
        }
      };
    }
  });

  return {
    service,
    messages
  };
}

// ========================================
// 1. PLANTILLA DEL REPORTE
// ========================================

test("Genera versiones HTML y texto plano", async () => {
  const { report } = await createFixture();

  const result = buildDailyReportEmail({
    report
  });

  assert.match(result.subject, /AgroSmart/);
  assert.match(result.subject, /simulación/i);

  for (const content of [
    result.html,
    result.text
  ]) {
    assert.match(content, /Reporte diario/i);
    assert.match(content, /Temperatura del suelo/i);
    assert.match(content, /Humedad del suelo/i);
    assert.match(content, /Temperatura ambiental/i);
    assert.match(content, /Estadísticas/i);
    assert.match(content, /Alertas/i);
    assert.match(content, /Recomendaciones/i);
    assert.match(content, /datos simulados/i);
    assert.match(content, /referencias de demostración/i);
  }
});

test("Escapa contenido potencialmente peligroso en HTML", async () => {
  const { report } = await createFixture();

  report.data.summary =
    '<script>alert("test")</script>';

  const result = buildDailyReportEmail({
    report
  });

  assert.doesNotMatch(
    result.html,
    /<script>/i
  );

  assert.match(
    result.html,
    /&lt;script&gt;/
  );

  assert.match(
    result.text,
    /<script>/
  );
});

// ========================================
// 2. SERVICIO DE CORREO
// ========================================

test("Envía el correo al destinatario configurado", async () => {
  const { report } = await createFixture();

  const {
    service,
    messages
  } = createTestEmailService();

  const result =
    await service.sendDailyReport(report);

  assert.equal(
    result.deliveryStatus,
    "accepted"
  );

  assert.ok(
    Number.isFinite(
      Date.parse(result.acceptedAt)
    )
  );

  assert.equal(messages.length, 1);

  assert.equal(
    messages[0].to,
    EMAIL_CONFIG.recipient
  );

  assert.equal(
    messages[0].from.address,
    EMAIL_CONFIG.user
  );

  assert.ok(messages[0].html);
  assert.ok(messages[0].text);
});

test("No realiza conexiones cuando el correo está deshabilitado", async () => {
  const { report } = await createFixture();

  const {
    service,
    messages
  } = createTestEmailService({
    config: {
      enabled: false
    }
  });

  await assert.rejects(
    () => service.sendDailyReport(report),

    {
      code: "EMAIL_DISABLED"
    }
  );

  assert.equal(messages.length, 0);
});

test("Rechaza una configuración incompleta", async () => {
  const { report } = await createFixture();

  const {
    service,
    messages
  } = createTestEmailService({
    config: {
      appPassword: ""
    }
  });

  await assert.rejects(
    () => service.sendDailyReport(report),

    {
      code: "EMAIL_SEND_ERROR"
    }
  );

  assert.equal(messages.length, 0);
});

test("Rechaza un destinatario no configurado", async () => {
  const { report } = await createFixture();

  const {
    service,
    messages
  } = createTestEmailService({
    config: {
      recipient: ""
    }
  });

  await assert.rejects(
    () => service.sendDailyReport(report),

    {
      code: "EMAIL_SEND_ERROR"
    }
  );

  assert.equal(messages.length, 0);
});

for (const code of [
  "EAUTH",
  "ECONNECTION",
  "ETIMEDOUT"
]) {
  test(`Maneja errores SMTP: ${code}`, async () => {
    const { report } = await createFixture();

    const { service } =
      createTestEmailService({
        async sendMail() {
          const error = new Error(
            "Información privada del proveedor."
          );

          error.code = code;

          throw error;
        }
      });

    await assert.rejects(
      () => service.sendDailyReport(report),

      (error) => {
        assert.equal(
          error.code,
          "EMAIL_SEND_ERROR"
        );

        assert.doesNotMatch(
          error.message,
          /Información privada/
        );

        return true;
      }
    );
  });
}

test("Detecta el rechazo del mensaje por el proveedor", async () => {
  const { report } = await createFixture();

  const { service } =
    createTestEmailService({
      async sendMail() {
        return {
          accepted: [],
          rejected: [
            EMAIL_CONFIG.recipient
          ]
        };
      }
    });

  await assert.rejects(
    () => service.sendDailyReport(report),

    {
      code: "EMAIL_SEND_ERROR"
    }
  );
});

// ========================================
// 3. CONTROL DE FRECUENCIA
// ========================================

test("Limita los intentos manuales durante 60 segundos", async () => {
  const { report } = await createFixture();

  const {
    service: emailService,
    messages
  } = createTestEmailService();

  let now = 100000;

  const delivery =
    createReportDeliveryService({
      reportService: {
        async generateDailyReport() {
          return report;
        }
      },

      emailService,

      cooldownSeconds: 60,

      nowFn: () => now
    });

  await delivery.sendDailyReport();

  now += 30000;

  await assert.rejects(
    () => delivery.sendDailyReport(),

    (error) => {
      assert.equal(
        error.code,
        "EMAIL_RATE_LIMIT"
      );

      assert.equal(
        error.retryAfterSeconds,
        30
      );

      return true;
    }
  );

  assert.equal(messages.length, 1);

  now += 30000;

  await delivery.sendDailyReport();

  assert.equal(messages.length, 2);
});

test("Evita envíos manuales y automáticos simultáneos", async () => {
  const { report } = await createFixture();

  let resolveSend;

  const pending = new Promise(
    (resolve) => {
      resolveSend = resolve;
    }
  );

  const {
    service: emailService,
    messages
  } = createTestEmailService({
    async sendMail() {
      return pending;
    }
  });

  const delivery =
    createReportDeliveryService({
      reportService: {
        async generateDailyReport() {
          return report;
        }
      },

      emailService
    });

  const firstSend =
    delivery.sendDailyReport({
      trigger: "manual"
    });

  try {
    await assert.rejects(
      () => delivery.sendDailyReport({
        trigger: "scheduled"
      }),

      {
        code: "EMAIL_RATE_LIMIT"
      }
    );
  } finally {
    resolveSend({
      accepted: [
        EMAIL_CONFIG.recipient
      ]
    });
  }

  await firstSend;

  assert.equal(messages.length, 1);
});

test("Libera el bloqueo después de un error de envío", async () => {
  const { report } = await createFixture();

  let attempts = 0;

  const {
    service: emailService
  } = createTestEmailService({
    async sendMail() {
      attempts++;

      if (attempts === 1) {
        throw new Error(
          "Error SMTP simulado."
        );
      }

      return {
        accepted: [
          EMAIL_CONFIG.recipient
        ]
      };
    }
  });

  const delivery =
    createReportDeliveryService({
      reportService: {
        async generateDailyReport() {
          return report;
        }
      },

      emailService
    });

  await assert.rejects(
    () => delivery.sendDailyReport({
      trigger: "scheduled"
    }),

    {
      code: "EMAIL_SEND_ERROR"
    }
  );

  const result =
    await delivery.sendDailyReport({
      trigger: "scheduled"
    });

  assert.equal(
    result.data.deliveryStatus,
    "accepted"
  );

  assert.equal(attempts, 2);
});

// ========================================
// 4. INFORMACIÓN INSUFICIENTE
// ========================================

test("No envía reportes sin mediciones válidas", async () => {
  const { report } = await createFixture();

  for (const stationType of [
    "soil",
    "weather"
  ]) {
    for (
      const statistic of
      report.data.statistics[stationType]
    ) {
      statistic.validCount = 0;
    }
  }

  const {
    service: emailService,
    messages
  } = createTestEmailService();

  const delivery =
    createReportDeliveryService({
      reportService: {
        async generateDailyReport() {
          return report;
        }
      },

      emailService
    });

  await assert.rejects(
    () => delivery.sendDailyReport(),

    {
      code: "DATA_UNAVAILABLE"
    }
  );

  assert.equal(messages.length, 0);
});

test("Permite reportes parciales con información válida", async () => {
  const { report } = await createFixture();

  report.data.statistics.soil = [];

  report.data.dataStatus = "partial";

  report.data.overallStatus =
    "insufficient_data";

  const {
    service: emailService,
    messages
  } = createTestEmailService();

  const delivery =
    createReportDeliveryService({
      reportService: {
        async generateDailyReport() {
          return report;
        }
      },

      emailService
    });

  const result =
    await delivery.sendDailyReport();

  assert.equal(
    result.data.deliveryStatus,
    "accepted"
  );

  assert.equal(messages.length, 1);
});

// ========================================
// 5. TAREA PROGRAMADA
// ========================================

test("Registra una sola tarea diaria en la zona horaria configurada", async () => {
  const registrations = [];

  let destroyed = false;
  let executions = 0;

  const scheduler = {
    validate: () => true,

    schedule(expression, callback, options) {
      registrations.push({
        expression,
        callback,
        options
      });

      return {
        destroy() {
          destroyed = true;
        }
      };
    }
  };

  const job = createDailyReportJob({
    enabled: true,

    reportDeliveryService: {
      async sendDailyReport({ trigger }) {
        assert.equal(
          trigger,
          "scheduled"
        );

        executions++;
      }
    },

    scheduler,
    logger
  });

  assert.equal(job.start(), true);
  assert.equal(job.start(), false);

  assert.equal(
    registrations.length,
    1
  );

  assert.equal(
    registrations[0].expression,
    "0 8 * * *"
  );

  assert.equal(
    registrations[0].options.timezone,
    "America/Mexico_City"
  );

  assert.equal(
    registrations[0].options.noOverlap,
    true
  );

  await registrations[0].callback();

  assert.equal(executions, 1);

  assert.equal(job.stop(), true);
  assert.equal(destroyed, true);
  assert.equal(job.stop(), false);
});

test("No ejecuta una tarea deshabilitada", async () => {
  const job = createDailyReportJob({
    enabled: false,

    reportDeliveryService: {
      async sendDailyReport() {
        assert.fail(
          "No debe enviar correos."
        );
      }
    },

    logger
  });

  assert.equal(job.start(), false);

  assert.deepEqual(
    await job.run(),
    {
      status: "disabled"
    }
  );
});

test("La tarea programada omite reportes sin datos válidos", async () => {
  const job = createDailyReportJob({
    enabled: true,

    reportDeliveryService: {
      async sendDailyReport() {
        const error = new Error(
          "Sin información disponible."
        );

        error.code = "DATA_UNAVAILABLE";

        throw error;
      }
    },

    logger
  });

  assert.deepEqual(
    await job.run(),
    {
      status: "skipped"
    }
  );
});

test("La tarea programada maneja errores sin detener el servidor", async () => {
  const job = createDailyReportJob({
    enabled: true,

    reportDeliveryService: {
      async sendDailyReport() {
        throw new Error(
          "Error SMTP simulado."
        );
      }
    },

    logger
  });

  assert.deepEqual(
    await job.run(),
    {
      status: "error"
    }
  );
});

// ========================================
// 6. INTEGRACIÓN HTTP
// ========================================

async function setupHttp(
  t,
  {
    enabled = true,
    manualSendEnabled = true
  } = {}
) {
  const { dependencies } =
    await createFixture();

  const {
    service: emailService,
    messages
  } = createTestEmailService({
    config: {
      enabled
    }
  });

  const reportDeliveryService =
    createReportDeliveryService({
      reportService:
        dependencies.reportService,

      emailService
    });

  const reportController =
    createReportController({
      reportService:
        dependencies.reportService,

      reportDeliveryService,
      manualSendEnabled
    });

  const reportRoutes =
    createReportRoutes({
      reportController
    });

  const app = createApp({
    reportRoutes
  });

  const {
    server,
    baseUrl
  } = await listenTestServer(app);

  t.after(async () => {
    await closeTestServer(server);
  });

  async function request(
    body,
    headers = {}
  ) {
    const response = await fetch(
      `${baseUrl}/api/v1/reports/send`,

      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          ...headers
        },

        body: JSON.stringify(body),

        signal: AbortSignal.timeout(5000)
      }
    );

    return {
      status: response.status,
      headers: response.headers,
      body: await response.json()
    };
  }

  return {
    request,
    messages
  };
}

test("El endpoint acepta un envío válido y aplica el límite de frecuencia", async (t) => {
  const {
    request,
    messages
  } = await setupHttp(t);

  const first = await request({
    reportType: "daily"
  });

  assert.equal(first.status, 200);
  assert.equal(first.body.success, true);

  assert.equal(
    first.body.data.deliveryStatus,
    "accepted"
  );

  assert.equal(
    first.body.meta.source,
    "mock"
  );

  const second = await request({
    reportType: "daily"
  });

  assert.equal(second.status, 429);

  assert.equal(
    second.body.error.code,
    "EMAIL_RATE_LIMIT"
  );

  assert.ok(
    Number(
      second.headers.get("Retry-After")
    ) > 0
  );

  assert.equal(messages.length, 1);
});

test("El endpoint rechaza destinatarios arbitrarios", async (t) => {
  const {
    request,
    messages
  } = await setupHttp(t);

  const result = await request({
    reportType: "daily",
    recipient: "external@example.com"
  });

  assert.equal(result.status, 400);

  assert.equal(
    result.body.error.code,
    "VALIDATION_ERROR"
  );

  assert.equal(messages.length, 0);
});

test("El endpoint informa cuando el correo está deshabilitado", async (t) => {
  const {
    request,
    messages
  } = await setupHttp(t, {
    enabled: false
  });

  const result = await request({
    reportType: "daily"
  });

  assert.equal(result.status, 503);

  assert.equal(
    result.body.error.code,
    "EMAIL_DISABLED"
  );

  assert.equal(messages.length, 0);
});

test("El endpoint rechaza envíos manuales no autorizados", async (t) => {
  const {
    request,
    messages
  } = await setupHttp(t, {
    manualSendEnabled: false
  });

  const result = await request({
    reportType: "daily"
  });

  assert.equal(result.status, 403);

  assert.equal(
    result.body.error.code,
    "FORBIDDEN"
  );

  assert.equal(messages.length, 0);
});

test("El endpoint rechaza solicitudes de otros orígenes web", async (t) => {
  const {
    request,
    messages
  } = await setupHttp(t);

  const result = await request(
    {
      reportType: "daily"
    },

    {
      Origin: "https://external.example.com"
    }
  );

  assert.equal(result.status, 403);

  assert.equal(
    result.body.error.code,
    "FORBIDDEN"
  );

  assert.equal(messages.length, 0);
});