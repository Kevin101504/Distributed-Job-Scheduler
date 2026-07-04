import {
  Box,
  Divider,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography
} from '@mui/material';
import DashboardIcon from '@mui/icons-material/Dashboard';
import FolderIcon from '@mui/icons-material/Folder';
import QueueIcon from '@mui/icons-material/Queue';
import WorkIcon from '@mui/icons-material/Work';
import EngineeringIcon from '@mui/icons-material/Engineering';
import ReportIcon from '@mui/icons-material/Report';
import InsightsIcon from '@mui/icons-material/Insights';
import { NavLink } from 'react-router-dom';

const DRAWER_WIDTH = 260;

const navItems = [
  { to: '/', label: 'Dashboard', icon: <DashboardIcon /> },
  { to: '/projects', label: 'Projects', icon: <FolderIcon /> },
  { to: '/queues', label: 'Queues', icon: <QueueIcon /> },
  { to: '/jobs', label: 'Jobs', icon: <WorkIcon /> },
  { to: '/workers', label: 'Workers', icon: <EngineeringIcon /> },
  { to: '/dead-letter', label: 'Dead Letter Queue', icon: <ReportIcon /> },
  { to: '/metrics', label: 'Metrics', icon: <InsightsIcon /> }
];

export function Sidebar() {
  return (
    <Drawer
      variant="permanent"
      sx={{
        width: DRAWER_WIDTH,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width: DRAWER_WIDTH,
          boxSizing: 'border-box'
        }
      }}
    >
      <Toolbar sx={{ px: 2.5 }}>
        <Box>
          <Typography variant="h6" color="primary.main" sx={{ fontWeight: 700 }}>
            Codity
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Job Scheduler
          </Typography>
        </Box>
      </Toolbar>
      <Divider />
      <List sx={{ px: 1.5, py: 2 }}>
        {navItems.map((item) => (
          <ListItemButton
            key={item.to}
            component={NavLink}
            to={item.to}
            end={item.to === '/'}
            sx={{
              borderRadius: 2,
              mb: 0.5,
              '&.active': {
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                '& .MuiListItemIcon-root': { color: 'primary.contrastText' }
              }
            }}
          >
            <ListItemIcon sx={{ minWidth: 40, color: 'text.secondary' }}>{item.icon}</ListItemIcon>
            <ListItemText
              primary={item.label}
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } } }}
            />
          </ListItemButton>
        ))}
      </List>
    </Drawer>
  );
}

export { DRAWER_WIDTH };
