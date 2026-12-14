import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import {
  setupApiTestContext,
  defaultAdminPayload,
  TestContext,
} from "../helpers/testDb";

describe("Sales Memo API (/api/memoRoute)", () => {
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
      .post("/api/tableRoute/add-new-med")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        medicine_name: "Cetirizine 10mg",
        pack: "10 Tabs",
        mfgBy: "Dr Reddys",
        batchNo: "CET-01",
        quantity: 25,
        location: "Rack C1",
        mrp: 20,
        rate: 15,
        gst: 12,
        discount: 0,
        expiry: "2028-11-30",
      });

    const meds = await request(ctx.app)
      .get("/api/tableRoute/get-all-med")
      .set("Authorization", `Bearer ${adminToken}`);
    batchId = meds.body[0].batchId;
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("creates a sales memo, deducts stock, edits memo with stock delta reconciliation, and archives memo", async () => {
    // 1. Initial memo counter
    const countRes = await request(ctx.app)
      .get("/api/memoRoute/")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(countRes.status).toBe(200);
    expect(countRes.body.memoCount).toBe(0);

    // 2. Insufficient stock is rejected with 400
    const overSell = await request(ctx.app)
      .post("/api/memoRoute/add-new-memo")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        memoNo: "AT26120",
        patient_name: "Amit Roy",
        doctor_name: "Dr. Bose",
        contact: "9876543210",
        diagnostics: "Allergy",
        address: "Salt Lake",
        transaction_id: "TXN-001",
        payment_method: "UPI",
        payment_status: "PAID",
        gross_amount: 600,
        total_discount: 0,
        total_gst: 72,
        grand_total: 672,
        memo_prices: [
          {
            batchId,
            batchNo: "CET-01",
            medicine_name: "Cetirizine 10mg",
            quantity: 30,
            mrp: 20,
            rate: 15,
            gst: 12,
            discount: 0,
            total_price: 600,
          },
        ],
      });
    expect(overSell.status).toBe(400);
    expect(overSell.body.message).toContain("Insufficient stock");

    // 3. Valid sale of 10 units
    const createMemo = await request(ctx.app)
      .post("/api/memoRoute/add-new-memo")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        memoNo: "AT26120",
        patient_name: "Amit Roy",
        doctor_name: "Dr. Bose",
        contact: "9876543210",
        diagnostics: "Allergy",
        address: "Salt Lake",
        transaction_id: "TXN-001",
        payment_method: "UPI",
        payment_status: "PAID",
        gross_amount: 200,
        total_discount: 0,
        total_gst: 24,
        grand_total: 224,
        memo_prices: [
          {
            batchId,
            batchNo: "CET-01",
            medicine_name: "Cetirizine 10mg",
            quantity: 10,
            mrp: 20,
            rate: 15,
            gst: 12,
            discount: 0,
            total_price: 200,
          },
        ],
      });
    expect(createMemo.status).toBe(201);

    // Stock should now be 25 - 10 = 15
    let meds = await request(ctx.app)
      .get("/api/tableRoute/get-all-med")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(meds.body[0].quantity).toBe(15);

    // GET /get-memos and /get-sells
    const memosRes = await request(ctx.app)
      .get("/api/memoRoute/get-memos")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(memosRes.status).toBe(200);
    expect(memosRes.body).toHaveLength(1);
    expect(memosRes.body[0].total_quantity).toBe(10);

    const sellsRes = await request(ctx.app)
      .get("/api/memoRoute/get-sells")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(sellsRes.status).toBe(200);
    expect(sellsRes.body).toHaveLength(1);
    expect(sellsRes.body[0].medicine_name).toBe("Cetirizine 10mg");

    // 4. Fetch memo for editing -> availableStock = 15 + 10 = 25
    const editFetch = await request(ctx.app)
      .get("/api/memoRoute/get-edited-memo?memoId=AT26120")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(editFetch.status).toBe(200);
    expect(editFetch.body.memo_prices[0].availableStock).toBe(25);

    // 5. Update memo quantity from 10 -> 4 (delta = +6 returned to stock -> 21)
    const updateRes = await request(ctx.app)
      .put("/api/memoRoute/set-memo")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        memoNo: "AT26120",
        patient_name: "Amit Roy",
        doctor_name: "Dr. Bose",
        contact: "9876543210",
        gross_amount: 80,
        total_discount: 0,
        total_gst: 9.6,
        grand_total: 89.6,
        memo_prices: [
          {
            batchId,
            batchNo: "CET-01",
            medicine_name: "Cetirizine 10mg",
            quantity: 4,
            mrp: 20,
            rate: 15,
            gst: 12,
            discount: 0,
            total_price: 80,
          },
        ],
      });
    expect(updateRes.status).toBe(200);

    meds = await request(ctx.app)
      .get("/api/tableRoute/get-all-med")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(meds.body[0].quantity).toBe(21);

    // Verify SALE_EDIT movement recorded
    const movRes = await request(ctx.app)
      .get(`/api/tableRoute/stock-movements/${batchId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    const editMov = movRes.body.find((m: any) => m.type === "SALE_EDIT");
    expect(editMov).toBeTruthy();
    expect(editMov.quantityDelta).toBe(6);
    expect(editMov.balanceAfter).toBe(21);

    // 6. Soft-delete memo
    const delRes = await request(ctx.app)
      .delete("/api/memoRoute/delete-memo")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ memoNo: "AT26120" });
    expect(delRes.status).toBe(200);

    const afterDelMemos = await request(ctx.app)
      .get("/api/memoRoute/get-memos")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(afterDelMemos.body).toHaveLength(0);
  });

  it("blocks editing memos older than 10 days with 403", async () => {
    await request(ctx.app)
      .post("/api/memoRoute/add-new-memo")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        memoNo: "AT2612OLD",
        patient_name: "Old Patient",
        doctor_name: "Dr. Old",
        contact: "9876543210",
        gross_amount: 20,
        total_discount: 0,
        total_gst: 0,
        grand_total: 20,
        memo_prices: [
          {
            batchId,
            batchNo: "CET-01",
            medicine_name: "Cetirizine 10mg",
            quantity: 1,
            mrp: 20,
            rate: 15,
            gst: 0,
            discount: 0,
            total_price: 20,
          },
        ],
      });

    // Backdate memoDate by 15 days
    const fifteenDaysAgo = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
    await ctx.prisma.salesMemo.update({
      where: { memoNo: "AT2612OLD" },
      data: { memoDate: fifteenDaysAgo },
    });

    const res = await request(ctx.app)
      .get("/api/memoRoute/get-edited-memo?memoId=AT2612OLD")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(403);
    expect(res.body.message).toContain("older than 10 days");
  });
});
