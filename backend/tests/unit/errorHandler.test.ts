import { describe, it, expect, vi } from "vitest";
import {
  HttpError,
  isFiniteNumber,
  toPositiveInt,
  toNonNegativeNumber,
  isValidPhoneString,
  handleRouteError,
} from "../../src/utils/errorHandler";

function createMockRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

describe("errorHandler utilities", () => {
  describe("HttpError", () => {
    it("sets status, message, and name", () => {
      const err = new HttpError(404, "Not found");
      expect(err).toBeInstanceOf(Error);
      expect(err.status).toBe(404);
      expect(err.message).toBe("Not found");
      expect(err.name).toBe("HttpError");
    });
  });

  describe("isFiniteNumber", () => {
    it("returns true for finite numbers", () => {
      expect(isFiniteNumber(0)).toBe(true);
      expect(isFiniteNumber(-42.5)).toBe(true);
      expect(isFiniteNumber(999)).toBe(true);
    });

    it("returns false for NaN, Infinity, and non-numbers", () => {
      expect(isFiniteNumber(NaN)).toBe(false);
      expect(isFiniteNumber(Infinity)).toBe(false);
      expect(isFiniteNumber(-Infinity)).toBe(false);
      expect(isFiniteNumber("10")).toBe(false);
      expect(isFiniteNumber(null)).toBe(false);
      expect(isFiniteNumber(undefined)).toBe(false);
    });
  });

  describe("toPositiveInt", () => {
    it("parses valid positive integers", () => {
      expect(toPositiveInt(1)).toBe(1);
      expect(toPositiveInt("25")).toBe(25);
    });

    it("rejects zero, negative, decimals, and invalid values", () => {
      expect(toPositiveInt(0)).toBeNull();
      expect(toPositiveInt(-5)).toBeNull();
      expect(toPositiveInt(2.5)).toBeNull();
      expect(toPositiveInt("3.14")).toBeNull();
      expect(toPositiveInt("abc")).toBeNull();
      expect(toPositiveInt(null)).toBeNull();
    });
  });

  describe("toNonNegativeNumber", () => {
    it("parses zero and positive numbers/decimals", () => {
      expect(toNonNegativeNumber(0)).toBe(0);
      expect(toNonNegativeNumber("0")).toBe(0);
      expect(toNonNegativeNumber(12.75)).toBe(12.75);
      expect(toNonNegativeNumber("99.5")).toBe(99.5);
    });

    it("rejects negative numbers and non-finite values", () => {
      expect(toNonNegativeNumber(-0.01)).toBeNull();
      expect(toNonNegativeNumber("-5")).toBeNull();
      expect(toNonNegativeNumber("not-a-num")).toBeNull();
      expect(toNonNegativeNumber(Infinity)).toBeNull();
      expect(toNonNegativeNumber(undefined)).toBeNull();
    });
  });

  describe("isValidPhoneString", () => {
    it("accepts 10 to 15 digit phone numbers with formatting", () => {
      expect(isValidPhoneString("9876543210")).toBe(true);
      expect(isValidPhoneString("+91 98765-43210")).toBe(true);
      expect(isValidPhoneString("123456789012345")).toBe(true);
    });

    it("rejects too short or too long phone numbers", () => {
      expect(isValidPhoneString("123456789")).toBe(false);
      expect(isValidPhoneString("1234567890123456")).toBe(false);
      expect(isValidPhoneString("abcdefghij")).toBe(false);
    });
  });

  describe("handleRouteError", () => {
    it("handles HttpError with its status and message", () => {
      const res = createMockRes();
      handleRouteError(new HttpError(406, "Duplicate batch"), res, "Fallback");
      expect(res.status).toHaveBeenCalledWith(406);
      expect(res.json).toHaveBeenCalledWith({ message: "Duplicate batch" });
    });

    it("maps Prisma P2002 unique constraint error to 409", () => {
      const res = createMockRes();
      handleRouteError(
        { code: "P2002", meta: { target: ["gstin", "dlNo"] } },
        res,
        "Fallback"
      );
      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith({
        message: "A record with this gstin, dlNo already exists.",
      });
    });

    it("maps Prisma P2025 record not found error to 404", () => {
      const res = createMockRes();
      handleRouteError({ code: "P2025" }, res, "Fallback");
      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({
        message: "Requested record was not found.",
      });
    });

    it("maps Prisma P2003 foreign key error to 400", () => {
      const res = createMockRes();
      handleRouteError({ code: "P2003" }, res, "Fallback");
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        message: "Operation failed due to a missing or referenced record.",
      });
    });

    it("falls back to 500 with fallbackMessage for unknown errors", () => {
      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const res = createMockRes();
      handleRouteError(new Error("Boom"), res, "Unexpected server error");
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        message: "Unexpected server error",
      });
      consoleSpy.mockRestore();
    });
  });
});
