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
  dashboardRoutes
});
}