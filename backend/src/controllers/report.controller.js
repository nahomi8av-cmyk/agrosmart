import {
  sendSuccess,
  sendError
} from "../utils/responses.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

import {
  EmailError
} from "../services/email.service.js";

import {
  EmailRateLimitError
} from "../services/report-delivery.service.js";

export function createReportController({
  reportService,
  reportDeliveryService = null,
  manualSendEnabled = false
} = {}) {
  if (
    !reportService ||
    typeof reportService.generateDailyReport !== "function"
  ) {
    throw new TypeError(
      "El servicio de reportes no es válido."
    );
  }

  async function getDailyReport(req, res, next) {
    try {
      const result =
        await reportService.generateDailyReport();

      return sendSuccess(
        res,
        result.data,
        result.meta
      );
    } catch (error) {
      if (
        error instanceof ProviderError &&
        ![
          PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
          PROVIDER_ERROR_CODES.INVALID_QUERY,
          PROVIDER_ERROR_CODES.INVALID_STATION
        ].includes(error.code)
      ) {
        return sendError(
          res,
          503,
          "DATA_SOURCE_ERROR",
          "No fue posible obtener la información necesaria para generar el reporte."
        );
      }

      return next(error);
    }
  }

  // ========================================
// POST /api/v1/reports/send
// ========================================

async function sendDailyReport(req, res, next) {
  try {
    const body = req.body;

    if (
      body === null ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).length !== 1 ||
      body.reportType !== "daily"
    ) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "Únicamente se permite reportType con el valor daily."
      );
    }

    // ========================================
    // RESTRINGIR EL ENVÍO MANUAL
    // ========================================

    const remoteAddress =
      req.socket?.remoteAddress;

    const isLocal = [
      "127.0.0.1",
      "::1",
      "::ffff:127.0.0.1"
    ].includes(remoteAddress);

    if (!manualSendEnabled || !isLocal) {
      return sendError(
        res,
        403,
        "FORBIDDEN",
        "El envío manual solo está autorizado en el entorno local."
      );
    }

    // Rechazar solicitudes de otros orígenes web.
    const origin = req.get("origin");

    if (origin) {
      const expectedOrigin =
        `http://${req.get("host")}`;

      if (origin !== expectedOrigin) {
        return sendError(
          res,
          403,
          "FORBIDDEN",
          "El origen de la solicitud no está autorizado."
        );
      }
    }

    if (!reportDeliveryService) {
      return sendError(
        res,
        503,
        "EMAIL_DISABLED",
        "El servicio de correo electrónico no está habilitado."
      );
    }

    const result =
      await reportDeliveryService.sendDailyReport({
        trigger: "manual"
      });

    return sendSuccess(
      res,
      result.data,
      result.meta
    );
  } catch (error) {
    if (error instanceof EmailRateLimitError) {
      res.setHeader(
        "Retry-After",
        String(error.retryAfterSeconds)
      );

      // Respetar el contrato específico del endpoint.
      return res.status(429).json({
        success: false,

        error: {
          code: error.code,
          message: error.message
        },

        meta: {
          retryAfterSeconds:
            error.retryAfterSeconds
        }
      });
    }

    if (error instanceof EmailError) {
      const statusCode =
        error.code === "EMAIL_SEND_ERROR"
          ? 502
          : 503;

      return sendError(
        res,
        statusCode,
        error.code,
        error.message
      );
    }

    if (
      error instanceof ProviderError &&
      ![
        PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
        PROVIDER_ERROR_CODES.INVALID_QUERY,
        PROVIDER_ERROR_CODES.INVALID_STATION
      ].includes(error.code)
    ) {
      return sendError(
        res,
        503,
        "DATA_SOURCE_ERROR",
        "No fue posible obtener los datos del reporte."
      );
    }

    return next(error);
  }
}

  return Object.freeze({
  getDailyReport,
  sendDailyReport
});
}