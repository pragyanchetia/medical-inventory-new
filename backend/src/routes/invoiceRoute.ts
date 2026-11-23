import express, { Request, Response } from "express";
import { prisma } from "../db";
import { InvoiceEntry } from "../shared/types";
import { authenticateToken } from "../middleware/auth";
import {
  handleRouteError,
  HttpError,
  toNonNegativeNumber,
  toPositiveInt,
} from "../utils/errorHandler";

const router = express.Router();

// Get invoice count
router.get("/", authenticateToken, async (_req: Request, res: Response) => {
  try {
    const invoice = await prisma.invoice_master.aggregate({
      _count: true,
    });

    res.status(200).json({ message: "Counted!", invoiceCount: invoice._count });
  } catch (error) {
    handleRouteError(error, res, "Server-Side Fetch Error!");
  }
});

// Get all vendor invoices / purchases
router.get(
  "/get-purchases",
  authenticateToken,
  async (_req: Request, res: Response) => {
    try {
      const purchases = await prisma.invoice_prices.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          invoicePriceToMaster: {
            select: {
              invoice_date: true,
              invoice_No: true,
              gross_amount: true,
              total_discount: true,
              total_gst: true,
              grand_total: true,
              added_stock: true,
              invoiceToVendor: {
                select: {
                  vendor_name: true,
                },
              },
            },
          },
        },
      });

      res.status(200).json(purchases);
    } catch (error) {
      handleRouteError(error, res, "Server-Side Fetch Error!");
    }
  }
);

// Create a purchase invoice and atomically increment batch + inventory stock
router.post(
  "/create-invoice",
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const invoice_body: InvoiceEntry = req.body;

      const invoiceNo = String(invoice_body?.invoice_No || "").trim();
      const invoiceDate = String(invoice_body?.invoice_date || "").trim();
      const vendorId = String(
        invoice_body?.vendor || invoice_body?.vendorId || ""
      ).trim();
      const details = Array.isArray(invoice_body?.invoice_details)
        ? invoice_body.invoice_details
        : [];

      if (!invoiceNo || !invoiceDate || !vendorId) {
        return res.status(400).json({
          message: "Invoice No, Invoice Date, and Wholesaler are required.",
        });
      }

      if (details.length === 0) {
        return res.status(400).json({
          message: "Please add at least one medicine to the invoice.",
        });
      }

      const grossAmount = toNonNegativeNumber(invoice_body?.gross_amount);
      const totalDiscount = toNonNegativeNumber(invoice_body?.total_discount);
      const totalGst = toNonNegativeNumber(invoice_body?.total_gst);
      const grandTotal = toNonNegativeNumber(invoice_body?.grand_total);

      if (
        grossAmount === null ||
        totalDiscount === null ||
        totalGst === null ||
        grandTotal === null
      ) {
        return res.status(400).json({
          message: "Invalid invoice totals provided.",
        });
      }

      const normalizedDetails = details.map((iv, idx) => {
        const medicine_name = String(iv?.medicine_name || "").trim();
        const batchNo = String(iv?.batchNo || "").trim();
        const expiry = String(iv?.expiry || "").trim();
        const quantity = toPositiveInt(iv?.quantity);
        const mrp = toNonNegativeNumber(iv?.mrp);
        const rate = toNonNegativeNumber(iv?.rate);
        const gst = toNonNegativeNumber(iv?.gst);
        const discount = toNonNegativeNumber(iv?.discount);

        if (!medicine_name || !batchNo || !expiry) {
          throw new HttpError(
            400,
            `Item #${idx + 1} is missing medicine name, batch number, or expiry.`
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

        const total_med_amount =
          toNonNegativeNumber(iv?.total_med_amount) ??
          Math.round(quantity * rate * 100) / 100;

        return {
          medicine_name,
          medicine_type: String(iv?.medicine_type || "NULL"),
          batchNo,
          quantity,
          mrp,
          rate,
          gst,
          discount,
          expiry,
          total_med_amount,
        };
      });

      const addedStock = normalizedDetails.reduce(
        (acc, iv) => acc + iv.quantity,
        0
      );

      await prisma.$transaction(async (tx) => {
        const existingInvoice = await tx.invoice_master.findUnique({
          where: { invoice_No: invoiceNo },
        });
        if (existingInvoice) {
          throw new HttpError(
            406,
            "Duplicate Invoice No. Invoice Already Exists!"
          );
        }

        const vendor = await tx.vendor_master.findUnique({
          where: { vendorMasterId: vendorId },
        });
        if (!vendor) {
          throw new HttpError(404, "Selected wholesaler does not exist.");
        }

        // Verify all referenced batches exist before mutating
        for (const iv of normalizedDetails) {
          const batch = await tx.batches.findUnique({
            where: { batchNo: iv.batchNo },
            select: { batchNo: true, medicineId: true },
          });
          if (!batch) {
            throw new HttpError(
              404,
              `Medicine batch "${iv.batchNo}" was not found in inventory.`
            );
          }
        }

        await tx.invoice_master.create({
          data: {
            invoice_No: invoiceNo,
            invoice_date: invoiceDate,
            vendorMasterId: vendorId,
            invoice_prices: {
              create: normalizedDetails,
            },
            grand_total: grandTotal,
            total_discount: totalDiscount,
            total_gst: totalGst,
            gross_amount: grossAmount,
            added_stock: addedStock,
          },
        });

        for (const iv of normalizedDetails) {
          const amountIncrement = Math.round(iv.quantity * iv.rate * 100) / 100;
          await tx.batches.update({
            where: { batchNo: iv.batchNo },
            data: {
              quantity: { increment: iv.quantity },
              total_amount: { increment: amountIncrement },
              batchToMedicine: {
                update: {
                  total_stock: { increment: iv.quantity },
                },
              },
            },
          });
        }
      });

      res.status(201).json({ message: "New Invoice Created Successfully!" });
    } catch (error) {
      handleRouteError(error, res, "Server Error While Creating Invoice!");
    }
  }
);

export default router;
