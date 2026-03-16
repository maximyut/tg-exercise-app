import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  cssVariables: true,
  palette: {
    mode: "light",
    primary: {
      main: "#8e5b2a"
    },
    secondary: {
      main: "#365f5b"
    },
    background: {
      default: "#f5efe4",
      paper: "#fffaf3"
    }
  },
  shape: {
    borderRadius: 10
  },
  typography: {
    fontFamily: '"Manrope", "Segoe UI", sans-serif',
    h2: {
      fontSize: "clamp(2.1rem, 4vw, 3.4rem)",
      fontWeight: 800,
      lineHeight: 1.04
    },
    h3: {
      fontSize: "clamp(1.7rem, 3vw, 2.3rem)",
      fontWeight: 700,
      lineHeight: 1.1
    },
    h4: {
      fontSize: "1.45rem",
      fontWeight: 700
    },
    h5: {
      fontSize: "1.1rem",
      fontWeight: 700
    },
    body1: {
      lineHeight: 1.65
    }
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          paddingInline: 16,
          textTransform: "none",
          fontWeight: 700
        }
      }
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 8
        }
      }
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10
        }
      }
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          boxShadow: "0 12px 28px rgba(46, 34, 13, 0.05)"
        }
      }
    }
  }
});
