import { NextFunction, Request, Response } from "express";

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  console.error("❌ ERROR:", err);
  const status = err?.statusCode ?? 500;
  const msg = err?.message ?? "Internal Server Error";
  res.status(status).json({ error: msg });
}