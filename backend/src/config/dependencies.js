import {
  createDataProvider
} from "../repositories/providers/provider.factory.js";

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
// INICIALIZACIÓN DE DEPENDENCIAS
// ========================================

export async function createDependencies({
  config,
  providerFactory = createDataProvider
} = {}) {
  // Proveedor compartido de datos.
  const provider = await providerFactory({
    config
  });

  // Repositorio de suelo.
  const soilRepository = createSoilRepository({
    provider
  });

  // Servicio de suelo.
  const soilService = createSoilService({
    repository: soilRepository,
    maxAgeSeconds: config.soilMaxAgeSeconds
  });

  // Controlador de suelo.
  const soilController = createSoilController({
    soilService
  });

  // Rutas de suelo.
  const soilRoutes = createSoilRoutes({
    soilController
  });

  return Object.freeze({
    provider,
    soilRepository,
    soilService,
    soilController,
    soilRoutes
  });
}