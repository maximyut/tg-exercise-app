import { afterEach, describe, expect, it, vi } from "vitest";
import { generateGeminiText } from "@/server/features/ai/gemini";

describe("generateGeminiText", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retries after 503 and returns text on a later successful attempt", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 503,
              message: "High demand",
              status: "UNAVAILABLE"
            }
          }),
          { status: 503 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ text: '{"title":"План","days":[]}' }]
                }
              }
            ]
          }),
          { status: 200 }
        )
      );

    const result = await generateGeminiText({
      apiKey: "key",
      maxAttempts: 2,
      model: "gemini-2.5-flash-lite",
      prompt: "test prompt",
      retryDelaysMs: [0]
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toBe('{"title":"План","days":[]}');
  });

  it("throws friendly 503 error after exhausting retries", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 503,
              message: "High demand",
              status: "UNAVAILABLE"
            }
          }),
          { status: 503 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 503,
              message: "High demand",
              status: "UNAVAILABLE"
            }
          }),
          { status: 503 }
        )
      );

    await expect(
      generateGeminiText({
        apiKey: "key",
        maxAttempts: 2,
        model: "gemini-2.5-flash-lite",
        prompt: "test prompt",
        retryDelaysMs: [0]
      })
    ).rejects.toMatchObject({
      message:
        "Gemini временно перегружен. Мы автоматически повторили запрос несколько раз, но сервис пока недоступен. Попробуй ещё раз чуть позже.",
      status: 503
    });
  });
});
