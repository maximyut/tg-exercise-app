"use client";

import { useDeferredValue, useEffect, useState } from "react";
import SearchRounded from "@mui/icons-material/SearchRounded";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Route } from "next";
import Link from "next/link";
import { FavoriteToggleButton } from "@/components/exercises/favorite-toggle-button";
import type { ExerciseHierarchy, ExerciseHierarchyGroup } from "@/features/exercises/hierarchy";
import type { ExerciseSummary } from "@/server/features/exercises/types";

type ExerciseCollectionViewProps = {
  badgeLabel: string;
  description: string;
  emptyMessage: string;
  error?: string | null;
  heading: string;
  items: ExerciseSummary[];
  loading?: boolean;
  loadingDetails?: string | null;
  loadingMessage?: string | null;
  loadingProgress?: number | null;
  onFavoriteChange?: (exerciseId: string, nextValue: boolean) => void;
  onQueryChange?: (value: string) => void;
  onSelectedEquipmentGroupKeyChange?: (value: string | null) => void;
  onSelectedEquipmentValueKeyChange?: (value: string | null) => void;
  query?: string;
  searchPlaceholder: string;
  selectedEquipmentGroupKey?: string | null;
  selectedEquipmentValueKey?: string | null;
  showMuscleFilters?: boolean;
};

type FilterValue = {
  count: number;
  key: string;
  label: string;
};

type FilterGroup = {
  count: number;
  key: string;
  label: string;
  values: FilterValue[];
};

function compareText(left: string, right: string) {
  const normalizedLeft = left.trim().toLowerCase();
  const normalizedRight = right.trim().toLowerCase();

  if (normalizedLeft < normalizedRight) {
    return -1;
  }

  if (normalizedLeft > normalizedRight) {
    return 1;
  }

  return 0;
}

function buildFilterGroups(
  items: ExerciseSummary[],
  hierarchyKey: keyof ExerciseHierarchy
) {
  const groups = new Map<
    string,
    {
      count: number;
      key: string;
      label: string;
      values: Map<string, FilterValue>;
    }
  >();

  for (const item of items) {
    const seenGroups = new Set<string>();
    const seenValues = new Set<string>();

    for (const group of item.hierarchy[hierarchyKey]) {
      const current = groups.get(group.key) ?? {
        count: 0,
        key: group.key,
        label: group.label,
        values: new Map<string, FilterValue>()
      };

      if (!seenGroups.has(group.key)) {
        current.count += 1;
        seenGroups.add(group.key);
      }

      for (const value of group.values) {
        const compositeKey = `${group.key}:${value.key}`;
        const currentValue = current.values.get(value.key) ?? {
          count: 0,
          key: value.key,
          label: value.label
        };

        if (!seenValues.has(compositeKey)) {
          currentValue.count += 1;
          seenValues.add(compositeKey);
        }

        current.values.set(value.key, currentValue);
      }

      groups.set(group.key, current);
    }
  }

  return [...groups.values()]
    .map((group) => ({
      count: group.count,
      key: group.key,
      label: group.label,
      values: [...group.values.values()].sort(
        (left, right) => right.count - left.count || compareText(left.label, right.label)
      )
    }))
    .sort((left, right) => right.count - left.count || compareText(left.label, right.label));
}

function formatHierarchySummary(groups: ExerciseHierarchyGroup[], fallback: string) {
  if (groups.length === 0) {
    return fallback;
  }

  return groups
    .slice(0, 2)
    .map((group) => `${group.label}: ${group.values.map((value) => value.label).join(", ")}`)
    .join(" • ");
}

function matchesHierarchySelection(
  groups: ExerciseHierarchyGroup[],
  selectedGroupKey: string | null,
  selectedValueKey: string | null
) {
  if (!selectedGroupKey && !selectedValueKey) {
    return true;
  }

  return groups.some((group) => {
    if (selectedGroupKey && group.key !== selectedGroupKey) {
      return false;
    }

    if (!selectedValueKey) {
      return true;
    }

    return group.values.some((value) => value.key === selectedValueKey);
  });
}

