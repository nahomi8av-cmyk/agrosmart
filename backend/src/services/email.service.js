import nodemailer from "nodemailer";

import {
  buildDailyReportEmail
} from "../templates/daily-report.template.js";

// ========================================
// ERRORES DEL SERVICIO
// ========================================

export class EmailError extends Error {
  constructor(code, message) {
    super(message);

    this.name = "EmailError";
    this.code = code;
  }
}

// ========================================
// VALIDACIÓN DE CONFIGURACIÓN
// ========================================

function isValidEmail(value) {
  return (
    typeof value === "string" &&
    /^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/.test(value)
  );
}

// ========================================
// SERVICIO DE CORREO
// ========================================

export function createEmailService({
  enabled = false,
  user = "",
  appPassword = "",
  recipient = "",

  timezone = "America/Mexico_City",
  timeoutMs = 15000,

  transportFactory = (options) =>
    nodemailer.createTransport(options),

  nowFn = () => new Date()
} = {}) {
  if (
    typeof enabled !== "boolean" ||
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs <= 0 ||
    typeof transportFactory !== "function" ||
    typeof nowFn !== "function"
  ) {
    throw new TypeError(
      "La configuración del servicio de correo no es válida."
    );
  }

  // Validar la zona horaria.
  new Intl.DateTimeFormat("es-MX", {
    timeZone: timezone
  });

  let transporter = null;

  const configured =
    isValidEmail(user) &&
    isValidEmail(recipient) &&
    typeof appPassword === "string" &&
    appPassword.trim().length > 0;

  // ========================================
  // DISPONIBILIDAD DEL SERVICIO
  // ========================================

  function assertAvailable() {
    if (!enabled) {
      throw new EmailError(
        "EMAIL_DISABLED",
        "El servicio de correo electrónico no está habilitado."
      );
    }

    if (!configured) {
      throw new EmailError(
        "EMAIL_SEND_ERROR",
        "El servicio de correo electrónico no está configurado correctamente."
      );
    }
  }

  // ========================================
  // TRANSPORTE SMTP
  // ========================================

  function getTransporter() {
    if (transporter === null) {
      transporter = transportFactory({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,

        auth: {
          user,
          pass: appPassword
        },

        connectionTimeout: timeoutMs,
        greetingTimeout: timeoutMs,
        socketTimeout: timeoutMs,
        dnsTimeout: timeoutMs,

        disableFileAccess: true,
        disableUrlAccess: true,

        logger: false,
        debug: false
      });
    }

    return transporter;
  }

  // ========================================
  // ENVIAR REPORTE
  // ========================================

  async function sendDailyReport(report) {
    assertAvailable();

    if (
      !report?.data ||
      report.data.reportType !== "daily"
    ) {
      throw new TypeError(
        "El reporte proporcionado no es válido."
      );
    }

    const message = buildDailyReportEmail({
      report,
      timezone
    });

    let result;

    try {
      result = await getTransporter().sendMail({
        from: {
          name: "AgroSmart",
          address: user
        },

        // Utilizar exclusivamente el destinatario
        // configurado en el backend.
        to: recipient,

        subject: message.subject,
        text: message.text,
        html: message.html
      });
    } catch {
      // No exponer detalles privados de SMTP.
      throw new EmailError(
        "EMAIL_SEND_ERROR",
        "No fue posible enviar el reporte por correo electrónico."
      );
    }

    // ========================================
    // VERIFICAR ACEPTACIÓN DEL MENSAJE
    // ========================================

    const accepted =
      Array.isArray(result?.accepted) &&
      result.accepted.some(
        (address) =>
          typeof address === "string" &&
          address.toLowerCase() ===
            recipient.toLowerCase()
      );

    if (!accepted) {
      throw new EmailError(
        "EMAIL_SEND_ERROR",
        "El proveedor de correo no aceptó el mensaje."
      );
    }

    return {
      deliveryStatus: "accepted",
      acceptedAt: nowFn().toISOString()
    };
  }

  return Object.freeze({
    enabled,
    assertAvailable,
    sendDailyReport
  });
}