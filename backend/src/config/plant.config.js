// Configuración general de la planta monitoreada.

const plant = Object.freeze({
  id: "plant-01",
  commonName: "Cebolla",
  scientificName: "Allium cepa",
  substrate: "Tierra convencional",
  environment: "indoor",
  containerType: "pot",

  growthStage: null,

  container: Object.freeze({
    shape: "rectangular",
    lengthCm: 30,
    widthCm: 15,
    hasDrainage: false
  }),

  cultivation: Object.freeze({
    lighting: "indirect_sunlight",
    irrigation: "irregular",
    fertilization: false
  }),

  soilSensor: Object.freeze({
    communication: "RS485",
    measuredVariables: 7,
    insertionDepthCm: 5,
    model: null,
    calibrationConfirmed: false
  })
});

// Configuración para datos simulados.
export const demoPlantConfig = Object.freeze({
  ...plant,
  commonName: null,
scientificName: null,
substrate: null,
environment: null,
  referenceMode: "demo",

  stationCompatibility: Object.freeze({
    spatiallyCompatible: true
  })
});

// Configuración para datos reales.
export const realPlantConfig = Object.freeze({
  ...plant,

  referenceMode: "validated",

  measurementCompatibility: Object.freeze({
    airTemperature: true
  }),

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