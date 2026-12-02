const statusIndicator = document.getElementById("status-indicator");
const statusTitle = document.getElementById("status-title");
const statusMessage = document.getElementById("status-message");

const serviceName = document.getElementById("service-name");
const serviceVersion = document.getElementById("service-version");
const dataSource = document.getElementById("data-source");

async function checkHealth() {
  try {
    const response = await fetch("/api/v1/health", {
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error("La API no respondió correctamente.");
    }

    const result = await response.json();

    if (!result.success || result.data?.status !== "ok") {
      throw new Error("El estado de la API no es válido.");
    }

    const data = result.data;

    statusIndicator.dataset.status = "available";
    statusTitle.textContent = "Sistema disponible";
    statusMessage.textContent = "Conexión establecida con la API.";

    serviceName.textContent = data.service;
    serviceVersion.textContent = data.version;

    const sourceLabels = {
      mock: "Simulada",
      supabase: "Supabase"
    };

    dataSource.textContent =
      sourceLabels[data.dataSource] ?? "Desconocida";
  } catch (error) {
    statusIndicator.dataset.status = "error";
    statusTitle.textContent = "Error de conexión";
    statusMessage.textContent = "No fue posible consultar la API.";

    serviceName.textContent = "—";
    serviceVersion.textContent = "—";
    dataSource.textContent = "—";

    console.error("Error al consultar el estado de la API:", error);
  }
}

checkHealth();