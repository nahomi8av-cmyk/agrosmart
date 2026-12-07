import { Router } from "express";

// ========================================
// CREACIÓN DE LAS RUTAS DEL DASHBOARD
// ========================================

export function createDashboardRoutes({
  dashboardController
} = {}) {
  // Validar el controlador recibido.
  if (
    !dashboardController ||
    typeof dashboardController.getDashboard !== "function"
  ) {
    throw new TypeError(
      "El controlador del dashboard no es válido."
    );
  }

  const router = Router();

  // ========================================
  // ENDPOINT DEL DASHBOARD
  // ========================================

  // GET /api/v1/dashboard
  router.get(
    "/dashboard",
    dashboardController.getDashboard
  );

  return router;
}