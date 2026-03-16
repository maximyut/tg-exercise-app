import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { revalidateTagMock, syncExercisesFromExerciseDbMock } = vi.hoisted(() => ({
  revalidateTagMock: vi.fn(),
  syncExercisesFromExerciseDbMock: vi.fn()
}));

vi.mock("next/cache", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/cache")>();

  return {
    ...actual,
    revalidateTag: revalidateTagMock
  };
});

vi.mock("@/server/features/exercises/sync", () => ({
  syncExercisesFromExerciseDb: syncExercisesFromExerciseDbMock
}));

vi.mock("@/server/env", () => ({
  getServerEnv: () => ({
    adminSyncToken: "secret-token"
  })
}));

import { POST } from "../../app/api/admin/exercise-sync/route";

describe("POST /api/admin/exercise-sync", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test");
    revalidateTagMock.mockReset();
    syncExercisesFromExerciseDbMock.mockReset();
    syncExercisesFromExerciseDbMock.mockResolvedValue({
      cleanup: {
        favoritesDeleted: 0,
        favoritesRemapped: 0,
        legacyDeleted: 0,
        legacyMatched: 0,
        legacyUnmatched: 0,
        sessionExercisesDeleted: 0,
        sessionExercisesRemapped: 0,
        templateExercisesDeleted: 0,
        templateExercisesRemapped: 0
      },
      localizationFallbackOnly: 0,
      localizationRemaining: 0,
      localized: 0,
      synced: 0
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows localhost requests without admin token outside production", async () => {
    const response = await POST(
      new Request("http://localhost/api/admin/exercise-sync", {
        method: "POST"
      }) as never
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      cleanup: {
        favoritesDeleted: 0,
        favoritesRemapped: 0,
        legacyDeleted: 0,
        legacyMatched: 0,
        legacyUnmatched: 0,
        sessionExercisesDeleted: 0,
        sessionExercisesRemapped: 0,
        templateExercisesDeleted: 0,
        templateExercisesRemapped: 0
      },
      localizationFallbackOnly: 0,
      localizationRemaining: 0,
      localized: 0,
      ok: true,
      synced: 0
    });
    expect(syncExercisesFromExerciseDbMock).toHaveBeenCalledOnce();
    expect(revalidateTagMock).toHaveBeenCalledOnce();
  });

  it("keeps token protection for non-local hosts", async () => {
    const response = await POST(
      new Request("https://example.com/api/admin/exercise-sync", {
        method: "POST"
      }) as never
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "Unauthorized",
      ok: false
    });
    expect(syncExercisesFromExerciseDbMock).not.toHaveBeenCalled();
  });
});
