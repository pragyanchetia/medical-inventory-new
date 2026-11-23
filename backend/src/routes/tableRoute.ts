import express, { Request, Response } from "express";
import { prisma } from "../db";
import { MedicineInput } from "../shared/types";
import { authenticateToken, isAdmin } from "../middleware/auth";
import {
  handleRouteError,
  HttpError,
  toNonNegativeNumber,
  toPositiveInt,
} from "../utils/errorHandler";

const router = express.Router();

// Get all medicines inventory
router.get(
  "/get-all-med",
  authenticateToken,
  async (_req: Request, res: Response) => {
    try {
      const medicines = await prisma.batches.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          batchToMedicine: {
            select: {
              medicine_name: true,
              medicine_type: true,
              pack: true,
              hsnCode: true,
              mfgBy: true,
              total_stock: true,
            },
          },
        },
      });
      res.json(medicines);
    } catch (error) {
      handleRouteError(error, res, "Server Error On Fetching Medicines!");
    }
  }
);

// Add/create new medicine or new batch for existing medicine
router.post(
  "/add-new-med",
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const newMedicine: MedicineInput = req.body;

      const medicine_name = String(newMedicine?.medicine_name || "").trim();
      const medicine_type = String(newMedicine?.medicine_type || "NULL").trim() || "NULL";
      const pack = String(newMedicine?.pack || "").trim();
      const mfgBy = String(newMedicine?.mfgBy || "").trim();
      const mkdBy = String(newMedicine?.mkdBy || "").trim() || null;
      const batchNo = String(newMedicine?.batchNo || "").trim();
      const location = String(newMedicine?.location || "").trim();
      const expiry = String(newMedicine?.expiry || "").trim();

      if (!medicine_name || !pack || !mfgBy || !batchNo || !location || !expiry) {
        return res.status(400).json({
          message:
            "Medicine name, pack, manufacturer, batch no, location, and expiry are required.",
        });
      }

      const quantity = toPositiveInt(newMedicine?.quantity);
      const mrp = toNonNegativeNumber(newMedicine?.mrp);
      const rate = toNonNegativeNumber(newMedicine?.rate);
      const gst = toNonNegativeNumber(newMedicine?.gst);
      const discount = toNonNegativeNumber(newMedicine?.discount);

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
      if (gst === null || gst > 100 || discount === null || discount > 100) {
        return res
          .status(400)
          .json({ message: "GST and Discount must be between 0% and 100%." });
      }

      let hsnCode: number | null = null;
      if (
        newMedicine?.hsnCode !== undefined &&
        newMedicine?.hsnCode !== null &&
        String(newMedicine.hsnCode).trim() !== ""
      ) {
        const parsedHsn = Number(newMedicine.hsnCode);
        if (!Number.isInteger(parsedHsn) || parsedHsn < 0) {
          return res
            .status(400)
            .json({ message: "HSN Code must be a valid integer." });
        }
        hsnCode = parsedHsn;
      }

      const totalAmountPerBatch = Math.round(rate * quantity * 100) / 100;
      const netPrice =
        Math.round(
          (rate + rate * (gst / 100) - rate * (discount / 100)) * 100
        ) / 100;

      await prisma.$transaction(async (tx) => {
        const existedBatch = await tx.batches.findUnique({
          where: { batchNo },
        });
        if (existedBatch !== null) {
          throw new HttpError(406, "Batch Is Already Existed!");
        }

        const existedMedicine = await tx.inventory.findUnique({
          where: { medicine_name },
        });

        if (existedMedicine !== null) {
          await tx.inventory.update({
            where: { medicine_name },
            data: {
              total_stock: { increment: quantity },
              medicine_batches: {
                create: {
                  batchNo,
                  quantity,
                  location,
                  mrp,
                  rate,
                  gst,
                  discount,
                  total_amount: totalAmountPerBatch,
                  net_pricing: netPrice,
                  expiry,
                },
              },
            },
          });
        } else {
          await tx.inventory.create({
            data: {
              medicine_name,
              medicine_type,
              pack,
              hsnCode,
              mfgBy,
              mkdBy,
              total_stock: quantity,
              medicine_batches: {
                create: {
                  batchNo,
                  total_amount: totalAmountPerBatch,
                  net_pricing: netPrice,
                  discount,
                  mrp,
                  rate,
                  gst,
                  quantity,
                  location,
                  expiry,
                },
              },
            },
          });
        }
      });

      res
        .status(201)
        .json({ message: "New Medicine Batch Added Successfully!" });
    } catch (error) {
      handleRouteError(error, res, "Server Error While Adding Medicine!");
    }
  }
);

