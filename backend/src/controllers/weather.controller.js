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

export function createWeatherController({
  weatherService
} = {}) {
  // Validar el servicio recibido.
  if (
    !weatherService ||
    typeof weatherService.getLatestSnapshot !== "function" ||
    !["mock", "supabase"].includes(weatherService.source)
  ) {
    throw new TypeError(
      "El servicio meteorológico no es válido."
    );
  }

  // ========================================
  // ÚLTIMA MEDICIÓN METEOROLÓGICA
  // ========================================

  async function getLatest(req, res, next) {
    try {
      const snapshot =
        await weatherService.getLatestSnapshot();

      // Manejar errores controlados de
      // la fuente de datos.
      if (
        snapshot.availability.status ===
        STATION_AVAILABILITY.ERROR
      ) {
        return sendError(
          res,
          503,
          "DATA_SOURCE_ERROR",
          "No fue posible obtener las mediciones de la estación meteorológica."
        );
      }

      // Generar una respuesta exitosa.
      return sendSuccess(
        res,
        snapshot,
        {
          source: weatherService.source,
          generatedAt: new Date().toISOString()
        }
      );
    } catch (error) {
      // Delegar excepciones inesperadas
      // al middleware global.
      return next(error);
    }
  }

  // ========================================
// GET /api/v1/weather/history
// ========================================

const getHistory = createHistoryHandler({
  service: weatherService,

  errorMessage:
    "No fue posible obtener el historial de la estación meteorológica."
});

  // ========================================
  // INTERFAZ PÚBLICA
  // ========================================

  return Object.freeze({
  getLatest,
  getHistory
});
}