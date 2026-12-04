import { afterEach, describe, expect, it } from "vitest";
import { GET } from "../route";

const call = (auth?: string) => GET(new Request("http://localhost/api/cron", { headers: auth ? { authorization: auth } : {} }));

afterEach(() => {
  delete process.env.CRON_SECRET;
});

describe("GET /api/cron auth", () => {
  it("refuses everyone when CRON_SECRET is not configured", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer anything")).status).toBe(401);
    expect((await call("Bearer ")).status).toBe(401);
  });
  it("refuses a wrong secret", async () => {
    process.env.CRON_SECRET = "cron-secret";
    expect((await call("Bearer nope")).status).toBe(401);
    expect((await call("cron-secret")).status).toBe(401);
  });
});
