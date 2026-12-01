import express, { Response } from "express";
import { prisma } from "../db";
import { MedicineInput } from "../shared/types";
import { authenticateToken, isAdmin, AuthRequest } from "../middleware/auth";
import {
  handleRouteError,
  HttpError,
  toNonNegativeNumber,
  toPositiveInt,
} from "../utils/errorHandler";
import {
  computeBatchMetrics,
  findOrCreateManufacturer,
  formatDateYmd,
  getMedicineStockMap,
  parseDateInput,
  recordStockMovement,
} from "../services/inventoryService";

const router = express.Router();

function serializeBatch(
  batch: any,
  stockMap: Map<string, number>
) {
  const { total_amount, net_pricing } = computeBatchMetrics(batch);
  return {
    batchId: batch.id,
    batchNo: batch.batchNo,
    quantity: batch.quantity,
    location: batch.location,
    mrp: batch.mrp,
    rate: batch.rate,
    gst: batch.gstPct,
    discount: batch.discountPct,
    total_amount,
    net_pricing,
    expiry: formatDateYmd(batch.expiryDate),
    batchToMedicine: {
      medicineId: batch.medicine.id,
      medicine_name: batch.medicine.name,
      medicine_type: batch.medicine.category,
      pack: batch.medicine.pack,
      hsnCode: batch.medicine.hsnCode,
      mfgBy: batch.medicine.manufacturer?.name || "",
      mkdBy: batch.medicine.marketerName,
      total_stock: stockMap.get(batch.medicineId) ?? batch.quantity,
    },
  };
}

// Get all active medicine batches with derived stock & totals
router.get(
  "/get-all-med",
  authenticateToken,
  async (_req: AuthRequest, res: Response) => {
    try {
      const [batches, stockMap] = await Promise.all([
        prisma.batch.findMany({
          where: { isActive: true },
          orderBy: { createdAt: "desc" },
          include: {
            medicine: {
              include: { manufacturer: true },
            },
          },
        }),
        getMedicineStockMap(prisma),
      ]);

      res.json(batches.map((b) => serializeBatch(b, stockMap)));
    } catch (error) {
      handleRouteError(error, res, "Server Error On Fetching Medicines!");
    }
  }
);

// Add/create new medicine or new batch for existing medicine (with INITIAL StockMovement)
router.post(
  "/add-new-med",
  authenticateToken,
  async (req: AuthRequest, res: Response) => {
    try {
      const newMedicine: MedicineInput = req.body;

      const medicine_name = String(newMedicine?.medicine_name || "").trim();
      const rawType = String(newMedicine?.medicine_type || "").trim();
      const category = rawType && rawType.toUpperCase() !== "NULL" ? rawType : null;
      const pack = String(newMedicine?.pack || "").trim();
      const mfgBy = String(newMedicine?.mfgBy || "").trim();
      const mkdBy = String(newMedicine?.mkdBy || "").trim() || null;
      const batchNo = String(newMedicine?.batchNo || "").trim();
      const location = String(newMedicine?.location || "").trim();
      const expiryDate = parseDateInput(newMedicine?.expiry, "Expiry date");

      if (!medicine_name || !pack || !mfgBy || !batchNo || !location) {
        return res.status(400).json({
          message:
            "Medicine name, pack, manufacturer, batch no, location, and expiry are required.",
        });
      }

      const quantity = toPositiveInt(newMedicine?.quantity);
      const mrp = toNonNegativeNumber(newMedicine?.mrp);
      const rate = toNonNegativeNumber(newMedicine?.rate);
      const gstPct = toNonNegativeNumber(newMedicine?.gst);
      const discountPct = toNonNegativeNumber(newMedicine?.discount);

      if (quantity === null) {
        return res
          .status(400)
          .json({ message: "Quantity must be a positive whole number." });
      }
      if (mrp === null || mrp <= 0 || rate === null || rate <= 0) {
        return res
          .status(400)
          .json({ message: "MRP and Rate must be greater than 0." });
      }
      if (
        gstPct === null ||
        gstPct > 100 ||
        discountPct === null ||
        discountPct > 100
      ) {
        return res
          .status(400)
          .json({ message: "GST and Discount must be between 0% and 100%." });
      }

      const hsnCode =
        newMedicine?.hsnCode !== undefined &&
        newMedicine?.hsnCode !== null &&
        String(newMedicine.hsnCode).trim() !== ""
          ? String(newMedicine.hsnCode).trim()
          : null;

      await prisma.$transaction(async (tx) => {
        const manufacturer = await findOrCreateManufacturer(tx, mfgBy);

        let medicine = await tx.medicine.findUnique({
          where: { name: medicine_name },
        });

        if (!medicine) {
          medicine = await tx.medicine.create({
            data: {
              name: medicine_name,
              category,
              pack,
              hsnCode,
              manufacturerId: manufacturer.id,
              marketerName: mkdBy,
              isActive: true,
            },
          });
        }

        // Composite uniqueness check: (medicineId, batchNo)
        const existingBatch = await tx.batch.findUnique({
          where: {
            medicineId_batchNo: {
              medicineId: medicine.id,
              batchNo,
            },
          },
        });

        if (existingBatch) {
          throw new HttpError(
            406,
            `Batch "${batchNo}" already exists for "${medicine_name}"!`
          );
        }

        const createdBatch = await tx.batch.create({
          data: {
            medicineId: medicine.id,
            batchNo,
            quantity,
            mrp,
            rate,
            gstPct,
            discountPct,
            location,
            expiryDate,
            isActive: true,
          },
        });

        await recordStockMovement(tx, {
          batchId: createdBatch.id,
          userId: req.user!.userId,
          type: "INITIAL",
          quantityDelta: quantity,
          balanceAfter: quantity,
          referenceType: "MANUAL",
          note: `Initial stock entry for ${medicine_name} (${batchNo})`,
        });
      });

      res
        .status(201)
        .json({ message: "New Medicine Batch Added Successfully!" });
    } catch (error) {
      handleRouteError(error, res, "Server Error While Adding Medicine!");
    }
  }
);

