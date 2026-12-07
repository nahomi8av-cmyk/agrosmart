import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

import healthRoutes from "./routes/health.routes.js";
import { sendError } from "./utils/responses.js";

const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);

const frontendPath = path.resolve(
  currentDirectory,
  "../../frontend"
);

// ========================================
// CREACIÓN DE LA APLICACIÓN
// ========================================

export function createApp({
  soilRoutes = null,
  weatherRoutes = null,
  dashboardRoutes = null,
  analysisRoutes = null,
  alertsRoutes = null,
  chatRoutes = null,
  reportRoutes = null
} = {}) {
  const app = express();

  // Configuración general.
  app.disable("x-powered-by");

  // Procesamiento de solicitudes JSON.
  app.use(express.json({ limit: "32kb" }));

  // ========================================
// RUTAS DE LA API REST
// ========================================

app.use("/api/v1", healthRoutes);

// Rutas de la estación de suelo.
if (soilRoutes !== null) {
  app.use("/api/v1", soilRoutes);
}

// Rutas de la estación meteorológica.
if (weatherRoutes !== null) {
  app.use("/api/v1", weatherRoutes);
}

// Rutas del dashboard general.
if (dashboardRoutes !== null) {
  app.use("/api/v1", dashboardRoutes);
}

if (analysisRoutes !== null) {
  app.use("/api/v1", analysisRoutes);
}

if (alertsRoutes !== null) {
  app.use("/api/v1", alertsRoutes);
}

if (chatRoutes !== null) {
  app.use("/api/v1", chatRoutes);
}

if (reportRoutes !== null) {
  app.use("/api/v1", reportRoutes);
}

  // Manejo de rutas inexistentes de la API.
  app.use("/api", (req, res) => {
    return sendError(
      res,
      404,
      "ROUTE_NOT_FOUND",
      "La ruta solicitada no existe."
    );
  });

  // Archivos estáticos del frontend.
  app.use(express.static(frontendPath));

  // Manejo de rutas inexistentes.
  app.use((req, res) => {
    return sendError(
      res,
      404,
      "ROUTE_NOT_FOUND",
      "La ruta solicitada no existe."
    );
  });

  // ========================================
  // MANEJO GENERAL DE ERRORES
  // ========================================

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    if (error.type === "entity.too.large") {
      return sendError(
        res,
        413,
        "PAYLOAD_TOO_LARGE",
        "El contenido de la solicitud es demasiado grande."
      );
    }

    if (error.type === "entity.parse.failed") {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "El contenido JSON de la solicitud no es válido."
      );
    }

    console.error(
      "Se produjo un error interno en la aplicación."
    );

    return sendError(
      res,
      500,
      "INTERNAL_ERROR",
      "Ocurrió un error interno en el servidor."
    );
  });

  return app;
}

// Instancia compatible con las pruebas existentes.
export const app = createApp();