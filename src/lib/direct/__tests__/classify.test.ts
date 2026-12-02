import { describe, expect, it } from "vitest";
import { classifyJob } from "../classify";

const cls = (title: string, description = "", locations: string[] = []) => classifyJob({ title, description, locations });

describe("role", () => {
  it.each([
    ["Senior Frontend Engineer", "frontend"],
    ["React Developer", "frontend"],
    ["Full-Stack Engineer (React/Node)", "fullstack"],
    ["Fullstack Developer", "fullstack"],
    ["React Native Developer", "mobile"],
    ["iOS Engineer", "mobile"],
    ["Backend Engineer (TypeScript)", "backend"],
    ["Senior Golang Engineer", "backend"],
    ["Node.js Developer", "backend"],
    ["C# Developer", "backend"],
    ["Senior .NET Developer", "backend"],
    ["Software Engineer", "general"],
    ["Senior Software Developer", "general"],
  ])("%s -> %s", (title, role) => expect(cls(title).role).toBe(role));

  it.each(["Engineering Manager", "QA Automation Engineer", "DevOps Engineer", "Data Engineer", "Product Designer", "Account Executive", "Analog Layout Engineer"])(
    "%s is not an engineering role for the feed",
    (title) => expect(cls(title).role).toBeNull(),
  );
});

describe("seniority", () => {
  it.each([
    ["Senior Frontend Engineer", "senior"],
    ["Sr. React Developer", "senior"],
    ["Staff Software Engineer", "lead"],
    ["Lead Full Stack Developer", "lead"],
    ["Junior Frontend Developer", "junior"],
    ["Middle React Developer", "mid"],
    ["Frontend Engineer", null],
  ])("%s -> %s", (title, seniority) => expect(cls(title).seniority).toBe(seniority));
});

describe("AI-native", () => {
  it("tags the stack by title or an explicit phrase, not by a company slogan or tool names", () => {
    expect(cls("AI Engineer").stack).toContain("AI-native");
    expect(cls("Full-Stack Developer (AI-first)").stack).toContain("AI-native");
    expect(cls("Frontend Engineer", "We look for an AI-native software engineer.").stack).toContain("AI-native");
    expect(cls("Frontend Engineer", "Acme is an AI-native company. We use Claude Code and Cursor.").stack).not.toContain("AI-native");
    expect(cls("Machine Learning Engineer (LLM)").stack).not.toContain("AI-native");
  });
  it("gives AI Engineer an engineering role", () => {
    expect(cls("AI Engineer").role).toBe("general");
    expect(cls("AI-Native Engineer").role).toBe("general");
  });
});

describe("regions and openToUa", () => {
  it("worldwide is open", () => {
    const c = cls("Frontend Engineer", "We hire anywhere in the world.");
    expect(c.regions).toContain("worldwide");
    expect(c.openToUa).toBe(true);
  });
  it("EMEA and CET timezones are open", () => {
    expect(cls("Frontend Engineer", "", ["Remote - EMEA"]).openToUa).toBe(true);
    expect(cls("Frontend Engineer", "You overlap with CET working hours.").regions).toContain("europe");
  });
  it("US only is closed", () => {
    const c = cls("Frontend Engineer", "This role is US only.", ["Remote, United States"]);
    expect(c.regions).toContain("us");
    expect(c.openToUa).toBe(false);
  });
  it("must reside in Canada is closed", () => {
    expect(cls("Frontend Engineer", "Candidates must reside in Canada.").openToUa).toBe(false);
  });
  it("US or Europe is open", () => {
    expect(cls("Frontend Engineer", "Remote in the US or Europe.").openToUa).toBe(true);
  });
  it("Ukraine is open", () => {
    expect(cls("Frontend Engineer", "", ["Kyiv, Ukraine"]).regions).toContain("ukraine");
  });
  it("the location list outranks the description", () => {
    const text = "We serve customers worldwide and have offices across Europe.";
    for (const place of ["Remote Canada", "Remote US", "Bengaluru, India", "Tokyo", "Boulder, CO"]) {
      expect(cls("Frontend Engineer", text, [place]).openToUa, place).toBe(false);
    }
    expect(cls("Frontend Engineer", "Our US customers love us.", ["Berlin"]).openToUa).toBe(true);
    expect(cls("Frontend Engineer", text, ["Remote"]).openToUa).toBe(true);
    expect(cls("Frontend Engineer", "", ["віддалено"]).openToUa).toBeNull();
  });
  it("unknown stays null, a location red flag closes it", () => {
    expect(cls("Frontend Engineer").openToUa).toBeNull();
    expect(classifyJob({ title: "Frontend Engineer", description: "", locations: [], flags: [{ kind: "location", evidence: "x" }] }).openToUa).toBe(false);
  });
});

describe("salary", () => {
  it.each([
    ["Salary: $120k–150k", { min: 120000, max: 150000, currency: "USD", period: "year" }],
    ["€60,000 per year", { min: 60000, max: null, currency: "EUR", period: "year" }],
    ["$50/hour", { min: 50, max: null, currency: "USD", period: "hour" }],
    ["£4,500 - £5,500 per month", { min: 4500, max: 5500, currency: "GBP", period: "month" }],
    ["Salary: $80-120k", { min: 80000, max: 120000, currency: "USD", period: "year" }],
    ["$120k - $150,000", { min: 120000, max: 150000, currency: "USD", period: "year" }],
    ["USD 90 000 - 110 000", { min: 90000, max: 110000, currency: "USD", period: "year" }],
  ])("%s", (text, salary) => expect(cls("Frontend Engineer", text).salary).toEqual(salary));

  it("ignores funding amounts and tiny numbers", () => {
    expect(cls("Frontend Engineer", "We raised $100M in Series B.").salary).toBeNull();
    expect(cls("Frontend Engineer", "Get a $5 coffee voucher.").salary).toBeNull();
  });
  it.each(["We raised $150M in Series B.", "We raised $250 million.", "Valued at $1.2B."])("%s is not a salary", (text) =>
    expect(cls("Frontend Engineer", text).salary).toBeNull(),
  );
  it("prefers the salary over an earlier unrelated amount", () => {
    expect(cls("Frontend Engineer", "$1,000 learning budget. Salary $100k-120k").salary).toEqual({ min: 100000, max: 120000, currency: "USD", period: "year" });
  });
});

describe("stack", () => {
  it("finds profile technologies and common backend/mobile ones", () => {
    const c = cls("Full-Stack Engineer", "We use React, TypeScript, Node.js, PostgreSQL and Python.");
    expect(c.stack).toEqual(expect.arrayContaining(["React", "TypeScript", "Node.js", "PostgreSQL", "Python"]));
  });
  it("does not see Java in JavaScript", () => {
    expect(cls("Frontend Engineer", "Strong JavaScript skills.").stack).not.toContain("Java");
  });
});
