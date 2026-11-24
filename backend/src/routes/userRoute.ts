import express, { Request, Response } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { prisma } from "../db";
import {
  authenticateToken,
  isAdmin,
  AuthRequest,
} from "../middleware/auth";
import { UserRole } from "../shared/types";

const router = express.Router();

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

function isValidId(id: string): boolean {
  return /^[A-Za-z0-9_.-]{3,32}$/.test(id);
}

function signUserToken(user: { userId: string; loginId: string; role: string }) {
  const secret = process.env.ACCESS_TOKEN_SECRET;
  if (!secret) {
    throw new Error("ACCESS_TOKEN_SECRET is not configured.");
  }
  return jwt.sign(
    {
      userId: user.userId,
      loginId: user.loginId,
      role: user.role,
    },
    secret,
    { expiresIn: "5d" }
  );
}

// Public bootstrap endpoint: tells the client if Admin/Shop registration is already completed
router.get("/status", async (_req: Request, res: Response) => {
  try {
    const [adminCount, shop] = await Promise.all([
      prisma.user.count({ where: { role: "admin" } }),
      prisma.shop.findFirst({
        select: {
          shopId: true,
          shop_name: true,
          owner_name: true,
          gstin: true,
          dl_no: true,
          address: true,
          primary_phone: true,
          alternate_phone: true,
          email: true,
        },
      }),
    ]);

    res.json({
      adminRegistered: adminCount > 0,
      shop: shop || null,
    });
  } catch (error) {
    console.error("Failed to fetch auth status:", error);
    res.status(500).json({ message: "Failed to check system registration status." });
  }
});

// One-time Admin & Shop registration (direct registration without OTP)
router.post("/admin/register", async (req: Request, res: Response) => {
  try {
    const existingAdminCount = await prisma.user.count({
      where: { role: "admin" },
    });
    if (existingAdminCount > 0) {
      return res.status(403).json({
        message: "An Admin account is already registered for this shop.",
      });
    }

    const admId = String(req.body?.admId || "").trim();
    const shop_name = String(req.body?.shop_name || "").trim();
    const owner_name = String(req.body?.owner_name || "").trim();
    const gstin = String(req.body?.gstin || "").trim().toUpperCase();
    const dl_no = String(req.body?.dl_no || "").trim().toUpperCase();
    const address = String(req.body?.address || "").trim();
    const primary_phone = String(req.body?.primary_phone || "").trim();
    const alternate_phone = String(req.body?.alternate_phone || "").trim() || null;
    const email = String(req.body?.email || "").trim() || null;
    const password = String(req.body?.password || "");
    const confirmPassword = String(req.body?.confirmPassword || "");

    if (
      !admId ||
      !shop_name ||
      !owner_name ||
      !gstin ||
      !dl_no ||
      !address ||
      !primary_phone ||
      !password ||
      !confirmPassword
    ) {
      return res.status(400).json({
        message: "Please fill in all required Admin and Shop details.",
      });
    }

    if (!isValidId(admId)) {
      return res.status(400).json({
        message:
          "Admin ID (admId) must be 3-32 characters (letters, numbers, _, ., -).",
      });
    }

    if (!isValidPhone(primary_phone)) {
      return res.status(400).json({
        message: "Please enter a valid 10-15 digit owner contact number.",
      });
    }

    if (alternate_phone && !isValidPhone(alternate_phone)) {
      return res.status(400).json({
        message: "Please enter a valid alternate contact number.",
      });
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        message: "Please enter a valid email address.",
      });
    }

    if (gstin.length < 10 || gstin.length > 20) {
      return res.status(400).json({
        message: "Please enter a valid GSTIN.",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters long.",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        message: "Password and Confirm Password do not match.",
      });
    }

    const existingLogin = await prisma.user.findUnique({
      where: { loginId: admId },
    });
    if (existingLogin) {
      return res.status(409).json({
        message: "This Admin ID is already in use.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const { adminUser, shop } = await prisma.$transaction(async (tx) => {
      const countInsideTx = await tx.user.count({ where: { role: "admin" } });
      if (countInsideTx > 0) {
        throw new Error("Admin already registered.");
      }

      const createdAdmin = await tx.user.create({
        data: {
          loginId: admId,
          name: owner_name,
          phone: primary_phone,
          role: "admin",
          password: passwordHash,
          isActive: true,
        },
      });

      const createdShop = await tx.shop.create({
        data: {
          shop_name,
          owner_name,
          gstin,
          dl_no,
          address,
          primary_phone,
          alternate_phone,
          email,
          adminId: createdAdmin.userId,
        },
      });

      return { adminUser: createdAdmin, shop: createdShop };
    });

    const token = signUserToken(adminUser);

    res.status(201).json({
      token,
      user: {
        userId: adminUser.userId,
        loginId: adminUser.loginId,
        name: adminUser.name,
        phone: adminUser.phone,
        role: adminUser.role,
        isActive: adminUser.isActive,
      },
      shop,
      message: "Admin and Shop registered successfully!",
    });
  } catch (error: any) {
    if (error?.code === "P2002") {
      return res.status(409).json({
        message: "Admin ID, GSTIN, or Drug License No. is already registered.",
      });
    }
    console.error("Admin registration error:", error);
    res.status(500).json({
      message: error?.message || "Failed to complete Admin registration.",
    });
  }
});

