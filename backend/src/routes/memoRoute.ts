import express, { Response } from "express";
import { prisma } from "../db";
import { memoEditInput, MemoMasterType } from "../shared/types";
import { authenticateToken, isAdmin, AuthRequest } from "../middleware/auth";
import {
  handleRouteError,
  HttpError,
  isValidPhoneString,
  toNonNegativeNumber,
  toPositiveInt,
} from "../utils/errorHandler";

const router = express.Router();

const MEMO_EDIT_WINDOW_DAYS = 10;

function isWithinEditWindow(memoDateStr: string): boolean {
  if (!memoDateStr) return true;
  const parts = memoDateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return true;
  }
  const [y, m, d] = parts;
  const memoUtc = Date.UTC(y, m - 1, d);
  const now = new Date();
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const diffDays = Math.floor((todayUtc - memoUtc) / (24 * 60 * 60 * 1000));
  return diffDays <= MEMO_EDIT_WINDOW_DAYS;
}

// Get next collision-free memo counter
router.get("/", authenticateToken, async (_req: AuthRequest, res: Response) => {
  try {
    const existingMemos = await prisma.memo_master.findMany({
      select: { memoNo: true },
    });

    // Compute a counter strictly greater than both total count and any trailing numeric suffix
    let maxSeq = existingMemos.length;
    for (const m of existingMemos) {
      const match = m.memoNo.match(/(\d+)$/);
      if (match) {
        // Memo format is <PREFIX><YY><MM><SEQ>; extract sequence after YYMM (4 digits) if present
        const digits = match[1];
        if (digits.length > 4) {
          const seq = Number(digits.slice(4));
          if (Number.isFinite(seq) && seq >= maxSeq) {
            maxSeq = seq + 1;
          }
        }
      }
    }

    res.status(200).json({ message: "Counted!", memoCount: maxSeq });
  } catch (error) {
    handleRouteError(error, res, "Server-Side Fetch Error!");
  }
});

// Get all memo sells
router.get(
  "/get-sells",
  authenticateToken,
  async (_req: AuthRequest, res: Response) => {
    try {
      const sells = await prisma.memo_prices.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          memoPriceToMaster: true,
        },
      });
      res.status(200).json(sells);
    } catch (error) {
      handleRouteError(error, res, "Server-Side Fetch Error!");
    }
  }
);

// Get all memos
router.get(
  "/get-memos",
  authenticateToken,
  async (_req: AuthRequest, res: Response) => {
    try {
      const memos = await prisma.memo_master.findMany({
        orderBy: { createdAt: "desc" },
      });
      res.status(200).json(memos);
    } catch (error) {
      handleRouteError(error, res, "Server-Side Fetch Error!");
    }
  }
);

