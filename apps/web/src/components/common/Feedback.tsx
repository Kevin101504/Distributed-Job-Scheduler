import { Alert, Box, CircularProgress } from '@mui/material';

interface LoadingStateProps {
  message?: string;
  minHeight?: number | string;
}

export function LoadingState({ message = 'Loading...', minHeight = 240 }: LoadingStateProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        minHeight
      }}
    >
      <CircularProgress size={36} />
      <Box component="span" sx={{ color: 'text.secondary', fontSize: 14 }}>
        {message}
      </Box>
    </Box>
  );
}

interface ErrorAlertProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorAlert({ message, onRetry }: ErrorAlertProps) {
  return (
    <Alert
      severity="error"
      action={
        onRetry ? (
          <Box component="button" onClick={onRetry} sx={{ cursor: 'pointer', border: 0, background: 'none', color: 'inherit' }}>
            Retry
          </Box>
        ) : undefined
      }
    >
      {message}
    </Alert>
  );
}

interface EmptyStateProps {
  title: string;
  description?: string;
}

export function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <Box
      sx={{
        textAlign: 'center',
        py: 6,
        px: 2,
        color: 'text.secondary'
      }}
    >
      <Box component="p" sx={{ m: 0, fontWeight: 600, color: 'text.primary', fontSize: 16 }}>
        {title}
      </Box>
      {description ? (
        <Box component="p" sx={{ m: 0, mt: 1, fontSize: 14 }}>
          {description}
        </Box>
      ) : null}
    </Box>
  );
}
