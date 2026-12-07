import {
  renderMonitoringPage,
  mountMonitoringPage
} from "./monitoring.js";

export function renderWeather() {
  return renderMonitoringPage("weather");
}

export function mountWeather(container) {
  return mountMonitoringPage(
    container,
    "weather"
  );
}