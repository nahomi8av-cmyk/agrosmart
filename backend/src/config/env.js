import dotenv from "dotenv";

import {
  validateSupabaseConfig
} from "./supabase.config.js";

dotenv.config({ quiet: true });

function readString(name, defaultValue = "") {
  return process.env[name]?.trim() || defaultValue;
}

function readInteger(name, defaultValue, min = 1, max = Number.MAX_SAFE_INTEGER) {
  const rawValue = readString(name, String(defaultValue));
  const value = Number(rawValue);

  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(
      `La variable ${name} debe ser un número entero entre ${min} y ${max}.`
    );
  }

  return value;
}

function readBoolean(name, defaultValue = false) {
  const value = readString(name, String(defaultValue)).toLowerCase();

  if (value !== "true" && value !== "false") {
    throw new Error(`La variable ${name} debe ser true o false.`);
  }

  return value === "true";
}

function readOption(name, defaultValue, allowedValues) {
  const value = readString(name, defaultValue);

  if (!allowedValues.includes(value)) {
    throw new Error(
      `La variable ${name} debe ser una de las siguientes: ${allowedValues.join(", ")}.`
    );
  }

  return value;
}

export const env = {
  port: readInteger("PORT", 3000, 1, 65535),
  nodeEnv: readOption("NODE_ENV", "development", [
    "development",
    "production",
    "test"
  ]),
  timezone: readString("TZ", "America/Mexico_City"),

  dataSource: readOption("DATA_SOURCE", "mock", [
    "mock",
    "supabase"
  ]),

  dataRefreshSeconds: readInteger("DATA_REFRESH_SECONDS", 60),
  soilMaxAgeSeconds: readInteger("SOIL_MAX_AGE_SECONDS", 600),
  weatherMaxAgeSeconds: readInteger("WEATHER_MAX_AGE_SECONDS", 600),
  maxStationTimeSkewSeconds: readInteger(
    "MAX_STATION_TIME_SKEW_SECONDS",
    300,
    0
  ),

  supabase: {
    soil: {
      url: readString("SUPABASE_SOIL_URL"),
      key: readString("SUPABASE_SOIL_KEY")
    },
    weather: {
      url: readString("SUPABASE_WEATHER_URL"),
      key: readString("SUPABASE_WEATHER_KEY")
    }
  },

  ai: {
  enabled: readBoolean("AI_ENABLED"),
  provider: readOption("AI_PROVIDER", "gemini", ["gemini"]),
  apiKey: readString("GEMINI_API_KEY"),
  model: readString("GEMINI_MODEL"),

  timeoutMs: readInteger(
    "GEMINI_TIMEOUT_MS",
    15000,
    1000,
    60000
  ),

  chatClientRequestsPerMinute: readInteger(
    "CHAT_CLIENT_REQUESTS_PER_MINUTE",
    5
  ),

  chatGlobalRequestsPerMinute: readInteger(
    "CHAT_GLOBAL_REQUESTS_PER_MINUTE",
    10
  ),

  chatGlobalRequestsPerDay: readInteger(
    "CHAT_GLOBAL_REQUESTS_PER_DAY",
    100
  )
},

  email: {
  enabled: readBoolean("EMAIL_ENABLED"),
  user: readString("EMAIL_USER"),
  appPassword: readString("EMAIL_APP_PASSWORD"),
  recipient: readString("EMAIL_RECIPIENT"),

  timeoutMs: readInteger(
    "EMAIL_TIMEOUT_MS",
    15000,
    1000,
    60000
  ),

  cooldownSeconds: readInteger(
    "EMAIL_COOLDOWN_SECONDS",
    60
  )
},

  dailyReport: {
    enabled: readBoolean("DAILY_REPORT_ENABLED"),
    cron: readString("DAILY_REPORT_CRON", "0 8 * * *")
  }
};

// Validar las conexiones únicamente cuando se utiliza
// la fuente de datos real.
if (env.dataSource === "supabase") {
  env.supabase = validateSupabaseConfig({
    dataSource: env.dataSource,
    supabase: env.supabase
  });
}