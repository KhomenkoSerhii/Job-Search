import { describe, expect, it, beforeEach, vi } from "vitest";
import type { FavouriteMap } from "@/lib/favourites";
import type { StatusMap } from "@/lib/types";

// In-memory stand-in for KV, shared by the route and by lib/user.
const store = new Map<string, unknown>();

vi.mock("@/lib/kv", () => ({
  KV_PREFIX: "jss:",
  kvEnabled: () => true,
  kvGetJSON: vi.fn(async (key: string) => store.get(key) ?? null),
  kvSetJSON: vi.fn(async (key: string, value: unknown) => {
    store.set(key, value);
  }),
}));

const { GET, PUT } = await import("@/app/api/state/route");

const UID = "user-abcdefgh";
const K = {
  statuses: `jss:u:${UID}:statuses`,
  seen: `jss:u:${UID}:seen`,
  favourites: `jss:u:${UID}:favourites`,
  removed: `jss:u:${UID}:statusesRemoved`,
};

function put(body: unknown): Promise<Response> {
  return PUT(
    new Request("http://localhost/api/state", {
      method: "PUT",
      headers: { "x-user-id": UID, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("PUT /api/state — per-field merging", () => {
  beforeEach(() => {
    store.clear();
    store.set(K.statuses, { "https://job/1": { status: "applied", ts: 1000 } } as StatusMap);
    store.set(K.seen, ["https://job/1", "https://job/2"]);
  });

  // This is the property that lets the Resources tab own its own sync instead of
  // routing favourites through JobsTab's state.
  it("a favourites-only body leaves stored statuses and seen untouched", async () => {
    const res = await put({ favourites: { otta: { fav: true, ts: 500 } } });
    const data = (await res.json()) as {
      statuses: StatusMap;
      seen: string[];
      favourites: FavouriteMap;
    };

    expect(data.statuses).toEqual({ "https://job/1": { status: "applied", ts: 1000 } });
    expect(data.seen).toEqual(["https://job/1", "https://job/2"]);
    expect(data.favourites).toEqual({ otta: { fav: true, ts: 500 } });

    expect(store.get(K.statuses)).toEqual({ "https://job/1": { status: "applied", ts: 1000 } });
    expect(store.get(K.seen)).toEqual(["https://job/1", "https://job/2"]);
  });

  it("a statuses/seen-only body leaves stored favourites untouched", async () => {
    store.set(K.favourites, { otta: { fav: true, ts: 500 } } as FavouriteMap);

    await put({ statuses: { "https://job/3": { status: "star", ts: 2000 } }, seen: ["https://job/3"] });

    expect(store.get(K.favourites)).toEqual({ otta: { fav: true, ts: 500 } });
  });

  it("merges favourites per id, newer timestamp winning", async () => {
    store.set(K.favourites, {
      otta: { fav: true, ts: 100 },
      djinni: { fav: true, ts: 900 },
    } as FavouriteMap);

    const res = await put({
      favourites: {
        otta: { fav: false, ts: 300 }, // newer removal wins
        djinni: { fav: false, ts: 400 }, // older than stored, must lose
      },
    });
    const data = (await res.json()) as { favourites: FavouriteMap };

    expect(data.favourites.otta).toEqual({ fav: false, ts: 300 });
    expect(data.favourites.djinni).toEqual({ fav: true, ts: 900 });
  });

  it("an empty body is a no-op across every field", async () => {
    store.set(K.favourites, { otta: { fav: true, ts: 500 } } as FavouriteMap);

    await put({});

    expect(store.get(K.statuses)).toEqual({ "https://job/1": { status: "applied", ts: 1000 } });
    expect(store.get(K.seen)).toEqual(["https://job/1", "https://job/2"]);
    expect(store.get(K.favourites)).toEqual({ otta: { fav: true, ts: 500 } });
  });
});

describe("PUT /api/state — removed statuses", () => {
  const URL = "https://job/1";
  beforeEach(() => {
    store.clear();
    store.set(K.statuses, { [URL]: { status: "star", ts: 1000 }, "https://job/2": { status: "star", ts: 1000 } } as StatusMap);
  });

  it("deletes a removed entry and keeps the others", async () => {
    await put({ statuses: {}, removed: { [URL]: 2000 } });
    expect(Object.keys(store.get(K.statuses) as StatusMap)).toEqual(["https://job/2"]);
    expect(store.get(K.removed)).toEqual({ [URL]: 2000 });
  });

  it("a stale copy from another device does not bring it back", async () => {
    await put({ statuses: {}, removed: { [URL]: 2000 } });
    await put({ statuses: { [URL]: { status: "star", ts: 1000 } } });
    expect(store.get(K.statuses)).not.toHaveProperty([URL]);
  });

  it("adding the job again after the removal keeps it", async () => {
    await put({ statuses: {}, removed: { [URL]: 2000 } });
    await put({ statuses: { [URL]: { status: "star", ts: 3000 } }, removed: { [URL]: 2000 } });
    expect((store.get(K.statuses) as StatusMap)[URL]).toEqual({ status: "star", ts: 3000 });
  });

  it("the later removal wins, and a body without removals changes nothing", async () => {
    await put({ removed: { [URL]: 2000 } });
    await put({ removed: { [URL]: 1500 } });
    await put({});
    expect(store.get(K.removed)).toEqual({ [URL]: 2000 });
  });

  it("GET returns the removals", async () => {
    await put({ removed: { [URL]: 2000 } });
    const res = await GET(new Request("http://localhost/api/state", { headers: { "x-user-id": UID } }));
    expect((await res.json()).removed).toEqual({ [URL]: 2000 });
  });
});

describe("GET /api/state", () => {
  beforeEach(() => store.clear());

  it("returns favourites alongside statuses and seen", async () => {
    store.set(K.favourites, { otta: { fav: true, ts: 500 } } as FavouriteMap);

    const res = await GET(
      new Request("http://localhost/api/state", { headers: { "x-user-id": UID } }),
    );
    const data = (await res.json()) as { enabled: boolean; favourites: FavouriteMap };

    expect(data.enabled).toBe(true);
    expect(data.favourites).toEqual({ otta: { fav: true, ts: 500 } });
  });

  it("defaults favourites to an empty map when nothing is stored", async () => {
    const res = await GET(
      new Request("http://localhost/api/state", { headers: { "x-user-id": UID } }),
    );
    const data = (await res.json()) as { favourites: FavouriteMap };

    expect(data.favourites).toEqual({});
  });
});
