"use client";

import { useEffect, useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ExerciseCollectionView } from "@/components/exercises/exercise-collection-view";
import type {
  ExerciseCatalogDiscovery,
  ExerciseDiscoveryGroup,
  ExerciseSummary
} from "@/server/features/exercises/types";

const CATALOG_CACHE_KEY = "fit-app:exercise-catalog-cache:v3";
const CATALOG_PAGE_SIZE = 80;
const EMPTY_CATALOG_CACHE: CatalogCache = {
  catalogUpdatedAt: null,
  discovery: null,
  fullCatalogLoaded: false,
  itemsById: {},
  loadedScopes: []
};
const ALL_CATALOG_SCOPE: ScopeSelection = {
  groupKey: null,
  label: "Весь каталог",
  scopeKey: "all",
  valueKey: null
};
const CACHED_CATALOG_SCOPE: ScopeSelection = {
  groupKey: null,
  label: "Уже загруженные упражнения",
  scopeKey: "cached",
  valueKey: null
};

type CatalogCache = {
  catalogUpdatedAt: string | null;
  discovery: ExerciseCatalogDiscovery | null;
  fullCatalogLoaded: boolean;
  itemsById: Record<string, ExerciseSummary>;
  loadedScopes: string[];
};

type CatalogLoadState = {
  details: string;
  message: string;
  progress: number | null;
};

type ScopeSelection = {
  groupKey: string | null;
  label: string;
  scopeKey: string;
  valueKey: string | null;
};

type LoadChunkResponse = {
  hasMore: boolean;
  items: ExerciseSummary[];
  nextOffset: number | null;
  total: number;
};

function buildScopeKey(groupKey: string | null, valueKey: string | null) {
  if (!groupKey) {
    return "all";
  }

  return `${groupKey}:${valueKey ?? "*"}`;
}

function readCatalogCache(): CatalogCache {
  if (typeof window === "undefined") {
    return EMPTY_CATALOG_CACHE;
  }

  try {
    const raw = window.localStorage.getItem(CATALOG_CACHE_KEY);

    if (!raw) {
      return EMPTY_CATALOG_CACHE;
    }

    const parsed = JSON.parse(raw) as Partial<CatalogCache>;

    return {
      catalogUpdatedAt:
        typeof parsed.catalogUpdatedAt === "string" ? parsed.catalogUpdatedAt : null,
      discovery: parsed.discovery ?? null,
      fullCatalogLoaded: parsed.fullCatalogLoaded === true,
      itemsById:
        parsed.itemsById && typeof parsed.itemsById === "object" ? parsed.itemsById : {},
      loadedScopes: Array.isArray(parsed.loadedScopes) ? parsed.loadedScopes : []
    };
  } catch {
    return EMPTY_CATALOG_CACHE;
  }
}

function writeCatalogCache(cache: CatalogCache) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(cache));
}

function mergeExerciseItems(
  current: Record<string, ExerciseSummary>,
  nextItems: ExerciseSummary[]
) {
  const next = { ...current };

  for (const item of nextItems) {
    next[item.id] = item;
  }

  return next;
}

function matchesScope(
  item: ExerciseSummary,
  groupKey: string | null,
  valueKey: string | null
) {
  if (!groupKey && !valueKey) {
    return true;
  }

  return item.hierarchy.muscles.some((group) => {
    if (groupKey && group.key !== groupKey) {
      return false;
    }

    if (!valueKey) {
      return true;
    }

    return group.values.some((value) => value.key === valueKey);
  });
}

function countScopeItems(
  items: Record<string, ExerciseSummary>,
  scope: ScopeSelection
) {
  return Object.values(items).filter((item) => matchesScope(item, scope.groupKey, scope.valueKey))
    .length;
}

function wait(milliseconds: number) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });
}

async function fetchDiscovery() {
  const response = await fetch("/api/exercises/discovery", { cache: "no-store" });
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error ?? "Не удалось загрузить категории мышц");
  }

  return payload as ExerciseCatalogDiscovery & { ok: true };
}

