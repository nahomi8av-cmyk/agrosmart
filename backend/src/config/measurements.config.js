// ========================================
// CONFIGURACIÓN DE MEDICIONES
// ========================================

export const MEASUREMENT_QUALITY = Object.freeze({
  VALID: "valid",
  MISSING: "missing",
  INVALID: "invalid"
});

// ========================================
// MEDICIONES DE SUELO
// ========================================

export const SOIL_MEASUREMENTS = Object.freeze({
  soilTemperature: Object.freeze({
    unit: "°C",
    min: -273.15,
    max: null
  }),

  soilMoisture: Object.freeze({
    unit: "%",
    min: 0,
    max: 100
  }),

  ph: Object.freeze({
    unit: null,
    min: 0,
    max: 14
  }),

  electricalConductivity: Object.freeze({
    unit: "dS/m",
    min: 0,
    max: null
  }),

  nitrogen: Object.freeze({
    unit: "mg/kg",
    min: 0,
    max: null
  }),

  phosphorus: Object.freeze({
    unit: "mg/kg",
    min: 0,
    max: null
  }),

  potassium: Object.freeze({
    unit: "mg/kg",
    min: 0,
    max: null
  })
});

// ========================================
// MEDICIONES METEOROLÓGICAS
// ========================================

export const WEATHER_MEASUREMENTS = Object.freeze({
  airTemperature: Object.freeze({
    unit: "°C",
    min: -273.15,
    max: null
  }),

  airHumidity: Object.freeze({
    unit: "%",
    min: 0,
    max: 100
  }),

  windSpeed: Object.freeze({
    unit: "km/h",
    min: 0,
    max: null
  }),

  windDirection: Object.freeze({
    unit: "°",
    min: 0,
    max: 360,
    maxExclusive: true
  }),

  rainfall: Object.freeze({
    unit: "mm",
    min: 0,
    max: null
  }),

  luminosity: Object.freeze({
    unit: "lx",
    min: 0,
    max: null
  })
});

// ========================================
// CONFIGURACIÓN POR ESTACIÓN
// ========================================

export const MEASUREMENTS_CONFIG = Object.freeze({
  soil: SOIL_MEASUREMENTS,
  weather: WEATHER_MEASUREMENTS
});

export const SOIL_VARIABLES = Object.freeze(
  Object.keys(SOIL_MEASUREMENTS)
);

export const WEATHER_VARIABLES = Object.freeze(
  Object.keys(WEATHER_MEASUREMENTS)
);