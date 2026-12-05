import { Router } from "express";

// ========================================
// CREACIÓN DE LAS RUTAS DE SUELO
// ========================================

export function createSoilRoutes({
  soilController
} = {}) {
  // Validar el controlador recibido.
  if (
    !soilController ||
    typeof soilController.getLatest !== "function" ||
    typeof soilController.getHistory !== "function"
  ) {
    throw new TypeError(
      "El controlador de suelo no es válido."
    );
  }

  const router = Router();

  // ========================================
  // ENDPOINTS DE SUELO
  // ========================================

  // GET /api/v1/soil/latest
  router.get(
    "/soil/latest",
    soilController.getLatest
  );

  // GET /api/v1/soil/history
  router.get(
    "/soil/history",
    soilController.getHistory
  );

  return router;
}