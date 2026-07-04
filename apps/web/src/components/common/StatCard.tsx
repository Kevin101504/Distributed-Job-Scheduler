import { Box, Card, CardContent, Typography } from '@mui/material';
import type { ReactNode } from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  icon?: ReactNode;
  subtitle?: string;
  accentColor?: string;
  trend?: string;
}

export function StatCard({ title, value, icon, subtitle, accentColor = '#6366f1', trend }: StatCardProps) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
            {title}
          </Typography>
          {icon ? (
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 40,
                height: 40,
                borderRadius: 2,
                bgcolor: `${accentColor}22`,
                color: accentColor
              }}
            >
              {icon}
            </Box>
          ) : null}
        </Box>
        <Typography variant="h4" component="div" sx={{ fontWeight: 700 }}>
          {value}
        </Typography>
        {subtitle ? (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
            {subtitle}
          </Typography>
        ) : null}
        {trend ? (
          <Typography variant="caption" sx={{ mt: 1, display: 'block', color: accentColor }}>
            {trend}
          </Typography>
        ) : null}
      </CardContent>
    </Card>
  );
}
