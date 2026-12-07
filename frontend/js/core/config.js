export const API_CONFIG = Object.freeze({
  basePath: "/api/v1",

  timeoutMs: 15000,
  healthTimeoutMs: 5000,
  chatTimeoutMs: 90000,
  emailTimeoutMs: 90000
});

export const REFRESH_CONFIG = Object.freeze({
  intervalMs: 60000
});

export const FORMAT_CONFIG = Object.freeze({
  locale: "es-MX",
  timezone: "America/Mexico_City",
  emptyValue: "—",
  maximumFractionDigits: 2
});