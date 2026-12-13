import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import {
  setupApiTestContext,
  defaultAdminPayload,
  TestContext,
} from "../helpers/testDb";

describe("User, Auth, Shop & Employer API (/api/userRoute)", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupApiTestContext();
  });

  beforeEach(async () => {
    await ctx.resetDb();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("GET /status reports adminRegistered=false before registration", async () => {
    const res = await request(ctx.app).get("/api/userRoute/status");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ adminRegistered: false, shop: null });
  });

  it("POST /admin/register validates required fields, password match, and phone", async () => {
    const badRes = await request(ctx.app)
      .post("/api/userRoute/admin/register")
      .send({ admId: "admin_01" });
    expect(badRes.status).toBe(400);

    const mismatchRes = await request(ctx.app)
      .post("/api/userRoute/admin/register")
      .send({ ...defaultAdminPayload, confirmPassword: "DifferentPassword" });
    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.message).toContain("do not match");

    const badPhoneRes = await request(ctx.app)
      .post("/api/userRoute/admin/register")
      .send({ ...defaultAdminPayload, primary_phone: "12345" });
    expect(badPhoneRes.status).toBe(400);
  });

  it("POST /admin/register creates Shop + Admin once and blocks second registration", async () => {
    const res = await request(ctx.app)
      .post("/api/userRoute/admin/register")
      .send(defaultAdminPayload);

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.loginId).toBe("admin_01");
    expect(res.body.user.role).toBe("admin");
    expect(res.body.shop.shop_name).toBe("Apollo Test Pharmacy");

    const statusRes = await request(ctx.app).get("/api/userRoute/status");
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.adminRegistered).toBe(true);
    expect(statusRes.body.shop.gstin).toBe("27ABCDE1234F1Z5");

    const secondRes = await request(ctx.app)
      .post("/api/userRoute/admin/register")
      .send({ ...defaultAdminPayload, admId: "admin_02" });
    expect(secondRes.status).toBe(403);
  });

  it("handles login, /me session hydration, and shop profile updates", async () => {
    const reg = await request(ctx.app)
      .post("/api/userRoute/admin/register")
      .send(defaultAdminPayload);
    expect(reg.status).toBe(201);

    // Wrong password
    const wrongPwd = await request(ctx.app)
      .post("/api/userRoute/login")
      .send({ role: "admin", loginId: "admin_01", password: "WrongPassword" });
    expect(wrongPwd.status).toBe(401);

    // Wrong role
    const wrongRole = await request(ctx.app)
      .post("/api/userRoute/login")
      .send({
        role: "employer",
        loginId: "admin_01",
        password: defaultAdminPayload.password,
      });
    expect(wrongRole.status).toBe(401);

    // Valid admin login
    const login = await request(ctx.app).post("/api/userRoute/login").send({
      role: "admin",
      loginId: "admin_01",
      password: defaultAdminPayload.password,
    });
    expect(login.status).toBe(200);
    const adminToken = login.body.token;

    // /me without token
    const unauthMe = await request(ctx.app).get("/api/userRoute/me");
    expect(unauthMe.status).toBe(401);

    // /me with token
    const me = await request(ctx.app)
      .get("/api/userRoute/me")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.loginId).toBe("admin_01");

    // Update shop profile
    const shopUpdate = await request(ctx.app)
      .put("/api/userRoute/shop")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        shop_name: "Apollo Updated Pharmacy",
        owner_name: "Dr. A. Sharma",
        gstin: "27ABCDE1234F1Z5",
        dl_no: "DL-MH-2026-001",
        address: "456 New Avenue, Mumbai",
        primary_phone: "9876543210",
        email: "updated@testpharmacy.com",
      });
    expect(shopUpdate.status).toBe(200);
    expect(shopUpdate.body.shop.shop_name).toBe("Apollo Updated Pharmacy");
  });

  it("supports full Employer lifecycle: create, list, login, RBAC, toggle, reset password, delete", async () => {
    const reg = await request(ctx.app)
      .post("/api/userRoute/admin/register")
      .send(defaultAdminPayload);
    const adminToken = reg.body.token;

    // Create employer
    const createEmp = await request(ctx.app)
      .post("/api/userRoute/employers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        empId: "emp_01",
        name: "Riya Verma",
        phone: "9988776655",
        password: "EmpPassword1!",
        confirmPassword: "EmpPassword1!",
      });
    expect(createEmp.status).toBe(201);
    const empUserId = createEmp.body.employer.userId;

    // Duplicate empId rejected with 409
    const dupEmp = await request(ctx.app)
      .post("/api/userRoute/employers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        empId: "emp_01",
        password: "EmpPassword1!",
        confirmPassword: "EmpPassword1!",
      });
    expect(dupEmp.status).toBe(409);

    // List employers
    const listRes = await request(ctx.app)
      .get("/api/userRoute/employers")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].loginId).toBe("emp_01");

    // Employer login
    const empLogin = await request(ctx.app).post("/api/userRoute/login").send({
      role: "employer",
      loginId: "emp_01",
      password: "EmpPassword1!",
    });
    expect(empLogin.status).toBe(200);
    const empToken = empLogin.body.token;

    // RBAC: Employer cannot access admin-only endpoints
    const forbiddenList = await request(ctx.app)
      .get("/api/userRoute/employers")
      .set("Authorization", `Bearer ${empToken}`);
    expect(forbiddenList.status).toBe(403);

    const forbiddenShop = await request(ctx.app)
      .put("/api/userRoute/shop")
      .set("Authorization", `Bearer ${empToken}`)
      .send({});
    expect(forbiddenShop.status).toBe(403);

    // Admin deactivates employer -> employer login rejected with 403
    const deactivate = await request(ctx.app)
      .patch(`/api/userRoute/employers/${empUserId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivate.status).toBe(200);
    expect(deactivate.body.employer.isActive).toBe(false);

    const blockedLogin = await request(ctx.app)
      .post("/api/userRoute/login")
      .send({
        role: "employer",
        loginId: "emp_01",
        password: "EmpPassword1!",
      });
    expect(blockedLogin.status).toBe(403);

    // Admin reactivates and resets password
    const resetRes = await request(ctx.app)
      .patch(`/api/userRoute/employers/${empUserId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        isActive: true,
        password: "NewPassword9!",
        confirmPassword: "NewPassword9!",
      });
    expect(resetRes.status).toBe(200);

    const loginNewPwd = await request(ctx.app)
      .post("/api/userRoute/login")
      .send({
        role: "employer",
        loginId: "emp_01",
        password: "NewPassword9!",
      });
    expect(loginNewPwd.status).toBe(200);

    // Hard delete unreferenced employer
    const delRes = await request(ctx.app)
      .delete(`/api/userRoute/employers/${empUserId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.message).toContain("deleted");
  });
});
