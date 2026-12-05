import { Router } from "express";

// ========================================
// CREACIÓN DE RUTAS METEOROLÓGICAS
// ========================================

export function createWeatherRoutes({
  weatherController
} = {}) {
  // Validar el controlador recibido.
  if (
    !weatherController ||
    typeof weatherController.getLatest !== "function" ||
    typeof weatherController.getHistory !== "function"
  ) {
    throw new TypeError(
      "El controlador meteorológico no es válido."
    );
  }

  const router = Router();

  // ========================================
  // ENDPOINTS METEOROLÓGICOS
  // ========================================

  // GET /api/v1/weather/latest
  router.get(
    "/weather/latest",
    weatherController.getLatest
  );

  // GET /api/v1/weather/history
  router.get(
    "/weather/history",
    weatherController.getHistory
  );

  return router;
}