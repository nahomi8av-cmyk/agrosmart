export const DEMO_EVALUATED_AT = "2026-12-02T14:01:00.000Z";

const MEASURED_AT = "2026-12-02T14:00:00.000Z";

export const DEMO_MEASUREMENTS = [
  {
    variable: "soilMoisture",
    value: 24,
    unit: "%",
    status: "warning",
    measuredAt: MEASURED_AT,
    reference: {
      min: 30,
      max: 60,
      unit: "%",
      isDemo: true
    }
  },
  {
    variable: "airTemperature",
    value: 32,
    unit: "°C",
    status: "warning",
    measuredAt: MEASURED_AT,
    reference: {
      min: 18,
      max: 30,
      unit: "°C",
      isDemo: true
    }
  },
  {
    variable: "ph",
    value: 6.48,
    status: "normal",
    measuredAt: MEASURED_AT,
    reference: {
      min: 5.5,
      max: 7.5,
      isDemo: true
    }
  },
  {
    variable: "luminosity",
    value: 37397,
    unit: "lx",
    status: "no_reference",
    measuredAt: MEASURED_AT
  }
];

export const DEMO_STATIONS = [
  {
    name: "Estación de suelo",
    id: "soil-01",
    path: "/soil",
    icon: "sprout",
    status: "available",
    variables: 7,
    measuredAt: MEASURED_AT
  },
  {
    name: "Estación meteorológica",
    id: "weather-01",
    path: "/weather",
    icon: "cloud-sun",
    status: "available",
    variables: 6,
    measuredAt: MEASURED_AT
  }
];

export const DEMO_ALERTS = [
  {
    id: "RULE-COMBINED-001:soil-01:weather-01",
    ruleId: "RULE-COMBINED-001",
    title: "Posible estrés hídrico",
    category: "Análisis combinado",
    categoryType: "combined",
    description:
      "La humedad baja y la temperatura elevada pueden favorecer condiciones de estrés hídrico.",
    severity: "warning",
    icon: "brain-circuit",
    evaluatedAt: DEMO_EVALUATED_AT,
    evidence: [
      DEMO_MEASUREMENTS.find(
        (item) => item.variable === "soilMoisture"
      ),
      DEMO_MEASUREMENTS.find(
        (item) => item.variable === "airTemperature"
      )
    ],
    recommendationIds: [
      "REC-WATERING-001"
    ]
  },
  {
    id: "RULE-SOIL-001:soil-01",
    ruleId: "RULE-SOIL-001",
    title: "Humedad del suelo baja",
    category: "Estación de suelo",
    categoryType: "soil",
    description:
      "La humedad registrada se encuentra por debajo del rango de referencia.",
    severity: "warning",
    icon: "droplets",
    evaluatedAt: DEMO_EVALUATED_AT,
    evidence: [
      DEMO_MEASUREMENTS.find(
        (item) => item.variable === "soilMoisture"
      )
    ],
    recommendationIds: [
      "REC-WATERING-001"
    ]
  },
  {
    id: "RULE-WEATHER-001:weather-01",
    ruleId: "RULE-WEATHER-001",
    title: "Temperatura ambiental elevada",
    category: "Estación meteorológica",
    categoryType: "weather",
    description:
      "La temperatura ambiental supera el límite superior de referencia.",
    severity: "warning",
    icon: "thermometer",
    evaluatedAt: DEMO_EVALUATED_AT,
    evidence: [
      DEMO_MEASUREMENTS.find(
        (item) => item.variable === "airTemperature"
      )
    ],
    recommendationIds: [
      "REC-WEATHER-001"
    ]
  }
];

export const DEMO_RECOMMENDATIONS = [
  {
    id: "REC-WATERING-001",
    title: "Revisar la humedad del sustrato",
    description:
      "Comprueba las condiciones del suelo antes de determinar si es necesario realizar un riego.",
    reason:
      "Se identificó humedad baja en el suelo y una condición combinada de posible estrés hídrico.",
    icon: "droplets",
    priority: "medium",
    relatedAlertIds: [
      "RULE-COMBINED-001:soil-01:weather-01",
      "RULE-SOIL-001:soil-01"
    ]
  },
  {
    id: "REC-WEATHER-001",
    title: "Monitorear las condiciones ambientales",
    description:
      "Mantén un seguimiento de la temperatura ambiental y observa posibles cambios en la planta.",
    reason:
      "La temperatura ambiental supera el rango de referencia de demostración.",
    icon: "cloud-sun",
    priority: "medium",
    relatedAlertIds: [
      "RULE-WEATHER-001:weather-01"
    ]
  }
];

export const DEMO_HISTORY = Array.from(
  { length: 20 },
  (_, index) => ({
    measuredAt: new Date(
      Date.parse(DEMO_EVALUATED_AT) -
      (20 - index) * 300000
    ).toISOString(),
    value: 20 + index
  })
);

export const DEMO_ANALYSIS = {
  overallStatus: "attention",
  dataStatus: "complete",
  referenceMode: "demo",
  summary:
    "Se identificaron condiciones de humedad baja en el suelo y temperatura ambiental elevada que requieren atención."
};

// ========================================
// MEDICIONES DE LA ESTACIÓN DE SUELO
// ========================================

