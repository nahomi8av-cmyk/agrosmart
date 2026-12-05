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
    typeof weatherController.getLatest !== "function"
  ) {
    throw new TypeError(
      "El controlador meteorológico no es válido."
    );
  }

  const router = Router();

  // ========================================
  // ÚLTIMA MEDICIÓN METEOROLÓGICA
  // ========================================

  router.get(
    "/weather/latest",
    weatherController.getLatest
  );

  return router;
}