async function fetchChunk(scope: ScopeSelection, offset: number) {
  const searchParams = new URLSearchParams({
    limit: String(CATALOG_PAGE_SIZE),
    offset: String(offset)
  });

  if (scope.groupKey) {
    searchParams.set("muscleGroupKey", scope.groupKey);
  }

  if (scope.valueKey) {
    searchParams.set("muscleValueKey", scope.valueKey);
  }

  const response = await fetch(`/api/exercises/load?${searchParams}`, { cache: "no-store" });
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error ?? "Не удалось загрузить упражнения");
  }

  return payload as LoadChunkResponse & { ok: true };
}

function LoadingPanel({
  details,
  message,
  progress
}: CatalogLoadState) {
  return (
    <Paper
      elevation={0}
      sx={{
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 3,
        p: { xs: 2.5, sm: 3 }
      }}
    >
      <Stack alignItems="center" spacing={1.25}>
        <CircularProgress />
        {progress !== null ? (
          <Typography variant="h4">{Math.round(progress)}%</Typography>
        ) : null}
        <Typography align="center" variant="h6">
          {message}
        </Typography>
        <Typography align="center" color="text.secondary" sx={{ maxWidth: 580 }} variant="body2">
          {details}
        </Typography>
      </Stack>
    </Paper>
  );
}

function GroupSelection({
  cachedCount,
  fullCatalogLoaded,
  groups,
  onGroupSelect,
  onLoadAll,
  onOpenLoadedCatalog
}: {
  cachedCount: number;
  fullCatalogLoaded: boolean;
  groups: ExerciseDiscoveryGroup[];
  onGroupSelect: (group: ExerciseDiscoveryGroup) => void;
  onLoadAll: () => void;
  onOpenLoadedCatalog: () => void;
}) {
  return (
    <Stack spacing={2.5}>
      <Paper
        elevation={0}
        sx={{
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 3,
          p: { xs: 2, sm: 2.5 }
        }}
      >
        <Stack spacing={1.5}>
          <Stack spacing={0.75}>
            <Typography color="text.secondary" variant="overline">
              Пошаговый каталог
            </Typography>
            <Typography variant="h3">Сначала выбери категорию тела</Typography>
            <Typography color="text.secondary" sx={{ maxWidth: 780 }}>
              Каталог строится по данным самого API: сначала категории тела, затем конкретные
              мышцы внутри них. После выбора мы подгружаем упражнения порциями и сохраняем их в
              браузере для более быстрого поиска при следующих заходах.
            </Typography>
          </Stack>

          <Stack direction="row" flexWrap="wrap" gap={1}>
            <Chip label={`Категорий: ${groups.length}`} variant="outlined" />
            <Chip
              label={
                cachedCount > 0
                  ? `Уже сохранено упражнений: ${cachedCount}`
                  : "Локальный кэш пока пуст"
              }
              variant="outlined"
            />
            {fullCatalogLoaded ? <Chip color="success" label="Весь каталог уже сохранен" /> : null}
          </Stack>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
            <Button onClick={onLoadAll} size="large" variant="contained">
              Загрузить все упражнения
            </Button>
            {cachedCount > 0 ? (
              <Button onClick={onOpenLoadedCatalog} size="large" variant="outlined">
                {fullCatalogLoaded
                  ? "Открыть сохраненный каталог"
                  : "Открыть уже загруженные"}
              </Button>
            ) : null}
          </Stack>
        </Stack>
      </Paper>

      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: {
            xs: "1fr",
            md: "repeat(2, minmax(0, 1fr))",
            xl: "repeat(3, minmax(0, 1fr))"
          }
        }}
      >
        {groups.map((group) => (
          <Paper
            key={group.key}
            elevation={0}
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 3,
              p: 2.25
            }}
          >
            <Stack spacing={1.25}>
              <Stack spacing={0.4}>
                <Typography variant="h5">{group.label}</Typography>
                <Typography color="text.secondary" variant="body2">
                  Упражнений в категории: {group.count}
                </Typography>
              </Stack>

              <Typography color="text.secondary" variant="body2">
                {group.values.length > 1
                  ? `Подкатегорий внутри: ${group.values.length}.`
                  : "Эта группа готова к загрузке сразу."}
              </Typography>

              <Button onClick={() => onGroupSelect(group)} variant="outlined">
                {group.values.length > 1 ? "Выбрать подгруппу" : "Загрузить упражнения"}
              </Button>
            </Stack>
          </Paper>
        ))}
      </Box>
    </Stack>
  );
}

