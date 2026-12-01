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
import {
  findOrCreateDoctor,
  findOrCreatePatient,
  formatDateYmd,
  recordStockMovement,
  roundMoney,
} from "../services/inventoryService";

const router = express.Router();

const MEMO_EDIT_WINDOW_DAYS = 10;
const VALID_PAYMENT_METHODS = new Set(["CASH", "UPI", "CARD", "CREDIT"]);
const VALID_PAYMENT_STATUSES = new Set(["PAID", "PARTIAL", "DUE"]);

function isWithinEditWindow(memoDate: Date): boolean {
  const now = new Date();
  const memoUtc = Date.UTC(
    memoDate.getUTCFullYear(),
    memoDate.getUTCMonth(),
    memoDate.getUTCDate()
  );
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
    const existingMemos = await prisma.salesMemo.findMany({
      select: { memoNo: true },
    });

    let maxSeq = existingMemos.length;
    for (const m of existingMemos) {
      const match = m.memoNo.match(/(\d+)$/);
      if (match) {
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

// Get all sold items joined with SalesMemo -> Patient/Doctor and Batch -> Medicine -> Manufacturer
router.get(
  "/get-sells",
  authenticateToken,
  async (_req: AuthRequest, res: Response) => {
    try {
      const items = await prisma.salesMemoItem.findMany({
        where: { salesMemo: { isActive: true } },
        orderBy: { createdAt: "desc" },
        include: {
          batch: {
            include: {
              medicine: {
                include: { manufacturer: true },
              },
            },
          },
          salesMemo: {
            include: {
              patient: true,
              doctor: true,
            },
          },
        },
      });

      const serialized = items.map((item) => ({
        memoMasterId: item.salesMemoId,
        batchId: item.batchId,
        medicine_name: item.batch.medicine.name,
        batchNo: item.batch.batchNo,
        quantity: item.quantity,
        mrp: item.unitMrp,
        rate: item.unitRate,
        gst: item.gstPct,
        discount: item.discountPct,
        total_price: item.lineTotal,
        expiry: formatDateYmd(item.batch.expiryDate),
        pack: item.batch.medicine.pack,
        hsnCode: item.batch.medicine.hsnCode,
        mfgBy: item.batch.medicine.manufacturer?.name || "",
        createdAt: item.createdAt,
        memoPriceToMaster: {
          patient_name: item.salesMemo.patient.name,
          address: item.salesMemo.patient.address,
          memoNo: item.salesMemo.memoNo,
          memoDate: formatDateYmd(item.salesMemo.memoDate),
          grand_total: item.salesMemo.grandTotal,
        },
      }));

      res.status(200).json(serialized);
    } catch (error) {
      handleRouteError(error, res, "Server-Side Fetch Error!");
    }
  }
);

// Get all active memos joined with Patient and Doctor
router.get(
  "/get-memos",
  authenticateToken,
  async (_req: AuthRequest, res: Response) => {
    try {
      const memos = await prisma.salesMemo.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "desc" },
        include: {
          patient: true,
          doctor: true,
          items: { select: { quantity: true } },
        },
      });

      const serialized = memos.map((m) => ({
        memoMasterId: m.id,
        memoNo: m.memoNo,
        memoDate: formatDateYmd(m.memoDate),
        patient_name: m.patient.name,
        doctor_name: m.doctor.name,
        contact: m.patient.phone,
        diagnostics: m.diagnostics,
        address: m.patient.address,
        transaction_id: m.transactionRef,
        payment_method: m.paymentMethod,
        payment_status: m.paymentStatus,
        gross_amount: m.grossAmount,
        total_discount: m.totalDiscount,
        total_gst: m.totalGst,
        grand_total: m.grandTotal,
        total_quantity: m.items.reduce((acc, it) => acc + it.quantity, 0),
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
      }));

      res.status(200).json(serialized);
    } catch (error) {
      handleRouteError(error, res, "Server-Side Fetch Error!");
    }
  }
);

