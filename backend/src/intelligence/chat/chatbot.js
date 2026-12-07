import {
  generateChatResponse
} from "./response.generator.js";

import {
  generateFallbackResponse
} from "./fallback.generator.js";

import {
  GeminiProviderError
} from "./providers/gemini.provider.js";

import {
  ResponseValidationError
} from "./response.validator.js";

export async function generateChatbotResponse({
  message,
  history = [],
  context,
  provider
}) {
  // Utilizar reglas cuando Gemini no esté disponible.
  if (!provider.isAvailable()) {
    return generateFallbackResponse({
      context
    });
  }

  try {
    const generated = await generateChatResponse({
      message,
      history,
      context,
      provider
    });

    return {
      answer: generated.answer,
      provider: "gemini",
      fallback: false,
      relatedAlertIds: generated.relatedAlertIds,
      relatedRecommendationIds:
        generated.relatedRecommendationIds,
      evaluatedAt: context.evaluatedAt
    };
  } catch (error) {
    if (
      !(error instanceof GeminiProviderError) &&
      !(error instanceof ResponseValidationError)
    ) {
      throw error;
    }

    return generateFallbackResponse({
      context
    });
  }
}