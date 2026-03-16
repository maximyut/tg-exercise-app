import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { BottomNavigationBar } from "@/components/navigation/bottom-nav";

export function AppShell({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <Box sx={{ minHeight: "100vh", pb: 10 }}>
      <Container maxWidth="lg" sx={{ py: { xs: 2.5, sm: 3.5 } }}>
        <Stack spacing={3}>
          <Paper
            elevation={0}
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 3,
              p: { xs: 1.75, sm: 2.25 },
              background:
                "radial-gradient(circle at top right, rgba(56, 145, 134, 0.16), transparent 30%), linear-gradient(135deg, rgba(255, 251, 245, 0.94) 0%, rgba(245, 250, 248, 0.98) 100%)"
            }}
          >
            <Stack
              alignItems={{ xs: "flex-start", md: "center" }}
              direction={{ xs: "column", md: "row" }}
              justifyContent="space-between"
              spacing={2}
            >
              <Link href="/">
                <Box
                  sx={{
                    display: "inline-flex",
                    flexDirection: "column",
                    gap: 0.5
                  }}
                >
                  <Typography color="text.secondary" variant="overline">
                    Fit App
                  </Typography>
                  <Typography variant="h4">Русский каталог упражнений и тренировок</Typography>
                  <Typography color="text.secondary" variant="body2">
                    PWA, Telegram и локализованный фитнес-каталог в одном интерфейсе.
                  </Typography>
                </Box>
              </Link>

              <Box
                sx={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 1.25,
                  justifyContent: { md: "flex-end" },
                  maxWidth: 520,
                  width: { xs: "100%", md: "auto" }
                }}
              >
                {["Фото и видео", "Техника выполнения", "Русский кэш в БД"].map((item) => (
                  <Typography color="text.secondary" key={item} variant="body2">
                    {item}
                  </Typography>
                ))}
              </Box>
            </Stack>
          </Paper>
          <Box>{children}</Box>
        </Stack>
      </Container>
      <BottomNavigationBar />
    </Box>
  );
}