// Create a new customer memo, upsert Patient & Doctor, deduct Batch.quantity, and record StockMovement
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
      const transactionRef =
        String(memo_body?.transaction_id || "").trim() || null;
      const diagnostics = String(memo_body?.diagnostics || "").trim() || null;
      const address = String(memo_body?.address || "").trim() || null;

      const rawMethod = String(memo_body?.payment_method || "CASH")
        .trim()
        .toUpperCase();
      const paymentMethod = VALID_PAYMENT_METHODS.has(rawMethod)
        ? rawMethod
        : "CASH";

      const rawStatus = String(memo_body?.payment_status || "PAID")
        .trim()
        .toUpperCase();
      const paymentStatus = VALID_PAYMENT_STATUSES.has(rawStatus)
        ? rawStatus
        : "PAID";

      const items = Array.isArray(memo_body?.memo_prices)
        ? memo_body.memo_prices
        : [];

      if (!memoNo || !patient_name || !doctor_name || !contact) {
        return res.status(400).json({
          message:
            "Memo No, Patient Name, Doctor Name, and Contact are required.",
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

      const grossAmount = toNonNegativeNumber(memo_body?.gross_amount);
      const totalDiscount = toNonNegativeNumber(memo_body?.total_discount);
      const totalGst = toNonNegativeNumber(memo_body?.total_gst);
      const grandTotal = toNonNegativeNumber(memo_body?.grand_total);

      if (
        grossAmount === null ||
        totalDiscount === null ||
        totalGst === null ||
        grandTotal === null
      ) {
        return res
          .status(400)
          .json({ message: "Invalid memo totals provided." });
      }

      await prisma.$transaction(async (tx) => {
        const existedMemo = await tx.salesMemo.findUnique({
          where: { memoNo },
        });
        if (existedMemo !== null) {
          throw new HttpError(406, "Memo Already Existed!");
        }

        const resolvedItems: Array<{
          batchId: string;
          quantity: number;
          unitMrp: number;
          unitRate: number;
          gstPct: number;
          discountPct: number;
          lineTotal: number;
        }> = [];

        const requestedByBatchId = new Map<string, number>();

        for (let idx = 0; idx < items.length; idx++) {
          const pr: any = items[idx];
          const batchId = String(pr?.batchId || "").trim();
          const batchNo = String(pr?.batchNo || "").trim();
          const medicineName = String(pr?.medicine_name || "").trim();
          const quantity = toPositiveInt(pr?.quantity);
          const unitMrp = toNonNegativeNumber(pr?.mrp);
          const unitRate = toNonNegativeNumber(pr?.rate);
          const gstPct = toNonNegativeNumber(pr?.gst);
          const discountPct = toNonNegativeNumber(pr?.discount);

          if (!batchId && !batchNo) {
            throw new HttpError(
              400,
              `Item #${idx + 1} is missing a batch identifier.`
            );
          }
          if (quantity === null) {
            throw new HttpError(
              400,
              `Quantity for item #${idx + 1} must be a positive whole number.`
            );
          }
          if (
            unitMrp === null ||
            unitRate === null ||
            gstPct === null ||
            discountPct === null
          ) {
            throw new HttpError(
              400,
              `Invalid pricing values for item #${idx + 1}.`
            );
          }

          const batch = batchId
            ? await tx.batch.findUnique({
                where: { id: batchId },
                include: { medicine: { select: { name: true } } },
              })
            : await tx.batch.findFirst({
                where: {
                  batchNo,
                  isActive: true,
                  ...(medicineName ? { medicine: { name: medicineName } } : {}),
                },
                include: { medicine: { select: { name: true } } },
              });

          if (!batch || !batch.isActive) {
            throw new HttpError(
              404,
              `Batch "${batchNo || batchId}" was not found in active inventory.`
            );
          }

          const lineTotal =
            toNonNegativeNumber(pr?.total_price) ??
            roundMoney(quantity * unitMrp);

          resolvedItems.push({
            batchId: batch.id,
            quantity,
            unitMrp,
            unitRate,
            gstPct,
            discountPct,
            lineTotal,
          });

          requestedByBatchId.set(
            batch.id,
            (requestedByBatchId.get(batch.id) || 0) + quantity
          );
        }

        // Verify stock availability across all requested batches
        for (const [bId, reqQty] of requestedByBatchId.entries()) {
          const batch = await tx.batch.findUnique({
            where: { id: bId },
            include: { medicine: { select: { name: true } } },
          });
          if (!batch || batch.quantity < reqQty) {
            throw new HttpError(
              400,
              `Insufficient stock for "${batch?.medicine.name || bId}" (${
                batch?.batchNo || ""
              }): available ${batch?.quantity ?? 0}, requested ${reqQty}.`
            );
          }
        }

        const [patient, doctor] = await Promise.all([
          findOrCreatePatient(tx, {
            name: patient_name,
            phone: contact,
            address,
          }),
          findOrCreateDoctor(tx, doctor_name),
        ]);

        const createdMemo = await tx.salesMemo.create({
          data: {
            memoNo,
            memoDate: new Date(),
            patientId: patient.id,
            doctorId: doctor.id,
            createdById: req.user!.userId,
            diagnostics,
            paymentMethod,
            paymentStatus,
            transactionRef,
            grossAmount,
            totalDiscount,
            totalGst,
            grandTotal,
            isActive: true,
            items: {
              create: resolvedItems,
            },
          },
        });

        for (const [bId, reqQty] of requestedByBatchId.entries()) {
          const updated = await tx.batch.update({
            where: { id: bId },
            data: { quantity: { decrement: reqQty } },
          });

          await recordStockMovement(tx, {
            batchId: bId,
            userId: req.user!.userId,
            type: "SALE",
            quantityDelta: -reqQty,
            balanceAfter: updated.quantity,
            referenceType: "SALES_MEMO",
            referenceId: createdMemo.id,
            note: `Sales Memo ${memoNo}`,
          });
        }
      });

      res.status(201).json({ message: "Memo Created Successfully!" });
    } catch (error) {
      handleRouteError(error, res, "Something went wrong. Server Error");
    }
  }
);

