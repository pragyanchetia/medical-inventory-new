import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { setupApiTestContext, TestContext } from "../helpers/testDb";

describe("Health, CORS, and Global Error Handling API", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupApiTestContext();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("GET /api/health returns ok status and runtime metadata", async () => {
    const res = await request(ctx.app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(typeof res.body.pid).toBe("number");
    expect(res.body.desktop).toBe(true);
  });

  it("returns 404 JSON for unknown API routes", async () => {
    const res = await request(ctx.app).get("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Requested API endpoint not found.");
  });

  it("returns 400 JSON for malformed JSON payload", async () => {
    const res = await request(ctx.app)
      .post("/api/userRoute/login")
      .set("Content-Type", "application/json")
      .send("{bad json");
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Invalid JSON request payload.");
  });

  it("allows CORS requests from allowlisted local origin", async () => {
    const res = await request(ctx.app)
      .get("/api/health")
      .set("Origin", "http://localhost:3000");
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe(
      "http://localhost:3000"
    );
  });

  it("rejects CORS requests from disallowed origins with 403", async () => {
    const res = await request(ctx.app)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");
    expect(res.status).toBe(403);
    expect(res.body.message).toContain("not allowed by CORS");
  });
});
