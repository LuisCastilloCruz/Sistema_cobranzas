import { prisma } from "../db";
import { encryptSecret, decryptSecret } from "../crypto/cryptoVault";
import { EmailSettingsSchema } from "../validators/emailSettings.validators";

export type EmailSettingsDTO = ReturnType<typeof EmailSettingsSchema.parse>;

export async function getEmailSettings(userId: string) {
  const row = await prisma.emailSettings.findUnique({ where: { userId } });

  if (!row) {
    // si no existe, crear defaults vacíos
    const created = await prisma.emailSettings.create({ data: { userId } });
    return mapRowToResponse(created);
  }

  return mapRowToResponse(row);
}

export async function upsertEmailSettings(userId: string, dto: EmailSettingsDTO) {
  // cifrar passwords (si vienen vacíos, igual se cifran como vacío, puedes cambiarlo si quieres)
  const pop3Enc = encryptSecret(dto.pop3.password ?? "");
  const smtpEnc = encryptSecret(dto.smtp.password ?? "");

  const saved = await prisma.emailSettings.upsert({
    where: { userId },
    create: {
      userId,
      pop3Enabled: dto.pop3.enabled,
      pop3Host: dto.pop3.host,
      pop3Port: dto.pop3.port,
      pop3Username: dto.pop3.username,
      pop3PasswordEnc: pop3Enc.enc,
      pop3PasswordIv: pop3Enc.iv,
      pop3PasswordTag: pop3Enc.tag,
      pop3Security: dto.pop3.security,
      pop3AuthMethod: dto.pop3.authMethod,
      pop3TimeoutSeconds: dto.pop3.timeoutSeconds,
      pop3Notes: dto.pop3.notes ?? "",

      smtpEnabled: dto.smtp.enabled,
      smtpHost: dto.smtp.host,
      smtpPort: dto.smtp.port,
      smtpUsername: dto.smtp.username,
      smtpPasswordEnc: smtpEnc.enc,
      smtpPasswordIv: smtpEnc.iv,
      smtpPasswordTag: smtpEnc.tag,
      smtpSecurity: dto.smtp.security,
      smtpTimeoutSeconds: dto.smtp.timeoutSeconds,

      smtpFromName: dto.smtp.fromName ?? "",
      smtpFromEmail: dto.smtp.fromEmail,
      smtpReplyTo: dto.smtp.replyTo ?? "",
      smtpNotes: dto.smtp.notes ?? ""
    },
    update: {
      pop3Enabled: dto.pop3.enabled,
      pop3Host: dto.pop3.host,
      pop3Port: dto.pop3.port,
      pop3Username: dto.pop3.username,
      pop3PasswordEnc: pop3Enc.enc,
      pop3PasswordIv: pop3Enc.iv,
      pop3PasswordTag: pop3Enc.tag,
      pop3Security: dto.pop3.security,
      pop3AuthMethod: dto.pop3.authMethod,
      pop3TimeoutSeconds: dto.pop3.timeoutSeconds,
      pop3Notes: dto.pop3.notes ?? "",

      smtpEnabled: dto.smtp.enabled,
      smtpHost: dto.smtp.host,
      smtpPort: dto.smtp.port,
      smtpUsername: dto.smtp.username,
      smtpPasswordEnc: smtpEnc.enc,
      smtpPasswordIv: smtpEnc.iv,
      smtpPasswordTag: smtpEnc.tag,
      smtpSecurity: dto.smtp.security,
      smtpTimeoutSeconds: dto.smtp.timeoutSeconds,

      smtpFromName: dto.smtp.fromName ?? "",
      smtpFromEmail: dto.smtp.fromEmail,
      smtpReplyTo: dto.smtp.replyTo ?? "",
      smtpNotes: dto.smtp.notes ?? ""
    }
  });

  return mapRowToResponse(saved);
}

export async function getDecryptedCredentials(userId: string) {
  const row = await prisma.emailSettings.findUnique({ where: { userId } });
  if (!row) throw Object.assign(new Error("Settings not found"), { statusCode: 404 });

  const pop3Pass = decryptSecret({ enc: row.pop3PasswordEnc, iv: row.pop3PasswordIv, tag: row.pop3PasswordTag });
  const smtpPass = decryptSecret({ enc: row.smtpPasswordEnc, iv: row.smtpPasswordIv, tag: row.smtpPasswordTag });

  return {
    pop3: {
      enabled: row.pop3Enabled,
      host: row.pop3Host,
      port: row.pop3Port,
      username: row.pop3Username,
      password: pop3Pass,
      security: row.pop3Security,
      authMethod: row.pop3AuthMethod,
      timeoutSeconds: row.pop3TimeoutSeconds
    },
    smtp: {
      enabled: row.smtpEnabled,
      host: row.smtpHost,
      port: row.smtpPort,
      username: row.smtpUsername,
      password: smtpPass,
      security: row.smtpSecurity,
      timeoutSeconds: row.smtpTimeoutSeconds,
      fromName: row.smtpFromName,
      fromEmail: row.smtpFromEmail,
      replyTo: row.smtpReplyTo
    }
  };
}

function mapRowToResponse(row: any) {
  // IMPORTANTE: nunca devolvemos passwords al front
  return {
    pop3: {
      enabled: row.pop3Enabled,
      host: row.pop3Host,
      port: row.pop3Port,
      username: row.pop3Username,
      password: "", // no se devuelve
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
      password: "", // no se devuelve
      security: row.smtpSecurity,
      timeoutSeconds: row.smtpTimeoutSeconds,

      fromName: row.smtpFromName,
      fromEmail: row.smtpFromEmail,
      replyTo: row.smtpReplyTo,

      testTo: "", // ui-only
      notes: row.smtpNotes
    }
  };
}