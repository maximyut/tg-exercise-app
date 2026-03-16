import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, listFavoriteExercisesMock, setExerciseFavoriteMock } = vi.hoisted(
  () => ({
    getCurrentSessionMock: vi.fn(),
    listFavoriteExercisesMock: vi.fn(),
    setExerciseFavoriteMock: vi.fn()
  })
);

vi.mock("@/server/auth/session", () => ({
  getCurrentSession: getCurrentSessionMock
}));

vi.mock("@/server/features/exercises/service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/features/exercises/service")>();

  return {
    ...actual,
    listFavoriteExercises: listFavoriteExercisesMock,
    setExerciseFavorite: setExerciseFavoriteMock
  };
});

import { GET as getFavorites } from "../../app/api/favorites/route";
import {
  DELETE as deleteFavorite,
  POST as createFavorite
} from "../../app/api/favorites/[exerciseId]/route";

describe("favorites API routes", () => {
  beforeEach(() => {
    getCurrentSessionMock.mockReset();
    listFavoriteExercisesMock.mockReset();
    setExerciseFavoriteMock.mockReset();
  });

  it("GET /api/favorites returns 401 for guest", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await getFavorites();

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "Unauthorized",
      ok: false
    });
  });

  it("GET /api/favorites returns items for authorized user", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "user-9" }
    });
    listFavoriteExercisesMock.mockResolvedValue([
      {
        description: "Техника",
        equipment: [],
        hierarchy: {
          equipment: [
            {
              key: "bodyweight",
              label: "Собственный вес",
              values: [{ key: "без снаряда", label: "Без снаряда" }]
            }
          ],
          muscles: [
            {
              key: "chest",
              label: "Грудь",
              values: [{ key: "грудные мышцы", label: "грудные мышцы" }]
            }
          ]
        },
        id: "exercise-1",
        isFavorite: true,
        muscles: ["грудные мышцы"],
        name: "Жим лежа",
        slug: "bench-press",
        thumbnailUrl: null
      }
    ]);

    const response = await getFavorites();

    expect(listFavoriteExercisesMock).toHaveBeenCalledWith("user-9");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      items: [
        {
          description: "Техника",
          equipment: [],
          hierarchy: {
            equipment: [
              {
                key: "bodyweight",
                label: "Собственный вес",
                values: [{ key: "без снаряда", label: "Без снаряда" }]
              }
            ],
            muscles: [
              {
                key: "chest",
                label: "Грудь",
                values: [{ key: "грудные мышцы", label: "грудные мышцы" }]
              }
            ]
          },
          id: "exercise-1",
          isFavorite: true,
          muscles: ["грудные мышцы"],
          name: "Жим лежа",
          slug: "bench-press",
          thumbnailUrl: null
        }
      ],
      ok: true
    });
  });

  it("POST /api/favorites/[exerciseId] saves favorite", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "user-9" }
    });

    const response = await createFavorite(new Request("http://localhost/api/favorites/exercise-1"), {
      params: Promise.resolve({ exerciseId: "exercise-1" })
    });

    expect(setExerciseFavoriteMock).toHaveBeenCalledWith("user-9", "exercise-1", true);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it("DELETE /api/favorites/[exerciseId] removes favorite", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "user-9" }
    });

    const response = await deleteFavorite(
      new Request("http://localhost/api/favorites/exercise-1"),
      {
        params: Promise.resolve({ exerciseId: "exercise-1" })
      }
    );

    expect(setExerciseFavoriteMock).toHaveBeenCalledWith("user-9", "exercise-1", false);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});
