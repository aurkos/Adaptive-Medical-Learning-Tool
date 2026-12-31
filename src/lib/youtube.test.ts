import { describe, expect, it } from "vitest";
import { youtubeEmbedUrl } from "./youtube";

describe("youtubeEmbedUrl", () => {
  it("accepts standard and unlisted YouTube links", () => {
    expect(youtubeEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    expect(youtubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
  });

  it("rejects other hosts", () => {
    expect(youtubeEmbedUrl("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(youtubeEmbedUrl("javascript:alert(1)")).toBeNull();
  });
});