function matchesSearch(item: ExerciseSummary, query: string) {
  if (!query) {
    return true;
  }

  const haystack = [
    item.name,
    item.description ?? "",
    item.muscles.join(" "),
    item.equipment.join(" "),
    ...item.hierarchy.muscles.flatMap((group) => [group.label, ...group.values.map((value) => value.label)]),
    ...item.hierarchy.equipment.flatMap((group) => [group.label, ...group.values.map((value) => value.label)])
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(query);
}

function SectionFilters({
  groups,
  label,
  onClear,
  onGroupSelect,
  onValueSelect,
  selectedGroupKey,
  selectedValueKey
}: {
  groups: FilterGroup[];
  label: string;
  onClear: () => void;
  onGroupSelect: (groupKey: string) => void;
  onValueSelect: (groupKey: string, valueKey: string) => void;
  selectedGroupKey: string | null;
  selectedValueKey: string | null;
}) {
  const activeGroup = groups.find((group) => group.key === selectedGroupKey) ?? null;

  return (
    <Stack spacing={1.25}>
      <Stack direction="row" justifyContent="space-between" spacing={1}>
        <Typography variant="h6">{label}</Typography>
        <Button onClick={onClear} size="small" variant="text">
          Сбросить
        </Button>
      </Stack>

      <Stack spacing={0.75}>
        {groups.length === 0 ? (
          <Typography color="text.secondary" variant="body2">
            Данные появятся после загрузки упражнений.
          </Typography>
        ) : null}

        {groups.map((group) => (
          <Button
            key={group.key}
            fullWidth
            onClick={() => onGroupSelect(group.key)}
            size="small"
            sx={{
              justifyContent: "space-between",
              px: 1.25,
              py: 0.9
            }}
            variant={selectedGroupKey === group.key ? "contained" : "outlined"}
          >
            <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {group.label}
            </Box>
            <Box component="span" sx={{ color: "inherit", opacity: 0.72 }}>
              {group.count}
            </Box>
          </Button>
        ))}
      </Stack>

      {activeGroup ? (
        <Stack spacing={0.75}>
          <Typography color="text.secondary" variant="body2">
            Внутри группы
          </Typography>
          <Stack direction="row" flexWrap="wrap" gap={0.75}>
            {activeGroup.values.map((value) => (
              <Button
                key={`${activeGroup.key}-${value.key}`}
                onClick={() => onValueSelect(activeGroup.key, value.key)}
                size="small"
                variant={selectedValueKey === value.key ? "contained" : "text"}
              >
                {value.label} ({value.count})
              </Button>
            ))}
          </Stack>
        </Stack>
      ) : null}
    </Stack>
  );
}

function ExerciseRow({
  item,
  onFavoriteChange
}: {
  item: ExerciseSummary;
  onFavoriteChange?: (exerciseId: string, nextValue: boolean) => void;
}) {
  const detailHref = `/catalog/${item.publicId}` as Route;

  return (
    <Box sx={{ px: { xs: 1.5, sm: 2 }, py: 1.5 }}>
      <Stack
        alignItems={{ xs: "stretch", md: "center" }}
        direction={{ xs: "column", md: "row" }}
        gap={1.5}
        justifyContent="space-between"
      >
        <Link href={detailHref} style={{ color: "inherit", display: "block", flex: 1, minWidth: 0 }}>
          <Stack direction="row" gap={1.5} minWidth={0}>
            <Box
              sx={{
                alignItems: "center",
                background:
                  item.thumbnailUrl
                    ? "transparent"
                    : "linear-gradient(135deg, rgba(40, 50, 67, 0.94) 0%, rgba(53, 92, 84, 0.92) 100%)",
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                color: "common.white",
                display: "flex",
                flexShrink: 0,
                height: 76,
                justifyContent: "center",
                overflow: "hidden",
                width: 76
              }}
            >
              {item.thumbnailUrl ? (
                <Box
                  alt={item.name}
                  component="img"
                  src={item.thumbnailUrl}
                  sx={{
                    display: "block",
                    height: "100%",
                    objectFit: "cover",
                    width: "100%"
                  }}
                />
              ) : (
                <Typography sx={{ opacity: 0.72 }} variant="caption">
                  Без фото
                </Typography>
              )}
            </Box>

            <Stack spacing={0.35} minWidth={0}>
              <Typography sx={{ lineHeight: 1.25 }} variant="h5">
                {item.name}
              </Typography>
              <Stack spacing={0.35}>
                <Typography color="text.secondary" variant="caption">
                  Мышцы: {formatHierarchySummary(item.hierarchy.muscles, "Без категории")}
                </Typography>
              </Stack>
            </Stack>
          </Stack>
        </Link>

        <Stack
          direction="row"
          gap={1}
          justifyContent="flex-start"
          sx={{ flexShrink: 0, flexWrap: "nowrap" }}
        >
          <FavoriteToggleButton
            exerciseId={item.id}
            initialFavorite={item.isFavorite}
            onChange={(nextValue) => onFavoriteChange?.(item.id, nextValue)}
            size="small"
            variant="outlined"
          />
        </Stack>
      </Stack>
    </Box>
  );
}

export function ExerciseCollectionView({
  badgeLabel,
  description,
  emptyMessage,
  error,
  heading,
  items,
  loading = false,
  loadingDetails = null,
  loadingMessage = null,
  loadingProgress = null,
  onFavoriteChange,
  onQueryChange,
  onSelectedEquipmentGroupKeyChange,
  onSelectedEquipmentValueKeyChange,
  query: controlledQuery,
  searchPlaceholder,
  selectedEquipmentGroupKey: controlledEquipmentGroupKey,
  selectedEquipmentValueKey: controlledEquipmentValueKey,
  showMuscleFilters = true
}: ExerciseCollectionViewProps) {
  const [localQuery, setLocalQuery] = useState("");
  const [selectedMuscleGroupKey, setSelectedMuscleGroupKey] = useState<string | null>(null);
  const [selectedMuscleValueKey, setSelectedMuscleValueKey] = useState<string | null>(null);
  const [localSelectedEquipmentGroupKey, setLocalSelectedEquipmentGroupKey] = useState<string | null>(null);
  const [localSelectedEquipmentValueKey, setLocalSelectedEquipmentValueKey] = useState<string | null>(null);
  const query = controlledQuery ?? localQuery;
  const selectedEquipmentGroupKey =
    controlledEquipmentGroupKey ?? localSelectedEquipmentGroupKey;
  const selectedEquipmentValueKey =
    controlledEquipmentValueKey ?? localSelectedEquipmentValueKey;
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());

  function setQueryValue(value: string) {
    if (controlledQuery === undefined) {
      setLocalQuery(value);
    }

    onQueryChange?.(value);
  }

  function setEquipmentGroupKeyValue(value: string | null) {
    if (controlledEquipmentGroupKey === undefined) {
      setLocalSelectedEquipmentGroupKey(value);
    }

    onSelectedEquipmentGroupKeyChange?.(value);
  }

  function setEquipmentValueKeyValue(value: string | null) {
    if (controlledEquipmentValueKey === undefined) {
      setLocalSelectedEquipmentValueKey(value);
    }

    onSelectedEquipmentValueKeyChange?.(value);
  }

  const sortedItems = [...items].sort((left, right) => compareText(left.name, right.name));
  const muscleFilters = buildFilterGroups(sortedItems, "muscles");
  const equipmentFilters = buildFilterGroups(sortedItems, "equipment");
  const visibleItems = sortedItems.filter(
    (item) =>
      matchesSearch(item, deferredQuery) &&
      (!showMuscleFilters ||
        matchesHierarchySelection(
          item.hierarchy.muscles,
          selectedMuscleGroupKey,
          selectedMuscleValueKey
        )) &&
      matchesHierarchySelection(
        item.hierarchy.equipment,
        selectedEquipmentGroupKey,
        selectedEquipmentValueKey
      )
  );
  const hasAnyFilters =
    deferredQuery.length > 0 ||
    (showMuscleFilters &&
      (Boolean(selectedMuscleGroupKey) || Boolean(selectedMuscleValueKey))) ||
    Boolean(selectedEquipmentGroupKey) ||
    Boolean(selectedEquipmentValueKey);

  useEffect(() => {
    if (
      selectedMuscleGroupKey &&
      !muscleFilters.some((group) => group.key === selectedMuscleGroupKey)
    ) {
      setSelectedMuscleGroupKey(null);
      setSelectedMuscleValueKey(null);
    }
  }, [muscleFilters, selectedMuscleGroupKey]);

  useEffect(() => {
    if (
      selectedMuscleGroupKey &&
      selectedMuscleValueKey &&
      !muscleFilters.some(
        (group) =>
          group.key === selectedMuscleGroupKey &&
          group.values.some((value) => value.key === selectedMuscleValueKey)
      )
    ) {
      setSelectedMuscleValueKey(null);
    }
  }, [muscleFilters, selectedMuscleGroupKey, selectedMuscleValueKey]);

  useEffect(() => {
    if (
      selectedEquipmentGroupKey &&
      !equipmentFilters.some((group) => group.key === selectedEquipmentGroupKey)
    ) {
      setEquipmentGroupKeyValue(null);
      setEquipmentValueKeyValue(null);
    }
  }, [equipmentFilters, selectedEquipmentGroupKey]);

  useEffect(() => {
    if (
      selectedEquipmentGroupKey &&
      selectedEquipmentValueKey &&
      !equipmentFilters.some(
        (group) =>
          group.key === selectedEquipmentGroupKey &&
          group.values.some((value) => value.key === selectedEquipmentValueKey)
      )
    ) {
      setEquipmentValueKeyValue(null);
    }
  }, [equipmentFilters, selectedEquipmentGroupKey, selectedEquipmentValueKey]);

  function resetAllFilters() {
    setQueryValue("");
    setSelectedMuscleGroupKey(null);
    setSelectedMuscleValueKey(null);
    setEquipmentGroupKeyValue(null);
    setEquipmentValueKeyValue(null);
  }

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
        <Stack spacing={2}>
          <Stack
            alignItems={{ xs: "flex-start", md: "center" }}
            direction={{ xs: "column", md: "row" }}
            justifyContent="space-between"
            spacing={1.5}
          >
            <Stack spacing={0.75}>
              <Typography color="text.secondary" variant="overline">
                {badgeLabel}
              </Typography>
              <Typography variant="h3">{heading}</Typography>

            </Stack>

            <Stack alignItems={{ xs: "flex-start", md: "flex-end" }} spacing={0.2}>
              <Typography variant="h4">{visibleItems.length}</Typography>
              <Typography color="text.secondary" variant="body2">
                {visibleItems.length === 1 ? "упражнение видно сейчас" : "упражнений видно сейчас"}
              </Typography>
            </Stack>
          </Stack>

          <TextField
            fullWidth
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRounded />
                </InputAdornment>
              )
            }}
            label="Поиск по названию, мышцам и снарядам"
            onChange={(event) => setQueryValue(event.target.value)}
            placeholder={searchPlaceholder}
            value={query}
          />
        </Stack>
      </Paper>

      {error ? <Alert severity="error">{error}</Alert> : null}

      {loading ? (
        <Stack alignItems="center" py={4} spacing={1.25}>
          <CircularProgress />
          {loadingProgress !== null ? (
            <Stack spacing={0.75} sx={{ maxWidth: 420, width: "100%" }}>
              <LinearProgress value={loadingProgress} variant="determinate" />
              <Typography align="center" variant="body2">
                {Math.round(loadingProgress)}%
              </Typography>
            </Stack>
          ) : null}
          {loadingMessage ? (
            <Typography align="center" variant="body1">
              {loadingMessage}
            </Typography>
          ) : null}
          {loadingDetails ? (
            <Typography align="center" color="text.secondary" sx={{ maxWidth: 520 }} variant="body2">
              {loadingDetails}
            </Typography>
          ) : null}
        </Stack>
      ) : null}

      {!loading ? (
        <Box
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: {
              xs: "1fr",
              lg: "280px minmax(0, 1fr)"
            }
          }}
        >
          <Paper
            elevation={0}
            sx={{
              alignSelf: "flex-start",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 3,
              p: 2,
              position: { lg: "sticky" },
              top: { lg: 16 }
            }}
          >
            <Stack spacing={2}>
              <Stack direction="row" justifyContent="space-between" spacing={1}>
                <Typography variant="h5">Навигация</Typography>
                <Button onClick={resetAllFilters} size="small" variant="text">
                  Очистить все
                </Button>
              </Stack>

              {showMuscleFilters ? (
                <>
                  <SectionFilters
                    groups={muscleFilters}
                    label="По мышцам"
                    onClear={() => {
                      setSelectedMuscleGroupKey(null);
                      setSelectedMuscleValueKey(null);
                    }}
                    onGroupSelect={(groupKey) => {
                      setSelectedMuscleGroupKey((current) => (current === groupKey ? null : groupKey));
                      setSelectedMuscleValueKey(null);
                    }}
                    onValueSelect={(groupKey, valueKey) => {
                      setSelectedMuscleGroupKey(groupKey);
                      setSelectedMuscleValueKey((current) =>
                        selectedMuscleGroupKey === groupKey && current === valueKey ? null : valueKey
                      );
                    }}
                    selectedGroupKey={selectedMuscleGroupKey}
                    selectedValueKey={selectedMuscleValueKey}
                  />

                  <Divider />
                </>
              ) : null}

              <SectionFilters
                groups={equipmentFilters}
                label="По снарядам"
                onClear={() => {
                  setEquipmentGroupKeyValue(null);
                  setEquipmentValueKeyValue(null);
                }}
                onGroupSelect={(groupKey) => {
                  setEquipmentGroupKeyValue(
                    selectedEquipmentGroupKey === groupKey ? null : groupKey
                  );
                  setEquipmentValueKeyValue(null);
                }}
                onValueSelect={(groupKey, valueKey) => {
                  setEquipmentGroupKeyValue(groupKey);
                  setEquipmentValueKeyValue(
                    selectedEquipmentGroupKey === groupKey &&
                      selectedEquipmentValueKey === valueKey
                      ? null
                      : valueKey
                  );
                }}
                selectedGroupKey={selectedEquipmentGroupKey}
                selectedValueKey={selectedEquipmentValueKey}
              />
            </Stack>
          </Paper>

          <Paper
            elevation={0}
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 3,
              overflow: "hidden"
            }}
          >
            <Box
              sx={{
                borderBottom: "1px solid",
                borderColor: "divider",
                px: { xs: 1.5, sm: 2 },
                py: 1.5
              }}
            >
              <Stack
                alignItems={{ xs: "flex-start", md: "center" }}
                direction={{ xs: "column", md: "row" }}
                justifyContent="space-between"
                spacing={0.8}
              >
                <Stack spacing={0.2}>
                  <Typography variant="h5">Список упражнений</Typography>
                  <Typography color="text.secondary" variant="body2">
                    Простой список с переходом в карточку и быстрым добавлением в избранное.
                  </Typography>
                </Stack>
                <Typography color="text.secondary" variant="body2">
                  {hasAnyFilters ? "Показаны результаты по текущим фильтрам" : "Показаны все доступные упражнения"}
                </Typography>
              </Stack>
            </Box>

            {items.length === 0 ? (
              <Box sx={{ p: 2 }}>
                <Alert severity="info">{emptyMessage}</Alert>
              </Box>
            ) : visibleItems.length === 0 ? (
              <Box sx={{ p: 2 }}>
                <Alert severity="info">
                  По текущим фильтрам ничего не найдено. Попробуй очистить поиск или сменить группу
                  мышц/снарядов.
                </Alert>
              </Box>
            ) : (
              <Stack divider={<Divider flexItem />}>
                {visibleItems.map((item) => (
                  <ExerciseRow item={item} key={item.id} onFavoriteChange={onFavoriteChange} />
                ))}
              </Stack>
            )}
          </Paper>
        </Box>
      ) : null}
    </Stack>
  );
}
