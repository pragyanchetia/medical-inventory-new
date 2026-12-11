import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import jwt from "jsonwebtoken";

const { findUniqueMock } = vi.hoisted(() => ({
  findUniqueMock: vi.fn(),
}));

vi.mock("../../src/db", () => ({
  prisma: {
    user: {
      findUnique: findUniqueMock,
    },
  },
}));

import { authenticateToken, isAdmin, AuthRequest } from "../../src/middleware/auth";

function createMockReq(authHeader?: string): AuthRequest {
  return {
    header: vi.fn((name: string) =>
      name.toLowerCase() === "authorization" ? authHeader : undefined
    ),
  } as unknown as AuthRequest;
}

function createMockRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

describe("auth middleware unit tests", () => {
  const TEST_SECRET = "unit-test-jwt-secret";
  const originalSecret = process.env.ACCESS_TOKEN_SECRET;

  beforeEach(() => {
    process.env.ACCESS_TOKEN_SECRET = TEST_SECRET;
    findUniqueMock.mockReset();
  });

  afterEach(() => {
    process.env.ACCESS_TOKEN_SECRET = originalSecret;
  });

  it("rejects with 401 when Authorization header is missing", async () => {
    const req = createMockReq();
    const res = createMockRes();
    const next = vi.fn();

    await authenticateToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects with 401 when token is invalid", async () => {
    const req = createMockReq("Bearer invalid.token.here");
    const res = createMockRes();
    const next = vi.fn();

    await authenticateToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects with 500 when ACCESS_TOKEN_SECRET is unset", async () => {
    delete process.env.ACCESS_TOKEN_SECRET;
    const req = createMockReq("Bearer sometoken");
    const res = createMockRes();
    const next = vi.fn();

    await authenticateToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects with 401 when token payload lacks userId", async () => {
    const token = jwt.sign({ role: "admin" }, TEST_SECRET);
    const req = createMockReq(`Bearer ${token}`);
    const res = createMockRes();
    const next = vi.fn();

    await authenticateToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects with 401 when user is deactivated in DB", async () => {
    const token = jwt.sign({ userId: "u1" }, TEST_SECRET);
    findUniqueMock.mockResolvedValue({
      id: "u1",
      shopId: "s1",
      loginId: "emp_01",
      role: "employer",
      isActive: false,
    });

    const req = createMockReq(`Bearer ${token}`);
    const res = createMockRes();
    const next = vi.fn();

    await authenticateToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("attaches req.user and calls next() for valid employer", async () => {
    const token = jwt.sign({ userId: "u2" }, TEST_SECRET);
    findUniqueMock.mockResolvedValue({
      id: "u2",
      shopId: "s1",
      loginId: "emp_01",
      role: "employer",
      isActive: true,
    });

    const req = createMockReq(`Bearer ${token}`);
    const res = createMockRes();
    const next = vi.fn();

    await authenticateToken(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toEqual({
      userId: "u2",
      shopId: "s1",
      loginId: "emp_01",
      role: "employer",
    });
  });

  it("isAdmin rejects employer with 403", async () => {
    const token = jwt.sign({ userId: "u2" }, TEST_SECRET);
    findUniqueMock.mockResolvedValue({
      id: "u2",
      shopId: "s1",
      loginId: "emp_01",
      role: "employer",
      isActive: true,
    });

    const req = createMockReq(`Bearer ${token}`);
    const res = createMockRes();
    const next = vi.fn();

    await isAdmin(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("isAdmin allows active admin user", async () => {
    const token = jwt.sign({ userId: "u1" }, TEST_SECRET);
    findUniqueMock.mockResolvedValue({
      id: "u1",
      shopId: "s1",
      loginId: "admin_01",
      role: "admin",
      isActive: true,
    });

    const req = createMockReq(`Bearer ${token}`);
    const res = createMockRes();
    const next = vi.fn();

    await isAdmin(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user?.role).toBe("admin");
  });
});
