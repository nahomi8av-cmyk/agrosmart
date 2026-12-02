import { env } from "../config/env.js";
import { sendSuccess } from "../utils/responses.js";

export function getHealth(req, res) {
  const data = {
    status: "ok",
    service: "AgroSmart API",
    version: "1.0.0",
    dataSource: env.dataSource,
    timestamp: new Date().toISOString()
  };

  return sendSuccess(res, data);
}