import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import {
  setupApiTestContext,
  defaultAdminPayload,
  TestContext,
} from "../helpers/testDb";

describe("Vendor API (/api/vendorRoute)", () => {
  let ctx: TestContext;
  let adminToken: string;

  const sampleVendor = {
    vendorMasterId: "VND-001",
    vendor_name: "MedLine Distributors",
    address: "42 Pharma Park, Pune",
    phone_no: "9811223344",
    email: "orders@medline.in",
    dl_no: "DL-PN-9001",
    gstin: "27MEDLN1234F1Z2",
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
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res = await request(ctx.app).get("/api/vendorRoute/get-vendor");
    expect(res.status).toBe(401);
  });

  it("validates required fields, phone, and email on POST /add-vendor", async () => {
    const missing = await request(ctx.app)
      .post("/api/vendorRoute/add-vendor")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ vendorMasterId: "V1" });
    expect(missing.status).toBe(400);

    const badPhone = await request(ctx.app)
      .post("/api/vendorRoute/add-vendor")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...sampleVendor, phone_no: "12345" });
    expect(badPhone.status).toBe(400);

    const badEmail = await request(ctx.app)
      .post("/api/vendorRoute/add-vendor")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ...sampleVendor, email: "invalid-email" });
    expect(badEmail.status).toBe(400);
  });

  it("creates vendor, rejects duplicates with 406, and returns serialized vendor list", async () => {
    const createRes = await request(ctx.app)
      .post("/api/vendorRoute/add-vendor")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(sampleVendor);
    expect(createRes.status).toBe(201);
    expect(createRes.body.message).toBe("Vendor Added Successfully!");

    // Duplicate vendorCode
    const dupCode = await request(ctx.app)
      .post("/api/vendorRoute/add-vendor")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...sampleVendor,
        vendor_name: "Other Name",
        dl_no: "DL-OTHER",
        gstin: "27OTHER1234F1Z2",
      });
    expect(dupCode.status).toBe(406);
    expect(dupCode.body.message).toContain("Wholesaler ID");

    // Duplicate GSTIN
    const dupGstin = await request(ctx.app)
      .post("/api/vendorRoute/add-vendor")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...sampleVendor,
        vendorMasterId: "VND-002",
        vendor_name: "Other Name",
        dl_no: "DL-OTHER",
      });
    expect(dupGstin.status).toBe(406);
    expect(dupGstin.body.message).toContain("GSTIN");

    // Fetch vendors
    const listRes = await request(ctx.app)
      .get("/api/vendorRoute/get-vendor")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0]).toMatchObject({
      vendorMasterId: "VND-001",
      vendor_name: "MedLine Distributors",
      phone_no: "9811223344",
      dl_no: "DL-PN-9001",
      gstin: "27MEDLN1234F1Z2",
      vendor_invoices: [],
    });
  });
});
