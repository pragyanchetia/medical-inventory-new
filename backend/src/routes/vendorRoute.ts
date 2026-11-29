import express, { Response } from "express";
import { prisma } from "../db";
import { VendorMasterType } from "../shared/types";
import { authenticateToken, AuthRequest } from "../middleware/auth";
import { handleRouteError, isValidPhoneString } from "../utils/errorHandler";
import { formatDateYmd } from "../services/inventoryService";

const router = express.Router();

// Create vendor with surrogate id and unique vendorCode
router.post(
  "/add-vendor",
  authenticateToken,
  async (req: AuthRequest, res: Response) => {
    try {
      const vendor_body: VendorMasterType = req.body;

      const vendorCode = String(vendor_body?.vendorMasterId || "").trim();
      const name = String(vendor_body?.vendor_name || "").trim();
      const address = String(vendor_body?.address || "").trim();
      const phone = String(vendor_body?.phone_no ?? "").trim();
      const email = String(vendor_body?.email || "").trim() || null;
      const dlNo = String(vendor_body?.dl_no || "").trim().toUpperCase();
      const gstin = String(vendor_body?.gstin || "").trim().toUpperCase();

      if (!vendorCode || !name || !address || !phone || !dlNo || !gstin) {
        return res.status(400).json({
          message:
            "Wholesaler ID, Name, Address, Phone Number, D.L. No., and GSTIN are required.",
        });
      }

      if (!isValidPhoneString(phone)) {
        return res.status(400).json({
          message: "Please enter a valid 10-15 digit phone number.",
        });
      }

      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
          message: "Please enter a valid email address.",
        });
      }

      const existedVendor = await prisma.vendor.findFirst({
        where: {
          OR: [{ vendorCode }, { name }, { dlNo }, { gstin }],
        },
      });

      if (existedVendor) {
        let field = "details";
        if (existedVendor.vendorCode === vendorCode) field = "Wholesaler ID";
        else if (existedVendor.name === name) field = "Wholesaler Name";
        else if (existedVendor.dlNo === dlNo) field = "D.L. No.";
        else if (existedVendor.gstin === gstin) field = "GSTIN";

        return res
          .status(406)
          .json({ message: `Vendor with this ${field} already exists!` });
      }

      await prisma.vendor.create({
        data: {
          vendorCode,
          name,
          address,
          phone,
          email,
          dlNo,
          gstin,
          isActive: true,
        },
      });

      res.status(201).json({ message: "Vendor Added Successfully!" });
    } catch (error) {
      handleRouteError(error, res, "Server Error while adding vendor");
    }
  }
);

// Get all active vendors with their purchase invoices
router.get(
  "/get-vendor",
  authenticateToken,
  async (_req: AuthRequest, res: Response) => {
    try {
      const vendors = await prisma.vendor.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "desc" },
        include: {
          invoices: {
            orderBy: { invoiceDate: "desc" },
            include: { items: { select: { quantity: true } } },
          },
        },
      });

      const serialized = vendors.map((v) => ({
        id: v.id,
        vendorMasterId: v.vendorCode,
        vendor_name: v.name,
        address: v.address,
        phone_no: v.phone,
        email: v.email,
        dl_no: v.dlNo,
        gstin: v.gstin,
        vendor_invoices: v.invoices.map((inv) => ({
          invoiceMasterId: inv.id,
          invoice_No: inv.invoiceNo,
          invoice_date: formatDateYmd(inv.invoiceDate),
          vendorMasterId: v.vendorCode,
          total_discount: inv.totalDiscount,
          total_gst: inv.totalGst,
          grand_total: inv.grandTotal,
          added_stock: inv.items.reduce((acc, it) => acc + it.quantity, 0),
          updatedAt: inv.updatedAt,
        })),
        createdAt: v.createdAt,
        updatedAt: v.updatedAt,
      }));

      res.json(serialized);
    } catch (error) {
      handleRouteError(error, res, "Error fetching vendors from backend!");
    }
  }
);

export default router;
