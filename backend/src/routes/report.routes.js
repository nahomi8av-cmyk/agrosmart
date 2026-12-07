import { Router } from "express";

export function createReportRoutes({
  reportController
} = {}) {
  if (
    !reportController ||
    typeof reportController.getDailyReport !== "function" ||
    typeof reportController.sendDailyReport !== "function"
  ) {
    throw new TypeError(
      "El controlador de reportes no es válido."
    );
  }

  const router = Router();

  router.get(
    "/reports/daily",
    reportController.getDailyReport
  );

  router.post(
    "/reports/send",
    reportController.sendDailyReport
  );

  return router;
}