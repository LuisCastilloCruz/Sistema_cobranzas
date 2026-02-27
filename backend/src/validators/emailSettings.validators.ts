import { z } from "zod";

export const SecurityMode = z.enum(["NONE", "SSL_TLS", "STARTTLS"]);
export const AuthMethod = z.enum(["AUTO", "PLAIN", "LOGIN"]);

const emailLike = z
  .string()
  .trim()
  .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Email inválido");

export const Pop3SettingsSchema = z.object({
  enabled: z.boolean(),
  host: z.string().trim(),
  port: z.number().int().min(1).max(65535),
  username: z.string().trim(),
  password: z.string(),
  security: SecurityMode,
  authMethod: AuthMethod,
  timeoutSeconds: z.number().int().min(1).max(120),
  notes: z.string().optional().default("")
});

export const SmtpSettingsSchema = z.object({
  enabled: z.boolean(),
  host: z.string().trim(),
  port: z.number().int().min(1).max(65535),
  username: z.string().trim(),
  password: z.string(),
  security: SecurityMode,
  timeoutSeconds: z.number().int().min(1).max(120),

  fromName: z.string().optional().default(""),
  fromEmail: emailLike,
  replyTo: emailLike.optional().default(""),
  testTo: emailLike.optional().default(""),
  notes: z.string().optional().default("")
});

export const EmailSettingsSchema = z.object({
  pop3: Pop3SettingsSchema,
  smtp: SmtpSettingsSchema
});