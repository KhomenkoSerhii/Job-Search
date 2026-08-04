import { describe, expect, it } from "vitest";
import { parseThreadsSearchHtml } from "../threadsSearch";

function htmlWithBlobs(...blobs: unknown[]): string {
  const scripts = blobs
    .map((b) => `<script type="application/json" data-sjs>${JSON.stringify(b)}</script>`)
    .join("\n");
  return `<html><body>${scripts}</body></html>`;
}

describe("parseThreadsSearchHtml", () => {
  it("parses a well-formed post node into a ThreadsPost", () => {
    const html = htmlWithBlobs({
      require: [
        [
          "SomeModule",
          "wrap",
          [
            {
              data: {
                edges: [
                  {
                    node: {
                      thread_items: [
                        {
                          post: {
                            code: "Cxyz123",
                            user: { username: "acme_hr" },
                            caption: { text: "We're hiring a <b>frontend</b> engineer!" },
                            taken_at: 1712000000,
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          ],
        ],
      ],
    });

    const posts = parseThreadsSearchHtml(html);

    expect(posts).toHaveLength(1);
    expect(posts[0]).toEqual({
      id: "threads:https://www.threads.net/@acme_hr/post/Cxyz123",
      text: "We're hiring a frontend engineer!",
      authorHandle: "@acme_hr",
      permalink: "https://www.threads.net/@acme_hr/post/Cxyz123",
      publishedAt: new Date(1712000000 * 1000).toISOString(),
    });
  });

  it("truncates long post text", () => {
    const longText = "a".repeat(3000);
    const html = htmlWithBlobs({
      post: {
        code: "Clong",
        user: { username: "verbose_co" },
        caption: { text: longText },
        taken_at: 1712000000,
      },
    });

    const posts = parseThreadsSearchHtml(html);

    expect(posts).toHaveLength(1);
    expect(posts[0].text.length).toBe(2000);
  });

  it("handles a null caption and missing taken_at", () => {
    const html = htmlWithBlobs({
      post: {
        code: "Cnocaption",
        user: { username: "quiet_co" },
        caption: null,
      },
    });

    const posts = parseThreadsSearchHtml(html);

    expect(posts).toHaveLength(1);
    expect(posts[0].text).toBe("");
    expect(posts[0].publishedAt).toBeNull();
  });

  it("dedupes posts with the same permalink across multiple blobs", () => {
    const post = {
      code: "Cdup",
      user: { username: "same_co" },
      caption: { text: "hiring!" },
      taken_at: 1712000000,
    };
    const html = htmlWithBlobs({ a: { post } }, { b: { post } });

    const posts = parseThreadsSearchHtml(html);

    expect(posts).toHaveLength(1);
  });

  it("returns an empty array when data-sjs blocks exist but contain no post-shaped nodes", () => {
    const html = htmlWithBlobs({ unrelated: { data: [1, 2, 3] } });

    expect(parseThreadsSearchHtml(html)).toEqual([]);
  });

  it("throws when the page has no data-sjs blocks at all", () => {
    const html = "<html><body><div id='root'>JS-only shell</div></body></html>";

    expect(() => parseThreadsSearchHtml(html)).toThrow();
  });

  it("skips a script block that isn't valid JSON without throwing", () => {
    const html =
      `<script type="application/json" data-sjs>{not valid json</script>` +
      htmlWithBlobs({
        post: {
          code: "Cvalid",
          user: { username: "ok_co" },
          caption: { text: "still works" },
          taken_at: 1712000000,
        },
      });

    const posts = parseThreadsSearchHtml(html);

    expect(posts).toHaveLength(1);
    expect(posts[0].authorHandle).toBe("@ok_co");
  });
});
