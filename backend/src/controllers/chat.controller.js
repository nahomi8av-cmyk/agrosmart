import {
  sendSuccess,
  sendError
} from "../utils/responses.js";

import {
  ValidationError
} from "../utils/validators.js";

import {
  validateChatRequest
} from "../utils/chat.validators.js";

export function createChatController({
  chatService
} = {}) {
  if (
    !chatService ||
    typeof chatService.chat !== "function"
  ) {
    throw new TypeError(
      "El servicio del chatbot no es válido."
    );
  }

  async function chat(req, res, next) {
    try {
      const input =
        validateChatRequest(req.body);

      const result =
        await chatService.chat(input);

      return sendSuccess(
        res,
        result.data,
        result.meta
      );
    } catch (error) {
      if (error instanceof ValidationError) {
        return sendError(
          res,
          400,
          error.code,
          error.message
        );
      }

      return next(error);
    }
  }

  return Object.freeze({
    chat
  });
}