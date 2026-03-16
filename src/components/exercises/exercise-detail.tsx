"use client";

import { useEffect, useState } from "react";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import ImageOutlined from "@mui/icons-material/ImageOutlined";
import PlayCircleOutlineRounded from "@mui/icons-material/PlayCircleOutlineRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import type { ExerciseHierarchyGroup } from "@/features/exercises/hierarchy";
import { FavoriteToggleButton } from "@/components/exercises/favorite-toggle-button";
import type { ExerciseDetail as ExerciseDetailType } from "@/server/features/exercises/types";

function formatHierarchyLine(groups: ExerciseHierarchyGroup[], fallback: string) {
  if (groups.length === 0) {
    return fallback;
  }

  return groups
    .map((group) => `${group.label}: ${group.values.map((value) => value.label).join(", ")}`)
    .join(" • ");
}

function HierarchySection({
  groups,
  title
}: {
  groups: ExerciseHierarchyGroup[];
  title: string;
}) {
  return (
    <Stack spacing={1}>
      <Typography variant="h6">{title}</Typography>
      {groups.length === 0 ? (
        <Typography color="text.secondary" variant="body2">
          Данные пока не заполнены.
        </Typography>
      ) : (
        groups.map((group) => (
          <Stack key={group.key} spacing={0.35}>
            <Typography variant="body2">
              <strong>{group.label}</strong>
            </Typography>
            <Typography color="text.secondary" variant="body2">
              {group.values.map((value) => value.label).join(", ")}
            </Typography>
          </Stack>
        ))
      )}
    </Stack>
  );
}