function SubgroupSelection({
  group,
  onBack,
  onLoadGroup,
  onLoadValue
}: {
  group: ExerciseDiscoveryGroup;
  onBack: () => void;
  onLoadGroup: () => void;
  onLoadValue: (valueKey: string, valueLabel: string) => void;
}) {
  return (
    <Stack spacing={2.5}>
      <Paper
        elevation={0}
        sx={{
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 3,
          p: { xs: 2, sm: 2.5 }
        }}
      >
        <Stack spacing={1.5}>
          <Stack direction="row" flexWrap="wrap" gap={1}>
            <Button onClick={onBack} size="small" variant="text">
              Назад к группам
            </Button>
            <Chip label={`Группа: ${group.label}`} variant="outlined" />
          </Stack>

          <Stack spacing={0.75}>
            <Typography variant="h3">Теперь выбери подкатегорию</Typography>
            <Typography color="text.secondary" sx={{ maxWidth: 760 }}>
              Подкатегории здесь тоже берутся из API: это конкретные мышцы внутри выбранной
              категории тела. Можно загрузить все упражнения категории сразу или открыть только
              нужную мышцу.
            </Typography>
          </Stack>

          <Button onClick={onLoadGroup} variant="contained">
            Загрузить всю группу "{group.label}"
          </Button>
        </Stack>
      </Paper>

      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: {
            xs: "1fr",
            md: "repeat(2, minmax(0, 1fr))"
          }
        }}
      >
        {group.values.map((value) => (
          <Paper
            key={value.key}
            elevation={0}
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 3,
              p: 2.25
            }}
          >
            <Stack spacing={1.1}>
              <Typography variant="h5">{value.label}</Typography>
              <Typography color="text.secondary" variant="body2">
                Упражнений в подкатегории: {value.count}
              </Typography>
              <Button onClick={() => onLoadValue(value.key, value.label)} variant="outlined">
                Загрузить эту подкатегорию
              </Button>
            </Stack>
          </Paper>
        ))}
      </Box>
    </Stack>
  );
}

