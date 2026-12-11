import { describe, it, expect, vi } from "vitest";
import {
  roundMoney,
  computeBatchMetrics,
  formatDateYmd,
  parseDateInput,
  getMedicineStockMap,
  recordStockMovement,
  findOrCreateManufacturer,
  findOrCreateDoctor,
  findOrCreatePatient,
} from "../../src/services/inventoryService";
import { HttpError } from "../../src/utils/errorHandler";

describe("inventoryService unit tests", () => {
  describe("roundMoney", () => {
    it("rounds floating-point values to 2 decimal places", () => {
      expect(roundMoney(10.126)).toBe(10.13);
      expect(roundMoney(10.124)).toBe(10.12);
      expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    });
  });

  describe("computeBatchMetrics", () => {
    it("computes total_amount and net_pricing accurately", () => {
      const metrics = computeBatchMetrics({
        quantity: 10,
        rate: 100,
        gstPct: 12,
        discountPct: 5,
      });
      expect(metrics.total_amount).toBe(1000);
      expect(metrics.net_pricing).toBe(107);
    });

    it("handles zero gst and discount", () => {
      const metrics = computeBatchMetrics({
        quantity: 3,
        rate: 33.333,
        gstPct: 0,
        discountPct: 0,
      });
      expect(metrics.total_amount).toBe(100);
      expect(metrics.net_pricing).toBe(33.33);
    });
  });

  describe("formatDateYmd", () => {
    it("formats Date and ISO string into YYYY-MM-DD", () => {
      expect(formatDateYmd(new Date("2027-06-15T12:00:00.000Z"))).toBe(
        "2027-06-15"
      );
      expect(formatDateYmd("2028-01-05T00:00:00Z")).toBe("2028-01-05");
    });

    it("returns empty string for invalid dates", () => {
      expect(formatDateYmd("not-a-date")).toBe("");
    });
  });

  describe("parseDateInput", () => {
    it("parses valid date inputs", () => {
      const parsed = parseDateInput("2027-12-31", "Expiry date");
      expect(parsed).toBeInstanceOf(Date);
      expect(parsed.toISOString().startsWith("2027-12-31")).toBe(true);
    });

    it("throws 400 HttpError when empty", () => {
      expect(() => parseDateInput("", "Expiry date")).toThrow(HttpError);
      expect(() => parseDateInput("   ", "Invoice Date")).toThrow(
        "Invoice Date is required."
      );
    });

    it("throws 400 HttpError when date is invalid", () => {
      expect(() => parseDateInput("invalid-date", "Expiry date")).toThrow(
        "Expiry date is not a valid date."
      );
    });
  });

  describe("getMedicineStockMap", () => {
    it("aggregates active batch quantities by medicineId", async () => {
      const mockTx = {
        batch: {
          groupBy: vi.fn().mockResolvedValue([
            { medicineId: "med-1", _sum: { quantity: 40 } },
            { medicineId: "med-2", _sum: { quantity: null } },
          ]),
        },
      };

      const map = await getMedicineStockMap(mockTx);
      expect(map.get("med-1")).toBe(40);
      expect(map.get("med-2")).toBe(0);
    });
  });

  describe("recordStockMovement", () => {
    it("creates a stock movement with nullable optional fields", async () => {
      const mockTx: any = {
        stockMovement: {
          create: vi.fn().mockResolvedValue({ id: "mov-1" }),
        },
      };

      await recordStockMovement(mockTx, {
        batchId: "b1",
        userId: "u1",
        type: "INITIAL",
        quantityDelta: 50,
        balanceAfter: 50,
      });

      expect(mockTx.stockMovement.create).toHaveBeenCalledWith({
        data: {
          batchId: "b1",
          userId: "u1",
          type: "INITIAL",
          quantityDelta: 50,
          balanceAfter: 50,
          referenceType: null,
          referenceId: null,
          note: null,
        },
      });
    });
  });

  describe("findOrCreateManufacturer & findOrCreateDoctor", () => {
    it("trims name and upserts manufacturer", async () => {
      const mockTx: any = {
        manufacturer: {
          upsert: vi.fn().mockResolvedValue({ id: "m1", name: "Cipla" }),
        },
      };
      const res = await findOrCreateManufacturer(mockTx, "  Cipla  ");
      expect(res.name).toBe("Cipla");
      expect(mockTx.manufacturer.upsert).toHaveBeenCalledWith({
        where: { name: "Cipla" },
        update: {},
        create: { name: "Cipla" },
      });
    });

    it("throws 400 when manufacturer or doctor name is blank", async () => {
      const mockTx: any = {};
      await expect(findOrCreateManufacturer(mockTx, "   ")).rejects.toThrow(
        "Manufacturer name is required."
      );
      await expect(findOrCreateDoctor(mockTx, "")).rejects.toThrow(
        "Doctor name is required."
      );
    });

    it("trims name and upserts doctor", async () => {
      const mockTx: any = {
        doctor: {
          upsert: vi.fn().mockResolvedValue({ id: "d1", name: "Dr. Sen" }),
        },
      };
      const res = await findOrCreateDoctor(mockTx, " Dr. Sen ");
      expect(res.name).toBe("Dr. Sen");
    });
  });

  describe("findOrCreatePatient", () => {
    it("creates a new patient when none exists", async () => {
      const mockTx: any = {
        patient: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({
            id: "p1",
            name: "Rohan",
            phone: "9876543210",
            address: "Kolkata",
          }),
        },
      };
      const res = await findOrCreatePatient(mockTx, {
        name: " Rohan ",
        phone: " 9876543210 ",
        address: " Kolkata ",
      });
      expect(res.id).toBe("p1");
      expect(mockTx.patient.create).toHaveBeenCalledWith({
        data: { name: "Rohan", phone: "9876543210", address: "Kolkata" },
      });
    });

    it("updates address when existing patient has a different address", async () => {
      const mockTx: any = {
        patient: {
          findFirst: vi.fn().mockResolvedValue({
            id: "p1",
            name: "Rohan",
            phone: "9876543210",
            address: "Old Addr",
          }),
          update: vi.fn().mockResolvedValue({
            id: "p1",
            name: "Rohan",
            phone: "9876543210",
            address: "New Addr",
          }),
        },
      };
      const res = await findOrCreatePatient(mockTx, {
        name: "Rohan",
        phone: "9876543210",
        address: "New Addr",
      });
      expect(res.address).toBe("New Addr");
      expect(mockTx.patient.update).toHaveBeenCalledWith({
        where: { id: "p1" },
        data: { address: "New Addr" },
      });
    });
  });
});