// Get active stocked medicine batches (quantity > 0)
router.get(
  "/get-stocked-med",
  authenticateToken,
  async (_req: AuthRequest, res: Response) => {
    try {
      const [batches, stockMap] = await Promise.all([
        prisma.batch.findMany({
          where: {
            isActive: true,
            quantity: { gt: 0 },
          },
          orderBy: { expiryDate: "asc" },
          include: {
            medicine: {
              include: { manufacturer: true },
            },
          },
        }),
        getMedicineStockMap(prisma),
      ]);

      res.json(batches.map((b) => serializeBatch(b, stockMap)));
    } catch (error) {
      handleRouteError(error, res, "Something went wrong. Server Error");
    }
  }
);

// Add medicine stock to an existing batch (by batchId, with fallback to batchNo)
router.post(
  "/add-med-stock",
  isAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const batchId = String(req.body?.batchId || "").trim();
      const batchNo = String(req.body?.batchNo || "").trim();
      const stockInt = toPositiveInt(req.body?.stockInt);

      if (!batchId && !batchNo) {
        return res.status(400).json({ message: "Batch identifier is required." });
      }
      if (stockInt === null) {
        return res
          .status(400)
          .json({ message: "Added stock must be a positive whole number." });
      }

      await prisma.$transaction(async (tx) => {
        const batch = batchId
          ? await tx.batch.findUnique({ where: { id: batchId } })
          : await tx.batch.findFirst({ where: { batchNo, isActive: true } });

        if (!batch || !batch.isActive) {
          throw new HttpError(404, "Batch not found or archived.");
        }

        const nextQty = batch.quantity + stockInt;
        await tx.batch.update({
          where: { id: batch.id },
          data: { quantity: nextQty },
        });

        await recordStockMovement(tx, {
          batchId: batch.id,
          userId: req.user!.userId,
          type: "ADJUSTMENT",
          quantityDelta: stockInt,
          balanceAfter: nextQty,
          referenceType: "MANUAL",
          note: "Manual stock top-up",
        });
      });

      res.status(201).json({ message: "Stock Updated!" });
    } catch (error) {
      handleRouteError(error, res, "Something went wrong. Server Error");
    }
  }
);

// Soft-delete (archive) a batch so historical purchase/sales FKs remain intact
router.delete(
  "/delete-batch",
  isAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const batchId = String(req.body?.batchId || "").trim();
      const batchNo = String(req.body?.batchNo || "").trim();

      if (!batchId && !batchNo) {
        return res.status(400).json({ message: "Batch identifier is required." });
      }

      await prisma.$transaction(async (tx) => {
        const batch = batchId
          ? await tx.batch.findUnique({ where: { id: batchId } })
          : await tx.batch.findFirst({ where: { batchNo, isActive: true } });

        if (!batch || !batch.isActive) {
          throw new HttpError(404, "Batch not found or already archived.");
        }

        await tx.batch.update({
          where: { id: batch.id },
          data: { isActive: false },
        });

        await recordStockMovement(tx, {
          batchId: batch.id,
          userId: req.user!.userId,
          type: "ARCHIVE",
          quantityDelta: -batch.quantity,
          balanceAfter: 0,
          referenceType: "MANUAL",
          note: `Batch ${batch.batchNo} archived by admin`,
        });
      });

      res.status(200).json({ message: "Batch archived successfully!" });
    } catch (error) {
      handleRouteError(error, res, "Something went wrong. Server Error");
    }
  }
);

// Admin-only: Fetch immutable stock movement audit ledger for a batch
router.get(
  "/stock-movements/:batchId",
  isAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const { batchId } = req.params;
      const movements = await prisma.stockMovement.findMany({
        where: { batchId },
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { loginId: true, name: true, role: true } },
        },
      });
      res.json(movements);
    } catch (error) {
      handleRouteError(error, res, "Failed to fetch stock movement history.");
    }
  }
);

export default router;
