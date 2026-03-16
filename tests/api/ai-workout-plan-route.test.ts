import { beforeEach, describe, expect, it, vi } from "vitest";
import { GeminiServiceError } from "@/server/features/ai/gemini";

const { getCurrentSessionMock, generateAndSaveAiWorkoutMock } = vi.hoisted(() => ({
  generateAndSaveAiWorkoutMock: vi.fn(),
  getCurrentSessionMock: vi.fn()
}));

vi.mock("@/server/auth/session", () => ({
  getCurrentSession: getCurrentSessionMock
}));

vi.mock("@/server/features/ai/planner", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/features/ai/planner")>();

  return {
    ...actual,
    generateAndSaveAiWorkout: generateAndSaveAiWorkoutMock
  };
});

import { POST } from "../../app/api/ai/workout-plan/route";

describe("POST /api/ai/workout-plan", () => {
  beforeEach(() => {
    getCurrentSessionMock.mockReset();
    generateAndSaveAiWorkoutMock.mockReset();
  });

  it("returns 401 when user is not authorized", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await POST(
      new Request("http://localhost/api/ai/workout-plan", {
        body: JSON.stringify({}),
        headers: { "content-type": "application/json" },
        method: "POST"
      })
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "Unauthorized",
      ok: false
    });
    expect(generateAndSaveAiWorkoutMock).not.toHaveBeenCalled();
  });

  it("returns 400 when request body is invalid", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "user-1" }
    });

    const response = await POST(
      new Request("http://localhost/api/ai/workout-plan", {
        body: JSON.stringify({
          daysPerWeek: 0,
          durationMinutes: 10,
          goal: "",
          level: "intermediate"
        }),
        headers: { "content-type": "application/json" },
        method: "POST"
      })
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Некорректные параметры AI-запроса",
      ok: false
    });
    expect(generateAndSaveAiWorkoutMock).not.toHaveBeenCalled();
  });

  it("returns workout template when request succeeds", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "user-42" }
    });
    generateAndSaveAiWorkoutMock.mockResolvedValue({
      id: "workout-1",
      title: "План на 3 дня"
    });

    const response = await POST(
      new Request("http://localhost/api/ai/workout-plan", {
        body: JSON.stringify({
          daysPerWeek: 3,
          durationMinutes: 50,
          equipment: ["гантель"],
          goal: "Набор силы",
          level: "intermediate",
          limitations: [],
          muscles: ["спина", "ноги"]
        }),
        headers: { "content-type": "application/json" },
        method: "POST"
      })
    );

    expect(generateAndSaveAiWorkoutMock).toHaveBeenCalledWith("user-42", {
      daysPerWeek: 3,
      durationMinutes: 50,
      equipment: ["гантель"],
      goal: "Набор силы",
      level: "intermediate",
      limitations: [],
      muscles: ["спина", "ноги"]
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      item: {
        id: "workout-1",
        title: "План на 3 дня"
      },
      ok: true
    });
  });

  it("returns 500 with error message on unexpected failure", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "user-42" }
    });
    generateAndSaveAiWorkoutMock.mockRejectedValue(new Error("Gemini timeout"));

    const response = await POST(
      new Request("http://localhost/api/ai/workout-plan", {
        body: JSON.stringify({
          daysPerWeek: 3,
          durationMinutes: 50,
          equipment: [],
          goal: "Набор силы",
          level: "intermediate",
          limitations: [],
          muscles: []
        }),
        headers: { "content-type": "application/json" },
        method: "POST"
      })
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "Gemini timeout",
      ok: false
    });
  });

  it("returns upstream status when Gemini is temporarily unavailable", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "user-42" }
    });
    generateAndSaveAiWorkoutMock.mockRejectedValue(
      new GeminiServiceError("Gemini временно перегружен", 503)
    );

    const response = await POST(
      new Request("http://localhost/api/ai/workout-plan", {
        body: JSON.stringify({
          daysPerWeek: 3,
          durationMinutes: 50,
          equipment: [],
          goal: "Набор силы",
          level: "intermediate",
          limitations: [],
          muscles: []
        }),
        headers: { "content-type": "application/json" },
        method: "POST"
      })
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "Gemini временно перегружен",
      ok: false
    });
  });
});
