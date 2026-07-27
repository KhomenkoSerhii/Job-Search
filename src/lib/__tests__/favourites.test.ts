import { describe, expect, it } from "vitest";
import {
  isFavourite,
  mergeFavourites,
  toggleFavourite,
  type FavouriteMap,
} from "@/lib/favourites";

describe("mergeFavourites", () => {
  it("keeps the newer entry regardless of which side it is on", () => {
    const older: FavouriteMap = { otta: { fav: true, ts: 100 } };
    const newer: FavouriteMap = { otta: { fav: false, ts: 200 } };

    expect(mergeFavourites(older, newer).otta).toEqual({ fav: false, ts: 200 });
    expect(mergeFavourites(newer, older).otta).toEqual({ fav: false, ts: 200 });
  });

  it("lets a tombstone win over an older favourite — a removal must propagate", () => {
    const local: FavouriteMap = { djinni: { fav: true, ts: 100 } };
    const remote: FavouriteMap = { djinni: { fav: false, ts: 300 } };

    expect(isFavourite(mergeFavourites(local, remote), "djinni")).toBe(false);
  });

  it("lets a newer favourite win over an older tombstone — a re-add must propagate", () => {
    const local: FavouriteMap = { djinni: { fav: false, ts: 100 } };
    const remote: FavouriteMap = { djinni: { fav: true, ts: 300 } };

    expect(isFavourite(mergeFavourites(local, remote), "djinni")).toBe(true);
  });

  it("resolves an exact tie in favour of the incoming side", () => {
    const stored: FavouriteMap = { otta: { fav: true, ts: 500 } };
    const incoming: FavouriteMap = { otta: { fav: false, ts: 500 } };

    expect(mergeFavourites(stored, incoming).otta.fav).toBe(false);
  });

  it("unions disjoint maps", () => {
    const a: FavouriteMap = { otta: { fav: true, ts: 100 } };
    const b: FavouriteMap = { djinni: { fav: true, ts: 100 } };

    expect(mergeFavourites(a, b)).toEqual({
      otta: { fav: true, ts: 100 },
      djinni: { fav: true, ts: 100 },
    });
  });

  it("treats an empty map as an identity on both sides", () => {
    const map: FavouriteMap = { otta: { fav: true, ts: 100 } };

    expect(mergeFavourites(map, {})).toEqual(map);
    expect(mergeFavourites({}, map)).toEqual(map);
    expect(mergeFavourites({}, {})).toEqual({});
  });

  it("does not mutate its inputs", () => {
    const a: FavouriteMap = { otta: { fav: true, ts: 100 } };
    const b: FavouriteMap = { otta: { fav: false, ts: 200 } };
    mergeFavourites(a, b);

    expect(a).toEqual({ otta: { fav: true, ts: 100 } });
    expect(b).toEqual({ otta: { fav: false, ts: 200 } });
  });
});

describe("isFavourite", () => {
  it("is false for a tombstone and for an id that was never stored", () => {
    const map: FavouriteMap = { otta: { fav: false, ts: 100 } };

    expect(isFavourite(map, "otta")).toBe(false);
    expect(isFavourite(map, "never-seen")).toBe(false);
  });

  it("is true only for a live favourite", () => {
    expect(isFavourite({ otta: { fav: true, ts: 100 } }, "otta")).toBe(true);
  });
});

describe("toggleFavourite", () => {
  it("adds a favourite with the given timestamp", () => {
    const next = toggleFavourite({}, "otta", 1234);

    expect(next.otta).toEqual({ fav: true, ts: 1234 });
  });

  it("writes a tombstone rather than deleting the key, so the removal can sync", () => {
    const next = toggleFavourite({ otta: { fav: true, ts: 100 } }, "otta", 500);

    expect(next.otta).toEqual({ fav: false, ts: 500 });
    expect("otta" in next).toBe(true);
  });

  it("leaves other entries untouched and does not mutate the input", () => {
    const map: FavouriteMap = { otta: { fav: true, ts: 100 } };
    const next = toggleFavourite(map, "djinni", 200);

    expect(next.otta).toBe(map.otta);
    expect(map.djinni).toBeUndefined();
  });
});
