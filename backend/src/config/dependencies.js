import {
  createDataProvider
} from "../repositories/providers/provider.factory.js";

// ========================================
// COMPONENTES DE SUELO
// ========================================

import {
  createSoilRepository
} from "../repositories/soil.repository.js";

import {
  createSoilService
} from "../services/soil.service.js";

import {
  createSoilController
} from "../controllers/soil.controller.js";

import {
  createSoilRoutes
} from "../routes/soil.routes.js";

// ========================================
// COMPONENTES METEOROLÓGICOS
// ========================================

import {
  createWeatherRepository
} from "../repositories/weather.repository.js";

import {
  createWeatherService
} from "../services/weather.service.js";

import {
  createWeatherController
} from "../controllers/weather.controller.js";

import {
  createWeatherRoutes
} from "../routes/weather.routes.js";

// ========================================
// COMPONENTES DE ANÁLISIS Y DASHBOARD
// ========================================

import {
  createAnalysisService
} from "../services/analysis.service.js";

import {
  createDashboardService
} from "../services/dashboard.service.js";

import {
  createDashboardController
} from "../controllers/dashboard.controller.js";

import {
  createDashboardRoutes
} from "../routes/dashboard.routes.js";

import {
  createAlertsService
} from "../services/alerts.service.js";

import {
  createAnalysisController
} from "../controllers/analysis.controller.js";

import {
  createAlertsController
} from "../controllers/alerts.controller.js";

import {
  createAnalysisRoutes
} from "../routes/analysis.routes.js";

import {
  createAlertsRoutes
} from "../routes/alerts.routes.js";

import {
  createGeminiProvider
} from "../intelligence/chat/providers/gemini.provider.js";

import {
  createChatService
} from "../services/chat.service.js";

import {
  createChatController
} from "../controllers/chat.controller.js";

import {
  createChatRoutes
} from "../routes/chat.routes.js";

import {
  createChatRateLimitMiddleware
} from "../middlewares/chat-rate-limit.middleware.js";

import {
  createReportService
} from "../services/report.service.js";

import {
  createReportController
} from "../controllers/report.controller.js";

import {
  createReportRoutes
} from "../routes/report.routes.js";

// ========================================
// INICIALIZACIÓN DE DEPENDENCIAS
// ========================================

export async function createDependencies({
  config,
  providerFactory = createDataProvider
} = {}) {
  // Inicializar una sola instancia
  // del proveedor de datos.
  const provider = await providerFactory({
    config
  });

  // ========================================
  // MÓDULO DE SUELO
  // ========================================

  const soilRepository = createSoilRepository({
    provider
  });

  const soilService = createSoilService({
    repository: soilRepository,
    maxAgeSeconds: config.soilMaxAgeSeconds
  });

  const soilController = createSoilController({
    soilService
  });

  const soilRoutes = createSoilRoutes({
    soilController
  });

  // ========================================
  // MÓDULO METEOROLÓGICO
  // ========================================

  const weatherRepository = createWeatherRepository({
    provider
  });

  const weatherService = createWeatherService({
    repository: weatherRepository,
    maxAgeSeconds: config.weatherMaxAgeSeconds
  });

  const weatherController = createWeatherController({
    weatherService
  });

  const weatherRoutes = createWeatherRoutes({
    weatherController
  });

  // ========================================
// MÓDULO DE ANÁLISIS INTELIGENTE
// ========================================

const analysisService = createAnalysisService({
  source: provider.source,

  soilMaxAgeSeconds:
    config.soilMaxAgeSeconds,

  weatherMaxAgeSeconds:
    config.weatherMaxAgeSeconds,

  maxStationTimeSkewSeconds:
    config.maxStationTimeSkewSeconds
});

// ========================================
// MÓDULO DEL DASHBOARD
// ========================================

const dashboardService = createDashboardService({
  soilService,
  weatherService,
  analysisService,

  soilMaxAgeSeconds:
    config.soilMaxAgeSeconds,

  weatherMaxAgeSeconds:
    config.weatherMaxAgeSeconds
});

const dashboardController =
  createDashboardController({
    dashboardService
  });

const dashboardRoutes =
  createDashboardRoutes({
    dashboardController
  });

  // ========================================
// MÓDULO DE ANÁLISIS Y ALERTAS
// ========================================

const alertsService = createAlertsService({
  dashboardService
});

const analysisController = createAnalysisController({
  dashboardService
});

const alertsController = createAlertsController({
  alertsService
});

const analysisRoutes = createAnalysisRoutes({
  analysisController
});

const alertsRoutes = createAlertsRoutes({
  alertsController
});

// ========================================
// MÓDULO DEL CHATBOT
// ========================================

const geminiProvider = createGeminiProvider({
  enabled: config.ai?.enabled ?? false,
  apiKey: config.ai?.apiKey ?? "",
  model: config.ai?.model ?? "",
  timeoutMs: config.ai?.timeoutMs ?? 15000
});

const chatService = createChatService({
  dashboardService,
  soilService,
  weatherService,
  geminiProvider
});

const chatController = createChatController({
  chatService
});

const chatRateLimit =
  createChatRateLimitMiddleware({
    clientRequestsPerMinute:
      config.ai?.chatClientRequestsPerMinute ?? 5,

    globalRequestsPerMinute:
      config.ai?.chatGlobalRequestsPerMinute ?? 10,

    globalRequestsPerDay:
      config.ai?.chatGlobalRequestsPerDay ?? 100
  });

const chatRoutes = createChatRoutes({
  chatController,
  chatRateLimit
});

// ========================================
// MÓDULO DE REPORTES
// ========================================

const reportService = createReportService({
  dashboardService,
  soilService,
  weatherService
});

const reportController = createReportController({
  reportService
});

const reportRoutes = createReportRoutes({
  reportController
});

  // ========================================
// DEPENDENCIAS DISPONIBLES
// ========================================

return Object.freeze({
  provider,

  soilRepository,
  soilService,
  soilController,
  soilRoutes,

  weatherRepository,
  weatherService,
  weatherController,
  weatherRoutes,

  analysisService,

  dashboardService,
  dashboardController,
  dashboardRoutes,

  alertsService,
analysisController,
alertsController,
analysisRoutes,
alertsRoutes,

geminiProvider,
chatService,
chatController,
chatRateLimit,
chatRoutes,

reportService,
reportController,
reportRoutes
});
}