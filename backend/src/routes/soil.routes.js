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
    typeof soilController.getLatest !== "function"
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

  return router;
}