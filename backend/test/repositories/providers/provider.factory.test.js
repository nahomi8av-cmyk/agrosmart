import test from "node:test";
import assert from "node:assert/strict";

import {
  createDataProvider
} from "../../../src/repositories/providers/provider.factory.js";

import {
  ProviderError
} from "../../../src/repositories/providers/provider.error.js";

// ========================================
// DATOS AUXILIARES
// ========================================

function createFactories() {
  const calls = {
    mock: [],
    clients: [],
    supabase: []
  };

  const mockProvider = {
    source: "mock",
    async getLatest() {},
    async getHistory() {}
  };

  const supabaseProvider = {
    source: "supabase",
    async getLatest() {},
    async getHistory() {}
  };

  const clients = {
    soilClient: { from() {} },
    weatherClient: { from() {} }
  };

  return {
    calls,
    clients,
    mockProvider,
    supabaseProvider,

    mockFactory: async (options) => {
      calls.mock.push(options);
      return mockProvider;
    },

    supabaseClientsFactory: (config) => {
      calls.clients.push(config);
      return clients;
    },

    supabaseProviderFactory: (options) => {
      calls.supabase.push(options);
      return supabaseProvider;
    }
  };
}

function assertConfigurationError(error) {
  assert.ok(error instanceof ProviderError);

  assert.equal(
    error.code,
    "INVALID_CONFIGURATION"
  );

  return true;
}

// ========================================
// SELECCIÓN DE MOCK
// ========================================

test("Selecciona mock según DATA_SOURCE", async () => {
  const factories = createFactories();

  const provider = await createDataProvider({
    ...factories,
    config: { dataSource: "mock" }
  });

  assert.strictEqual(
    provider,
    factories.mockProvider
  );
});

test("Inicializa el proveedor mock una sola vez", async () => {
  const factories = createFactories();

  await createDataProvider({
    ...factories,
    config: { dataSource: "mock" }
  });

  assert.equal(factories.calls.mock.length, 1);
});

test("No inicializa clientes de Supabase en modo mock", async () => {
  const factories = createFactories();

  await createDataProvider({
    ...factories,
    config: { dataSource: "mock" }
  });

  assert.equal(factories.calls.clients.length, 0);
  assert.equal(factories.calls.supabase.length, 0);
});

test("Transmite las opciones al proveedor mock", async () => {
  const factories = createFactories();

  const mockOptions = {
    latestAgeSeconds: 120,
    now: new Date("2026-12-04T18:00:00Z")
  };

  await createDataProvider({
    ...factories,
    config: { dataSource: "mock" },
    mockOptions
  });

  assert.strictEqual(
    factories.calls.mock[0],
    mockOptions
  );
});

// ========================================
// SELECCIÓN DE SUPABASE
// ========================================

test("Selecciona Supabase según DATA_SOURCE", async () => {
  const factories = createFactories();

  const provider = await createDataProvider({
    ...factories,
    config: { dataSource: "supabase" }
  });

  assert.strictEqual(
    provider,
    factories.supabaseProvider
  );
});

test("Inicializa los clientes una sola vez en modo supabase", async () => {
  const factories = createFactories();

  await createDataProvider({
    ...factories,
    config: { dataSource: "supabase" }
  });

  assert.equal(factories.calls.clients.length, 1);
  assert.equal(factories.calls.supabase.length, 1);
});

test("No inicializa el proveedor mock en modo supabase", async () => {
  const factories = createFactories();

  await createDataProvider({
    ...factories,
    config: { dataSource: "supabase" }
  });

  assert.equal(factories.calls.mock.length, 0);
});

test("Transmite la configuración a la fábrica de clientes", async () => {
  const factories = createFactories();

  const config = {
    dataSource: "supabase",

    supabase: {
      soil: {},
      weather: {}
    }
  };

  await createDataProvider({
    ...factories,
    config
  });

  assert.strictEqual(
    factories.calls.clients[0],
    config
  );
});

test("Transmite ambos clientes al proveedor Supabase", async () => {
  const factories = createFactories();

  await createDataProvider({
    ...factories,
    config: { dataSource: "supabase" }
  });

  const options = factories.calls.supabase[0];

  assert.strictEqual(
    options.soilClient,
    factories.clients.soilClient
  );

  assert.strictEqual(
    options.weatherClient,
    factories.clients.weatherClient
  );
});

test("Transmite las opciones de consulta de Supabase", async () => {
  const factories = createFactories();

  await createDataProvider({
    ...factories,
    config: { dataSource: "supabase" },
    supabaseOptions: {
      timeoutMs: 5000
    }
  });

  assert.equal(
    factories.calls.supabase[0].timeoutMs,
    5000
  );
});

