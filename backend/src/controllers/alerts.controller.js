import {
  sendSuccess,
  sendError
} from "../utils/responses.js";

import {
  AlertFilterError
} from "../services/alerts.service.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

export function createAlertsController({
  alertsService
} = {}) {
  if (
    !alertsService ||
    typeof alertsService.getAlerts !== "function"
  ) {
    throw new TypeError(
      "El servicio de alertas no es válido."
    );
  }

  async function getAlerts(req, res, next) {
    try {
      const result =
        await alertsService.getAlerts(req.query);

      return sendSuccess(
        res,
        result.data,
        result.meta
      );
    } catch (error) {
      if (error instanceof AlertFilterError) {
        return sendError(
          res,
          400,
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
          "No fue posible obtener las alertas."
        );
      }

      return next(error);
    }
  }

  return Object.freeze({
    getAlerts
  });
}