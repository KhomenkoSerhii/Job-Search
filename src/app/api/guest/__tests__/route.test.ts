import { describe, expect, it } from "vitest";
import { DELETE, POST } from "../route";

describe("/api/guest", () => {
  it("POST sets the guest cookie for the whole site; DELETE clears it", () => {
    const on = POST().headers.get("set-cookie") ?? "";
    expect(on).toMatch(/^jsb_guest=1;/);
    expect(on).toContain("Path=/");
    expect(on.toLowerCase()).toContain("httponly");
    expect(DELETE().headers.get("set-cookie") ?? "").toMatch(/^jsb_guest=;.*Max-Age=0/);
  });
});
