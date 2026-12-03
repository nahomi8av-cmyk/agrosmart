// Configuración general de la planta monitoreada.

const plant = Object.freeze({
  id: "plant-01",
  commonName: null,
  scientificName: null,
  substrate: null,
  environment: null,
  containerType: "pot"
});

// Configuración para datos simulados.
export const demoPlantConfig = Object.freeze({
  ...plant,

  referenceMode: "demo",

  stationCompatibility: Object.freeze({
    spatiallyCompatible: true
  })
});

// Configuración inicial para datos reales.
export const realPlantConfig = Object.freeze({
  ...plant,

  referenceMode: "unavailable",

  stationCompatibility: Object.freeze({
    spatiallyCompatible: false
  })
});

// Obtener la configuración correspondiente
// a la fuente de datos utilizada.
export function getPlantConfig(dataSource) {
  switch (dataSource) {
    case "mock":
      return demoPlantConfig;

    case "supabase":
      return realPlantConfig;

    default:
      throw new Error(
        `Fuente de datos no válida: ${dataSource}`
      );
  }
}