// Role-specific Login: validates (role="admin" + admId + password) OR (role="employer" + empId + password)
router.post("/login", async (req: Request, res: Response) => {
  try {
    const role = String(req.body?.role || "").trim().toLowerCase() as UserRole;
    const loginId = String(
      req.body?.loginId ?? req.body?.admId ?? req.body?.empId ?? ""
    ).trim();
    const password = String(req.body?.password || "");

    if (role !== "admin" && role !== "employer") {
      return res.status(400).json({
        message: "Please select whether you are logging in as Admin or Employer.",
      });
    }

    const idLabel = role === "admin" ? "Admin ID (admId)" : "Employer ID (empId)";

    if (!loginId || !password) {
      return res.status(400).json({
        message: `Please enter both ${idLabel} and Password.`,
      });
    }

    const user = await prisma.user.findUnique({
      where: { loginId },
    });

    if (!user || user.role !== role) {
      return res.status(401).json({
        message: `Invalid ${idLabel} or password.`,
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        message: "This account is deactivated. Please contact the shop Admin.",
      });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({
        message: `Invalid ${idLabel} or password.`,
      });
    }

    const shop = await prisma.shop.findFirst({
      select: {
        shopId: true,
        shop_name: true,
        owner_name: true,
        gstin: true,
        dl_no: true,
        address: true,
        primary_phone: true,
        alternate_phone: true,
        email: true,
      },
    });

    const token = signUserToken(user);

    res.json({
      token,
      user: {
        userId: user.userId,
        loginId: user.loginId,
        name: user.name,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
      },
      shop,
      message: `Logged in as ${role === "admin" ? "Admin" : "Employer"} successfully!`,
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Server error during login." });
  }
});

// Session hydration endpoint
router.get("/me", authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const [user, shop] = await Promise.all([
      prisma.user.findUnique({
        where: { userId: req.user!.userId },
        select: {
          userId: true,
          loginId: true,
          name: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      }),
      prisma.shop.findFirst({
        select: {
          shopId: true,
          shop_name: true,
          owner_name: true,
          gstin: true,
          dl_no: true,
          address: true,
          primary_phone: true,
          alternate_phone: true,
          email: true,
        },
      }),
    ]);

    if (!user || !user.isActive) {
      return res.status(401).json({ message: "User session no longer active." });
    }

    res.json({ user, shop });
  } catch (error) {
    console.error("Failed to fetch /me:", error);
    res.status(500).json({ message: "Failed to load user session." });
  }
});

// Admin-only: Update registered shop profile
router.put("/shop", isAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const existingShop = await prisma.shop.findFirst();
    if (!existingShop) {
      return res.status(404).json({ message: "Shop profile not found." });
    }

    const shop_name = String(req.body?.shop_name || "").trim();
    const owner_name = String(req.body?.owner_name || "").trim();
    const gstin = String(req.body?.gstin || "").trim().toUpperCase();
    const dl_no = String(req.body?.dl_no || "").trim().toUpperCase();
    const address = String(req.body?.address || "").trim();
    const primary_phone = String(req.body?.primary_phone || "").trim();
    const alternate_phone = String(req.body?.alternate_phone || "").trim() || null;
    const email = String(req.body?.email || "").trim() || null;

    if (!shop_name || !owner_name || !gstin || !dl_no || !address || !primary_phone) {
      return res.status(400).json({ message: "Required shop fields cannot be empty." });
    }

    if (!isValidPhone(primary_phone)) {
      return res.status(400).json({
        message: "Please enter a valid 10-15 digit primary contact number.",
      });
    }

    if (alternate_phone && !isValidPhone(alternate_phone)) {
      return res.status(400).json({
        message: "Please enter a valid alternate contact number.",
      });
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        message: "Please enter a valid email address.",
      });
    }

    if (gstin.length < 10 || gstin.length > 20) {
      return res.status(400).json({
        message: "Please enter a valid GSTIN.",
      });
    }

    const updated = await prisma.shop.update({
      where: { shopId: existingShop.shopId },
      data: {
        shop_name,
        owner_name,
        gstin,
        dl_no,
        address,
        primary_phone,
        alternate_phone,
        email,
      },
    });

    res.json({ shop: updated, message: "Shop details updated successfully!" });
  } catch (error: any) {
    if (error?.code === "P2002") {
      return res.status(409).json({
        message: "GSTIN or Drug License No. is already in use.",
      });
    }
    console.error("Shop update error:", error);
    res.status(500).json({ message: "Failed to update shop details." });
  }
});

