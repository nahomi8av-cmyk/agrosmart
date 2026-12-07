import {
  sendSuccess,
  sendError
} from "../utils/responses.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

export function createReportController({
  reportService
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

  return Object.freeze({
    getDailyReport
  });
}