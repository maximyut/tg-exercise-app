"use client";

import { useEffect, useState, useTransition } from "react";
import FavoriteBorderRounded from "@mui/icons-material/FavoriteBorderRounded";
import FavoriteRounded from "@mui/icons-material/FavoriteRounded";
import Button from "@mui/material/Button";

export function FavoriteToggleButton({
  activeLabel = "В избранном",
  exerciseId,
  inactiveLabel = "В избранное",
  initialFavorite,
  onChange,
  size = "small",
  variant = "outlined"
}: {
  activeLabel?: string;
  exerciseId: string;
  inactiveLabel?: string;
  initialFavorite: boolean;
  onChange?: (nextValue: boolean) => void;
  size?: "small" | "medium" | "large";
  variant?: "contained" | "outlined" | "text";
}) {
  const [isFavorite, setIsFavorite] = useState(initialFavorite);
  const [submitting, startTransition] = useTransition();

  useEffect(() => {
    setIsFavorite(initialFavorite);
  }, [initialFavorite]);

  async function toggleFavorite() {
    startTransition(async () => {
      const nextFavorite = !isFavorite;
      const response = await fetch(`/api/favorites/${exerciseId}`, {
        method: nextFavorite ? "POST" : "DELETE"
      });

      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (response.ok) {
        setIsFavorite(nextFavorite);
        onChange?.(nextFavorite);
      }
    });
  }

  return (
    <Button
      disabled={submitting}
      onClick={toggleFavorite}
      size={size}
      sx={{ whiteSpace: "nowrap" }}
      startIcon={isFavorite ? <FavoriteRounded /> : <FavoriteBorderRounded />}
      variant={variant}
    >
      {isFavorite ? activeLabel : inactiveLabel}
    </Button>
  );
}
