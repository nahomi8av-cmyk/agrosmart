import test from "node:test";
import assert from "node:assert/strict";

import {
  createSoilService
} from "../../src/services/soil.service.js";

import {
  createSoilRepository
} from "../../src/repositories/soil.repository.js";

import {
  createMockProvider
} from "../../src/repositories/providers/mock.provider.js";

import {
  normalizeSoilReading
} from "../../src/normalizers/soil.normalizer.js";

import {
  ProviderError,
  PROVIDER_ERROR_CODES
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// DATOS AUXILIARES
// ========================================

const NOW = new Date(
  "2026-12-04T18:00:00.000Z"
);

const MAX_AGE_SECONDS = 600;

function createRawReading(
  ageSeconds = 60,
  overrides = {}
) {
  return {
    id: 41,
    device_id: "SENSOR_02",

    created_at: new Date(
      NOW.getTime() -
      ageSeconds * 1000
    ).toISOString(),

    temperatura: 18.3,
    humedad: 29.8,
    ph: 7,
    ec: 605,
    nitrogeno: 43,
    fosforo: 60,
    potasio: 121,
    tiempo_ms: 2041,

    ...overrides
  };
}

function createReading(
  ageSeconds = 60,
  overrides = {}
) {
  return normalizeSoilReading(
    createRawReading(ageSeconds, overrides),
    "supabase"
  );
}

function createTestRepository({
  source = "supabase",
  reading = createReading(),
  error = null
} = {}) {
  const calls = [];

  const repository = {
    source,

    async getLatest() {
      calls.push("getLatest");

      if (error) {
        throw error;
      }

      return reading;
    }
  };

  return { repository, calls };
}

function createTestService(options = {}) {
  const {
    repository,
    calls
  } = createTestRepository(options);

  const service = createSoilService({
    repository,

    maxAgeSeconds:
      options.maxAgeSeconds ?? MAX_AGE_SECONDS,

    nowFn:
      options.nowFn ?? (() => new Date(NOW))
  });

  return { service, repository, calls };
}

function assertConfigurationError(error) {
  assert.ok(error instanceof ProviderError);

  assert.equal(
    error.code,
    "INVALID_CONFIGURATION"
  );

  assert.equal(error.stationType, "soil");

  return true;
}

function assertErrorSnapshot(snapshot) {
  assert.equal(snapshot.reading, null);

  assert.deepEqual(snapshot.availability, {
    stationId: "soil-01",
    status: "error",
    lastMeasuredAt: null,
    checkedAt: NOW.toISOString(),
    ageSeconds: null,
    maxAgeSeconds: MAX_AGE_SECONDS
  });
}

// ========================================
// CREACIÓN DEL SERVICIO
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Crea el servicio en modo ${source}`, () => {
    const { service } = createTestService({
      source
    });

    assert.equal(service.source, source);

    assert.equal(
      typeof service.getLatestSnapshot,
      "function"
    );
  });
}

test("El servicio es inmutable", () => {
  const { service } = createTestService();

  assert.equal(Object.isFrozen(service), true);
});

test("No consulta el repositorio al inicializarse", () => {
  const { calls } = createTestService();

  assert.equal(calls.length, 0);
});

test("Utiliza 600 segundos como antigüedad máxima predeterminada", async () => {
  const { repository } = createTestRepository();

  const service = createSoilService({
    repository,
    nowFn: () => new Date(NOW)
  });

  const snapshot = await service.getLatestSnapshot();

  assert.equal(
    snapshot.availability.maxAgeSeconds,
    600
  );
});

// ========================================
// CONFIGURACIÓN INVÁLIDA
// ========================================

for (const repository of [
  null,
  undefined,
  {},
  { source: "mock" },

  {
    source: "unknown",
    async getLatest() {}
  }
]) {
  test(`Rechaza repositorio inválido ${String(repository)}`, () => {
    assert.throws(
      () => createSoilService({
        repository
      }),
      assertConfigurationError
    );
  });
}

for (const maxAgeSeconds of [
  0,
  -1,
  1.5,
  null,
  "600",
  NaN,
  Infinity
]) {
  test(`Rechaza antigüedad máxima inválida ${maxAgeSeconds}`, () => {
    const { repository } = createTestRepository();

    assert.throws(
      () => createSoilService({
        repository,
        maxAgeSeconds
      }),
      assertConfigurationError
    );
  });
}

for (const nowFn of [
  null,
  123,
  "invalid",
  {}
]) {
  test(`Rechaza función temporal inválida ${String(nowFn)}`, () => {
    const { repository } = createTestRepository();

    assert.throws(
      () => createSoilService({
        repository,
        nowFn
      }),
      assertConfigurationError
    );
  });
}

// ========================================
// SNAPSHOT DISPONIBLE
// ========================================

test("Construye un StationSnapshot completo", async () => {
  const reading = createReading(60);

  const { service } = createTestService({
    reading
  });

  const snapshot = await service.getLatestSnapshot();

  assert.deepEqual(snapshot, {
    reading,

    availability: {
      stationId: "soil-01",
      status: "available",
      lastMeasuredAt: reading.measuredAt,
      checkedAt: NOW.toISOString(),
      ageSeconds: 60,
      maxAgeSeconds: 600
    }
  });
});

test("Consulta la última medición una sola vez por snapshot", async () => {
  const { service, calls } = createTestService();

  await service.getLatestSnapshot();

  assert.deepEqual(calls, ["getLatest"]);
});

test("Realiza una nueva consulta cuando se solicita otro snapshot", async () => {
  const { service, calls } = createTestService();

  await service.getLatestSnapshot();
  await service.getLatestSnapshot();

  assert.equal(calls.length, 2);
});

for (const ageSeconds of [
  0,
  60,
  599.999,
  600
]) {
  test(`Devuelve available con antigüedad de ${ageSeconds} segundos`, async () => {
    const { service } = createTestService({
      reading: createReading(ageSeconds)
    });

    const snapshot = await service.getLatestSnapshot();

    assert.equal(
      snapshot.availability.status,
      "available"
    );

    assert.equal(
      snapshot.availability.ageSeconds,
      ageSeconds
    );
  });
}

// ========================================
// SNAPSHOT DESACTUALIZADO
// ========================================

for (const ageSeconds of [
  600.001,
  601,
  1800,
  86400
]) {
  test(`Devuelve stale con antigüedad de ${ageSeconds} segundos`, async () => {
    const reading = createReading(ageSeconds);

    const { service } = createTestService({
      reading
    });

    const snapshot = await service.getLatestSnapshot();

    assert.equal(
      snapshot.availability.status,
      "stale"
    );

    assert.equal(
      snapshot.availability.ageSeconds,
      ageSeconds
    );

    assert.deepEqual(snapshot.reading, reading);
  });
}

test("Una lectura desactualizada conserva sus mediciones", async () => {
  const { service } = createTestService({
    reading: createReading(1800)
  });

  const snapshot = await service.getLatestSnapshot();

  assert.equal(
    snapshot.reading.measurements.soilMoisture,
    29.8
  );

  assert.equal(
    snapshot.reading.measurements.electricalConductivity,
    0.605
  );
});

// ========================================
// ESTACIÓN SIN REGISTROS
// ========================================

test("Construye un snapshot unavailable cuando no existen registros", async () => {
  const { service } = createTestService({
    reading: null
  });

  const snapshot = await service.getLatestSnapshot();

  assert.deepEqual(snapshot, {
    reading: null,

    availability: {
      stationId: "soil-01",
      status: "unavailable",
      lastMeasuredAt: null,
      checkedAt: NOW.toISOString(),
      ageSeconds: null,
      maxAgeSeconds: 600
    }
  });
});

// ========================================
// CALIDAD DE LAS MEDICIONES
// ========================================

test("Conserva mediciones faltantes en un snapshot disponible", async () => {
  const reading = createReading(60, {
    nitrogeno: null,
    fosforo: null
  });

  const { service } = createTestService({
    reading
  });

  const snapshot = await service.getLatestSnapshot();

  assert.equal(
    snapshot.availability.status,
    "available"
  );

  assert.equal(
    snapshot.reading.measurements.nitrogen,
    null
  );

  assert.equal(
    snapshot.reading.quality.nitrogen,
    "missing"
  );

  assert.equal(
    snapshot.reading.quality.phosphorus,
    "missing"
  );
});

test("Conserva mediciones inválidas sin descartar la lectura", async () => {
  const reading = createReading(60, {
    humedad: 130,
    ph: 18
  });

  const { service } = createTestService({
    reading
  });

  const snapshot = await service.getLatestSnapshot();

  assert.equal(
    snapshot.availability.status,
    "available"
  );

  assert.equal(
    snapshot.reading.measurements.soilMoisture,
    null
  );

  assert.equal(
    snapshot.reading.quality.soilMoisture,
    "invalid"
  );

  assert.equal(
    snapshot.reading.measurements.ph,
    null
  );
});

test("Conserva los valores cero técnicamente válidos", async () => {
  const reading = createReading(60, {
    humedad: 0,
    nitrogeno: 0,
    ec: 0
  });

  const { service } = createTestService({
    reading
  });

  const snapshot = await service.getLatestSnapshot();

  for (const variable of [
    "soilMoisture",
    "nitrogen",
    "electricalConductivity"
  ]) {
    assert.equal(
      snapshot.reading.measurements[variable],
      0
    );

    assert.equal(
      snapshot.reading.quality[variable],
      "valid"
    );
  }
});

test("Separa la disponibilidad de una lectura sin variables válidas", async () => {
  const reading = createReading(60, {
    temperatura: null,
    humedad: null,
    ph: null,
    ec: null,
    nitrogeno: null,
    fosforo: null,
    potasio: null
  });

  const { service } = createTestService({
    reading
  });

  const snapshot = await service.getLatestSnapshot();

  assert.equal(
    snapshot.availability.status,
    "available"
  );

  assert.ok(
    Object.values(snapshot.reading.quality)
      .every((quality) => quality === "missing")
  );
});

// ========================================
// ANTIGÜEDAD CONFIGURABLE
// ========================================

test("Utiliza el límite personalizado para determinar stale", async () => {
  const { service } = createTestService({
    reading: createReading(300),
    maxAgeSeconds: 120
  });

  const snapshot = await service.getLatestSnapshot();

  assert.equal(
    snapshot.availability.status,
    "stale"
  );

  assert.equal(
    snapshot.availability.maxAgeSeconds,
    120
  );
});

test("Utiliza el límite personalizado para determinar available", async () => {
  const { service } = createTestService({
    reading: createReading(1800),
    maxAgeSeconds: 3600
  });

  const snapshot = await service.getLatestSnapshot();

  assert.equal(
    snapshot.availability.status,
    "available"
  );

  assert.equal(
    snapshot.availability.maxAgeSeconds,
    3600
  );
});

// ========================================
// ERRORES CONTROLADOS
// ========================================

const providerErrorCodes = Object.values(
  PROVIDER_ERROR_CODES
).filter(
  (code) => code !== "INVALID_CONFIGURATION"
);

for (const code of providerErrorCodes) {
  test(`Construye un snapshot error ante ${code}`, async () => {
    const error = new ProviderError(
      code,
      "Error simulado.",
      {
        source: "supabase",
        stationType: "soil"
      }
    );

    const { service } = createTestService({
      error
    });

    const snapshot = await service.getLatestSnapshot();

    assertErrorSnapshot(snapshot);
  });
}

test("No incluye información interna del proveedor en el snapshot", async () => {
  const privateValue = "private-key-example";

  const { service } = createTestService({
    error: new ProviderError(
      "AUTH_ERROR",
      `Invalid API key: ${privateValue}`,
      {
        source: "supabase",
        stationType: "soil"
      }
    )
  });

  const snapshot = await service.getLatestSnapshot();

  assert.equal(
    JSON.stringify(snapshot).includes(privateValue),
    false
  );

  assertErrorSnapshot(snapshot);
});

test("Controla una medición con fecha futura", async () => {
  const { service } = createTestService({
    reading: createReading(-60)
  });

  assertErrorSnapshot(
    await service.getLatestSnapshot()
  );
});

test("Controla una medición con fecha inválida", async () => {
  const reading = {
    ...createReading(),
    measuredAt: "invalid-date"
  };

  const { service } = createTestService({
    reading
  });

  assertErrorSnapshot(
    await service.getLatestSnapshot()
  );
});

test("Controla una medición de otra estación", async () => {
  const reading = {
    ...createReading(),
    stationId: "weather-01"
  };

  const { service } = createTestService({
    reading
  });

  assertErrorSnapshot(
    await service.getLatestSnapshot()
  );
});

// ========================================
// EXCEPCIONES NO RECUPERABLES
// ========================================

test("Propaga los errores de configuración", async () => {
  const expectedError = new ProviderError(
    "INVALID_CONFIGURATION",
    "Configuración incorrecta.",
    {
      source: "supabase",
      stationType: "soil"
    }
  );

  const { service } = createTestService({
    error: expectedError
  });

  await assert.rejects(
    () => service.getLatestSnapshot(),
    (error) => error === expectedError
  );
});

test("Propaga excepciones inesperadas del repositorio", async () => {
  const expectedError = new Error(
    "Unexpected error"
  );

  const { service } = createTestService({
    error: expectedError
  });

  await assert.rejects(
    () => service.getLatestSnapshot(),
    (error) => error === expectedError
  );
});

for (const value of [
  null,
  "2026-12-04T18:00:00Z",
  new Date("invalid")
]) {
  test(`Rechaza resultado temporal inválido ${String(value)}`, async () => {
    const { service } = createTestService({
      nowFn: () => value
    });

    await assert.rejects(
      () => service.getLatestSnapshot(),
      assertConfigurationError
    );
  });
}

// ========================================
// FECHA DE COMPROBACIÓN
// ========================================

test("Obtiene checkedAt después de finalizar la consulta", async () => {
  const calls = [];

  const repository = {
    source: "supabase",

    async getLatest() {
      calls.push("repository");
      return createReading(60);
    }
  };

  const service = createSoilService({
    repository,

    nowFn() {
      calls.push("clock");
      return new Date(NOW);
    }
  });

  await service.getLatestSnapshot();

  assert.deepEqual(
    calls,
    ["repository", "clock"]
  );
});

test("Actualiza la antigüedad en consultas posteriores", async () => {
  let checkedAt = new Date(NOW);

  const { service } = createTestService({
    reading: createReading(60),

    nowFn: () => new Date(checkedAt)
  });

  const first = await service.getLatestSnapshot();

  checkedAt = new Date(
    NOW.getTime() + 600000
  );

  const second = await service.getLatestSnapshot();

  assert.equal(
    first.availability.status,
    "available"
  );

  assert.equal(
    first.availability.ageSeconds,
    60
  );

  assert.equal(
    second.availability.status,
    "stale"
  );

  assert.equal(
    second.availability.ageSeconds,
    660
  );
});

// ========================================
// INTEGRACIÓN CON EL REPOSITORIO REAL
// ========================================

test("Integra proveedor mock, repositorio y servicio", async () => {
  const provider = await createMockProvider({
    now: NOW
  });

  const repository = createSoilRepository({
    provider
  });

  const service = createSoilService({
    repository,
    maxAgeSeconds: 600,
    nowFn: () => new Date(NOW)
  });

  const snapshot = await service.getLatestSnapshot();

  assert.equal(snapshot.reading.source, "mock");
  assert.equal(snapshot.reading.stationType, "soil");

  assert.equal(
    snapshot.availability.status,
    "available"
  );

  assert.equal(
    snapshot.availability.ageSeconds,
    60
  );

  assert.equal(
    Object.keys(snapshot.reading.measurements).length,
    7
  );
});

test("Integra un registro Supabase simulado con repositorio y servicio", async () => {
  const provider = {
    source: "supabase",

    async getLatest() {
      return createRawReading(1800);
    },

    async getHistory() {
      return [];
    }
  };

  const repository = createSoilRepository({
    provider
  });

  const service = createSoilService({
    repository,
    nowFn: () => new Date(NOW)
  });

  const snapshot = await service.getLatestSnapshot();

  assert.equal(
    snapshot.reading.id,
    "soil-supabase-41"
  );

  assert.equal(
    snapshot.reading.measurements.electricalConductivity,
    0.605
  );

  assert.equal(
    snapshot.availability.status,
    "stale"
  );

  assert.equal(
    snapshot.availability.ageSeconds,
    1800
  );
});

test("Controla errores estructurales procedentes del repositorio real", async () => {
  const provider = {
    source: "supabase",

    async getLatest() {
      return createRawReading(60, {
        created_at: "invalid-date"
      });
    },

    async getHistory() {
      return [];
    }
  };

  const repository = createSoilRepository({
    provider
  });

  const service = createSoilService({
    repository,
    nowFn: () => new Date(NOW)
  });

  assertErrorSnapshot(
    await service.getLatestSnapshot()
  );
});