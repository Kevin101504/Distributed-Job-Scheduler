import { Chip, type ChipProps } from '@mui/material';
import { statusColors } from '../../theme';

interface StatusChipProps {
  status: string;
  size?: ChipProps['size'];
}

export function StatusChip({ status, size = 'small' }: StatusChipProps) {
  const color = statusColors[status] ?? '#6b7280';

  return (
    <Chip
      label={status.replace(/_/g, ' ')}
      size={size}
      sx={{
        bgcolor: `${color}22`,
        color,
        fontWeight: 600,
        letterSpacing: 0.3,
        textTransform: 'capitalize'
      }}
    />
  );
}
