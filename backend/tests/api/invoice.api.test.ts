import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import {
  setupApiTestContext,
  defaultAdminPayload,
  TestContext,
} from "../helpers/testDb";

describe("Purchase Invoice API (/api/invoiceRoute)", () => {
  let ctx: TestContext;
  let adminToken: string;
  let batchId: string;

  beforeAll(async () => {
    ctx = await setupApiTestContext();
  });

  beforeEach(async () => {
    await ctx.resetDb();
    const reg = await request(ctx.app)
      .post("/api/userRoute/admin/register")
      .send(defaultAdminPayload);
    adminToken = reg.body.token;

    await request(ctx.app)
      .post("/api/vendorRoute/add-vendor")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        vendorMasterId: "VND-100",
        vendor_name: "Apollo Wholesalers",
        address: "Mumbai",
        phone_no: "9876500000",
        dl_no: "DL-W-100",
        gstin: "27WHOLS1234F1Z5",
      });

    await request(ctx.app)
      .post("/api/tableRoute/add-new-med")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        medicine_name: "Amoxicillin 500",
        pack: "10 Caps",
        mfgBy: "Sun Pharma",
        batchNo: "AMX-01",
        quantity: 20,
        location: "Rack B2",
        mrp: 120,
        rate: 80,
        gst: 12,
        discount: 5,
        expiry: "2028-10-15",
      });

    const meds = await request(ctx.app)
      .get("/api/tableRoute/get-all-med")
      .set("Authorization", `Bearer ${adminToken}`);
    batchId = meds.body[0].batchId;
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("GET / returns initial invoice count of 0", async () => {
    const res = await request(ctx.app)
      .get("/api/invoiceRoute/")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.invoiceCount).toBe(0);
  });

  it("creates purchase invoice, increments batch quantity atomically, logs PURCHASE movement, and lists purchases", async () => {
    const payload = {
      invoice_No: "INV-2026-001",
      invoice_date: "2026-12-20",
      vendor: "VND-100",
      gross_amount: 1600,
      total_discount: 80,
      total_gst: 182.4,
      grand_total: 1702.4,
      invoice_details: [
        {
          batchId,
          batchNo: "AMX-01",
          medicine_name: "Amoxicillin 500",
          quantity: 10,
          mrp: 120,
          rate: 80,
          gst: 12,
          discount: 5,
          total_med_amount: 800,
        },
        {
          batchId,
          batchNo: "AMX-01",
          medicine_name: "Amoxicillin 500",
          quantity: 10,
          mrp: 120,
          rate: 80,
          gst: 12,
          discount: 5,
          total_med_amount: 800,
        },
      ],
    };

    const createRes = await request(ctx.app)
      .post("/api/invoiceRoute/create-invoice")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    expect(createRes.status).toBe(201);

    // Duplicate invoiceNo -> 406
    const dupRes = await request(ctx.app)
      .post("/api/invoiceRoute/create-invoice")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);
    expect(dupRes.status).toBe(406);

    // Batch quantity should have increased from 20 -> 40
    const meds = await request(ctx.app)
      .get("/api/tableRoute/get-all-med")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(meds.body[0].quantity).toBe(40);

    // StockMovement ledger has PURCHASE +20
    const movRes = await request(ctx.app)
      .get(`/api/tableRoute/stock-movements/${batchId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    const purchaseMov = movRes.body.find((m: any) => m.type === "PURCHASE");
    expect(purchaseMov).toBeTruthy();
    expect(purchaseMov.quantityDelta).toBe(20);
    expect(purchaseMov.balanceAfter).toBe(40);

    // GET /get-purchases returns 2 line items joined with vendor & invoice
    const purchases = await request(ctx.app)
      .get("/api/invoiceRoute/get-purchases")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(purchases.status).toBe(200);
    expect(purchases.body).toHaveLength(2);
    expect(
      purchases.body[0].invoicePriceToMaster.invoiceToVendor.vendor_name
    ).toBe("Apollo Wholesalers");
    expect(purchases.body[0].invoicePriceToMaster.added_stock).toBe(20);
  });

  it("rejects missing vendor (404) and empty items (400)", async () => {
    const emptyItems = await request(ctx.app)
      .post("/api/invoiceRoute/create-invoice")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        invoice_No: "INV-EMPTY",
        invoice_date: "2026-12-20",
        vendor: "VND-100",
        gross_amount: 0,
        total_discount: 0,
        total_gst: 0,
        grand_total: 0,
        invoice_details: [],
      });
    expect(emptyItems.status).toBe(400);

    const unknownVendor = await request(ctx.app)
      .post("/api/invoiceRoute/create-invoice")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        invoice_No: "INV-NOVND",
        invoice_date: "2026-12-20",
        vendor: "NON_EXISTENT",
        gross_amount: 100,
        total_discount: 0,
        total_gst: 0,
        grand_total: 100,
        invoice_details: [
          {
            batchId,
            quantity: 1,
            mrp: 120,
            rate: 80,
            gst: 12,
            discount: 0,
          },
        ],
      });
    expect(unknownVendor.status).toBe(404);
  });
});
