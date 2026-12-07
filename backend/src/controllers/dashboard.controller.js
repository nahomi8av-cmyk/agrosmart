import {
  sendSuccess,
  sendError
} from "../utils/responses.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

// ========================================
// CREACIÓN DEL CONTROLADOR
// ========================================

export function createDashboardController({
  dashboardService
} = {}) {
  if (
    !dashboardService ||
    typeof dashboardService.getDashboard !== "function" ||
    !["mock", "supabase"].includes(
      dashboardService.source
    )
  ) {
    throw new TypeError(
      "El servicio del dashboard no es válido."
    );
  }

  // ========================================
  // GET /api/v1/dashboard
  // ========================================

  async function getDashboard(req, res, next) {
    try {
      // Recuperar la información consolidada.
      const result =
        await dashboardService.getDashboard();

      // Construir la respuesta HTTP.
      return sendSuccess(
        res,
        result.data,
        result.meta
      );
    } catch (error) {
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
          "No fue posible obtener la información del dashboard."
        );
      }

      // ========================================
      // ERRORES INTERNOS
      // ========================================

      // Delegar las excepciones inesperadas
      // al middleware global de Express.
      return next(error);
    }
  }

  // ========================================
  // INTERFAZ PÚBLICA
  // ========================================

  return Object.freeze({
    getDashboard
  });
}