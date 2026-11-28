import { describe, expect, it } from "vitest";
import { roleForCredentials } from "./auth";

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
