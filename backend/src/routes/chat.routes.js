import { Router } from "express";

export function createChatRoutes({
  chatController,
  chatRateLimit
} = {}) {
  if (
    !chatController ||
    typeof chatController.chat !== "function" ||
    typeof chatRateLimit !== "function"
  ) {
    throw new TypeError(
      "La configuración de rutas del chatbot no es válida."
    );
  }

  const router = Router();

  router.post(
    "/chat",
    chatRateLimit,
    chatController.chat
  );

  return router;
}