// Get stocked medicines (available quantity > 0)
router.get(
  "/get-stocked-med",
  authenticateToken,
  async (_req: Request, res: Response) => {
    try {
      const medicines = await prisma.batches.findMany({
        where: {
          quantity: {
            gt: 0,
          },
        },
        include: {
          batchToMedicine: true,
        },
      });

      res.json(medicines);
    } catch (error) {
      handleRouteError(error, res, "Something went wrong. Server Error");
    }
  }
);

type UpdateStockType = {
  stockInt: number;
  batchNo: string;
  rate: number;
};

// Add medicine stock to an existing batch
router.post("/add-med-stock", isAdmin, async (req: Request, res: Response) => {
  try {
    const data: UpdateStockType = req.body;
    const batchNo = String(data?.batchNo || "").trim();
    const stockInt = toPositiveInt(data?.stockInt);
    const rate = toNonNegativeNumber(data?.rate);

    if (!batchNo) {
      return res.status(400).json({ message: "Batch number is required." });
    }
    if (stockInt === null) {
      return res
        .status(400)
        .json({ message: "Added stock must be a positive whole number." });
    }
    if (rate === null) {
      return res.status(400).json({ message: "Invalid rate provided." });
    }

    await prisma.$transaction(async (tx) => {
      const stock = await tx.batches.findUnique({
        where: { batchNo },
      });

      if (!stock) {
        throw new HttpError(404, `Batch "${batchNo}" not found.`);
      }

      const effectiveRate = rate > 0 ? rate : stock.rate;
      const amountIncrement = Math.round(stockInt * effectiveRate * 100) / 100;

      await tx.batches.update({
        where: { batchNo },
        data: {
          quantity: { increment: stockInt },
          total_amount: { increment: amountIncrement },
          batchToMedicine: {
            update: {
              total_stock: { increment: stockInt },
            },
          },
        },
      });
    });

    res.status(201).json({ message: "Stock Updated!" });
  } catch (error) {
    handleRouteError(error, res, "Something went wrong. Server Error");
  }
});

// Delete batch and keep parent Inventory.total_stock synchronized
router.delete(
  "/delete-batch",
  isAdmin,
  async (req: Request, res: Response) => {
    try {
      const batchNo = String(req.body?.batchNo || "").trim();
      if (!batchNo) {
        return res.status(400).json({ message: "Batch number is required." });
      }

      await prisma.$transaction(async (tx) => {
        const existing = await tx.batches.findUnique({
          where: { batchNo },
          include: {
            batchToMedicine: {
              select: { medicineId: true, total_stock: true },
            },
          },
        });

        if (!existing) {
          throw new HttpError(404, `Batch "${batchNo}" not found.`);
        }

        await tx.batches.delete({
          where: { batchNo },
        });

        const nextTotalStock = Math.max(
          0,
          existing.batchToMedicine.total_stock - existing.quantity
        );
        await tx.inventory.update({
          where: { medicineId: existing.medicineId },
          data: { total_stock: nextTotalStock },
        });
      });

      res.status(200).json({ message: "Batch is deleted!" });
    } catch (error) {
      handleRouteError(error, res, "Something went wrong. Server Error");
    }
  }
);

export default router;
