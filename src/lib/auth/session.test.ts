import { describe, expect, it } from "vitest";
import {
  createSessionToken,
  roleForCredentials,
  SESSION_MAX_AGE_S,
  safeNextPath,
  verifySessionToken,
} from "./session";

const secret = "x".repeat(32);

describe("session token", () => {
  it("round-trips the role", () => {
    const token = createSessionToken("admin", secret);
    expect(verifySessionToken(token, secret)?.role).toBe("admin");
  });

  it("rejects tampered, foreign, missing and expired tokens", () => {
    const token = createSessionToken("user", secret);
    const [, sig] = token.split(".");
    const forged = `${Buffer.from(JSON.stringify({ role: "admin", exp: Date.now() + 1e9 })).toString("base64url")}.${sig}`;
    expect(verifySessionToken(forged, secret)).toBeNull();
    expect(verifySessionToken(token, "y".repeat(32))).toBeNull();
    expect(verifySessionToken(undefined, secret)).toBeNull();
    expect(verifySessionToken("garbage", secret)).toBeNull();
    const later = Date.now() + SESSION_MAX_AGE_S * 1000 + 1;
    expect(verifySessionToken(token, secret, later)).toBeNull();
  });
});

describe("roleForCredentials", () => {
  const c = {
    APP_USER: "campo",
    APP_PASSWORD: "soja",
    ADMIN_USER: "agro",
    ADMIN_PASSWORD: "trigo",
  };
  it("maps credentials to roles", () => {
    expect(roleForCredentials("agro", "trigo", c)).toBe("admin");
    expect(roleForCredentials("campo", "soja", c)).toBe("user");
    expect(roleForCredentials("campo", "trigo", c)).toBeNull();
    expect(roleForCredentials("agro", "soja", c)).toBeNull();
  });
});

describe("safeNextPath", () => {
  it("only allows same-origin paths", () => {
    expect(safeNextPath("/historial")).toBe("/historial");
    expect(safeNextPath("//evil.com")).toBe("/");
    expect(safeNextPath("/\\evil.com")).toBe("/");
    expect(safeNextPath("https://evil.com")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });
});