export function ExerciseDetail({ item }: { item: ExerciseDetailType }) {
  const router = useRouter();
  const [selectedMediaIndex, setSelectedMediaIndex] = useState(0);

  function goBackToCatalog() {
    if (window.history.length > 1) {
      router.back();
      return;
    }

    router.push("/catalog");
  }

  useEffect(() => {
    setSelectedMediaIndex(0);
  }, [item.id]);

  const activeMedia = item.media[selectedMediaIndex] ?? item.media[0] ?? null;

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
          <Stack
            alignItems={{ xs: "flex-start", md: "center" }}
            direction={{ xs: "column", md: "row" }}
            justifyContent="space-between"
            spacing={1.5}
          >
            <Stack spacing={0.75} sx={{ minWidth: 0 }}>
              <Typography color="text.secondary" variant="overline">
                Карточка упражнения
              </Typography>
              <Typography variant="h3">{item.name}</Typography>
              <Typography color="text.secondary" sx={{ maxWidth: 860 }}>
                {item.description ?? "Описание техники появится после локализации источника."}
              </Typography>
            </Stack>

            <Stack
              direction={{ xs: "column", sm: "row" }}
              flexShrink={0}
              gap={1}
              sx={{ width: { xs: "100%", md: "auto" } }}
            >
              <Button
                onClick={goBackToCatalog}
                startIcon={<ArrowBackRounded />}
                variant="outlined"
              >
                Назад к каталогу
              </Button>
              <FavoriteToggleButton
                activeLabel="В избранном"
                exerciseId={item.id}
                initialFavorite={item.isFavorite}
                size="medium"
                variant="outlined"
              />
            </Stack>
          </Stack>

          <Stack spacing={0.45}>
            <Typography color="text.secondary" variant="body2">
              <strong>Иерархия мышц:</strong>{" "}
              {formatHierarchyLine(item.hierarchy.muscles, "Нет данных")}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              <strong>Иерархия снарядов:</strong>{" "}
              {formatHierarchyLine(
                item.hierarchy.equipment,
                item.equipment.length > 0 ? item.equipment.join(", ") : "Без снаряда"
              )}
            </Typography>
          </Stack>
        </Stack>
      </Paper>

      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: {
            xs: "1fr",
            lg: "minmax(0, 1.15fr) minmax(320px, 0.85fr)"
          }
        }}
      >
        <Paper
          elevation={0}
          sx={{
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 3,
            overflow: "hidden",
            p: 1
          }}
        >
          <Box
            sx={{
              background:
                "linear-gradient(135deg, rgba(24, 34, 47, 0.96) 0%, rgba(36, 74, 67, 0.94) 100%)",
              borderRadius: 2,
              minHeight: 360,
              overflow: "hidden",
              position: "relative"
            }}
          >
            {activeMedia ? (
              activeMedia.kind === "video" ? (
                <Box
                  component="video"
                  controls
                  playsInline
                  src={activeMedia.url}
                  sx={{
                    display: "block",
                    height: "100%",
                    minHeight: 360,
                    objectFit: "cover",
                    width: "100%"
                  }}
                />
              ) : (
                <Box
                  alt={activeMedia.alt ?? item.name}
                  component="img"
                  src={activeMedia.url}
                  sx={{
                    display: "block",
                    height: "100%",
                    minHeight: 360,
                    objectFit: "cover",
                    width: "100%"
                  }}
                />
              )
            ) : (
              <Stack
                alignItems="flex-start"
                justifyContent="space-between"
                sx={{
                  color: "common.white",
                  inset: 0,
                  p: 2.5,
                  position: "absolute"
                }}
              >
                <ImageOutlined sx={{ fontSize: 34, opacity: 0.9 }} />
                <Stack spacing={0.75}>
                  <Typography sx={{ color: "rgba(255,255,255,0.72)" }} variant="overline">
                    Медиа
                  </Typography>
                  <Typography variant="h4">Фото или видео пока отсутствуют</Typography>
                  <Typography sx={{ color: "rgba(255,255,255,0.8)" }} variant="body2">
                    Карточка уже содержит технику и целевые мышцы. Медиа подтянутся после следующей
                    синхронизации источника.
                  </Typography>
                </Stack>
              </Stack>
            )}

            <Box
              sx={{
                backdropFilter: "blur(8px)",
                backgroundColor: "rgba(255, 255, 255, 0.14)",
                borderRadius: 1.5,
                color: "common.white",
                left: 12,
                px: 1,
                py: 0.5,
                position: "absolute",
                top: 12
              }}
            >
              <Typography variant="caption">
                {!activeMedia
                  ? "Медиа скоро появятся"
                  : activeMedia.kind === "video"
                    ? "Видео выполнения"
                    : "Фото выполнения"}
              </Typography>
            </Box>
          </Box>

          {item.media.length > 1 ? (
            <Stack direction="row" gap={0.75} sx={{ overflowX: "auto", pt: 1 }}>
              {item.media.map((mediaItem, index) => (
                <Box
                  key={`${mediaItem.url}-${index}`}
                  onClick={() => setSelectedMediaIndex(index)}
                  sx={{
                    alignItems: "center",
                    backgroundColor:
                      mediaItem.kind === "video" ? "rgba(24, 34, 47, 0.96)" : "transparent",
                    border: "1px solid",
                    borderColor: index === selectedMediaIndex ? "primary.main" : "divider",
                    borderRadius: 2,
                    color: "common.white",
                    cursor: "pointer",
                    display: "flex",
                    flexShrink: 0,
                    height: 88,
                    justifyContent: "center",
                    overflow: "hidden",
                    position: "relative",
                    width: 88
                  }}
                >
                  {mediaItem.kind === "video" ? (
                    <PlayCircleOutlineRounded />
                  ) : (
                    <Box
                      alt={mediaItem.alt ?? item.name}
                      component="img"
                      src={mediaItem.url}
                      sx={{
                        display: "block",
                        height: "100%",
                        objectFit: "cover",
                        width: "100%"
                      }}
                    />
                  )}
                </Box>
              ))}
            </Stack>
          ) : null}
        </Paper>

        <Stack spacing={2}>
          <Paper
            elevation={0}
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 3,
              p: 2
            }}
          >
            <Stack spacing={1.25}>
              <Typography variant="h5">Техника выполнения</Typography>
              <Stack component="ol" spacing={0.9} sx={{ m: 0, pl: 2.25 }}>
                {(item.technique.length > 0 ? item.technique : [item.description ?? "Описание пока недоступно."]).map(
                  (step) => (
                    <Typography component="li" key={step} variant="body2">
                      {step}
                    </Typography>
                  )
                )}
              </Stack>
            </Stack>
          </Paper>

          <Paper
            elevation={0}
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 3,
              p: 2
            }}
          >
            <Stack spacing={1.5}>
              <Typography variant="h5">Иерархия</Typography>
              <HierarchySection groups={item.hierarchy.muscles} title="Мышцы" />
              <HierarchySection groups={item.hierarchy.equipment} title="Снаряды" />
            </Stack>
          </Paper>

          <Paper
            elevation={0}
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 3,
              p: 2
            }}
          >
            <Stack spacing={1.1}>
              <Typography variant="h5">Что задействовано</Typography>
              <Typography color="text.secondary" variant="body2">
                <strong>Основные мышцы:</strong>{" "}
                {item.primaryMuscles.length > 0 ? item.primaryMuscles.join(", ") : "не указаны"}
              </Typography>
              <Typography color="text.secondary" variant="body2">
                <strong>Дополнительные мышцы:</strong>{" "}
                {item.secondaryMuscles.length > 0
                  ? item.secondaryMuscles.join(", ")
                  : "не указаны"}
              </Typography>
              <Typography color="text.secondary" variant="body2">
                <strong>Снаряды:</strong>{" "}
                {item.equipment.length > 0 ? item.equipment.join(", ") : "без снаряда"}
              </Typography>
            </Stack>
          </Paper>
        </Stack>
      </Box>
    </Stack>
  );
}
