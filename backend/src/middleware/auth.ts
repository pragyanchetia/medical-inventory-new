import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../db";
import { UserRole } from "../shared/types";

export interface AuthTokenPayload {
  userId: string;
  shopId: string;
  loginId: string;
  role: UserRole;
}

export interface AuthRequest extends Request {
  user?: AuthTokenPayload;
}

async function resolveAuthenticatedUser(
  req: AuthRequest,
  res: Response
): Promise<AuthTokenPayload | null> {
  const authHeader = req.header("Authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : undefined;

  if (!token) {
    res.status(401).json({ message: "Authentication required. Please log in." });
    return null;
  }

  const secret = process.env.ACCESS_TOKEN_SECRET;
  if (!secret) {
    res.status(500).json({ message: "Server auth secret is not configured." });
    return null;
  }

  let decoded: any;
  try {
    decoded = jwt.verify(token, secret);
  } catch {
    res
      .status(401)
      .json({ message: "Invalid or expired session. Please log in again." });
    return null;
  }

  if (!decoded?.userId) {
    res
      .status(401)
      .json({ message: "Malformed session token. Please log in again." });
    return null;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: {
      id: true,
      shopId: true,
      loginId: true,
      role: true,
      isActive: true,
    },
  });

  if (!dbUser || !dbUser.isActive) {
    res.status(401).json({ message: "Account not found or deactivated." });
    return null;
  }

  if (dbUser.role !== "admin" && dbUser.role !== "employer") {
    res.status(403).json({ message: "Unauthorized user role." });
    return null;
  }

  const payload: AuthTokenPayload = {
    userId: dbUser.id,
    shopId: dbUser.shopId,
    loginId: dbUser.loginId,
    role: dbUser.role as UserRole,
  };
  req.user = payload;
  return payload;
}

export const authenticateToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;
    next();
  } catch (error) {
    console.error("Authentication middleware error:", error);
    res.status(500).json({ message: "Authentication check failed." });
  }
};

export const isAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = await resolveAuthenticatedUser(req, res);
    if (!user) return;
    if (user.role !== "admin") {
      return res
        .status(403)
        .json({ message: "Access denied. Admin privileges required." });
    }
    next();
  } catch (error) {
    console.error("Admin authorization middleware error:", error);
    res.status(500).json({ message: "Authorization check failed." });
  }
};
