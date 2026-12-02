import { writeFile, mkdir } from "node:fs/promises";

// Configuración general de la simulación.
const DAYS = 7;
const INTERVAL_MINUTES = 5;
const INTERVAL_MS = INTERVAL_MINUTES * 60 * 1000;

const RECORDS_PER_HOUR = 60 / INTERVAL_MINUTES;
const RECORDS_PER_DAY = RECORDS_PER_HOUR * 24;
const TOTAL_RECORDS = DAYS * RECORDS_PER_DAY;

// Fecha fija para obtener resultados reproducibles.
const END_DATE = new Date("2026-12-02T14:00:00.000Z");

const START_DATE = new Date(
  END_DATE.getTime() - (TOTAL_RECORDS - 1) * INTERVAL_MS
);

const MOCK_DIRECTORY = new URL("../mock/", import.meta.url);

// Generador pseudoaleatorio con semilla fija.
let seed = 20261202;

function random() {
  seed = (seed * 1664525 + 1013904223) >>> 0;

  return seed / 4294967296;
}

function randomBetween(min, max) {
  return min + random() * (max - min);
}

function round(value, decimals = 1) {
  return Number(value.toFixed(decimals));
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

// Obtener la hora local de México.
const hourFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Mexico_City",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23"
});

function getLocalHour(date) {
  const parts = hourFormatter.formatToParts(date);

  const hour = Number(
    parts.find((part) => part.type === "hour").value
  );

  const minute = Number(
    parts.find((part) => part.type === "minute").value
  );

  return hour + minute / 60;
}

// Unidades de las mediciones del suelo.
const soilUnits = {
  soilTemperature: "°C",
  soilMoisture: "%",
  ph: null,
  electricalConductivity: "dS/m",
  nitrogen: "mg/kg",
  phosphorus: "mg/kg",
  potassium: "mg/kg"
};

// Unidades de las mediciones meteorológicas.
const weatherUnits = {
  airTemperature: "°C",
  airHumidity: "%",
  windSpeed: "km/h",
  windDirection: "°",
  rainfall: "mm",
  luminosity: "lx"
};

function createQuality(measurements) {
  return Object.fromEntries(
    Object.keys(measurements).map((variable) => [
      variable,
      "valid"
    ])
  );
}

// Generar un registro normalizado.
function createRecord({
  index,
  stationType,
  measuredAt,
  measurements,
  units,
  receivedDelaySeconds,
  metadata
}) {
  const recordNumber = String(index + 1).padStart(4, "0");

  const receivedAt = new Date(
    measuredAt.getTime() + receivedDelaySeconds * 1000
  );

  const record = {
    id: `${stationType}-mock-${recordNumber}`,
    stationId: `${stationType}-01`,
    stationType,
    measuredAt: measuredAt.toISOString(),
    receivedAt: receivedAt.toISOString(),
    source: "mock",
    measurements,
    units,
    quality: createQuality(measurements)
  };

  if (metadata) {
    record.metadata = metadata;
  }

  return record;
}

// Generar precipitación durante eventos específicos.
function generateRainfall(day, hour) {
  const rainEvents = [
    { day: 1, from: 15, to: 17 },
    { day: 3, from: 10, to: 11.5 },
    { day: 5, from: 18, to: 20 }
  ];

  const isRaining = rainEvents.some(
    (event) =>
      day === event.day &&
      hour >= event.from &&
      hour < event.to
  );

  if (!isRaining) {
    return 0;
  }

  return round(randomBetween(0.1, 0.8), 2);
}

function sumLastRecords(values, count) {
  return round(
    values
      .slice(-count)
      .reduce((total, value) => total + value, 0),
    2
  );
}

