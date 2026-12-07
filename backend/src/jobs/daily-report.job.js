import cron from "node-cron";

export function createDailyReportJob({
  enabled = false,
  expression = "0 8 * * *",
  timezone = "America/Mexico_City",

  reportDeliveryService,

  logger = console,

  scheduler = cron
} = {}) {
  if (
    typeof enabled !== "boolean" ||
    typeof reportDeliveryService?.sendDailyReport !== "function"
  ) {
    throw new TypeError(
      "La configuración de la tarea diaria no es válida."
    );
  }

  if (!scheduler.validate(expression)) {
    throw new TypeError(
      "La expresión cron del reporte diario no es válida."
    );
  }

  // Validar la zona horaria.
  new Intl.DateTimeFormat("es-MX", {
    timeZone: timezone
  });

  let task = null;

  // ========================================
  // EJECUTAR TAREA
  // ========================================

  async function run() {
    if (!enabled) {
      return {
        status: "disabled"
      };
    }

    try {
      await reportDeliveryService.sendDailyReport({
        trigger: "scheduled"
      });

      logger.info(
        "[Reporte diario] Envío aceptado por el proveedor."
      );

      return {
        status: "accepted"
      };
    } catch (error) {
      const skipped = [
        "EMAIL_DISABLED",
        "EMAIL_RATE_LIMIT",
        "DATA_UNAVAILABLE"
      ].includes(error.code);

      if (skipped) {
        logger.info(
          `[Reporte diario] Envío omitido: ${error.code}`
        );

        return {
          status: "skipped"
        };
      }

      // No registrar mensajes privados de SMTP.
      logger.error(
        "[Reporte diario] No fue posible realizar el envío."
      );

      return {
        status: "error"
      };
    }
  }

  // ========================================
  // INICIAR PROGRAMACIÓN
  // ========================================

  function start() {
    if (!enabled || task !== null) {
      return false;
    }

    task = scheduler.schedule(
      expression,

      async () => {
        await run();
      },

      {
        timezone,
        noOverlap: true
      }
    );

    logger.info(
      `[Reporte diario] Tarea programada: ${expression} (${timezone})`
    );

    return true;
  }

  // ========================================
  // DETENER PROGRAMACIÓN
  // ========================================

  function stop() {
    if (task === null) {
      return false;
    }

    task.destroy();
    task = null;

    return true;
  }

  return Object.freeze({
    enabled,
    start,
    stop,
    run
  });
}