export const DEMO_SOIL_MEASUREMENTS = [
  {
    variable: "soilTemperature",
    value: 20.7,
    unit: "°C",
    status: "normal",
    measuredAt: MEASURED_AT
  },
  DEMO_MEASUREMENTS.find(
    (item) => item.variable === "soilMoisture"
  ),
  DEMO_MEASUREMENTS.find(
    (item) => item.variable === "ph"
  ),
  {
    variable: "electricalConductivity",
    value: 1.78,
    unit: "mS/cm",
    status: "normal",
    measuredAt: MEASURED_AT,
    reference: {
      min: null,
      max: 2.5,
      unit: "mS/cm",
      isDemo: true
    }
  },
  {
    variable: "nitrogen",
    label: "Nitrógeno (N)",
    value: 43.3,
    unit: "mg/kg",
    status: "normal",
    measuredAt: MEASURED_AT,
    reference: {
      min: 30,
      max: 70,
      unit: "mg/kg",
      isDemo: true
    }
  },
  {
    variable: "phosphorus",
    label: "Fósforo (P)",
    value: 35.8,
    unit: "mg/kg",
    status: "normal",
    measuredAt: MEASURED_AT
  },
  {
    variable: "potassium",
    label: "Potasio (K)",
    value: 111.2,
    unit: "mg/kg",
    status: "normal",
    measuredAt: MEASURED_AT
  }
];

// ========================================
// MEDICIONES DE LA ESTACIÓN METEOROLÓGICA
// ========================================

export const DEMO_WEATHER_MEASUREMENTS = [
  DEMO_MEASUREMENTS.find(
    (item) => item.variable === "airTemperature"
  ),
  {
    variable: "airHumidity",
    value: 70.4,
    unit: "%",
    status: "normal",
    measuredAt: MEASURED_AT,
    reference: {
      min: 40,
      max: 80,
      unit: "%",
      isDemo: true
    }
  },
  {
    variable: "windSpeed",
    value: 10.3,
    unit: "km/h",
    status: "normal",
    measuredAt: MEASURED_AT,
    reference: {
      min: null,
      max: 25,
      unit: "km/h",
      isDemo: true
    }
  },
  {
    variable: "windDirection",
    value: 60,
    unit: "°",
    status: "no_reference",
    measuredAt: MEASURED_AT
  },
  {
    variable: "rainfall",
    value: 0,
    unit: "mm",
    status: "no_reference",
    measuredAt: MEASURED_AT
  },
  DEMO_MEASUREMENTS.find(
    (item) => item.variable === "luminosity"
  )
];

// ========================================
// CONFIGURACIÓN DEL HISTORIAL
// ========================================

export const DEMO_HISTORY_PERIODS = [
  {
    value: "24h",
    label: "Últimas 24 horas",
    hours: 24
  },
  {
    value: "7d",
    label: "Últimos 7 días",
    hours: 168
  },
  {
    value: "30d",
    label: "Últimos 30 días",
    hours: 720
  }
];

const HISTORY_CONFIG = {
  soilTemperature: { variation: 2, decimals: 1 },
  soilMoisture: { variation: 8, decimals: 1 },
  ph: { variation: 0.3, decimals: 2 },
  electricalConductivity: { variation: 0.2, decimals: 2 },
  nitrogen: { variation: 5, decimals: 1 },
  phosphorus: { variation: 4, decimals: 1 },
  potassium: { variation: 8, decimals: 1 },
  airTemperature: { variation: 5, decimals: 1 },
  airHumidity: { variation: 8, decimals: 1 },
  windSpeed: { variation: 4, decimals: 1 },
  windDirection: { variation: 35, decimals: 0 },
  rainfall: { variation: 0, decimals: 1 },
  luminosity: { variation: 8000, decimals: 0 }
};

export function getDemoHistory({
  station = "soil",
  variable = "soilMoisture",
  period = "7d"
} = {}) {
  const measurements = station === "soil"
    ? DEMO_SOIL_MEASUREMENTS
    : station === "weather"
      ? DEMO_WEATHER_MEASUREMENTS
      : [];

  const measurement = measurements.find(
    (item) => item.variable === variable
  );

  const selectedPeriod = DEMO_HISTORY_PERIODS.find(
    (item) => item.value === period
  );

  if (!measurement || !selectedPeriod) {
    return [];
  }

  const evaluatedAt = Date.parse(DEMO_EVALUATED_AT);

  const from =
    evaluatedAt - selectedPeriod.hours * 3600000;

  const config = HISTORY_CONFIG[variable];

  const records = DEMO_HISTORY.map((record, index) => {
    let value;

    if (variable === "soilMoisture") {
      value = record.value;
    } else {
      const variation =
        Math.sin(index * 0.65) * config.variation;

      value = measurement.value + variation;

      if (variable === "windDirection") {
        value = ((value % 360) + 360) % 360;
      } else {
        value = Math.max(0, value);
      }

      value = Number(
        value.toFixed(config.decimals)
      );
    }

    return {
      measuredAt: record.measuredAt,
      variable,
      value,
      unit: measurement.unit ?? null,
      quality: "valid"
    };
  });

  return records.filter((record) => {
    const timestamp = Date.parse(record.measuredAt);

    return timestamp >= from &&
      timestamp < evaluatedAt;
  });
}