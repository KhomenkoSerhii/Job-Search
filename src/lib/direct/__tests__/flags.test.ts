import { describe, expect, it } from "vitest";
import { jobFlags } from "../flags";

const flags = (description: string, title = "Frontend Engineer") =>
  jobFlags({ title, company: "Acme", description }).map((f) => f.kind);

describe("jobFlags", () => {
  it("flags gambling products in English and Ukrainian", () => {
    expect(flags("We build a sportsbook and casino platform.")).toEqual(["gambling"]);
    expect(flags("Продукт у сфері азартних ігор.")).toEqual(["gambling"]);
  });

  it("does not flag plain gaming or time slots", () => {
    expect(flags("We make mobile games. Book interview slots online.")).toEqual([]);
  });

  it("flags adult products", () => {
    expect(flags("A leading adult entertainment platform.")).toEqual(["adult"]);
  });

  it("flags residency requirements outside Ukraine with the sentence as evidence", () => {
    const [flag] = jobFlags({ title: "Dev", company: "Acme", description: "Great team. You must be based in Romania. Remote." });
    expect(flag).toEqual({ kind: "location", evidence: "You must be based in Romania" });
    expect(flags("Candidates need US citizenship and a security clearance.")).toEqual(["location"]);
  });

  it("flags location lists outside Ukraine and Europe only", () => {
    const loc = (...locations: string[]) => jobFlags({ title: "Dev", company: "Acme", description: "React", locations }).map((f) => f.kind);
    expect(loc("Bangalore, India")).toEqual(["location"]);
    expect(loc("Remote, Canada; Remote, United States")).toEqual(["location"]);
    expect(loc("Remote US")).toEqual(["location"]);
    for (const place of ["Tokyo", "Taipei", "Boulder, CO", "Dallas, TX", "NYC HQ", "Gurugram", "Remote, AMER", "Porto Alegre, Rio Grande do Sul, Brazil"]) {
      expect(loc(place), place).toEqual(["location"]);
    }
    for (const place of ["Remote, Global", "World Wide - Remote", "Berlin, DE", "Tirana, AL", "Porto, Portugal", "Remote, Global; United States"]) {
      expect(loc(place), place).toEqual([]);
    }
    expect(loc("PostalAddress, Remote.LATAM-country, Remote.AR")).toEqual(["location"]);
    expect(loc("Remote (Europe)")).toEqual([]);
    expect(loc("Київ, Варшава (Польща), віддалено")).toEqual([]);
    expect(loc("Bulgaria, Croatia, Poland, Ukraine")).toEqual([]);
    expect(loc("Remote, United States", "Remote UK")).toEqual([]);
    expect(loc("віддалено")).toEqual([]);
    expect(loc("за кордоном, віддалено")).toEqual([]);
    expect(loc("Gibraltar")).toEqual([]);
    expect(loc()).toEqual([]);
    const [flag] = jobFlags({ title: "Dev", company: "Acme", description: "React", locations: ["Remote Canada"] });
    expect(flag.evidence).toBe("Локації: Remote Canada");
  });

  it("ignores residency wording that includes Ukraine or Europe", () => {
    expect(flags("You must be based in Poland or Ukraine.")).toEqual([]);
    expect(flags("You should be located in Europe.")).toEqual([]);
  });

  it("flags unpaid roles but not free perks", () => {
    expect(flags("All team members work on a volunteer basis.")).toEqual(["unpaid"]);
    expect(flags("Безоплатні заняття спортом і обіди.")).toEqual([]);
  });

  it("returns no flags for an ordinary vacancy", () => {
    expect(flags("React, TypeScript, remote from Ukraine, paid vacation.")).toEqual([]);
  });
});
