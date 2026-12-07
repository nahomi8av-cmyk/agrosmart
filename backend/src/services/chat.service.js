import {
  resolveContextRequirements
} from "../intelligence/chat/context-requirements.js";

import {
  buildChatContext
} from "../intelligence/chat/context.builder.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../repositories/providers/provider.error.js";

import {
  generateChatbotResponse
} from "../intelligence/chat/chatbot.js";

// ========================================
// CONFIGURACIÓN
// ========================================

const HISTORY_DURATION_MS = Object.freeze({
  "24h": 86400000,
  "7d": 7 * 86400000,
  "30d": 30 * 86400000
});

function isDataSourceError(error) {
  return (
    error instanceof ProviderError &&

    ![
      PROVIDER_ERROR_CODES.INVALID_CONFIGURATION,
      PROVIDER_ERROR_CODES.INVALID_QUERY,
      PROVIDER_ERROR_CODES.INVALID_STATION
    ].includes(error.code)
  );
}

// ========================================
// CREACIÓN DEL SERVICIO
// ========================================

export function createChatService({
  dashboardService,
  soilService,
  weatherService,
  geminiProvider,
  nowFn = () => new Date()
} = {}) {
  if (
    !dashboardService ||
    typeof dashboardService.getDashboard !== "function" ||

    !soilService ||
    typeof soilService.getHistory !== "function" ||

    !weatherService ||
    typeof weatherService.getHistory !== "function" ||

    !geminiProvider ||
    typeof geminiProvider.isAvailable !== "function" ||
    typeof geminiProvider.generate !== "function" ||

    typeof nowFn !== "function"
  ) {
    throw new TypeError(
      "Las dependencias del chatbot no son válidas."
    );
  }

  const source = dashboardService.source;

  if (
    !["mock", "supabase"].includes(source) ||
    soilService.source !== source ||
    weatherService.source !== source
  ) {
    throw new TypeError(
      "Las fuentes de datos del chatbot no coinciden."
    );
  }

  const stationServices = {
    soil: soilService,
    weather: weatherService
  };

  function getCurrentTimestamp() {
    const now = nowFn();

    if (
      !(now instanceof Date) ||
      !Number.isFinite(now.getTime())
    ) {
      throw new TypeError(
        "La referencia temporal del chatbot no es válida."
      );
    }

    return now.toISOString();
  }

  // ========================================
  // RECUPERAR HISTORIAL
  // ========================================

  async function getHistoricalContext(
    requirements
  ) {
    if (!requirements.includeHistory) {
      return {};
    }

    const duration =
      HISTORY_DURATION_MS[
        requirements.historyPeriod
      ];

    if (!duration) {
      throw new TypeError(
        "El periodo histórico del chatbot no es válido."
      );
    }

    const to =
      requirements.evaluatedAt;

    const from = new Date(
      Date.parse(to) - duration
    ).toISOString();

    const entries = await Promise.all(
      requirements.stationTypes.map(
        async (stationType) => {
          try {
            const result =
              await stationServices[
                stationType
              ].getHistory({
                period: "custom",
                from,
                to,
                limit: 1000
              });

            // El intervalo personalizado corresponde
            // exactamente al periodo móvil solicitado.
            return [
              stationType,
              {
                data: result.data,

                meta: {
                  ...result.meta,
                  period: requirements.historyPeriod
                }
              }
            ];
          } catch (error) {
            if (isDataSourceError(error)) {
              // El constructor de contexto informará
              // que el historial no está disponible.
              return [
                stationType,
                null
              ];
            }

            throw error;
          }
        }
      )
    );

    return Object.fromEntries(entries);
  }

  // ========================================
  // PROCESAR PREGUNTA
  // ========================================

  async function chat({
    message,
    history = []
  }) {
    let evaluatedAt =
      getCurrentTimestamp();

    let analysis = null;

    // 1. Determinar qué información requiere
    //    realmente la pregunta.
    let requirements =
      resolveContextRequirements({
        message,
        history,
        evaluatedAt
      });

    // 2. Recuperar mediciones actuales solamente
    //    cuando el contexto las necesita.
    const requiresAnalysis =
      requirements.includeAnalysis ||
      requirements.includeLatest ||
      requirements.includeAlerts ||
      requirements.includeRecommendations;

    if (requiresAnalysis) {
      try {
        const dashboard =
          await dashboardService.getDashboard();

        analysis =
          dashboard.data.analysis;

        evaluatedAt =
          analysis.evaluatedAt;
      } catch (error) {
        if (!isDataSourceError(error)) {
          throw error;
        }

        // Permitir que el chatbot comunique
        // la ausencia de información actual.
        analysis = null;
        evaluatedAt = getCurrentTimestamp();
      }
    }

    // 3. Utilizar la misma referencia temporal
    //    del análisis recuperado.
    requirements = {
      ...requirements,
      evaluatedAt
    };

    // 4. Consultar historiales únicamente
    //    cuando sean necesarios.
    const historyByStation =
      await getHistoricalContext(
        requirements
      );

    // 5. Construir el contexto inteligente.
    const context = buildChatContext({
      requirements,
      source,
      analysis,
      historyByStation
    });

   const response = await generateChatbotResponse({
  message,
  history,
  context,
  provider: geminiProvider
});

    // ========================================
    // 7. RESPUESTA DE LA API
    // ========================================

    return {
      data: response,

      meta: {
        source,

        generatedAt:
          getCurrentTimestamp()
      }
    };
  }

  return Object.freeze({
    source,
    chat
  });
}