import express, { Response } from "express";
import { prisma } from "../db";
import { InvoiceEntry } from "../shared/types";
import { authenticateToken, AuthRequest } from "../middleware/auth";
import {
  handleRouteError,
  HttpError,
  toNonNegativeNumber,
  toPositiveInt,
} from "../utils/errorHandler";
import {
  formatDateYmd,
  parseDateInput,
  recordStockMovement,
  roundMoney,
} from "../services/inventoryService";

const router = express.Router();

// Get purchase invoice count
router.get("/", authenticateToken, async (_req: AuthRequest, res: Response) => {
  try {
    const invoiceCount = await prisma.purchaseInvoice.count();
    res.status(200).json({ message: "Counted!", invoiceCount });
  } catch (error) {
    handleRouteError(error, res, "Server-Side Fetch Error!");
  }
});

// Get all purchase invoice items joined with normalized Batch -> Medicine -> Manufacturer & Vendor
router.get(
  "/get-purchases",
  authenticateToken,
  async (_req: AuthRequest, res: Response) => {
    try {
      const items = await prisma.purchaseInvoiceItem.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          batch: {
            include: {
              medicine: {
                include: { manufacturer: true },
              },
            },
          },
          purchaseInvoice: {
            include: {
              vendor: true,
              items: { select: { quantity: true } },
            },
          },
        },
      });

      const serialized = items.map((item) => ({
        invoiceMasterId: item.purchaseInvoiceId,
        batchId: item.batchId,
        medicine_name: item.batch.medicine.name,
        medicine_type: item.batch.medicine.category,
        batchNo: item.batch.batchNo,
        quantity: item.quantity,
        mrp: item.unitMrp,
        rate: item.unitRate,
        gst: item.gstPct,
        discount: item.discountPct,
        expiry: formatDateYmd(item.batch.expiryDate),
        total_med_amount: item.lineTotal,
        createdAt: item.createdAt,
        invoicePriceToMaster: {
          invoice_date: formatDateYmd(item.purchaseInvoice.invoiceDate),
          invoice_No: item.purchaseInvoice.invoiceNo,
          gross_amount: item.purchaseInvoice.grossAmount,
          total_discount: item.purchaseInvoice.totalDiscount,
          total_gst: item.purchaseInvoice.totalGst,
          grand_total: item.purchaseInvoice.grandTotal,
          added_stock: item.purchaseInvoice.items.reduce(
            (acc, it) => acc + it.quantity,
            0
          ),
          invoiceToVendor: {
            vendor_name: item.purchaseInvoice.vendor.name,
          },
        },
      }));

      res.status(200).json(serialized);
    } catch (error) {
      handleRouteError(error, res, "Server-Side Fetch Error!");
    }
  }
);

// Create a purchase invoice, atomically increment Batch.quantity, and write StockMovement ledger
router.post(
  "/create-invoice",
  authenticateToken,
  async (req: AuthRequest, res: Response) => {
    try {
      const invoice_body: InvoiceEntry = req.body;

      const invoiceNo = String(invoice_body?.invoice_No || "").trim();
      const invoiceDate = parseDateInput(
        invoice_body?.invoice_date,
        "Invoice Date"
      );
      const vendorRef = String(
        invoice_body?.vendorId || invoice_body?.vendor || ""
      ).trim();
      const details = Array.isArray(invoice_body?.invoice_details)
        ? invoice_body.invoice_details
        : [];

      if (!invoiceNo || !vendorRef) {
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

      await prisma.$transaction(async (tx) => {
        const existingInvoice = await tx.purchaseInvoice.findUnique({
          where: { invoiceNo },
        });
        if (existingInvoice) {
          throw new HttpError(
            406,
            "Duplicate Invoice No. Invoice Already Exists!"
          );
        }

        // Resolve vendor by surrogate id or business vendorCode
        const vendor = await tx.vendor.findFirst({
          where: {
            isActive: true,
            OR: [{ id: vendorRef }, { vendorCode: vendorRef }],
          },
        });
        if (!vendor) {
          throw new HttpError(404, "Selected wholesaler does not exist.");
        }

        const resolvedItems: Array<{
          batchId: string;
          currentQty: number;
          quantity: number;
          unitMrp: number;
          unitRate: number;
          gstPct: number;
          discountPct: number;
          lineTotal: number;
        }> = [];

        for (let idx = 0; idx < details.length; idx++) {
          const iv: any = details[idx];
          const batchId = String(iv?.batchId || "").trim();
          const batchNo = String(iv?.batchNo || "").trim();
          const medicineName = String(iv?.medicine_name || "").trim();
          const quantity = toPositiveInt(iv?.quantity);
          const unitMrp = toNonNegativeNumber(iv?.mrp);
          const unitRate = toNonNegativeNumber(iv?.rate);
          const gstPct = toNonNegativeNumber(iv?.gst);
          const discountPct = toNonNegativeNumber(iv?.discount);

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
            ? await tx.batch.findUnique({ where: { id: batchId } })
            : await tx.batch.findFirst({
                where: {
                  batchNo,
                  isActive: true,
                  ...(medicineName ? { medicine: { name: medicineName } } : {}),
                },
              });

          if (!batch || !batch.isActive) {
            throw new HttpError(
              404,
              `Medicine batch "${batchNo || batchId}" was not found in active inventory.`
            );
          }

          const lineTotal =
            toNonNegativeNumber(iv?.total_med_amount) ??
            roundMoney(quantity * unitRate);

          resolvedItems.push({
            batchId: batch.id,
            currentQty: batch.quantity,
            quantity,
            unitMrp,
            unitRate,
            gstPct,
            discountPct,
            lineTotal,
          });
        }

        const createdInvoice = await tx.purchaseInvoice.create({
          data: {
            invoiceNo,
            invoiceDate,
            vendorId: vendor.id,
            createdById: req.user!.userId,
            grossAmount,
            totalDiscount,
            totalGst,
            grandTotal,
            items: {
              create: resolvedItems.map((it) => ({
                batchId: it.batchId,
                quantity: it.quantity,
                unitMrp: it.unitMrp,
                unitRate: it.unitRate,
                gstPct: it.gstPct,
                discountPct: it.discountPct,
                lineTotal: it.lineTotal,
              })),
            },
          },
        });

        // Aggregate increments per batchId so multiple lines for the same batch stay accurate
        const qtyByBatch = new Map<string, number>();
        for (const it of resolvedItems) {
          qtyByBatch.set(
            it.batchId,
            (qtyByBatch.get(it.batchId) || 0) + it.quantity
          );
        }

        for (const [bId, incQty] of qtyByBatch.entries()) {
          const updated = await tx.batch.update({
            where: { id: bId },
            data: { quantity: { increment: incQty } },
          });

          await recordStockMovement(tx, {
            batchId: bId,
            userId: req.user!.userId,
            type: "PURCHASE",
            quantityDelta: incQty,
            balanceAfter: updated.quantity,
            referenceType: "PURCHASE_INVOICE",
            referenceId: createdInvoice.id,
            note: `Purchase Invoice ${invoiceNo}`,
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
