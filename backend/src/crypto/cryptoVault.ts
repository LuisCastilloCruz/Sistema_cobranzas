import crypto from "crypto";
import dotenv from "dotenv";
dotenv.config();

const KEY = Buffer.from(process.env.EMAIL_CRED_KEY_BASE64 || "", "base64");
if (KEY.length !== 32) throw new Error("EMAIL_CRED_KEY_BASE64 debe ser 32 bytes en base64");

export function encryptSecret(plain: string) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", KEY, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { enc: enc.toString("base64"), iv: iv.toString("base64"), tag: tag.toString("base64") };
}

export function decryptSecret(enc: string, iv: string, tag: string) {
  const decipher = crypto.createDecipheriv("aes-256-gcm", KEY, Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const out = Buffer.concat([decipher.update(Buffer.from(enc, "base64")), decipher.final()]);
  return out.toString("utf8");
}