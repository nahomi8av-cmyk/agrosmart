import {
  sendError
} from "../utils/responses.js";

// ========================================
// CONFIGURACIÓN TEMPORAL
// ========================================

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

function isPositiveInteger(value) {
  return (
    Number.isSafeInteger(value) &&
    value > 0
  );
}

// ========================================
// MIDDLEWARE DE CONTROL DE FRECUENCIA
// ========================================

export function createChatRateLimitMiddleware({
  clientRequestsPerMinute = 5,
  globalRequestsPerMinute = 10,
  globalRequestsPerDay = 100,
  nowFn = Date.now
} = {}) {
  for (const value of [
    clientRequestsPerMinute,
    globalRequestsPerMinute,
    globalRequestsPerDay
  ]) {
    if (!isPositiveInteger(value)) {
      throw new TypeError(
        "Los límites del chatbot no son válidos."
      );
    }
  }

  if (typeof nowFn !== "function") {
    throw new TypeError(
      "El reloj del limitador no es válido."
    );
  }

  // Solicitudes registradas por cliente.
  const clients = new Map();

  // Solicitudes globales.
  let globalRequests = [];

  // ========================================
  // LIMPIEZA DE REGISTROS VENCIDOS
  // ========================================

  function removeExpiredRequests(now) {
    globalRequests = globalRequests.filter(
      (timestamp) => timestamp > now - DAY_MS
    );

    for (const [clientId, requests] of clients) {
      const activeRequests = requests.filter(
        (timestamp) =>
          timestamp > now - MINUTE_MS
      );

      if (activeRequests.length === 0) {
        clients.delete(clientId);
      } else {
        clients.set(
          clientId,
          activeRequests
        );
      }
    }
  }

  // ========================================
  // RESPUESTA POR LÍMITE EXCEDIDO
  // ========================================

  function rejectRequest(
    res,
    now,
    oldestRequest,
    windowMs
  ) {
    const retryAfter = Math.max(
      1,
      Math.ceil(
        (oldestRequest + windowMs - now) / 1000
      )
    );

    res.setHeader(
      "Retry-After",
      String(retryAfter)
    );

    return sendError(
      res,
      429,
      "CHAT_RATE_LIMIT",
      "Se alcanzó el límite de solicitudes del chatbot. Intenta nuevamente más tarde."
    );
  }

  // ========================================
  // PROCESAR SOLICITUD
  // ========================================

  return function chatRateLimit(req, res, next) {
    const now = nowFn();

    if (
      !Number.isSafeInteger(now) ||
      now < 0
    ) {
      return next(
        new TypeError(
          "La referencia temporal del limitador no es válida."
        )
      );
    }

    removeExpiredRequests(now);

    const clientId =
      req.ip ||
      req.socket?.remoteAddress ||
      "unknown";

    const clientRequests =
      clients.get(clientId) || [];

    const globalMinuteRequests =
      globalRequests.filter(
        (timestamp) =>
          timestamp > now - MINUTE_MS
      );

    // ========================================
    // LÍMITE POR CLIENTE
    // ========================================

    if (
      clientRequests.length >=
      clientRequestsPerMinute
    ) {
      return rejectRequest(
        res,
        now,
        clientRequests[0],
        MINUTE_MS
      );
    }

    // ========================================
    // LÍMITE GLOBAL POR MINUTO
    // ========================================

    if (
      globalMinuteRequests.length >=
      globalRequestsPerMinute
    ) {
      return rejectRequest(
        res,
        now,
        globalMinuteRequests[0],
        MINUTE_MS
      );
    }

    // ========================================
    // LÍMITE GLOBAL DIARIO
    // ========================================

    if (
      globalRequests.length >=
      globalRequestsPerDay
    ) {
      return rejectRequest(
        res,
        now,
        globalRequests[0],
        DAY_MS
      );
    }

    // ========================================
    // REGISTRAR SOLICITUD ACEPTADA
    // ========================================

    clientRequests.push(now);
    clients.set(clientId, clientRequests);

    globalRequests.push(now);

    return next();
  };
}