export function ExerciseCatalogExplorer() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [cacheHydrated, setCacheHydrated] = useState(false);
  const [cachedCatalogUpdatedAt, setCachedCatalogUpdatedAt] = useState<string | null>(null);
  const [discovery, setDiscovery] = useState<ExerciseCatalogDiscovery | null>(
    EMPTY_CATALOG_CACHE.discovery
  );
  const [discoveryLoading, setDiscoveryLoading] = useState(true);
  const [itemsById, setItemsById] = useState<Record<string, ExerciseSummary>>(
    EMPTY_CATALOG_CACHE.itemsById
  );
  const [loadedScopes, setLoadedScopes] = useState<string[]>(EMPTY_CATALOG_CACHE.loadedScopes);
  const [fullCatalogLoaded, setFullCatalogLoaded] = useState(EMPTY_CATALOG_CACHE.fullCatalogLoaded);
  const [error, setError] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<CatalogLoadState | null>(null);
  const routeGroupKey = searchParams.get("group");
  const routeValueKey = searchParams.get("value");
  const routeScope = searchParams.get("scope");
  const routeQuery = searchParams.get("q") ?? "";
  const routeEquipmentGroupKey = searchParams.get("equipmentGroup");
  const routeEquipmentValueKey = searchParams.get("equipment");

  function navigateCatalog(
    mutate: (params: URLSearchParams) => void,
    mode: "push" | "replace" = "push"
  ) {
    const params = new URLSearchParams(searchParams.toString());
    mutate(params);

    const nextUrl = (params.toString() ? `${pathname}?${params}` : pathname) as Route;

    if (mode === "replace") {
      router.replace(nextUrl, { scroll: false });
      return;
    }

    router.push(nextUrl, { scroll: false });
  }

  const activeScope = useMemo(() => {
    if (routeScope === "all") {
      return ALL_CATALOG_SCOPE;
    }

    if (routeScope === "cached") {
      return CACHED_CATALOG_SCOPE;
    }

    if (routeScope === "selection" && routeGroupKey) {
      const group = discovery?.groups.find((item) => item.key === routeGroupKey);
      const value = routeValueKey
        ? group?.values.find((item) => item.key === routeValueKey) ?? null
        : null;

      return {
        groupKey: routeGroupKey,
        label:
          routeValueKey && value
            ? `${group?.label ?? routeGroupKey}: ${value.label}`
            : group?.label ?? routeGroupKey,
        scopeKey: buildScopeKey(routeGroupKey, routeValueKey),
        valueKey: routeValueKey
      };
    }

    return null;
  }, [discovery, routeGroupKey, routeScope, routeValueKey]);

  useEffect(() => {
    const cache = readCatalogCache();

    setCachedCatalogUpdatedAt(cache.catalogUpdatedAt);
    setDiscovery(cache.discovery);
    setDiscoveryLoading(cache.discovery === null);
    setItemsById(cache.itemsById);
    setLoadedScopes(cache.loadedScopes);
    setFullCatalogLoaded(cache.fullCatalogLoaded);
    setCacheHydrated(true);
  }, []);

  useEffect(() => {
    if (!cacheHydrated) {
      return;
    }

    writeCatalogCache({
      catalogUpdatedAt: discovery?.catalogUpdatedAt ?? null,
      discovery,
      fullCatalogLoaded,
      itemsById,
      loadedScopes
    });
  }, [cacheHydrated, discovery, fullCatalogLoaded, itemsById, loadedScopes]);

  useEffect(() => {
    if (!cacheHydrated) {
      return;
    }

    let active = true;

    void fetchDiscovery()
      .then((payload) => {
        if (!active) {
          return;
        }

        const nextDiscovery: ExerciseCatalogDiscovery = {
          catalogUpdatedAt: payload.catalogUpdatedAt ?? null,
          groups: payload.groups ?? [],
          totalExercises: payload.totalExercises ?? 0
        };
        const versionChanged =
          cachedCatalogUpdatedAt &&
          nextDiscovery.catalogUpdatedAt &&
          cachedCatalogUpdatedAt !== nextDiscovery.catalogUpdatedAt;

        if (versionChanged) {
          setItemsById({});
          setLoadedScopes([]);
          setFullCatalogLoaded(false);
        }

        setDiscovery(nextDiscovery);
      })
      .catch((caughtError) => {
        if (active) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : "Не удалось подготовить экран каталога"
          );
        }
      })
      .finally(() => {
        if (active) {
          setDiscoveryLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [cacheHydrated, cachedCatalogUpdatedAt]);

  const allCachedItems = useMemo(() => Object.values(itemsById), [itemsById]);
  const selectedGroup =
    !activeScope && routeGroupKey
      ? discovery?.groups.find((group) => group.key === routeGroupKey) ?? null
      : null;
  const activeItems = useMemo(() => {
    if (!activeScope) {
      return [];
    }

    return allCachedItems.filter((item) =>
      matchesScope(item, activeScope.groupKey, activeScope.valueKey)
    );
  }, [activeScope, allCachedItems]);

  function isScopeLoaded(scope: ScopeSelection) {
    if (scope.scopeKey === "cached") {
      return allCachedItems.length > 0;
    }

    if (scope.scopeKey === "all") {
      return fullCatalogLoaded;
    }

    return fullCatalogLoaded || loadedScopes.includes(scope.scopeKey);
  }

  useEffect(() => {
    if (!activeScope || !discovery || loadState || isScopeLoaded(activeScope)) {
      return;
    }

    if (activeScope.scopeKey === "cached") {
      return;
    }

    void progressivelyLoadScope(activeScope);
  }, [activeScope, discovery, fullCatalogLoaded, loadState, loadedScopes]);

  async function progressivelyLoadScope(scope: ScopeSelection) {
    if (loadState) {
      return;
    }

    if (isScopeLoaded(scope)) {
      return;
    }

    setError(null);
    let offset = 0;
    let mergedItems = itemsById;
    let total = discovery?.totalExercises ?? 0;
    const initialLoadedCount = countScopeItems(mergedItems, scope);

    setLoadState({
      details:
        scope.scopeKey === "all"
          ? "Подготавливаю порционную загрузку полного каталога и сохраню его в браузере для быстрых следующих открытий."
          : `Сначала подгружаю упражнения выбранной группы, потом сохраню их локально, чтобы повторный поиск был быстрее.`,
      message:
        scope.scopeKey === "all"
          ? "Загружаем весь каталог упражнений"
          : `Загружаем упражнения: ${scope.label}`,
      progress: total > 0 ? Math.max(0, (initialLoadedCount / total) * 100) : 0
    });

    try {
      while (true) {
        const chunk = await fetchChunk(scope, offset);
        mergedItems = mergeExerciseItems(mergedItems, chunk.items);
        setItemsById(mergedItems);
        total = chunk.total;

        const loadedCount = Object.values(mergedItems).filter((item) =>
          matchesScope(item, scope.groupKey, scope.valueKey)
        ).length;
        const progress = total > 0 ? Math.min(100, (loadedCount / total) * 100) : 100;

        setLoadState({
          details:
            total > 0
              ? `Сейчас в браузере уже сохранено ${loadedCount} из ${total} упражнений этой выборки. После завершения поиск и фильтр по снарядам будут работать сразу по загруженным данным.`
              : "В этой выборке упражнений пока нет.",
          message:
            scope.scopeKey === "all"
              ? "Загружаем весь каталог упражнений"
              : `Загружаем упражнения: ${scope.label}`,
          progress
        });

        if (!chunk.hasMore || chunk.nextOffset === null) {
          break;
        }

        offset = chunk.nextOffset;
      }

      if (scope.scopeKey === "all") {
        setFullCatalogLoaded(true);
      } else {
        setLoadedScopes((current) =>
          current.includes(scope.scopeKey) ? current : [...current, scope.scopeKey]
        );
      }

      setLoadState({
        details:
          total > 0
            ? `Готово: в браузере уже сохранено ${countScopeItems(mergedItems, scope)} из ${total} упражнений этой выборки.`
            : "Готово: в этой выборке упражнений нет.",
        message:
          scope.scopeKey === "all"
            ? "Каталог полностью загружен"
            : `Загрузка завершена: ${scope.label}`,
        progress: 100
      });
      await wait(220);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Не удалось загрузить упражнения"
      );
    } finally {
      setLoadState(null);
    }
  }

  function updateCachedFavorite(exerciseId: string, nextValue: boolean) {
    setItemsById((current) => {
      const item = current[exerciseId];

      if (!item) {
        return current;
      }

      return {
        ...current,
        [exerciseId]: {
          ...item,
          isFavorite: nextValue
        }
      };
    });
  }

  if (discoveryLoading && !discovery) {
    return (
      <LoadingPanel
        details="Сначала собираем карту категорий тела и мышц по данным API, чтобы не грузить весь каталог сразу."
        message="Подготавливаем первый экран каталога"
        progress={null}
      />
    );
  }

  if (!discovery) {
    return <Alert severity="error">{error ?? "Не удалось открыть каталог"}</Alert>;
  }

  const headerActions = (
    <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
      <Button
        onClick={() => {
          navigateCatalog((params) => {
            params.delete("equipment");
            params.delete("equipmentGroup");
            params.delete("group");
            params.delete("q");
            params.delete("scope");
            params.delete("value");
          });
        }}
        variant="text"
      >
        Выбрать другую категорию
      </Button>
      {!fullCatalogLoaded ? (
        <Button
          onClick={() => {
            navigateCatalog((params) => {
              params.delete("equipment");
              params.delete("equipmentGroup");
              params.delete("group");
              params.delete("q");
              params.set("scope", "all");
              params.delete("value");
            });
          }}
          variant="outlined"
        >
          Загрузить все упражнения
        </Button>
      ) : null}
    </Stack>
  );

  return (
    <Stack spacing={2.5}>
      {error ? <Alert severity="error">{error}</Alert> : null}

      {!activeScope ? (
        selectedGroup ? (
          <SubgroupSelection
            group={selectedGroup}
            onBack={() =>
              navigateCatalog((params) => {
                params.delete("equipment");
                params.delete("equipmentGroup");
                params.delete("group");
                params.delete("q");
                params.delete("scope");
                params.delete("value");
              })
            }
            onLoadGroup={() =>
              navigateCatalog((params) => {
                params.delete("equipment");
                params.delete("equipmentGroup");
                params.set("group", selectedGroup.key);
                params.delete("q");
                params.set("scope", "selection");
                params.delete("value");
              })
            }
            onLoadValue={(valueKey) =>
              navigateCatalog((params) => {
                params.delete("equipment");
                params.delete("equipmentGroup");
                params.set("group", selectedGroup.key);
                params.delete("q");
                params.set("scope", "selection");
                params.set("value", valueKey);
              })
            }
          />
        ) : (
          <GroupSelection
            cachedCount={allCachedItems.length}
            fullCatalogLoaded={fullCatalogLoaded}
            groups={discovery.groups}
            onGroupSelect={(group) => {
              setError(null);

              if (group.values.length > 1) {
                navigateCatalog((params) => {
                  params.delete("equipment");
                  params.delete("equipmentGroup");
                  params.set("group", group.key);
                  params.delete("q");
                  params.delete("scope");
                  params.delete("value");
                });
                return;
              }

              navigateCatalog((params) => {
                params.delete("equipment");
                params.delete("equipmentGroup");
                params.set("group", group.key);
                params.delete("q");
                params.set("scope", "selection");
                params.set("value", group.values[0]?.key ?? "");
              });
            }}
            onLoadAll={() =>
              navigateCatalog((params) => {
                params.delete("equipment");
                params.delete("equipmentGroup");
                params.delete("group");
                params.delete("q");
                params.set("scope", "all");
                params.delete("value");
              })
            }
            onOpenLoadedCatalog={() =>
              navigateCatalog((params) => {
                params.delete("equipment");
                params.delete("equipmentGroup");
                params.delete("group");
                params.delete("q");
                params.set("scope", fullCatalogLoaded ? "all" : "cached");
                params.delete("value");
              })
            }
          />
        )
      ) : loadState ? (
        <>
          {headerActions}
          <LoadingPanel {...loadState} />
        </>
      ) : (
        <>
          {headerActions}
          <ExerciseCollectionView
            badgeLabel="Пошаговый каталог"
            description={
              activeScope.scopeKey === "all"
                ? "Сейчас открыт весь каталог. Он уже сохранен в браузере, поэтому последующие открытия и поиск будут заметно быстрее."
                : activeScope.scopeKey === "cached"
                  ? "Здесь собраны все упражнения, которые уже были подгружены раньше. Можно искать и фильтровать их без новой полной загрузки."
                  : `Сейчас показаны упражнения выборки "${activeScope.label}". Они уже сохранены в браузере, поэтому следующий поиск по этой части каталога будет заметно быстрее.`
            }
            emptyMessage="Для этой выборки упражнений ничего не найдено."
            heading={activeScope.label}
            items={activeItems}
            onFavoriteChange={updateCachedFavorite}
            onQueryChange={(value) =>
              navigateCatalog((params) => {
                if (value.trim()) {
                  params.set("q", value);
                } else {
                  params.delete("q");
                }
              }, "replace")
            }
            onSelectedEquipmentGroupKeyChange={(value) =>
              navigateCatalog((params) => {
                if (value) {
                  params.set("equipmentGroup", value);
                } else {
                  params.delete("equipment");
                  params.delete("equipmentGroup");
                }
              })
            }
            onSelectedEquipmentValueKeyChange={(value) =>
              navigateCatalog((params) => {
                if (value) {
                  params.set("equipment", value);
                } else {
                  params.delete("equipment");
                }
              })
            }
            query={routeQuery}
            searchPlaceholder="Ищи по названию или снаряду внутри уже загруженных упражнений"
            selectedEquipmentGroupKey={routeEquipmentGroupKey}
            selectedEquipmentValueKey={routeEquipmentValueKey}
            showMuscleFilters={false}
          />
        </>
      )}
    </Stack>
  );
}
