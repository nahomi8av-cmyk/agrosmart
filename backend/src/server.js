import { env } from "./config/env.js";
import { app } from "./app.js";

const server = app.listen(env.port, () => {
  console.log("========================================");
  console.log("AgroSmart - Servidor iniciado");
  console.log("========================================");
  console.log(`URL: http://localhost:${env.port}`);
  console.log(`Entorno: ${env.nodeEnv}`);
  console.log(`Fuente de datos: ${env.dataSource}`);
  console.log(`Gemini: ${env.ai.enabled ? "Habilitado" : "Deshabilitado"}`);
  console.log(`Correo: ${env.email.enabled ? "Habilitado" : "Deshabilitado"}`);
  console.log("========================================");
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`El puerto ${env.port} se encuentra ocupado.`);
  } else {
    console.error("No fue posible iniciar el servidor.");
  }

  process.exitCode = 1;
});