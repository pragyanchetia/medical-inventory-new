import { Response } from "express";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "HttpError";
  }
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function toPositiveInt(value: unknown): number | null {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

export function toNonNegativeNumber(value: unknown): number | null {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

export function isValidPhoneString(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

export function handleRouteError(
  error: any,
  res: Response,
  fallbackMessage: string
): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({ message: error.message });
    return;
  }

  // Known Prisma Client error codes
  if (error && typeof error.code === "string") {
    if (error.code === "P2002") {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.join(", ")
        : error.meta?.target || "field";
      res
        .status(409)
        .json({ message: `A record with this ${target} already exists.` });
      return;
    }
    if (error.code === "P2025") {
      res.status(404).json({ message: "Requested record was not found." });
      return;
    }
    if (error.code === "P2003") {
      res.status(400).json({
        message: "Operation failed due to a missing or referenced record.",
      });
      return;
    }
  }

  console.error(fallbackMessage, error);
  res.status(500).json({ message: fallbackMessage });
}
