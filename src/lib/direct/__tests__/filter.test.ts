import { expect, it } from "vitest";
import { startupIds } from "../filter";
it("startupIds picks only startup sources", () => expect([...startupIds([{ id: "a" }, { id: "b", group: "startups" }])]).toEqual(["b"]));
