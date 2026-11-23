import express, { Request, Response } from "express";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { prisma } from "../db";
import {
  authenticateToken,
  isAdmin,
  AuthRequest,
} from "../middleware/auth";
import { sendRegistrationOtpSms } from "../services/smsService";
import { UserRole } from "../shared/types";

const router = express.Router();

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const MAX_OTP_ATTEMPTS = 5;

type PendingRegistrationPayload = {
  admId: string;
  passwordHash: string;
  shop_name: string;
  owner_name: string;
  gstin: string;
  dl_no: string;
  address: string;
  primary_phone: string;
  alternate_phone: string | null;
  email: string | null;
};

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return phone;
  return `${"*".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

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

// Step 1 of Admin Registration: validate Admin + Shop details & send 6-digit OTP to owner phone
router.post("/admin/register/initiate", async (req: Request, res: Response) => {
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

    const otp = crypto.randomInt(100000, 1000000).toString();
    const [passwordHash, otpHash] = await Promise.all([
      bcrypt.hash(password, 10),
      bcrypt.hash(otp, 10),
    ]);

    const payload: PendingRegistrationPayload = {
      admId,
      passwordHash,
      shop_name,
      owner_name,
      gstin,
      dl_no,
      address,
      primary_phone,
      alternate_phone,
      email,
    };

    // Clear stale OTP sessions before creating the new pending session
    await prisma.registrationOtp.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });

    const smsResult = await sendRegistrationOtpSms(primary_phone, otp, shop_name);

    const otpSession = await prisma.registrationOtp.create({
      data: {
        phone: primary_phone,
        otpHash,
        payloadJson: JSON.stringify(payload),
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });

    res.status(200).json({
      registrationSessionId: otpSession.otpId,
      maskedPhone: maskPhone(primary_phone),
      deliveryProvider: smsResult.provider,
      otpLogPath: smsResult.otpLogPath,
      expiresInSeconds: OTP_TTL_MS / 1000,
      message:
        smsResult.provider === "console"
          ? `OTP generated for ${maskPhone(primary_phone)}. Check logs/latest-otp.txt or terminal.`
          : `OTP sent to owner number ${maskPhone(primary_phone)}.`,
    });
  } catch (error: any) {
    console.error("Admin registration initiation failed:", error);
    res.status(500).json({
      message: error?.message || "Failed to initiate OTP verification.",
    });
  }
});

// Resend registration OTP to shop owner phone
router.post("/admin/register/resend", async (req: Request, res: Response) => {
  try {
    const existingAdminCount = await prisma.user.count({
      where: { role: "admin" },
    });
    if (existingAdminCount > 0) {
      return res.status(403).json({
        message: "Admin is already registered.",
      });
    }

    const registrationSessionId = String(
      req.body?.registrationSessionId || ""
    ).trim();
    if (!registrationSessionId) {
      return res.status(400).json({ message: "Missing registration session." });
    }

    const session = await prisma.registrationOtp.findUnique({
      where: { otpId: registrationSessionId },
    });

    if (!session) {
      return res.status(404).json({
        message: "Registration session not found. Please submit details again.",
      });
    }

    const elapsedMs = Date.now() - new Date(session.createdAt).getTime();
    if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
      return res.status(429).json({
        message: `Please wait ${waitSec}s before requesting another OTP.`,
      });
    }

    let payload: PendingRegistrationPayload;
    try {
      payload = JSON.parse(session.payloadJson);
    } catch {
      await prisma.registrationOtp.delete({
        where: { otpId: registrationSessionId },
      });
      return res.status(400).json({
        message: "Registration session data is corrupted. Please start again.",
      });
    }
    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 10);

    const smsResult = await sendRegistrationOtpSms(
      payload.primary_phone,
      otp,
      payload.shop_name
    );

    await prisma.registrationOtp.update({
      where: { otpId: registrationSessionId },
      data: {
        otpHash,
        attempts: 0,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });

    res.status(200).json({
      maskedPhone: maskPhone(payload.primary_phone),
      deliveryProvider: smsResult.provider,
      otpLogPath: smsResult.otpLogPath,
      expiresInSeconds: OTP_TTL_MS / 1000,
      message:
        smsResult.provider === "console"
          ? `New OTP generated for ${maskPhone(payload.primary_phone)}. Check logs/latest-otp.txt or terminal.`
          : `New OTP sent to ${maskPhone(payload.primary_phone)}.`,
    });
  } catch (error: any) {
    console.error("Admin OTP resend failed:", error);
    res.status(500).json({
      message: error?.message || "Failed to resend OTP.",
    });
  }
});

// Step 2 of Admin Registration: verify OTP & atomically persist Admin + Shop
router.post("/admin/register/verify", async (req: Request, res: Response) => {
  try {
    const existingAdminCount = await prisma.user.count({
      where: { role: "admin" },
    });
    if (existingAdminCount > 0) {
      return res.status(403).json({
        message: "An Admin account is already registered for this shop.",
      });
    }

    const registrationSessionId = String(
      req.body?.registrationSessionId || ""
    ).trim();
    const otp = String(req.body?.otp || "").trim();

    if (!registrationSessionId || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        message: "Please enter the valid 6-digit OTP.",
      });
    }

    const session = await prisma.registrationOtp.findUnique({
      where: { otpId: registrationSessionId },
    });

    if (!session) {
      return res.status(404).json({
        message: "Registration session expired or not found. Please start again.",
      });
    }

    if (new Date() > new Date(session.expiresAt)) {
      await prisma.registrationOtp.delete({
        where: { otpId: registrationSessionId },
      });
      return res.status(410).json({
        message: "OTP has expired. Please resend OTP or restart registration.",
      });
    }

    if (session.attempts >= MAX_OTP_ATTEMPTS) {
      await prisma.registrationOtp.delete({
        where: { otpId: registrationSessionId },
      });
      return res.status(429).json({
        message:
          "Maximum OTP verification attempts exceeded. Please restart registration.",
      });
    }

    const isOtpValid = await bcrypt.compare(otp, session.otpHash);
    if (!isOtpValid) {
      const nextAttempts = session.attempts + 1;
      await prisma.registrationOtp.update({
        where: { otpId: registrationSessionId },
        data: { attempts: nextAttempts },
      });
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
      return res.status(400).json({
        message:
          remaining > 0
            ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
            : "Incorrect OTP. Maximum attempts reached; please restart registration.",
      });
    }

    let payload: PendingRegistrationPayload;
    try {
      payload = JSON.parse(session.payloadJson);
    } catch {
      await prisma.registrationOtp.delete({
        where: { otpId: registrationSessionId },
      });
      return res.status(400).json({
        message: "Registration session data is corrupted. Please start again.",
      });
    }

    const { adminUser, shop } = await prisma.$transaction(async (tx) => {
      const countInsideTx = await tx.user.count({ where: { role: "admin" } });
      if (countInsideTx > 0) {
        throw new Error("Admin already registered.");
      }

      const createdAdmin = await tx.user.create({
        data: {
          loginId: payload.admId,
          name: payload.owner_name,
          phone: payload.primary_phone,
          role: "admin",
          password: payload.passwordHash,
          isActive: true,
        },
      });

      const createdShop = await tx.shop.create({
        data: {
          shop_name: payload.shop_name,
          owner_name: payload.owner_name,
          gstin: payload.gstin,
          dl_no: payload.dl_no,
          address: payload.address,
          primary_phone: payload.primary_phone,
          alternate_phone: payload.alternate_phone,
          email: payload.email,
          adminId: createdAdmin.userId,
        },
      });

      await tx.registrationOtp.deleteMany({});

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
      message: "OTP verified! Admin and Shop registered successfully.",
    });
  } catch (error: any) {
    if (error?.code === "P2002") {
      return res.status(409).json({
        message: "Admin ID, GSTIN, or Drug License No. is already registered.",
      });
    }
    console.error("Admin OTP verification error:", error);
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
