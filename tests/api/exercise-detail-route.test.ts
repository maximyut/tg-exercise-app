import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, getExerciseByIdMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  getExerciseByIdMock: vi.fn()
}));

vi.mock("@/server/auth/session", () => ({
  getCurrentSession: getCurrentSessionMock
}));

vi.mock("@/server/features/exercises/service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/features/exercises/service")>();

  return {
    ...actual,
    getExerciseById: getExerciseByIdMock
  };
});

import { GET } from "../../app/api/exercises/[id]/route";

describe("GET /api/exercises/[id]", () => {
  beforeEach(() => {
    getCurrentSessionMock.mockReset();
    getExerciseByIdMock.mockReset();
  });

  it("returns 404 when exercise is not found", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    getExerciseByIdMock.mockResolvedValue(null);

    const response = await GET(new Request("http://localhost/api/exercises/ex-1"), {
      params: Promise.resolve({ id: "ex-1" })
    });

    expect(getExerciseByIdMock).toHaveBeenCalledWith("ex-1", null);
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "Exercise not found",
      ok: false
    });
  });

  it("returns exercise payload for authorized user", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "user-77" }
    });
    getExerciseByIdMock.mockResolvedValue({
      description: "Техника упражнения",
      equipment: ["гантель"],
      hierarchy: {
        equipment: [
          {
            key: "free_weights",
            label: "Свободные веса",
            values: [{ key: "гантель", label: "гантель" }]
          }
        ],
        muscles: [
          {
            key: "arms",
            label: "Руки",
            values: [{ key: "бицепс", label: "бицепс" }]
          }
        ]
      },
      id: "ex-1",
      isFavorite: true,
      media: [],
      muscles: ["бицепс"],
      name: "Сгибание рук",
      primaryMuscles: ["бицепс"],
      secondaryMuscles: [],
      slug: "curl",
      technique: ["Держите локти неподвижно."],
      thumbnailUrl: null
    });

    const response = await GET(new Request("http://localhost/api/exercises/ex-1"), {
      params: Promise.resolve({ id: "ex-1" })
    });

    expect(getExerciseByIdMock).toHaveBeenCalledWith("ex-1", "user-77");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      item: {
        description: "Техника упражнения",
        equipment: ["гантель"],
        hierarchy: {
          equipment: [
            {
              key: "free_weights",
              label: "Свободные веса",
              values: [{ key: "гантель", label: "гантель" }]
            }
          ],
          muscles: [
            {
              key: "arms",
              label: "Руки",
              values: [{ key: "бицепс", label: "бицепс" }]
            }
          ]
        },
        id: "ex-1",
        isFavorite: true,
        media: [],
        muscles: ["бицепс"],
        name: "Сгибание рук",
        primaryMuscles: ["бицепс"],
        secondaryMuscles: [],
        slug: "curl",
        technique: ["Держите локти неподвижно."],
        thumbnailUrl: null
      },
      ok: true
    });
  });
});
