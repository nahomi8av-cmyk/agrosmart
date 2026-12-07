import {
  EmailError
} from "./email.service.js";

// ========================================
// VALIDAR INFORMACIÓN DEL REPORTE
// ========================================

function hasValidMeasurements(report) {
  // Las estadísticas corresponden exclusivamente
  // al periodo de las últimas 24 horas.
  return ["soil", "weather"].some(
    (stationType) =>
      report.data.statistics[stationType].some(
        (item) =>
          Number.isSafeInteger(item.validCount) &&
          item.validCount > 0
      )
  );
}

// ========================================
// ERROR DE FRECUENCIA
// ========================================

export class EmailRateLimitError extends EmailError {
  constructor(retryAfterSeconds) {
    super(
      "EMAIL_RATE_LIMIT",
      "Espera antes de solicitar otro envío."
    );

    this.name = "EmailRateLimitError";

    this.retryAfterSeconds =
      retryAfterSeconds;
  }
}

// ========================================
// SERVICIO DE ENTREGA
// ========================================

export function createReportDeliveryService({
  reportService,
  emailService,
  cooldownSeconds = 60,
  nowFn = Date.now
} = {}) {
  if (
    typeof reportService?.generateDailyReport !== "function" ||
    typeof emailService?.assertAvailable !== "function" ||
    typeof emailService?.sendDailyReport !== "function" ||
    !Number.isSafeInteger(cooldownSeconds) ||
    cooldownSeconds <= 0 ||
    typeof nowFn !== "function"
  ) {
    throw new TypeError(
      "Las dependencias del servicio de entrega no son válidas."
    );
  }

  const cooldownMs =
    cooldownSeconds * 1000;

  let sending = false;
  let lastManualAttempt = null;

  // ========================================
  // SOLICITAR ENVÍO
  // ========================================

  async function sendDailyReport({
    trigger = "manual"
  } = {}) {
    if (
      trigger !== "manual" &&
      trigger !== "scheduled"
    ) {
      throw new TypeError(
        "El origen del envío no es válido."
      );
    }

    emailService.assertAvailable();

    const now = nowFn();

    if (!Number.isSafeInteger(now) || now < 0) {
      throw new TypeError(
        "La referencia temporal no es válida."
      );
    }

    // Compartir el bloqueo entre todos los envíos.
    if (sending) {
      throw new EmailRateLimitError(
        cooldownSeconds
      );
    }

    // Intervalo entre intentos manuales.
    if (
      trigger === "manual" &&
      lastManualAttempt !== null
    ) {
      const remaining =
        lastManualAttempt + cooldownMs - now;

      if (remaining > 0) {
        throw new EmailRateLimitError(
          Math.ceil(remaining / 1000)
        );
      }
    }

    // Adquirir el bloqueo antes de cualquier await.
    sending = true;

    if (trigger === "manual") {
      lastManualAttempt = now;
    }

    try {
      // Generar un reporte nuevo.
      const report =
        await reportService.generateDailyReport();

      if (!hasValidMeasurements(report)) {
        throw new EmailError(
          "DATA_UNAVAILABLE",
          "No existen mediciones válidas dentro del periodo del reporte."
        );
      }

      const delivery =
        await emailService.sendDailyReport(
          report
        );

      return {
        data: {
          reportType: "daily",

          deliveryStatus:
            delivery.deliveryStatus,

          acceptedAt:
            delivery.acceptedAt,

          message:
            "El proveedor de correo aceptó el envío del resumen."
        },

        meta: {
          source: report.meta.source,

          generatedAt:
            report.data.generatedAt
        }
      };
    } finally {
      // Liberar el bloqueo incluso si ocurre un error.
      sending = false;
    }
  }

  return Object.freeze({
    sendDailyReport
  });
}