import {
  sendSuccess,
  sendError
} from "../utils/responses.js";

import {
  STATION_AVAILABILITY
} from "../utils/station-availability.js";

import {
  createHistoryHandler
} from "./history.controller.helpers.js";

// ========================================
// CREACIÓN DEL CONTROLADOR
// ========================================

export function createSoilController({
  soilService
} = {}) {
  if (
    !soilService ||
    typeof soilService.getLatestSnapshot !== "function" ||
    !["mock", "supabase"].includes(soilService.source)
  ) {
    throw new TypeError(
      "El servicio de suelo no es válido."
    );
  }

  // ========================================
  // GET /api/v1/soil/latest
  // ========================================

  async function getLatest(req, res, next) {
    try {
      const snapshot =
        await soilService.getLatestSnapshot();

      // Error durante la consulta de mediciones.
      if (
        snapshot.availability.status ===
        STATION_AVAILABILITY.ERROR
      ) {
        return sendError(
          res,
          503,
          "DATA_SOURCE_ERROR",
          "No fue posible obtener las mediciones de la estación de suelo."
        );
      }

      // Respuesta exitosa.
      return sendSuccess(
        res,
        snapshot,
        {
          source: soilService.source,
          generatedAt: new Date().toISOString()
        }
      );
    } catch (error) {
      // Delegar excepciones inesperadas al
      // middleware global de errores de Express.
      return next(error);
    }
  }

  // ========================================
// GET /api/v1/soil/history
// ========================================

const getHistory = createHistoryHandler({
  service: soilService,

  errorMessage:
    "No fue posible obtener el historial de la estación de suelo."
});

  // ========================================
  // INTERFAZ PÚBLICA
  // ========================================

  return Object.freeze({
  getLatest,
  getHistory
});
}