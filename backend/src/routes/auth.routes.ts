import { Router } from "express";
import argon2 from "argon2";
import jwt from "jsonwebtoken";
import { prisma } from "../db";
import { config } from "../config";
import { z } from "zod";

export const authRoutes = Router();

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200)
});

authRoutes.post("/register", async (req, res, next) => {
  try {
    const body = RegisterSchema.parse(req.body);
    const passwordHash = await argon2.hash(body.password);

    const user = await prisma.user.create({
      data: { email: body.email.toLowerCase(), passwordHash, role: "admin" }
    });

    // crea settings defaults
    await prisma.emailSettings.create({ data: { userId: user.id } });

    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

authRoutes.post("/login", async (req, res, next) => {
  try {
    const body = LoginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const ok = await argon2.verify(user.passwordHash, body.password);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign(
      { userId: user.id, role: user.role, email: user.email },
      config.jwtSecret,
      { expiresIn: "8h" }
    );

    res.json({ token });
  } catch (e) {
    next(e);
  }
});