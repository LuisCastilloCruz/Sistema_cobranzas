import nodemailer from "nodemailer";

type SecurityMode = "NONE" | "SSL_TLS" | "STARTTLS";

export async function testSmtp(input: {
  host: string;
  port: number;
  security: SecurityMode;
  username: string;
  password: string;
  timeoutSeconds: number;
  fromName?: string;
  fromEmail: string;
  replyTo?: string;
  to: string;
}) {
  const secure = input.security === "SSL_TLS"; // 465 típico
  const requireTLS = input.security === "STARTTLS";

  const transporter = nodemailer.createTransport({
    host: input.host,
    port: input.port,
    secure,
    auth: { user: input.username, pass: input.password },
    connectionTimeout: input.timeoutSeconds * 1000,
    greetingTimeout: input.timeoutSeconds * 1000,
    socketTimeout: input.timeoutSeconds * 1000,
    tls: requireTLS ? { rejectUnauthorized: true } : undefined
  });

  // verifica handshake/auth
  await transporter.verify();

  // envía correo de prueba
  const from = input.fromName ? `"${input.fromName}" <${input.fromEmail}>` : input.fromEmail;

  const info = await transporter.sendMail({
    from,
    to: input.to,
    replyTo: input.replyTo || undefined,
    subject: "✅ Prueba SMTP - Configuración correcta",
    text: "Este es un correo de prueba enviado desde tu sistema."
  });

  return { messageId: info.messageId };
}