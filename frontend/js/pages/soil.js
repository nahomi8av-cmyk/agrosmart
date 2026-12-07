import {
  renderMonitoringPage,
  mountMonitoringPage
} from "./monitoring.js";

export function renderSoil() {
  return renderMonitoringPage("soil");
}

export function mountSoil(container) {
  return mountMonitoringPage(
    container,
    "soil"
  );
}