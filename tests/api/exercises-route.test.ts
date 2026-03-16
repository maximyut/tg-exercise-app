import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, listCachedExercisesForUserMock, listExercisesMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  listCachedExercisesForUserMock: vi.fn(),
  listExercisesMock: vi.fn()
}));

vi.mock("@/server/auth/session", () => ({
  getCurrentSession: getCurrentSessionMock
}));

vi.mock("@/server/features/exercises/service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/features/exercises/service")>();

  return {
    ...actual,
    listCachedExercisesForUser: listCachedExercisesForUserMock,
    listExercises: listExercisesMock
  };
});

import { GET } from "../../app/api/exercises/route";

describe("GET /api/exercises", () => {
  beforeEach(() => {
    getCurrentSessionMock.mockReset();
    listCachedExercisesForUserMock.mockReset();
    listExercisesMock.mockReset();
  });

  it("passes query filters and current user to service", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "user-15" }
    });
    listExercisesMock.mockResolvedValue([
      {
        description: "Техника",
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
              key: "back",
              label: "Спина",
              values: [{ key: "спина", label: "спина" }]
            }
          ]
        },
        id: "exercise-1",
        isFavorite: true,
        muscles: ["спина"],
        name: "Тяга гантели",
        slug: "exercise-1",
        thumbnailUrl: null
      }
    ]);

    const response = await GET(
      new Request(
        "http://localhost/api/exercises?equipment=dumbbell&muscle=%D1%81%D0%BF%D0%B8%D0%BD%D0%B0&search=%D1%82%D1%8F%D0%B3%D0%B0"
      ) as never
    );

    expect(listExercisesMock).toHaveBeenCalledWith({
      equipment: "dumbbell",
      muscle: "спина",
      search: "тяга",
      userId: "user-15"
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      items: [
        {
          description: "Техника",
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
                key: "back",
                label: "Спина",
                values: [{ key: "спина", label: "спина" }]
              }
            ]
          },
          id: "exercise-1",
          isFavorite: true,
          muscles: ["спина"],
          name: "Тяга гантели",
          slug: "exercise-1",
          thumbnailUrl: null
        }
      ],
      ok: true
    });
  });

  it("works for guest user and passes null user id", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    listCachedExercisesForUserMock.mockResolvedValue([]);

    const response = await GET(new Request("http://localhost/api/exercises") as never);

    expect(listCachedExercisesForUserMock).toHaveBeenCalledWith(null);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      items: [],
      ok: true
    });
  });
});
