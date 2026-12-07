import { Router } from "express";

export function createAnalysisRoutes({
  analysisController
} = {}) {
  if (
    !analysisController ||
    typeof analysisController.getAnalysis !== "function"
  ) {
    throw new TypeError(
      "El controlador de análisis no es válido."
    );
  }

  const router = Router();

  router.get(
    "/analysis",
    analysisController.getAnalysis
  );

  return router;
}