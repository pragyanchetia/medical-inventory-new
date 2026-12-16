import { describe, it, expect, beforeEach } from "vitest";
import { server } from "@/utils/server";

describe("server axios instance", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("configures the local backend baseURL with credentials", () => {
    expect(server.defaults.baseURL).toBe("http://127.0.0.1:4000/api/");
    expect(server.defaults.withCredentials).toBe(true);
  });

  it("attaches Bearer token from localStorage and removes it when absent", () => {
    const handlers = (server.interceptors.request as any).handlers;
    const fulfilled = handlers[0].fulfilled;

    localStorage.setItem("token", "my-jwt-token");
    const withToken = fulfilled({ headers: {} });
    expect(withToken.headers.Authorization).toBe("Bearer my-jwt-token");

    localStorage.removeItem("token");
    const withoutToken = fulfilled({
      headers: { Authorization: "Bearer stale-token" },
    });
    expect(withoutToken.headers.Authorization).toBeUndefined();
  });
});
