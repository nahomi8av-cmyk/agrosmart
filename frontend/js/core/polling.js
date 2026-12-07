import {
  REFRESH_CONFIG
} from "./config.js";

export function createPolling({
  task,

  intervalMs =
    REFRESH_CONFIG.intervalMs,

  onError = () => {}
} = {}) {
  if (
    typeof task !== "function" ||
    typeof onError !== "function" ||
    !Number.isSafeInteger(intervalMs) ||
    intervalMs <= 0
  ) {
    throw new TypeError(
      "La configuración de actualización no es válida."
    );
  }

  let active = false;
  let timer = null;
  let controller = null;
  let running = false;

  // ========================================
  // PROGRAMAR SIGUIENTE CONSULTA
  // ========================================

  function scheduleNext() {
    if (
      !active ||
      running ||
      timer !== null
    ) {
      return;
    }

    timer = setTimeout(() => {
      timer = null;

      void execute();
    }, intervalMs);
  }

  // ========================================
  // EJECUTAR CONSULTA
  // ========================================

  async function execute() {
    if (!active || running) {
      return false;
    }

    running = true;

    controller =
      new AbortController();

    try {
      await task({
        signal: controller.signal
      });

      return true;

    } catch (error) {
      if (
        !controller.signal.aborted &&
        error?.code !== "REQUEST_ABORTED"
      ) {
        onError(error);
      }

      return false;

    } finally {
      controller = null;
      running = false;

      scheduleNext();
    }
  }

  // ========================================
  // INICIAR
  // ========================================

  function start({
    immediate = true
  } = {}) {
    if (active) {
      return false;
    }

    active = true;

    if (immediate && !running) {
      void execute();
    } else {
      scheduleNext();
    }

    return true;
  }

  // ========================================
  // DETENER
  // ========================================

  function stop() {
    if (!active) {
      return false;
    }

    active = false;

    if (timer !== null) {
      clearTimeout(timer);

      timer = null;
    }

    controller?.abort();

    return true;
  }

  // ========================================
  // ACTUALIZAR MANUALMENTE
  // ========================================

  async function refresh() {
    if (!active || running) {
      return false;
    }

    if (timer !== null) {
      clearTimeout(timer);

      timer = null;
    }

    return execute();
  }

  return Object.freeze({
    start,
    stop,
    refresh,

    isActive: () => active,

    isRunning: () => running
  });
}