// Admin-only: List all Employer accounts
router.get("/employers", isAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const employers = await prisma.user.findMany({
      where: { role: "employer" },
      orderBy: { createdAt: "desc" },
      select: {
        userId: true,
        loginId: true,
        name: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.json(employers);
  } catch (error) {
    console.error("Failed to list employers:", error);
    res.status(500).json({ message: "Failed to fetch employer accounts." });
  }
});

// Admin-only: Create a new Employer (empId) account
router.post("/employers", isAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const empId = String(req.body?.empId || "").trim();
    const name = String(req.body?.name || "").trim() || null;
    const phone = String(req.body?.phone || "").trim() || null;
    const password = String(req.body?.password || "");
    const confirmPassword = String(req.body?.confirmPassword || "");

    if (!empId || !password || !confirmPassword) {
      return res.status(400).json({
        message: "Employer ID (empId), Password, and Confirm Password are required.",
      });
    }

    if (!isValidId(empId)) {
      return res.status(400).json({
        message:
          "Employer ID (empId) must be 3-32 characters (letters, numbers, _, ., -).",
      });
    }

    if (phone && !isValidPhone(phone)) {
      return res.status(400).json({
        message: "Please enter a valid 10-15 digit phone number.",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters long.",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        message: "Password and Confirm Password do not match.",
      });
    }

    const existing = await prisma.user.findUnique({
      where: { loginId: empId },
    });

    if (existing) {
      return res.status(409).json({
        message: `ID "${empId}" is already in use. Choose another empId.`,
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const created = await prisma.user.create({
      data: {
        loginId: empId,
        name,
        phone,
        role: "employer",
        password: hashedPassword,
        isActive: true,
      },
      select: {
        userId: true,
        loginId: true,
        name: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    res.status(201).json({
      employer: created,
      message: `Employer "${empId}" created successfully!`,
    });
  } catch (error) {
    console.error("Failed to create employer:", error);
    res.status(500).json({ message: "Failed to create employer account." });
  }
});

// Admin-only: Toggle Employer active status or reset password
router.patch(
  "/employers/:userId",
  isAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const { userId } = req.params;
      const target = await prisma.user.findUnique({ where: { userId } });

      if (!target || target.role !== "employer") {
        return res.status(404).json({ message: "Employer account not found." });
      }

      const updateData: any = {};

      if (typeof req.body?.isActive === "boolean") {
        updateData.isActive = req.body.isActive;
      }

      if (req.body?.name !== undefined) {
        updateData.name = String(req.body.name || "").trim() || null;
      }

      if (req.body?.phone !== undefined) {
        const ph = String(req.body.phone || "").trim();
        if (ph && !isValidPhone(ph)) {
          return res.status(400).json({ message: "Invalid phone number." });
        }
        updateData.phone = ph || null;
      }

      if (req.body?.password) {
        const pwd = String(req.body.password);
        const confirmPwd = String(req.body.confirmPassword || "");
        if (pwd.length < 6) {
          return res
            .status(400)
            .json({ message: "New password must be at least 6 characters." });
        }
        if (pwd !== confirmPwd) {
          return res
            .status(400)
            .json({ message: "New password and confirmation do not match." });
        }
        updateData.password = await bcrypt.hash(pwd, 10);
      }

      const updated = await prisma.user.update({
        where: { userId },
        data: updateData,
        select: {
          userId: true,
          loginId: true,
          name: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      });

      res.json({
        employer: updated,
        message: "Employer account updated successfully!",
      });
    } catch (error) {
      console.error("Failed to update employer:", error);
      res.status(500).json({ message: "Failed to update employer account." });
    }
  }
);

// Admin-only: Delete Employer account
router.delete(
  "/employers/:userId",
  isAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const { userId } = req.params;
      const target = await prisma.user.findUnique({ where: { userId } });

      if (!target || target.role !== "employer") {
        return res.status(404).json({ message: "Employer account not found." });
      }

      await prisma.user.delete({ where: { userId } });
      res.json({ message: `Employer "${target.loginId}" deleted.` });
    } catch (error) {
      console.error("Failed to delete employer:", error);
      res.status(500).json({ message: "Failed to delete employer account." });
    }
  }
);

export default router;
