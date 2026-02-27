import { Router } from "express";
import { prisma } from "../db";
import { encryptSecret } from "../crypto/cryptoVault";

export const emailSettingsRoutes = Router();

const USER_ID = 1; // temporal: luego lo sacamos del JWT

emailSettingsRoutes.get("/", async (_req, res, next) => {
  try {
    const row = await prisma.emailSettings.findFirst({ where: { userId: USER_ID } });

    if (!row) {
      const created = await prisma.emailSettings.create({ data: { userId: USER_ID } });
      return res.json(toResponse(created));
    }
    return res.json(toResponse(row));
  } catch (e) {
    next(e);
  }
});

emailSettingsRoutes.put("/", async (req, res, next) => {
  try {
    const body = req.body;

    const pop3Pass = encryptSecret(body?.pop3?.password || "");
    const smtpPass = encryptSecret(body?.smtp?.password || "");

    const saved = await prisma.emailSettings.upsert({
      where: { userId: USER_ID },
      create: {
        userId: USER_ID,

        pop3Enabled: !!body.pop3.enabled,
        pop3Host: String(body.pop3.host || ""),
        pop3Port: Number(body.pop3.port || 995),
        pop3Username: String(body.pop3.username || ""),
        pop3PasswordEnc: pop3Pass.enc,
        pop3PasswordIv: pop3Pass.iv,
        pop3PasswordTag: pop3Pass.tag,
        pop3Security: body.pop3.security,
        pop3AuthMethod: body.pop3.authMethod,
        pop3TimeoutSeconds: Number(body.pop3.timeoutSeconds || 20),
        pop3Notes: String(body.pop3.notes || ""),

        smtpEnabled: !!body.smtp.enabled,
        smtpHost: String(body.smtp.host || ""),
        smtpPort: Number(body.smtp.port || 587),
        smtpUsername: String(body.smtp.username || ""),
        smtpPasswordEnc: smtpPass.enc,
        smtpPasswordIv: smtpPass.iv,
        smtpPasswordTag: smtpPass.tag,
        smtpSecurity: body.smtp.security,
        smtpTimeoutSeconds: Number(body.smtp.timeoutSeconds || 20),

        smtpFromName: String(body.smtp.fromName || ""),
        smtpFromEmail: String(body.smtp.fromEmail || ""),
        smtpReplyTo: String(body.smtp.replyTo || ""),
        smtpNotes: String(body.smtp.notes || "")
      },
      update: {
        pop3Enabled: !!body.pop3.enabled,
        pop3Host: String(body.pop3.host || ""),
        pop3Port: Number(body.pop3.port || 995),
        pop3Username: String(body.pop3.username || ""),
        pop3PasswordEnc: pop3Pass.enc,
        pop3PasswordIv: pop3Pass.iv,
        pop3PasswordTag: pop3Pass.tag,
        pop3Security: body.pop3.security,
        pop3AuthMethod: body.pop3.authMethod,
        pop3TimeoutSeconds: Number(body.pop3.timeoutSeconds || 20),
        pop3Notes: String(body.pop3.notes || ""),

        smtpEnabled: !!body.smtp.enabled,
        smtpHost: String(body.smtp.host || ""),
        smtpPort: Number(body.smtp.port || 587),
        smtpUsername: String(body.smtp.username || ""),
        smtpPasswordEnc: smtpPass.enc,
        smtpPasswordIv: smtpPass.iv,
        smtpPasswordTag: smtpPass.tag,
        smtpSecurity: body.smtp.security,
        smtpTimeoutSeconds: Number(body.smtp.timeoutSeconds || 20),

        smtpFromName: String(body.smtp.fromName || ""),
        smtpFromEmail: String(body.smtp.fromEmail || ""),
        smtpReplyTo: String(body.smtp.replyTo || ""),
        smtpNotes: String(body.smtp.notes || "")
      }
    });

    res.json(toResponse(saved));
  } catch (e) {
    next(e);
  }
});

function toResponse(row: any) {
  return {
    pop3: {
      enabled: row.pop3Enabled,
      host: row.pop3Host,
      port: row.pop3Port,
      username: row.pop3Username,
      password: "", // nunca devolvemos
      security: row.pop3Security,
      authMethod: row.pop3AuthMethod,
      timeoutSeconds: row.pop3TimeoutSeconds,
      notes: row.pop3Notes
    },
    smtp: {
      enabled: row.smtpEnabled,
      host: row.smtpHost,
      port: row.smtpPort,
      username: row.smtpUsername,
      password: "", // nunca devolvemos
      security: row.smtpSecurity,
      timeoutSeconds: row.smtpTimeoutSeconds,
      fromName: row.smtpFromName,
      fromEmail: row.smtpFromEmail,
      replyTo: row.smtpReplyTo,
      testTo: "",
      notes: row.smtpNotes
    }
  };
}