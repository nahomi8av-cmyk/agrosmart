import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import { app } from "../../src/app.js";
import { env } from "../../src/config/env.js";

let server;
let baseUrl;

// Iniciar un servidor exclusivo para las pruebas.
before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });

  const { port } = server.address();

  baseUrl = `http://127.0.0.1:${port}`;
});

// Cerrar el servidor al finalizar las pruebas.
after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
});

// TEST-01
test("GET /api/v1/health devuelve HTTP 200", async () => {
  const response = await fetch(`${baseUrl}/api/v1/health`);

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type"),
    /application\/json/
  );

  await response.json();
});

// TEST-02
test("El endpoint de salud respeta el contrato de la API", async () => {
  const response = await fetch(`${baseUrl}/api/v1/health`);
  const result = await response.json();

  assert.equal(result.success, true);
  assert.equal(result.data.status, "ok");
  assert.equal(result.data.service, "AgroSmart API");
  assert.equal(result.data.version, "1.0.0");
  assert.equal(result.data.dataSource, env.dataSource);
  assert.equal(typeof result.data.timestamp, "string");
});

// TEST-03
test("El endpoint de salud devuelve una fecha ISO 8601 UTC", async () => {
  const response = await fetch(`${baseUrl}/api/v1/health`);
  const result = await response.json();

  const timestamp = result.data.timestamp;
  const date = new Date(timestamp);

  assert.ok(!Number.isNaN(date.getTime()));
  assert.equal(date.toISOString(), timestamp);
});

// TEST-04
test("Una ruta inexistente de la API devuelve HTTP 404", async () => {
  const response = await fetch(
    `${baseUrl}/api/v1/inexistente`
  );

  const result = await response.json();

  assert.equal(response.status, 404);
  assert.equal(result.success, false);
  assert.equal(result.error.code, "ROUTE_NOT_FOUND");
  assert.equal(
    result.error.message,
    "La ruta solicitada no existe."
  );
});

// TEST-05
test("La página principal devuelve HTML correctamente", async () => {
  const response = await fetch(baseUrl);
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type"),
    /text\/html/
  );
  assert.match(html, /<title>AgroSmart \| Monitoreo inteligente<\/title>/);
});

// TEST-06
test("Express sirve correctamente los archivos CSS", async () => {
  const response = await fetch(
    `${baseUrl}/css/styles.css`
  );

  const css = await response.text();

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type"),
    /text\/css/
  );
  assert.ok(css.length > 0);
});

// TEST-07
test("Express sirve correctamente los archivos JavaScript", async () => {
  const response = await fetch(
    `${baseUrl}/js/pages/dashboard.js`
  );

  const javascript = await response.text();

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type"),
    /javascript/
  );
  assert.ok(javascript.length > 0);
});

// TEST-08
test("Una solicitud con JSON inválido devuelve HTTP 400", async () => {
  const response = await fetch(
    `${baseUrl}/api/v1/health`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: '{"message":'
    }
  );

  const result = await response.json();

  assert.equal(response.status, 400);
  assert.equal(result.success, false);
  assert.equal(result.error.code, "VALIDATION_ERROR");
});

// TEST-09
test("Una solicitud demasiado grande devuelve HTTP 413", async () => {
  const response = await fetch(
    `${baseUrl}/api/v1/health`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: "a".repeat(40 * 1024)
      })
    }
  );

  const result = await response.json();

  assert.equal(response.status, 413);
  assert.equal(result.success, false);
  assert.equal(result.error.code, "PAYLOAD_TOO_LARGE");
});

// TEST-10
test("La aplicación no expone el encabezado X-Powered-By", async () => {
  const response = await fetch(`${baseUrl}/api/v1/health`);

  assert.equal(
    response.headers.get("x-powered-by"),
    null
  );

  await response.json();
});