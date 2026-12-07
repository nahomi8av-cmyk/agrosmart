import {
  renderPageShell
} from "../components/page-shell.js";

import {
  renderChatbot,
  mountChatbot
} from "../components/chatbot.js";

export function renderChatbotPage() {
  return renderPageShell({
    title: "AgroBot",

    description:
      "Consulta tus mediciones y comprende las condiciones de tu planta con ayuda del asistente inteligente.",

    content: `
      <div class="agrobot-page">
        ${renderChatbot()}
      </div>
    `
  });
}

export function mountChatbotPage(container) {
  return mountChatbot(container);
}