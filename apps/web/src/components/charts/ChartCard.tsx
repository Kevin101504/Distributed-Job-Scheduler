import { Card, CardContent, CardHeader, Typography } from '@mui/material';
import type { ReactNode } from 'react';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  height?: number;
}

export function ChartCard({ title, subtitle, children, height = 280 }: ChartCardProps) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardHeader
        title={title}
        subheader={subtitle}
        slotProps={{
          title: { variant: 'h6' },
          subheader: { variant: 'body2' }
        }}
      />
      <CardContent sx={{ height, pt: 0 }}>{children}</CardContent>
    </Card>
  );
}

interface ChartEmptyProps {
  message?: string;
}

export function ChartEmpty({ message = 'Collecting data...' }: ChartEmptyProps) {
  return (
    <Typography
      variant="body2"
      color="text.secondary"
      sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}
    >
      {message}
    </Typography>
  );
}
