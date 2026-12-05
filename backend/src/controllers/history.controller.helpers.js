import {
  sendSuccess,
  sendError
} from "../utils/responses.js";

import {
  ValidationError
} from "../utils/validators.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

// ========================================
// CONTROLADOR HISTÓRICO COMPARTIDO
// ========================================

export function createHistoryHandler({
  service,
  errorMessage
}) {
  return async function getHistory(req, res, next) {
    try {
      // Verificar que el servicio admita
      // consultas históricas.
      if (typeof service.getHistory !== "function") {
        throw new TypeError(
          "El servicio no admite consultas históricas."
        );
      }

      // Delegar los parámetros al servicio.
      const result = await service.getHistory(
        req.query
      );

      // Construir la respuesta HTTP.
      return sendSuccess(
        res,
        result.data,
        result.meta
      );
    } catch (error) {
      // ========================================
      // ERRORES DE VALIDACIÓN
      // ========================================

      if (error instanceof ValidationError) {
        return sendError(
          res,
          400,
          error.code,
          error.message,
          error.details
        );
      }

      // ========================================
      // ERRORES CONTROLADOS DEL PROVEEDOR
      // ========================================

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
          errorMessage
        );
      }

      // ========================================
      // ERRORES INTERNOS
      // ========================================

      return next(error);
    }
  };
}