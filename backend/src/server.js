import { env } from "./config/env.js";

import { createApp } from "./app.js";

import {
  createDependencies
} from "./config/dependencies.js";

// ========================================
// INICIALIZACIÓN DEL SERVIDOR
// ========================================

async function startServer() {
  // Inicializar las dependencias una sola vez.
  const dependencies = await createDependencies({
    config: env
  });

  // Crear la aplicación con sus rutas.
  const app = createApp({
    soilRoutes: dependencies.soilRoutes,
    weatherRoutes: dependencies.weatherRoutes,
  dashboardRoutes: dependencies.dashboardRoutes,
  analysisRoutes: dependencies.analysisRoutes,
  alertsRoutes: dependencies.alertsRoutes,
  chatRoutes: dependencies.chatRoutes,
  reportRoutes: dependencies.reportRoutes
  });

  // Iniciar el servidor HTTP.
  const server = app.listen(env.port, () => {
    console.log("========================================");
    console.log("AgroSmart - Servidor iniciado");
    console.log("========================================");

    console.log(
      `URL: http://localhost:${env.port}`
    );

    console.log(`Entorno: ${env.nodeEnv}`);

    console.log(
      `Fuente de datos: ${dependencies.provider.source}`
    );

    console.log(
      `Gemini: ${env.ai.enabled ? "Habilitado" : "Deshabilitado"}`
    );

    console.log(
      `Correo: ${env.email.enabled ? "Habilitado" : "Deshabilitado"}`
    );

    console.log(
  "  Análisis: GET /api/v1/analysis"
);

console.log(
  "  Alertas: GET /api/v1/alerts"
);

    console.log(
  "  Chatbot: POST /api/v1/chat"
);

console.log(
  "  Reporte diario: GET /api/v1/reports/daily"
);
        // ========================================
    // ENDPOINTS DISPONIBLES
    // ========================================

    console.log("\nEndpoints disponibles:");

    console.log(
      "  Salud: GET /api/v1/health"
    );

    console.log(
      "  Dashboard: GET /api/v1/dashboard"
    );

    console.log(
      "  Suelo: GET /api/v1/soil/latest"
    );

    console.log(
      "  Historial de suelo: GET /api/v1/soil/history"
    );

    console.log(
      "  Clima: GET /api/v1/weather/latest"
    );

    console.log(
      "  Historial de clima: GET /api/v1/weather/history"
    );

    console.log(
  "  Enviar reporte: POST /api/v1/reports/send"
);

    console.log("========================================");
  });

  // Iniciar la programación únicamente después
// de que el servidor haya iniciado correctamente.
dependencies.dailyReportJob.start();

  // Manejo de errores del servidor HTTP.
  server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.error(
        `El puerto ${env.port} se encuentra ocupado.`
      );
    } else {
      console.error(
        "No fue posible iniciar el servidor."
      );
    }

    process.exitCode = 1;
  });

  server.on("close", () => {
  dependencies.dailyReportJob.stop();
});

  return server;
}

// ========================================
// ARRANQUE DE LA APLICACIÓN
// ========================================

startServer().catch(() => {
  console.error(
    "No fue posible inicializar las dependencias de AgroSmart."
  );

  process.exitCode = 1;
});