// Add new customer memo and atomically deduct batch + inventory stock
router.post(
  "/add-new-memo",
  authenticateToken,
  async (req: AuthRequest, res: Response) => {
    try {
      const memo_body: MemoMasterType = req.body;

      const memoNo = String(memo_body?.memoNo || "").trim();
      const patient_name = String(memo_body?.patient_name || "").trim();
      const doctor_name = String(memo_body?.doctor_name || "").trim();
      const contact = String(memo_body?.contact ?? "").trim();
      const transaction_id = String(memo_body?.transaction_id || "").trim() || null;
      const diagnostics = String(memo_body?.diagnostics || "").trim() || null;
      const address = String(memo_body?.address || "").trim() || null;
      const items = Array.isArray(memo_body?.memo_prices)
        ? memo_body.memo_prices
        : [];

      if (!memoNo || !patient_name || !doctor_name || !contact) {
        return res.status(400).json({
          message: "Memo No, Patient Name, Doctor Name, and Contact are required.",
        });
      }

      if (!isValidPhoneString(contact)) {
        return res.status(400).json({
          message: "Please enter a valid 10-15 digit contact number.",
        });
      }

      if (items.length === 0) {
        return res.status(400).json({
          message: "Please select at least one medicine for the memo.",
        });
      }

      const gross_amount = toNonNegativeNumber(memo_body?.gross_amount);
      const total_discount = toNonNegativeNumber(memo_body?.total_discount);
      const total_gst = toNonNegativeNumber(memo_body?.total_gst);
      const grand_total = toNonNegativeNumber(memo_body?.grand_total);

      if (
        gross_amount === null ||
        total_discount === null ||
        total_gst === null ||
        grand_total === null
      ) {
        return res.status(400).json({ message: "Invalid memo totals provided." });
      }

      const normalizedItems = items.map((pr: any, idx: number) => {
        const medicine_name = String(pr?.medicine_name || "").trim();
        const batchNo = String(pr?.batchNo || "").trim();
        const expiry = String(pr?.expiry || "").trim();
        const pack = String(pr?.pack || "").trim();
        const mfgBy = String(pr?.mfgBy || "").trim();
        const hsnCode =
          pr?.hsnCode !== undefined && pr?.hsnCode !== null && String(pr.hsnCode).trim() !== ""
            ? String(pr.hsnCode).trim()
            : null;
        const quantity = toPositiveInt(pr?.quantity);
        const mrp = toNonNegativeNumber(pr?.mrp);
        const rate = toNonNegativeNumber(pr?.rate);
        const gst = toNonNegativeNumber(pr?.gst);
        const discount = toNonNegativeNumber(pr?.discount);

        if (!medicine_name || !batchNo) {
          throw new HttpError(
            400,
            `Item #${idx + 1} is missing medicine name or batch number.`
          );
        }
        if (quantity === null) {
          throw new HttpError(
            400,
            `Quantity for "${medicine_name}" (${batchNo}) must be a positive whole number.`
          );
        }
        if (mrp === null || rate === null || gst === null || discount === null) {
          throw new HttpError(
            400,
            `Invalid pricing values for "${medicine_name}" (${batchNo}).`
          );
        }

        const total_price =
          toNonNegativeNumber(pr?.total_price) ??
          Math.round(quantity * mrp * 100) / 100;

        return {
          medicine_name,
          batchNo,
          quantity,
          expiry,
          pack,
          hsnCode,
          mfgBy,
          mrp,
          rate,
          gst,
          discount,
          total_price,
        };
      });

      const total_quantity = normalizedItems.reduce(
        (acc, it) => acc + it.quantity,
        0
      );

      // Aggregate requested quantity per batchNo so duplicate selections can't bypass stock checks
      const requestedByBatch = new Map<string, number>();
      for (const item of normalizedItems) {
        requestedByBatch.set(
          item.batchNo,
          (requestedByBatch.get(item.batchNo) || 0) + item.quantity
        );
      }

      const memoDate = new Date().toISOString().substring(0, 10);

      await prisma.$transaction(async (tx) => {
        const existedMemo = await tx.memo_master.findUnique({
          where: { memoNo },
        });
        if (existedMemo !== null) {
          throw new HttpError(406, "Memo Already Existed!");
        }

        // Verify batch existence and sufficient stock for every requested batch
        const batchRecords = new Map<
          string,
          {
            quantity: number;
            rate: number;
            total_amount: number;
            medicineId: string;
            medicineStock: number;
          }
        >();

        for (const [batchNo, reqQty] of requestedByBatch.entries()) {
          const batch = await tx.batches.findUnique({
            where: { batchNo },
            include: {
              batchToMedicine: {
                select: { medicineId: true, medicine_name: true, total_stock: true },
              },
            },
          });

          if (!batch) {
            throw new HttpError(
              404,
              `Batch "${batchNo}" was not found in inventory.`
            );
          }

          if (batch.quantity < reqQty) {
            throw new HttpError(
              400,
              `Insufficient stock for "${batch.batchToMedicine.medicine_name}" (${batchNo}): available ${batch.quantity}, requested ${reqQty}.`
            );
          }

          batchRecords.set(batchNo, {
            quantity: batch.quantity,
            rate: batch.rate,
            total_amount: batch.total_amount,
            medicineId: batch.medicineId,
            medicineStock: batch.batchToMedicine.total_stock,
          });
        }

        await tx.memo_master.create({
          data: {
            memoNo,
            patient_name,
            doctor_name,
            contact,
            transaction_id,
            diagnostics,
            address,
            gross_amount,
            total_discount,
            total_gst,
            grand_total,
            total_quantity,
            memoDate,
            memo_prices: {
              create: normalizedItems,
            },
          },
        });

        // Track cumulative stock decrement per medicineId
        const medicineDecrements = new Map<string, number>();

        for (const [batchNo, reqQty] of requestedByBatch.entries()) {
          const rec = batchRecords.get(batchNo)!;
          const nextBatchQty = Math.max(0, rec.quantity - reqQty);
          const nextBatchAmount = Math.max(
            0,
            Math.round((rec.total_amount - reqQty * rec.rate) * 100) / 100
          );

          await tx.batches.update({
            where: { batchNo },
            data: {
              quantity: nextBatchQty,
              total_amount: nextBatchAmount,
            },
          });

          medicineDecrements.set(
            rec.medicineId,
            (medicineDecrements.get(rec.medicineId) || 0) + reqQty
          );
        }

        for (const [medicineId, decQty] of medicineDecrements.entries()) {
          const inv = await tx.inventory.findUnique({
            where: { medicineId },
            select: { total_stock: true },
          });
          if (inv) {
            await tx.inventory.update({
              where: { medicineId },
              data: { total_stock: Math.max(0, inv.total_stock - decQty) },
            });
          }
        }
      });

      res.status(201).json({ message: "Memo Created Successfully!" });
    } catch (error) {
      handleRouteError(error, res, "Something went wrong. Server Error");
    }
  }
);

