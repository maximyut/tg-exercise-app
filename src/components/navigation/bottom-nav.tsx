"use client";

import { useEffect, useTransition } from "react";
import BottomNavigation from "@mui/material/BottomNavigation";
import BottomNavigationAction from "@mui/material/BottomNavigationAction";
import FitnessCenterRounded from "@mui/icons-material/FitnessCenterRounded";
import FavoriteRounded from "@mui/icons-material/FavoriteRounded";
import HomeRounded from "@mui/icons-material/HomeRounded";
import SmartToyRounded from "@mui/icons-material/SmartToyRounded";
import ViewAgendaRounded from "@mui/icons-material/ViewAgendaRounded";
import Paper from "@mui/material/Paper";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";

const items: Array<{ icon: React.ReactNode; label: string; value: Route }> = [
  { icon: <HomeRounded />, label: "Главная", value: "/" },
  { icon: <FitnessCenterRounded />, label: "Каталог", value: "/catalog" },
  { icon: <FavoriteRounded />, label: "Избранное", value: "/favorites" },
  { icon: <ViewAgendaRounded />, label: "Тренировки", value: "/workouts" },
  { icon: <SmartToyRounded />, label: "AI", value: "/generate" }
];

export function BottomNavigationBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const current =
    items.find((item) => item.value !== "/" && pathname.startsWith(item.value))?.value ?? "/";

  useEffect(() => {
    if (pathname !== "/catalog") {
      router.prefetch("/catalog");
    }
  }, [pathname, router]);

  return (
    <Paper
      elevation={0}
      sx={{
        position: "fixed",
        bottom: 10,
        left: 12,
        right: 12,
        zIndex: 20,
        mx: "auto",
        maxWidth: 720,
        borderRadius: 4,
        border: "1px solid",
        borderColor: "divider",
        overflow: "hidden",
        backdropFilter: "blur(16px)",
        backgroundColor: "rgba(255, 249, 238, 0.9)"
      }}
    >
      <BottomNavigation
        onChange={(_event, value: Route) => {
          startTransition(() => {
            router.push(value);
          });
        }}
        showLabels
        sx={{
          minHeight: 62
        }}
        value={current}
      >
        {items.map((item) => (
          <BottomNavigationAction
            key={item.value}
            icon={item.icon}
            label={item.label}
            onMouseEnter={() => router.prefetch(item.value)}
            onTouchStart={() => router.prefetch(item.value)}
            sx={{
              minWidth: 64
            }}
            value={item.value}
          />
        ))}
      </BottomNavigation>
    </Paper>
  );
}
