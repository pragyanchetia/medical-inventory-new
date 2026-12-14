import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import {
  setupApiTestContext,
  defaultAdminPayload,
  TestContext,
} from "../helpers/testDb";

describe("Medicine & Inventory API (/api/tableRoute)", () => {
  let ctx: TestContext;
  let adminToken: string;
  let empToken: string;

  const sampleMedicine = {
    medicine_name: "Paracetamol 650",
    medicine_type: "Tablet",
    pack: "15 Tabs",
    mfgBy: "Cipla",
    hsnCode: "3004",
    mkdBy: "Cipla Health",
    batchNo: "B-PARA-01",
    quantity: 50,
    location: "Rack A1",
    mrp: 35,
    rate: 25,
    gst: 12,
    discount: 5,
    expiry: "2028-12-31",
  };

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
      .post("/api/userRoute/employers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        empId: "emp_inv",
        name: "Staff",
        password: "Password123!",
        confirmPassword: "Password123!",
      });
    const login = await request(ctx.app).post("/api/userRoute/login").send({
      role: "employer",
      loginId: "emp_inv",
      password: "Password123!",
    });
    empToken = login.body.token;
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("validates medicine inputs on POST /add-new-med", async () => {
    const missing = await request(ctx.app)
      .post("/api/tableRoute/add-new-med")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ medicine_name: "Only Name", expiry: "2028-12-31" });
    expect(missing.status).toBe(400);

    const badQty = await request(ctx.app)
      .post("/api/tableRoute/add-new-med")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...sampleMedicine, quantity: 0 });
    expect(badQty.status).toBe(400);

    const badGst = await request(ctx.app)
      .post("/api/tableRoute/add-new-med")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...sampleMedicine, gst: 150 });
    expect(badGst.status).toBe(400);
  });

  it("creates batches, computes total_stock across batches, rejects duplicate batch, tops up stock, and archives", async () => {
    const res1 = await request(ctx.app)
      .post("/api/tableRoute/add-new-med")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(sampleMedicine);
    expect(res1.status).toBe(201);

    // Duplicate (medicine, batchNo) -> 406
    const dup = await request(ctx.app)
      .post("/api/tableRoute/add-new-med")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(sampleMedicine);
    expect(dup.status).toBe(406);

    // Second batch for same medicine
    const res2 = await request(ctx.app)
      .post("/api/tableRoute/add-new-med")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...sampleMedicine, batchNo: "B-PARA-02", quantity: 30 });
    expect(res2.status).toBe(201);

    // Fetch all medicines and check derived totals
    const listRes = await request(ctx.app)
      .get("/api/tableRoute/get-all-med")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(2);
    expect(listRes.body[0].batchToMedicine.total_stock).toBe(80);
    const batch1 = listRes.body.find((b: any) => b.batchNo === "B-PARA-01");
    expect(batch1.total_amount).toBe(1250);
    expect(batch1.net_pricing).toBe(26.75);

    // Employer cannot call admin-only /add-med-stock or /delete-batch
    const empTopUp = await request(ctx.app)
      .post("/api/tableRoute/add-med-stock")
      .set("Authorization", `Bearer ${empToken}`)
      .send({ batchId: batch1.batchId, stockInt: 10 });
    expect(empTopUp.status).toBe(403);

    // Admin tops up stock
    const topUp = await request(ctx.app)
      .post("/api/tableRoute/add-med-stock")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ batchId: batch1.batchId, stockInt: 15 });
    expect(topUp.status).toBe(201);

    // Verify stock movements ledger (INITIAL + ADJUSTMENT)
    const movRes = await request(ctx.app)
      .get(`/api/tableRoute/stock-movements/${batch1.batchId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(movRes.status).toBe(200);
    expect(movRes.body.map((m: any) => m.type)).toEqual(
      expect.arrayContaining(["INITIAL", "ADJUSTMENT"])
    );
    const adj = movRes.body.find((m: any) => m.type === "ADJUSTMENT");
    expect(adj.quantityDelta).toBe(15);
    expect(adj.balanceAfter).toBe(65);

    // Archive batch1
    const delRes = await request(ctx.app)
      .delete("/api/tableRoute/delete-batch")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ batchId: batch1.batchId });
    expect(delRes.status).toBe(200);

    // Archived batch no longer in /get-stocked-med
    const stocked = await request(ctx.app)
      .get("/api/tableRoute/get-stocked-med")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(stocked.status).toBe(200);
    expect(stocked.body).toHaveLength(1);
    expect(stocked.body[0].batchNo).toBe("B-PARA-02");
  });
});
