import {
  sendSuccess,
  sendError
} from "../utils/responses.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

export function createAnalysisController({
  dashboardService
} = {}) {
  if (
    !dashboardService ||
    typeof dashboardService.getDashboard !== "function"
  ) {
    throw new TypeError(
      "El servicio del dashboard no es válido."
    );
  }

  async function getAnalysis(req, res, next) {
    try {
      const result =
        await dashboardService.getDashboard();

      return sendSuccess(
        res,
        result.data.analysis,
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
          "No fue posible obtener los datos para el análisis."
        );
      }

      return next(error);
    }
  }

  return Object.freeze({
    getAnalysis
  });
}