// Get memo for editing (with normalized relations + availableStock per batchId)
router.get(
  "/get-edited-memo",
  isAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const memoId = String(req.query?.memoId || "").trim();
      if (!memoId) {
        return res.status(400).json({ message: "Memo number is required." });
      }

      const memo = await prisma.salesMemo.findUnique({
        where: { memoNo: memoId },
        include: {
          patient: true,
          doctor: true,
          items: {
            include: {
              batch: {
                include: {
                  medicine: { include: { manufacturer: true } },
                },
              },
            },
          },
        },
      });

      if (!memo || !memo.isActive) {
        return res.status(404).json({ message: `Memo "${memoId}" not found.` });
      }

      if (!isWithinEditWindow(memo.memoDate)) {
        return res.status(403).json({
          message: `Memos older than ${MEMO_EDIT_WINDOW_DAYS} days cannot be edited.`,
        });
      }

      res.status(200).json({
        memoMasterId: memo.id,
        memoNo: memo.memoNo,
        memoDate: formatDateYmd(memo.memoDate),
        patient_name: memo.patient.name,
        doctor_name: memo.doctor.name,
        address: memo.patient.address,
        contact: memo.patient.phone,
        diagnostics: memo.diagnostics,
        transaction_id: memo.transactionRef,
        payment_method: memo.paymentMethod,
        payment_status: memo.paymentStatus,
        total_discount: memo.totalDiscount,
        total_gst: memo.totalGst,
        total_quantity: memo.items.reduce((acc, it) => acc + it.quantity, 0),
        gross_amount: memo.grossAmount,
        grand_total: memo.grandTotal,
        memo_prices: memo.items.map((it) => ({
          batchId: it.batchId,
          medicine_name: it.batch.medicine.name,
          batchNo: it.batch.batchNo,
          quantity: it.quantity,
          availableStock: it.batch.quantity + it.quantity,
          mrp: it.unitMrp,
          rate: it.unitRate,
          discount: it.discountPct,
          gst: it.gstPct,
          total_price: it.lineTotal,
          expiry: formatDateYmd(it.batch.expiryDate),
          pack: it.batch.medicine.pack,
          hsnCode: it.batch.medicine.hsnCode,
          mfgBy: it.batch.medicine.manufacturer?.name || "",
        })),
      });
    } catch (error) {
      handleRouteError(error, res, "Server-Side Fetch Error!");
    }
  }
);

// Soft-delete memo (preserves billing audit trail)
router.delete(
  "/delete-memo",
  isAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const memoNo = String(req.body?.memoNo || "").trim();
      if (!memoNo) {
        return res.status(400).json({ message: "Memo number is required." });
      }

      const existing = await prisma.salesMemo.findUnique({ where: { memoNo } });
      if (!existing || !existing.isActive) {
        return res.status(404).json({ message: `Memo "${memoNo}" not found.` });
      }

      await prisma.salesMemo.update({
        where: { id: existing.id },
        data: { isActive: false },
      });

      res.status(200).json({ message: "Memo archived successfully!" });
    } catch (error) {
      handleRouteError(error, res, "Something went wrong. Server Error");
    }
  }
);

