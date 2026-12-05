import test from "node:test";
import assert from "node:assert/strict";

import {
  createDependencies
} from "../../src/config/dependencies.js";

import {
  ProviderError
} from "../../src/repositories/providers/provider.error.js";

// ========================================
// DATOS AUXILIARES
// ========================================

function createConfig(overrides = {}) {
  return {
    dataSource: "mock",
    soilMaxAgeSeconds: 600,
    ...overrides
  };
}

function createTestProvider({
  source = "supabase",
  latest = null
} = {}) {
  const calls = [];

  const provider = {
    source,

    async getLatest(stationType) {
      calls.push({
        method: "getLatest",
        stationType
      });

      return latest;
    },

    async getHistory(stationType, query) {
      calls.push({
        method: "getHistory",
        stationType,
        query
      });

      return [];
    }
  };

  return { provider, calls };
}

function createRawReading(overrides = {}) {
  return {
    id: 41,
    device_id: "SENSOR_02",

    created_at: new Date(
      Date.now() - 60000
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

// ========================================
// INICIALIZACIÓN
// ========================================

test("Construye todos los componentes de suelo", async () => {
  const { provider } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.deepEqual(
    Object.keys(dependencies).sort(),
    [
      "provider",
      "soilRepository",
      "soilService",
      "soilController",
      "soilRoutes"
    ].sort()
  );

  assert.equal(
    typeof dependencies.soilRepository.getLatest,
    "function"
  );

  assert.equal(
    typeof dependencies.soilRepository.getHistory,
    "function"
  );

  assert.equal(
    typeof dependencies.soilService.getLatestSnapshot,
    "function"
  );

  assert.equal(
    typeof dependencies.soilController.getLatest,
    "function"
  );

  assert.equal(
    typeof dependencies.soilRoutes,
    "function"
  );
});

test("El objeto de dependencias es inmutable", async () => {
  const { provider } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.equal(
    Object.isFrozen(dependencies),
    true
  );
});

test("Inicializa el proveedor una sola vez", async () => {
  let factoryCalls = 0;

  const { provider } = createTestProvider();

  await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => {
      factoryCalls++;

      return provider;
    }
  });

  assert.equal(factoryCalls, 1);
});

test("Transmite la configuración completa a la fábrica", async () => {
  const config = createConfig();

  const { provider } = createTestProvider({
    source: "mock"
  });

  let receivedConfig;

  await createDependencies({
    config,

    providerFactory: async (options) => {
      receivedConfig = options.config;

      return provider;
    }
  });

  assert.strictEqual(
    receivedConfig,
    config
  );
});

test("Conserva la instancia original del proveedor", async () => {
  const { provider } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.strictEqual(
    dependencies.provider,
    provider
  );
});

test("No consulta mediciones durante la inicialización", async () => {
  const {
    provider,
    calls
  } = createTestProvider();

  await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  assert.equal(calls.length, 0);
});

// ========================================
// FUENTE DE DATOS
// ========================================

for (const source of ["mock", "supabase"]) {
  test(`Mantiene la fuente ${source} en todas las capas`, async () => {
    const { provider } = createTestProvider({
      source
    });

    const dependencies = await createDependencies({
      config: createConfig({
        dataSource: source
      }),

      providerFactory: async () => provider
    });

    assert.equal(
      dependencies.provider.source,
      source
    );

    assert.equal(
      dependencies.soilRepository.source,
      source
    );

    assert.equal(
      dependencies.soilService.source,
      source
    );
  });
}

// ========================================
// CONFIGURACIÓN DE ANTIGÜEDAD
// ========================================

for (const maxAgeSeconds of [
  120,
  600,
  3600
]) {
  test(`Transmite el límite de antigüedad ${maxAgeSeconds}`, async () => {
    const { provider } = createTestProvider();

    const dependencies = await createDependencies({
      config: createConfig({
        dataSource: "supabase",
        soilMaxAgeSeconds: maxAgeSeconds
      }),

      providerFactory: async () => provider
    });

    const snapshot =
      await dependencies.soilService
        .getLatestSnapshot();

    assert.equal(
      snapshot.availability.maxAgeSeconds,
      maxAgeSeconds
    );
  });
}

// ========================================
// REUTILIZACIÓN DEL PROVEEDOR
// ========================================

test("Reutiliza el proveedor al realizar consultas posteriores", async () => {
  let factoryCalls = 0;

  const {
    provider,
    calls
  } = createTestProvider();

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => {
      factoryCalls++;
      return provider;
    }
  });

  await dependencies.soilService
    .getLatestSnapshot();

  await dependencies.soilService
    .getLatestSnapshot();

  assert.equal(factoryCalls, 1);

  assert.deepEqual(calls, [
    {
      method: "getLatest",
      stationType: "soil"
    },
    {
      method: "getLatest",
      stationType: "soil"
    }
  ]);
});

// ========================================
// MANEJO DE ERRORES
// ========================================

test("Propaga errores de inicialización de la fábrica", async () => {
  const expectedError = new ProviderError(
    "INVALID_CONFIGURATION",
    "Configuración incorrecta."
  );

  await assert.rejects(
    () => createDependencies({
      config: createConfig(),

      providerFactory: async () => {
        throw expectedError;
      }
    }),

    (error) => error === expectedError
  );
});

test("Rechaza un proveedor incorrecto", async () => {
  await assert.rejects(
    () => createDependencies({
      config: createConfig(),

      providerFactory: async () => ({})
    }),

    (error) => {
      assert.ok(
        error instanceof ProviderError
      );

      assert.equal(
        error.code,
        "INVALID_CONFIGURATION"
      );

      return true;
    }
  );
});

for (const soilMaxAgeSeconds of [
  0,
  -1,
  "600",
  null
]) {
  test(`Rechaza antigüedad máxima incorrecta ${soilMaxAgeSeconds}`, async () => {
    const { provider } = createTestProvider();

    await assert.rejects(
      () => createDependencies({
        config: createConfig({
          dataSource: "supabase",
          soilMaxAgeSeconds
        }),

        providerFactory: async () => provider
      }),

      (error) => {
        assert.ok(
          error instanceof ProviderError
        );

        assert.equal(
          error.code,
          "INVALID_CONFIGURATION"
        );

        return true;
      }
    );
  });
}

// ========================================
// INTEGRACIÓN DE DEPENDENCIAS
// ========================================

test("Inicializa las dependencias con el proveedor mock real", async () => {
  const dependencies = await createDependencies({
    config: createConfig()
  });

  const snapshot =
    await dependencies.soilService
      .getLatestSnapshot();

  assert.equal(
    dependencies.provider.source,
    "mock"
  );

  assert.equal(
    snapshot.reading.source,
    "mock"
  );

  assert.equal(
    snapshot.availability.status,
    "available"
  );

  assert.equal(
    Object.keys(snapshot.reading.measurements).length,
    7
  );
});

test("Integra un registro Supabase sin conexión externa", async () => {
  const { provider } = createTestProvider({
    latest: createRawReading()
  });

  const dependencies = await createDependencies({
    config: createConfig({
      dataSource: "supabase"
    }),

    providerFactory: async () => provider
  });

  const snapshot =
    await dependencies.soilService
      .getLatestSnapshot();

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
    "available"
  );
});