import { Prisma } from "@prisma/client";
import { HttpError } from "../utils/errorHandler";

export type StockMovementKind =
  | "INITIAL"
  | "PURCHASE"
  | "SALE"
  | "SALE_EDIT"
  | "ADJUSTMENT"
  | "ARCHIVE";

export type StockReferenceType = "PURCHASE_INVOICE" | "SALES_MEMO" | "MANUAL";

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeBatchMetrics(batch: {
  quantity: number;
  rate: number;
  gstPct: number;
  discountPct: number;
}) {
  const total_amount = roundMoney(batch.quantity * batch.rate);
  const net_pricing = roundMoney(
    batch.rate * (1 + batch.gstPct / 100 - batch.discountPct / 100)
  );
  return { total_amount, net_pricing };
}

export function formatDateYmd(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return "";
  return d.toISOString().substring(0, 10);
}

export function parseDateInput(value: unknown, fieldName: string): Date {
  const raw = String(value || "").trim();
  if (!raw) {
    throw new HttpError(400, `${fieldName} is required.`);
  }
  const parsed = new Date(raw);
  if (isNaN(parsed.getTime())) {
    throw new HttpError(400, `${fieldName} is not a valid date.`);
  }
  return parsed;
}

export async function getMedicineStockMap(
  tx: Prisma.TransactionClient | any
): Promise<Map<string, number>> {
  const grouped = await tx.batch.groupBy({
    by: ["medicineId"],
    where: { isActive: true },
    _sum: { quantity: true },
  });
  const map = new Map<string, number>();
  for (const row of grouped) {
    map.set(row.medicineId, row._sum.quantity || 0);
  }
  return map;
}

export async function recordStockMovement(
  tx: Prisma.TransactionClient,
  params: {
    batchId: string;
    userId: string;
    type: StockMovementKind;
    quantityDelta: number;
    balanceAfter: number;
    referenceType?: StockReferenceType;
    referenceId?: string;
    note?: string;
  }
) {
  return tx.stockMovement.create({
    data: {
      batchId: params.batchId,
      userId: params.userId,
      type: params.type,
      quantityDelta: params.quantityDelta,
      balanceAfter: params.balanceAfter,
      referenceType: params.referenceType || null,
      referenceId: params.referenceId || null,
      note: params.note || null,
    },
  });
}

export async function findOrCreateManufacturer(
  tx: Prisma.TransactionClient,
  rawName: string
) {
  const name = rawName.trim();
  if (!name) {
    throw new HttpError(400, "Manufacturer name is required.");
  }
  return tx.manufacturer.upsert({
    where: { name },
    update: {},
    create: { name },
  });
}

export async function findOrCreateDoctor(
  tx: Prisma.TransactionClient,
  rawName: string
) {
  const name = rawName.trim();
  if (!name) {
    throw new HttpError(400, "Doctor name is required.");
  }
  return tx.doctor.upsert({
    where: { name },
    update: {},
    create: { name },
  });
}

export async function findOrCreatePatient(
  tx: Prisma.TransactionClient,
  params: { name: string; phone: string; address?: string | null }
) {
  const name = params.name.trim();
  const phone = params.phone.trim();
  const address = params.address ? params.address.trim() : null;

  const existing = await tx.patient.findFirst({
    where: { phone, name },
  });

  if (existing) {
    if (address && address !== existing.address) {
      return tx.patient.update({
        where: { id: existing.id },
        data: { address },
      });
    }
    return existing;
  }

  return tx.patient.create({
    data: { name, phone, address },
  });
}
