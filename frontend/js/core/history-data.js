export const HISTORY_VARIABLES = Object.freeze({
  soil: Object.freeze([
    "soilTemperature",
    "soilMoisture",
    "ph",
    "electricalConductivity",
    "nitrogen",
    "phosphorus",
    "potassium"
  ]),

  weather: Object.freeze([
    "airTemperature",
    "airHumidity",
    "windSpeed",
    "windDirection",
    "rainfall",
    "luminosity"
  ])
});

export const HISTORY_PERIODS = Object.freeze([
  {
    value: "24h",
    label: "Últimas 24 horas"
  },
  {
    value: "7d",
    label: "Últimos 7 días"
  },
  {
    value: "30d",
    label: "Últimos 30 días"
  }
]);

// ========================================
// SELECCIONAR VARIABLE
// ========================================

export function selectHistoryVariable(
  result,
  variable
) {
  const { data, meta } = result;

  if (
    !HISTORY_VARIABLES[
      data.stationType
    ]?.includes(variable)
  ) {
    throw new TypeError(
      "La variable no corresponde a la estación."
    );
  }

  // Reutilizar exclusivamente las estadísticas
  // calculadas por el backend.
  const statistics =
    data.statistics.find(
      (item) =>
        item.variable === variable
    ) ?? null;

  const records = data.records.map(
    (reading) => {
      const value =
        reading.measurements[variable];

      const quality =
        reading.quality[variable];

      const isValid =
        quality === "valid" &&
        Number.isFinite(value);

      return {
        id: reading.id,

        measuredAt:
          reading.measuredAt,

        value:
          isValid ? value : null,

        quality:
          isValid
            ? "valid"
            : quality === "missing"
              ? "missing"
              : "invalid",

        unit:
          reading.units[variable] ??
          null,

        metadata:
          reading.metadata ?? {}
      };
    }
  ).sort(
    (a, b) =>
      Date.parse(a.measuredAt) -
      Date.parse(b.measuredAt)
  );

  const rainfallMode =
    variable === "rainfall" &&
    records.length > 0 &&
    records.every(
      (record) =>
        record.metadata.rainfallMode === "interval"
    )
      ? "interval"
      : null;

  return {
    stationType:
      data.stationType,

    variable,

    unit:
      statistics?.unit ??
      records[0]?.unit ??
      null,

    records,

    statistics,

    rainfallMode,

    coverage: {
      from:
        records[0]?.measuredAt ??
        null,

      to:
        records.at(-1)?.measuredAt ??
        null
    },

    meta
  };
}