export const STATIONS_CONFIG = Object.freeze({
  soil: Object.freeze({
    stationId: "soil-01",
    stationType: "soil",
    name: "Estación de suelo",
    table: "lecturas_suelo",
    timestampColumn: "created_at",
    idColumn: "id",
    deviceColumn: "device_id",
    deviceId: "SENSOR_02",

    columns: Object.freeze([
      "id",
      "created_at",
      "device_id",
      "humedad",
      "temperatura",
      "ph",
      "ec",
      "nitrogeno",
      "fosforo",
      "potasio",
      "tiempo_ms"
    ])
  }),

  weather: Object.freeze({
    stationId: "weather-01",
    stationType: "weather",
    name: "Estación meteorológica",
    table: "lecturas_clima",
    timestampColumn: "created_at",
    idColumn: "id",

    columns: Object.freeze([
      "id",
      "created_at",
      "wind_speed",
      "wind_direction",
      "rainfall",
      "rainfall_last_hour",
      "rainfall_last_day",
      "temperatura",
      "humedad",
      "luminosidad"
    ])
  })
});