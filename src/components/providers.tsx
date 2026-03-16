"use client";

import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { RegisterServiceWorker } from "@/components/pwa/register-sw";
import { theme } from "@/styles/theme";

export function AppProviders({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <AppRouterCacheProvider options={{ key: "mui" }}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <RegisterServiceWorker />
        {children}
      </ThemeProvider>
    </AppRouterCacheProvider>
  );
}
