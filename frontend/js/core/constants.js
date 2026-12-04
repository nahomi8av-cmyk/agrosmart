export const APP_NAME = "AgroSmart";

export const DEFAULT_ROUTE = "/dashboard";

export const NAVIGATION_GROUPS = [
  {
    label: "Monitoreo",
    items: [
      {
        id: "dashboard",
        path: "/dashboard",
        label: "Dashboard",
        icon: "layout-dashboard"
      },
      {
        id: "soil",
        path: "/soil",
        label: "Estación de suelo",
        icon: "sprout"
      },
      {
        id: "weather",
        path: "/weather",
        label: "Estación meteorológica",
        icon: "cloud-sun"
      },
      {
        id: "history",
        path: "/history",
        label: "Historial",
        icon: "chart-no-axes-combined"
      }
    ]
  },
  {
    label: "Inteligencia artificial",
    items: [
      {
        id: "alerts",
        path: "/alerts",
        label: "Alertas y recomendaciones",
        icon: "triangle-alert"
      },
      {
        id: "chatbot",
        path: "/chatbot",
        label: "AgroBot",
        icon: "bot-message-square"
      },
      {
        id: "reports",
        path: "/reports",
        label: "Reportes",
        icon: "file-chart-column"
      }
    ]
  }
];

export const NAVIGATION_ITEMS =
  NAVIGATION_GROUPS.flatMap((group) =>
    group.items.map((item) => ({
      ...item,
      group: group.label
    }))
  );

export const DATA_SOURCE_LABELS = Object.freeze({
  mock: "Modo simulación",
  supabase: "Fuente Supabase"
});

export const HEALTH_TIMEOUT_MS = 5000;