// Get the memo that needs to be edited
router.get(
  "/get-edited-memo",
  isAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const memoId = String(req.query?.memoId || "").trim();
      if (!memoId) {
        return res.status(400).json({ message: "Memo number is required." });
      }

      const memo = await prisma.memo_master.findUnique({
        where: { memoNo: memoId },
        select: {
          memoNo: true,
          memoDate: true,
          patient_name: true,
          doctor_name: true,
          address: true,
          contact: true,
          diagnostics: true,
          transaction_id: true,
          total_discount: true,
          total_gst: true,
          total_quantity: true,
          gross_amount: true,
          grand_total: true,
          memo_prices: {
            select: {
              medicine_name: true,
              batchNo: true,
              quantity: true,
              mrp: true,
              rate: true,
              discount: true,
              gst: true,
              total_price: true,
              expiry: true,
              pack: true,
              hsnCode: true,
              mfgBy: true,
            },
          },
        },
      });

      if (!memo) {
        return res.status(404).json({ message: `Memo "${memoId}" not found.` });
      }

      if (!isWithinEditWindow(memo.memoDate)) {
        return res.status(403).json({
          message: `Memos older than ${MEMO_EDIT_WINDOW_DAYS} days cannot be edited.`,
        });
      }

      const batchLookups = await Promise.all(
        memo.memo_prices.map(async (item) => {
          const batch = await prisma.batches.findUnique({
            where: { batchNo: item.batchNo },
            select: { batchNo: true, quantity: true },
          });
          return { item, batch };
        })
      );

      if (batchLookups.some((entry) => !entry.batch)) {
        return res.status(409).json({
          message:
            "Memo cannot be updated because one or more medicine batches were removed!",
        });
      }

      res.status(200).json({
        ...memo,
        memo_prices: batchLookups.map(({ item, batch }) => ({
          ...item,
          availableStock: (batch?.quantity || 0) + item.quantity,
        })),
      });
    } catch (error) {
      handleRouteError(error, res, "Server-Side Fetch Error!");
    }
  }
);

// Delete memo
router.delete(
  "/delete-memo",
  isAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const memoNo = String(req.body?.memoNo || "").trim();
      if (!memoNo) {
        return res.status(400).json({ message: "Memo number is required." });
      }

      await prisma.memo_master.delete({
        where: { memoNo },
      });

      res.status(200).json({ message: "Memo is deleted!" });
    } catch (error) {
      handleRouteError(error, res, "Something went wrong. Server Error");
    }
  }
);

