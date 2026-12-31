import { describe, expect, it } from "vitest";
import { acceptGeminiComment, readGeminiText } from "./gemini";

describe("Gemini guardrail", () => {
  it("accepts a comment only when the verdict line matches the grader", () => {
    expect(acceptGeminiComment("VERDICT: correct\nThe posterior rhythm supports a normal awake record.", true)).toContain(
      "posterior",
    );
    expect(acceptGeminiComment("VERDICT: incorrect\nThe posterior rhythm supports a normal awake record.", true)).toBeNull();
    expect(acceptGeminiComment("Looks fine to me.", true)).toBeNull();
  });

  it("reads text parts and ignores thought parts", () => {
    const text = readGeminiText({
      candidates: [{ content: { parts: [{ thought: true, text: "hidden" }, { text: "VERDICT: correct\nGood read." }] } }],
    });
    expect(text.startsWith("VERDICT: correct")).toBe(true);
  });
});
