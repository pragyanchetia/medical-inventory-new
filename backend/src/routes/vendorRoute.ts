import express, { Request, Response } from "express";
import { prisma } from "../db";
import { VendorMasterType } from "../shared/types";
import { authenticateToken } from "../middleware/auth";
import { handleRouteError, isValidPhoneString } from "../utils/errorHandler";

const router = express.Router();

// Create vendor
router.post(
  "/add-vendor",
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const vendor_body: VendorMasterType = req.body;

      const vendorMasterId = String(vendor_body?.vendorMasterId || "").trim();
      const vendor_name = String(vendor_body?.vendor_name || "").trim();
      const address = String(vendor_body?.address || "").trim();
      const phone_no = String(vendor_body?.phone_no ?? "").trim();
      const email = String(vendor_body?.email || "").trim() || null;
      const dl_no = String(vendor_body?.dl_no || "").trim().toUpperCase();
      const gstin = String(vendor_body?.gstin || "").trim().toUpperCase();

      if (
        !vendorMasterId ||
        !vendor_name ||
        !address ||
        !phone_no ||
        !dl_no ||
        !gstin
      ) {
        return res.status(400).json({
          message:
            "Wholesaler ID, Name, Address, Phone Number, D.L. No., and GSTIN are required.",
        });
      }

      if (!isValidPhoneString(phone_no)) {
        return res.status(400).json({
          message: "Please enter a valid 10-15 digit phone number.",
        });
      }

      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
          message: "Please enter a valid email address.",
        });
      }

      const existedVendor = await prisma.vendor_master.findFirst({
        where: {
          OR: [{ vendorMasterId }, { vendor_name }, { dl_no }, { gstin }],
        },
      });

      if (existedVendor) {
        let field = "details";
        if (existedVendor.vendorMasterId === vendorMasterId) field = "Wholesaler ID";
        else if (existedVendor.vendor_name === vendor_name) field = "Wholesaler Name";
        else if (existedVendor.dl_no === dl_no) field = "D.L. No.";
        else if (existedVendor.gstin === gstin) field = "GSTIN";

        return res
          .status(406)
          .json({ message: `Vendor with this ${field} already exists!` });
      }

      await prisma.vendor_master.create({
        data: {
          vendorMasterId,
          vendor_name,
          address,
          phone_no,
          email,
          dl_no,
          gstin,
        },
      });

      res.status(201).json({ message: "Vendor Added Successfully!" });
    } catch (error) {
      handleRouteError(error, res, "Server Error while adding vendor");
    }
  }
);

// Get all vendors
router.get(
  "/get-vendor",
  authenticateToken,
  async (_req: Request, res: Response) => {
    try {
      const getVendors = await prisma.vendor_master.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          vendor_invoices: true,
        },
      });

      res.json(getVendors);
    } catch (error) {
      handleRouteError(error, res, "Error fetching vendors from backend!");
    }
  }
);

export default router;