// Update memo atomically with accurate stock reconciliation
router.put("/set-memo", isAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const memo_body: memoEditInput = req.body;
    const memoNo = String(memo_body?.memoNo || "").trim();

    if (!memoNo) {
      return res.status(400).json({ message: "Memo number is required." });
    }

    const patient_name = String(memo_body?.patient_name || "").trim();
    const doctor_name = String(memo_body?.doctor_name || "").trim();
    const contact = String(memo_body?.contact ?? "").trim();

    if (!patient_name || !doctor_name || !contact) {
      return res.status(400).json({
        message: "Patient Name, Doctor Name, and Contact are required.",
      });
    }

    if (!isValidPhoneString(contact)) {
      return res.status(400).json({
        message: "Please enter a valid 10-15 digit contact number.",
      });
    }

    const rawItems = Array.isArray(memo_body?.memo_prices)
      ? memo_body.memo_prices
      : [];

    if (rawItems.length === 0) {
      return res.status(400).json({
        message: "At least one medicine must remain in the memo.",
      });
    }

    const gross_amount = toNonNegativeNumber(memo_body?.gross_amount);
    const total_discount = toNonNegativeNumber(memo_body?.total_discount);
    const total_gst = toNonNegativeNumber(memo_body?.total_gst);
    const grand_total = toNonNegativeNumber(memo_body?.grand_total);

    if (
      gross_amount === null ||
      total_discount === null ||
      total_gst === null ||
      grand_total === null
    ) {
      return res.status(400).json({ message: "Invalid memo totals provided." });
    }

    await prisma.$transaction(async (tx) => {
      const existingMemo = await tx.memo_master.findUnique({
        where: { memoNo },
        include: { memo_prices: true },
      });

      if (!existingMemo) {
        throw new HttpError(404, `Memo "${memoNo}" not found.`);
      }

      if (!isWithinEditWindow(existingMemo.memoDate)) {
        throw new HttpError(
          403,
          `Memos older than ${MEMO_EDIT_WINDOW_DAYS} days cannot be edited.`
        );
      }

      // Old quantities by batchNo
      const oldQtyByBatch = new Map<string, number>();
      for (const oldItem of existingMemo.memo_prices) {
        oldQtyByBatch.set(
          oldItem.batchNo,
          (oldQtyByBatch.get(oldItem.batchNo) || 0) + oldItem.quantity
        );
      }

      // Normalize incoming items and fill missing metadata from batch/inventory if needed
      const newQtyByBatch = new Map<string, number>();
      const normalizedPrices: Array<{
        medicine_name: string;
        batchNo: string;
        quantity: number;
        mrp: number;
        rate: number;
        gst: number;
        discount: number;
        total_price: number;
        expiry: string;
        pack: string;
        hsnCode: string | null;
        mfgBy: string;
      }> = [];

      for (let idx = 0; idx < rawItems.length; idx++) {
        const item: any = rawItems[idx];
        const batchNo = String(item?.batchNo || "").trim();
        const quantity = toPositiveInt(item?.quantity);

        if (!batchNo) {
          throw new HttpError(400, `Item #${idx + 1} is missing batch number.`);
        }
        if (quantity === null) {
          throw new HttpError(
            400,
            `Quantity for batch "${batchNo}" must be a positive whole number.`
          );
        }

        const batch = await tx.batches.findUnique({
          where: { batchNo },
          include: { batchToMedicine: true },
        });
        if (!batch) {
          throw new HttpError(
            409,
            `Memo cannot be updated because batch "${batchNo}" no longer exists!`
          );
        }

        const mrp = toNonNegativeNumber(item?.mrp) ?? batch.mrp;
        const rate = toNonNegativeNumber(item?.rate) ?? batch.rate;
        const gst = toNonNegativeNumber(item?.gst) ?? batch.gst;
        const discount = toNonNegativeNumber(item?.discount) ?? batch.discount;
        const total_price =
          toNonNegativeNumber(item?.total_price) ??
          Math.round(quantity * mrp * 100) / 100;

        normalizedPrices.push({
          medicine_name:
            String(item?.medicine_name || "").trim() ||
            batch.batchToMedicine.medicine_name,
          batchNo,
          quantity,
          mrp,
          rate,
          gst,
          discount,
          total_price,
          expiry: String(item?.expiry || "").trim() || batch.expiry,
          pack: String(item?.pack || "").trim() || batch.batchToMedicine.pack,
          hsnCode:
            item?.hsnCode !== undefined && item?.hsnCode !== null
              ? String(item.hsnCode)
              : batch.batchToMedicine.hsnCode !== null
              ? String(batch.batchToMedicine.hsnCode)
              : null,
          mfgBy: String(item?.mfgBy || "").trim() || batch.batchToMedicine.mfgBy,
        });

        newQtyByBatch.set(batchNo, (newQtyByBatch.get(batchNo) || 0) + quantity);
      }

      // Compute stock delta for every affected batch (delta = oldQty - newQty)
      // Positive delta => return stock to inventory; negative delta => deduct additional stock
      const allAffectedBatches = new Set<string>([
        ...oldQtyByBatch.keys(),
        ...newQtyByBatch.keys(),
      ]);

      const medicineStockDelta = new Map<string, number>();

      for (const batchNo of allAffectedBatches) {
        const oldQty = oldQtyByBatch.get(batchNo) || 0;
        const newQty = newQtyByBatch.get(batchNo) || 0;
        const delta = oldQty - newQty;
        if (delta === 0) continue;

        const batch = await tx.batches.findUnique({
          where: { batchNo },
          include: { batchToMedicine: { select: { medicine_name: true } } },
        });
        if (!batch) {
          throw new HttpError(
            409,
            `Memo cannot be updated because batch "${batchNo}" no longer exists!`
          );
        }

        const nextBatchQty = batch.quantity + delta;
        if (nextBatchQty < 0) {
          throw new HttpError(
            400,
            `Insufficient stock for "${batch.batchToMedicine.medicine_name}" (${batchNo}): maximum allowed quantity is ${
              batch.quantity + oldQty
            }.`
          );
        }

        const nextBatchAmount = Math.max(
          0,
          Math.round((batch.total_amount + delta * batch.rate) * 100) / 100
        );

        await tx.batches.update({
          where: { batchNo },
          data: {
            quantity: nextBatchQty,
            total_amount: nextBatchAmount,
          },
        });

        medicineStockDelta.set(
          batch.medicineId,
          (medicineStockDelta.get(batch.medicineId) || 0) + delta
        );
      }

      for (const [medicineId, delta] of medicineStockDelta.entries()) {
        const inv = await tx.inventory.findUnique({
          where: { medicineId },
          select: { total_stock: true },
        });
        if (inv) {
          await tx.inventory.update({
            where: { medicineId },
            data: { total_stock: Math.max(0, inv.total_stock + delta) },
          });
        }
      }

      const total_quantity = normalizedPrices.reduce(
        (acc, it) => acc + it.quantity,
        0
      );

      await tx.memo_prices.deleteMany({
        where: { memoMasterId: existingMemo.memoMasterId },
      });

      await tx.memo_master.update({
        where: { memoMasterId: existingMemo.memoMasterId },
        data: {
          patient_name,
          doctor_name,
          contact,
          transaction_id: String(memo_body?.transaction_id || "").trim() || null,
          diagnostics: String(memo_body?.diagnostics || "").trim() || null,
          address: String(memo_body?.address || "").trim() || null,
          gross_amount,
          total_discount,
          total_gst,
          grand_total,
          total_quantity,
          memo_prices: {
            create: normalizedPrices,
          },
        },
      });
    });

    res.status(200).json({ message: "Memo Updated Successfully!" });
  } catch (error) {
    handleRouteError(error, res, "Something went wrong. Server Error");
  }
});

export default router;
