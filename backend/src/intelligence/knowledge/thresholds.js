// Base de conocimiento del sistema experto de AgroSmart.
//
// Los rangos de demostración son sintéticos.
// No deben utilizarse para evaluar mediciones reales.
import {
  onionThresholds
} from "./onion.references.js";

const DEMO_SOURCE = "AgroSmart - Referencias sintéticas de demostración";

function createDemoReference({
  variable,
  unit,
  min,
  max,
  criticalMin = null,
  criticalMax = null
}) {
  return Object.freeze({
    variable,
    unit,
    min,
    max,
    criticalMin,
    criticalMax,
    measurementBasis: "simulated",
    isDemo: true,
    source: DEMO_SOURCE
  });
}

// =============================================
// REFERENCIAS DE DEMOSTRACIÓN: SUELO
// =============================================

const soilReferences = Object.freeze({
  soilTemperature: createDemoReference({
    variable: "soilTemperature",
    unit: "°C",
    min: 18,
    max: 28,
    criticalMin: 10,
    criticalMax: 38
  }),

  soilMoisture: createDemoReference({
    variable: "soilMoisture",
    unit: "%",
    min: 30,
    max: 60,
    criticalMin: 15,
    criticalMax: 85
  }),

  ph: createDemoReference({
    variable: "ph",
    unit: null,
    min: 5.5,
    max: 7.5,
    criticalMin: 4.5,
    criticalMax: 9
  }),

  electricalConductivity: createDemoReference({
    variable: "electricalConductivity",
    unit: "dS/m",
    min: 0,
    max: 2.5,
    criticalMax: 4
  }),

  nitrogen: createDemoReference({
    variable: "nitrogen",
    unit: "mg/kg",
    min: 30,
    max: 70,
    criticalMin: 10
  }),

  phosphorus: createDemoReference({
    variable: "phosphorus",
    unit: "mg/kg",
    min: 20,
    max: 50,
    criticalMin: 5
  }),

  potassium: createDemoReference({
    variable: "potassium",
    unit: "mg/kg",
    min: 80,
    max: 180,
    criticalMin: 40
  })
});

// =============================================
// REFERENCIAS DE DEMOSTRACIÓN: METEOROLOGÍA
// =============================================

const weatherReferences = Object.freeze({
  airTemperature: createDemoReference({
    variable: "airTemperature",
    unit: "°C",
    min: 18,
    max: 30,
    criticalMin: 5,
    criticalMax: 40
  }),

  airHumidity: createDemoReference({
    variable: "airHumidity",
    unit: "%",
    min: 40,
    max: 80,
    criticalMin: 15,
    criticalMax: 95
  }),

  windSpeed: createDemoReference({
    variable: "windSpeed",
    unit: "km/h",
    min: 0,
    max: 25,
    criticalMax: 50
  })
});

// =============================================
// BASE DE CONOCIMIENTO
// =============================================

export const demoThresholds = Object.freeze({
  soil: soilReferences,
  weather: weatherReferences
});

// Las referencias reales se incorporarán cuando
// exista información agronómica suficiente.
export const validatedThresholds =
  onionThresholds;

// =============================================
// CONSULTA DE REFERENCIAS
// =============================================

export function getReference({
  stationType,
  variable,
  unit,
  dataSource,
  plantConfig
}) {
  if (!["soil", "weather"].includes(stationType)) {
    return null;
  }

  if (!plantConfig) {
    return null;
  }

  let references;

  switch (plantConfig.referenceMode) {
    case "demo":
      // Las referencias de demostración solamente
      // pueden utilizarse con mediciones simuladas.
      if (dataSource !== "mock") {
        return null;
      }

      references = demoThresholds;
      break;

    case "validated":
      // Las referencias reales no deben utilizarse
      // con datos de demostración.
      if (dataSource !== "supabase") {
        return null;
      }

      // Verificar la especie monitoreada.
      if (
        plantConfig.scientificName !== "Allium cepa"
      ) {
        return null;
      }
      if (
        plantConfig.measurementCompatibility?.[variable] !== true
      ) {
        return null;
      }

      references = validatedThresholds;
      break;

    case "unavailable":
    default:
      return null;
  }

  const stationReferences = references[stationType];

  if (!Object.hasOwn(stationReferences, variable)) {
    return null;
  }

  const reference = stationReferences[variable];

  // La unidad debe coincidir exactamente con
  // la unidad establecida en la referencia.
  if (reference.unit !== unit) {
    return null;
  }

  return reference;
}