import { once } from "node:events";

// ========================================
// CIERRE DEL SERVIDOR
// ========================================

export async function closeTestServer(server) {
  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });

    server.closeAllConnections();
  });
}

// ========================================
// INICIALIZACIÓN DEL SERVIDOR
// ========================================

export async function listenTestServer(app) {
  const MAX_ATTEMPTS = 10;

  for (
    let attempt = 0;
    attempt < MAX_ATTEMPTS;
    attempt++
  ) {
    const server = app.listen(
      0,
      "127.0.0.1"
    );

    await once(server, "listening");

    const { port } = server.address();

    // Utilizar puertos superiores a los
    // restringidos por el estándar Fetch.
    if (port > 10080) {
      return {
        server,
        baseUrl: `http://127.0.0.1:${port}`
      };
    }

    await closeTestServer(server);
  }

  throw new Error(
    "No fue posible obtener un puerto compatible con fetch."
  );
}