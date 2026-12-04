import {
  DEMO_EVALUATED_AT,
  DEMO_STATIONS,
  DEMO_SOIL_MEASUREMENTS,
  DEMO_WEATHER_MEASUREMENTS,
  DEMO_ALERTS,
  DEMO_RECOMMENDATIONS,
  DEMO_ANALYSIS,
  DEMO_HISTORY
} from "./demo-data.js";

export function getDemoReport() {
  const to = DEMO_EVALUATED_AT;

  const from = new Date(
    Date.parse(to) - 24 * 60 * 60 * 1000
  ).toISOString();

  const records = DEMO_HISTORY.filter((record) => {
    const timestamp = Date.parse(record.measuredAt);

    return timestamp >= Date.parse(from) &&
      timestamp < Date.parse(to) &&
      Number.isFinite(record.value);
  });

  const values = records.map(
    (record) => record.value
  );

  const statistics = values.length
    ? {
        variable: "soilMoisture",
        unit: "%",
        min: Math.min(...values),
        max: Math.max(...values),
        average:
          values.reduce((sum, value) => sum + value, 0) /
          values.length,
        validCount: values.length,
        firstMeasuredAt: records[0].measuredAt,
        lastMeasuredAt: records.at(-1).measuredAt
      }
    : null;

  return {
    source: "mock",
    generatedAt: DEMO_EVALUATED_AT,

    period: {
      from,
      to
    },

    analysis: DEMO_ANALYSIS,

    stations: [
      {
        ...DEMO_STATIONS.find(
          (station) => station.id === "soil-01"
        ),
        measurements: DEMO_SOIL_MEASUREMENTS
      },
      {
        ...DEMO_STATIONS.find(
          (station) => station.id === "weather-01"
        ),
        measurements: DEMO_WEATHER_MEASUREMENTS
      }
    ],

    statistics: statistics ? [statistics] : [],

    alerts: DEMO_ALERTS,

    recommendations: DEMO_RECOMMENDATIONS,

    metadata: {
      statisticsScope: "returned_records"
    }
  };
}