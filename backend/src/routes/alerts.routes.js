import { Router } from "express";

export function createAlertsRoutes({
  alertsController
} = {}) {
  if (
    !alertsController ||
    typeof alertsController.getAlerts !== "function"
  ) {
    throw new TypeError(
      "El controlador de alertas no es válido."
    );
  }

  const router = Router();

  router.get(
    "/alerts",
    alertsController.getAlerts
  );

  return router;
}