test("Las opciones adicionales no sustituyen los clientes configurados", async () => {
  const factories = createFactories();

  await createDataProvider({
    ...factories,

    config: { dataSource: "supabase" },

    supabaseOptions: {
      soilClient: "invalid",
      weatherClient: "invalid"
    }
  });

  assert.strictEqual(
    factories.calls.supabase[0].soilClient,
    factories.clients.soilClient
  );

  assert.strictEqual(
    factories.calls.supabase[0].weatherClient,
    factories.clients.weatherClient
  );
});

// ========================================
// FUENTES INVÁLIDAS
// ========================================

for (const dataSource of [
  "unknown", "", null, undefined, "MOCK", 123
]) {
  test(`Rechaza la fuente inválida ${dataSource}`, async () => {
    const factories = createFactories();

    await assert.rejects(
      () => createDataProvider({
        ...factories,
        config: { dataSource }
      }),
      assertConfigurationError
    );

    assert.equal(factories.calls.mock.length, 0);
    assert.equal(factories.calls.clients.length, 0);
    assert.equal(factories.calls.supabase.length, 0);
  });
}

test("Rechaza la ausencia de configuración", async () => {
  await assert.rejects(
    () => createDataProvider(),
    assertConfigurationError
  );
});

// ========================================
// ERRORES Y AUSENCIA DE FALLBACK
// ========================================

test("Controla errores al crear los clientes de Supabase", async () => {
  const factories = createFactories();

  await assert.rejects(
    () => createDataProvider({
      ...factories,

      config: { dataSource: "supabase" },

      supabaseClientsFactory() {
        throw new Error("SDK error");
      }
    }),
    (error) => {
      assertConfigurationError(error);
      assert.equal(error.source, "supabase");

      return true;
    }
  );
});

test("No utiliza mock cuando falla la creación de clientes", async () => {
  const factories = createFactories();

  await assert.rejects(
    () => createDataProvider({
      ...factories,

      config: { dataSource: "supabase" },

      supabaseClientsFactory() {
        throw new Error("Connection configuration failed");
      }
    }),
    assertConfigurationError
  );

  assert.equal(factories.calls.mock.length, 0);
});

test("No utiliza mock cuando falla la creación del proveedor Supabase", async () => {
  const factories = createFactories();

  const expectedError = new ProviderError(
    "INVALID_CONFIGURATION",
    "Invalid provider.",
    { source: "supabase" }
  );

  await assert.rejects(
    () => createDataProvider({
      ...factories,

      config: { dataSource: "supabase" },

      supabaseProviderFactory() {
        throw expectedError;
      }
    }),
    (error) => error === expectedError
  );

  assert.equal(factories.calls.mock.length, 0);
});

test("Propaga los errores del proveedor mock", async () => {
  const factories = createFactories();

  const expectedError = new ProviderError(
    "INVALID_DATA",
    "Invalid mock records.",
    { source: "mock" }
  );

  await assert.rejects(
    () => createDataProvider({
      ...factories,

      config: { dataSource: "mock" },

      async mockFactory() {
        throw expectedError;
      }
    }),
    (error) => error === expectedError
  );

  assert.equal(factories.calls.clients.length, 0);
});

test("No expone credenciales en errores de inicialización", async () => {
  const privateKey = "private-key-example";

  await assert.rejects(
    () => createDataProvider({
      config: { dataSource: "supabase" },

      supabaseClientsFactory() {
        throw new Error(
          `Invalid key: ${privateKey}`
        );
      }
    }),
    (error) => {
      assertConfigurationError(error);

      assert.equal(
        error.message.includes(privateKey),
        false
      );

      return true;
    }
  );
});

// ========================================
// INTEGRACIÓN LOCAL SIN CREDENCIALES
// ========================================

test("Inicializa el proveedor mock real sin credenciales", async () => {
  const provider = await createDataProvider({
    config: { dataSource: "mock" },

    mockOptions: {
      now: new Date("2026-12-04T18:00:00Z")
    }
  });

  assert.equal(provider.source, "mock");

  const soil = await provider.getLatest("soil");
  const weather = await provider.getLatest("weather");

  assert.equal(soil.source, "mock");
  assert.equal(weather.source, "mock");
});

test("Rechaza la configuración Supabase sin credenciales", async () => {
  await assert.rejects(
    () => createDataProvider({
      config: {
        dataSource: "supabase"
      }
    }),
    assertConfigurationError
  );
});