function generateMockData() {
  const soilRecords = [];
  const weatherRecords = [];
  const rainfallHistory = [];

  let soilMoisture = 45;
  let previousRainfall = 0;
  let previousDay = -1;
  let irrigationCompleted = false;

  for (let index = 0; index < TOTAL_RECORDS; index++) {
    const measuredAt = new Date(
      START_DATE.getTime() + index * INTERVAL_MS
    );

    const hour = getLocalHour(measuredAt);
    const day = Math.floor(index / RECORDS_PER_DAY);

    if (day !== previousDay) {
      irrigationCompleted = false;
      previousDay = day;
    }

    // Ciclo diario de temperatura.
    const temperatureCycle = Math.sin(
      ((hour - 9) / 24) * 2 * Math.PI
    );

    // Luminosidad entre las 06:00 y las 18:00.
    const daylight =
      hour >= 6 && hour < 18
        ? Math.sin(((hour - 6) / 12) * Math.PI)
        : 0;

    // =============================================
    // Estación meteorológica
    // =============================================

    const rainfall = generateRainfall(day, hour);

    rainfallHistory.push(rainfall);

    const rainfallLastHour = sumLastRecords(
      rainfallHistory,
      RECORDS_PER_HOUR
    );

    const rainfallLastDay = sumLastRecords(
      rainfallHistory,
      RECORDS_PER_DAY
    );

    const airTemperature = round(
      24 +
        7 * temperatureCycle +
        randomBetween(-0.6, 0.6)
    );

    const airHumidity = round(
      clamp(
        65 -
          18 * temperatureCycle +
          (rainfall > 0 ? 12 : 0) +
          randomBetween(-2, 2),
        0,
        100
      )
    );

    const windSpeed = round(
      Math.max(
        0,
        5 + daylight * 10 + randomBetween(-3, 3)
      )
    );

    const windDirection = (
      Math.round(
        90 +
          70 * Math.sin(index / 70) +
          randomBetween(-5, 5)
      ) + 360
    ) % 360;

    const luminosity =
      daylight === 0
        ? 0
        : Math.round(
            Math.max(
              0,
              daylight *
                (rainfall > 0 ? 22000 : 75000) +
                randomBetween(-1000, 1000)
            )
          );

    const weatherMeasurements = {
      airTemperature,
      airHumidity,
      windSpeed,
      windDirection,
      rainfall,
      luminosity
    };

    weatherRecords.push(
      createRecord({
        index,
        stationType: "weather",
        measuredAt,
        measurements: weatherMeasurements,
        units: weatherUnits,
        receivedDelaySeconds: 3,
        metadata: {
          rainfallMode: "interval",
          rainfallPeriodSeconds: INTERVAL_MINUTES * 60,
          rainfallLastHour,
          rainfallLastDay,
          rainfallAccumulationUnit: "mm",
          rainfallLastHourComplete:
            rainfallHistory.length >= RECORDS_PER_HOUR,
          rainfallLastDayComplete:
            rainfallHistory.length >= RECORDS_PER_DAY
        }
      })
    );

    // =============================================
    // Estación de suelo
    // =============================================

    // Disminución gradual de la humedad.
    soilMoisture -= 0.035 + daylight * 0.065;

    // Simular un evento de riego cada dos días.
    if (
      day % 2 === 0 &&
      hour >= 7 &&
      hour < 8 &&
      !irrigationCompleted
    ) {
      soilMoisture += 16;
      irrigationCompleted = true;
    }

    // Efecto ficticio de la lluvia sobre el sustrato.
    if (rainfall > 0) {
      soilMoisture += rainfall * 1.2;
    }

    soilMoisture = clamp(soilMoisture, 15, 85);

    const soilTemperature = round(
      23 +
        3 * Math.sin(
          ((hour - 11) / 24) * 2 * Math.PI
        ) +
        randomBetween(-0.2, 0.2)
    );

    const ph = round(
      6.4 +
        0.15 * Math.sin(index / 300) +
        randomBetween(-0.03, 0.03),
      2
    );

    const electricalConductivity = round(
      1.7 +
        0.2 * Math.sin(index / 220) +
        randomBetween(-0.04, 0.04),
      2
    );

    const nitrogen = round(
      45 +
        4 * Math.sin(index / 350) +
        randomBetween(-1, 1)
    );

    const phosphorus = round(
      38 +
        3 * Math.sin(index / 400) +
        randomBetween(-0.8, 0.8)
    );

    const potassium = round(
      120 +
        8 * Math.sin(index / 450) +
        randomBetween(-2, 2)
    );

    const soilMeasurements = {
      soilTemperature,
      soilMoisture: round(soilMoisture),
      ph,
      electricalConductivity,
      nitrogen,
      phosphorus,
      potassium
    };

    soilRecords.push(
      createRecord({
        index,
        stationType: "soil",
        measuredAt,
        measurements: soilMeasurements,
        units: soilUnits,
        receivedDelaySeconds: 5,
        metadata: {
          irrigationEvent:
            day % 2 === 0 &&
            hour >= 7 &&
            hour < 7 + INTERVAL_MINUTES / 60,
          rainEvent: rainfall > 0 && previousRainfall === 0
        }
      })
    );

    previousRainfall = rainfall;
  }

  return {
    soilRecords,
    weatherRecords
  };
}

async function main() {
  const { soilRecords, weatherRecords } = generateMockData();

  await mkdir(MOCK_DIRECTORY, { recursive: true });

  await Promise.all([
    writeFile(
      new URL("soil.json", MOCK_DIRECTORY),
      JSON.stringify(soilRecords, null, 2) + "\n",
      "utf8"
    ),
    writeFile(
      new URL("weather.json", MOCK_DIRECTORY),
      JSON.stringify(weatherRecords, null, 2) + "\n",
      "utf8"
    )
  ]);

  console.log("========================================");
  console.log("AgroSmart - Datos simulados generados");
  console.log("========================================");
  console.log(`Periodo: ${DAYS} días`);
  console.log(`Intervalo: ${INTERVAL_MINUTES} minutos`);
  console.log(`Fecha inicial: ${START_DATE.toISOString()}`);
  console.log(`Fecha final: ${END_DATE.toISOString()}`);
  console.log(`Registros de suelo: ${soilRecords.length}`);
  console.log(`Registros meteorológicos: ${weatherRecords.length}`);
  console.log(
    `Registros totales: ${soilRecords.length + weatherRecords.length}`
  );
  console.log("----------------------------------------");
  console.log("Archivo generado: database/mock/soil.json");
  console.log("Archivo generado: database/mock/weather.json");
  console.log("========================================");
}

main().catch((error) => {
  console.error("No fue posible generar los datos simulados:", error);

  process.exitCode = 1;
});