import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#6366f1',
      light: '#818cf8',
      dark: '#4f46e5'
    },
    secondary: {
      main: '#22d3ee'
    },
    success: {
      main: '#22c55e'
    },
    warning: {
      main: '#f59e0b'
    },
    error: {
      main: '#ef4444'
    },
    background: {
      default: '#0f1117',
      paper: '#161b22'
    },
    divider: 'rgba(255, 255, 255, 0.08)'
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    h4: { fontWeight: 700 },
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 }
  },
  shape: {
    borderRadius: 12
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          border: '1px solid rgba(255, 255, 255, 0.06)'
        }
      }
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundImage: 'none',
          borderRight: '1px solid rgba(255, 255, 255, 0.06)'
        }
      }
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600
        }
      }
    }
  }
});

export const statusColors: Record<string, string> = {
  ONLINE: '#22c55e',
  DRAINING: '#f59e0b',
  OFFLINE: '#6b7280',
  UNHEALTHY: '#ef4444',
  ACTIVE: '#22c55e',
  PAUSED: '#f59e0b',
  DISABLED: '#6b7280',
  QUEUED: '#6366f1',
  SCHEDULED: '#818cf8',
  CLAIMED: '#22d3ee',
  RUNNING: '#22c55e',
  RETRYING: '#f59e0b',
  COMPLETED: '#22c55e',
  FAILED: '#ef4444',
  DEAD_LETTERED: '#dc2626',
  CANCELLED: '#6b7280'
};