// Update memo atomically with batchId stock delta reconciliation & StockMovement ledger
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

    const grossAmount = toNonNegativeNumber(memo_body?.gross_amount);
    const totalDiscount = toNonNegativeNumber(memo_body?.total_discount);
    const totalGst = toNonNegativeNumber(memo_body?.total_gst);
    const grandTotal = toNonNegativeNumber(memo_body?.grand_total);

    if (
      grossAmount === null ||
      totalDiscount === null ||
      totalGst === null ||
      grandTotal === null
    ) {
      return res.status(400).json({ message: "Invalid memo totals provided." });
    }

    await prisma.$transaction(async (tx) => {
      const existingMemo = await tx.salesMemo.findUnique({
        where: { memoNo },
        include: { items: true },
      });

      if (!existingMemo || !existingMemo.isActive) {
        throw new HttpError(404, `Memo "${memoNo}" not found.`);
      }

      if (!isWithinEditWindow(existingMemo.memoDate)) {
        throw new HttpError(
          403,
          `Memos older than ${MEMO_EDIT_WINDOW_DAYS} days cannot be edited.`
        );
      }

      const oldQtyByBatchId = new Map<string, number>();
      for (const oldItem of existingMemo.items) {
        oldQtyByBatchId.set(
          oldItem.batchId,
          (oldQtyByBatchId.get(oldItem.batchId) || 0) + oldItem.quantity
        );
      }

      const newQtyByBatchId = new Map<string, number>();
      const normalizedItems: Array<{
        batchId: string;
        quantity: number;
        unitMrp: number;
        unitRate: number;
        gstPct: number;
        discountPct: number;
        lineTotal: number;
      }> = [];

      for (let idx = 0; idx < rawItems.length; idx++) {
        const item: any = rawItems[idx];
        const batchId = String(item?.batchId || "").trim();
        const batchNo = String(item?.batchNo || "").trim();
        const medicineName = String(item?.medicine_name || "").trim();
        const quantity = toPositiveInt(item?.quantity);

        if (!batchId && !batchNo) {
          throw new HttpError(
            400,
            `Item #${idx + 1} is missing batch identifier.`
          );
        }
        if (quantity === null) {
          throw new HttpError(
            400,
            `Quantity for item #${idx + 1} must be a positive whole number.`
          );
        }

        const batch = batchId
          ? await tx.batch.findUnique({ where: { id: batchId } })
          : await tx.batch.findFirst({
              where: {
                batchNo,
                ...(medicineName ? { medicine: { name: medicineName } } : {}),
              },
            });

        if (!batch) {
          throw new HttpError(
            404,
            `Batch "${batchNo || batchId}" was not found.`
          );
        }

        const unitMrp = toNonNegativeNumber(item?.mrp) ?? batch.mrp;
        const unitRate = toNonNegativeNumber(item?.rate) ?? batch.rate;
        const gstPct = toNonNegativeNumber(item?.gst) ?? batch.gstPct;
        const discountPct =
          toNonNegativeNumber(item?.discount) ?? batch.discountPct;
        const lineTotal =
          toNonNegativeNumber(item?.total_price) ??
          roundMoney(quantity * unitMrp);

        normalizedItems.push({
          batchId: batch.id,
          quantity,
          unitMrp,
          unitRate,
          gstPct,
          discountPct,
          lineTotal,
        });

        newQtyByBatchId.set(
          batch.id,
          (newQtyByBatchId.get(batch.id) || 0) + quantity
        );
      }

      // Reconcile stock delta per batchId (delta = oldQty - newQty)
      const allBatchIds = new Set<string>([
        ...oldQtyByBatchId.keys(),
        ...newQtyByBatchId.keys(),
      ]);

      for (const bId of allBatchIds) {
        const oldQty = oldQtyByBatchId.get(bId) || 0;
        const newQty = newQtyByBatchId.get(bId) || 0;
        const delta = oldQty - newQty;
        if (delta === 0) continue;

        const batch = await tx.batch.findUnique({
          where: { id: bId },
          include: { medicine: { select: { name: true } } },
        });
        if (!batch) {
          throw new HttpError(404, `Batch "${bId}" no longer exists.`);
        }

        const nextQty = batch.quantity + delta;
        if (nextQty < 0) {
          throw new HttpError(
            400,
            `Insufficient stock for "${batch.medicine.name}" (${batch.batchNo}): maximum allowed quantity is ${
              batch.quantity + oldQty
            }.`
          );
        }

        await tx.batch.update({
          where: { id: bId },
          data: { quantity: nextQty },
        });

        await recordStockMovement(tx, {
          batchId: bId,
          userId: req.user!.userId,
          type: "SALE_EDIT",
          quantityDelta: delta,
          balanceAfter: nextQty,
          referenceType: "SALES_MEMO",
          referenceId: existingMemo.id,
          note: `Edited Sales Memo ${memoNo}`,
        });
      }

      const [patient, doctor] = await Promise.all([
        findOrCreatePatient(tx, {
          name: patient_name,
          phone: contact,
          address: String(memo_body?.address || "").trim() || null,
        }),
        findOrCreateDoctor(tx, doctor_name),
      ]);

      await tx.salesMemoItem.deleteMany({
        where: { salesMemoId: existingMemo.id },
      });

      await tx.salesMemo.update({
        where: { id: existingMemo.id },
        data: {
          patientId: patient.id,
          doctorId: doctor.id,
          diagnostics: String(memo_body?.diagnostics || "").trim() || null,
          transactionRef: String(memo_body?.transaction_id || "").trim() || null,
          grossAmount,
          totalDiscount,
          totalGst,
          grandTotal,
          items: {
            create: normalizedItems,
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
