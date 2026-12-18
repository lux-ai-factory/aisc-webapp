import * as React from 'react';
import './LeftBar.css';
import MuiDrawer from '@mui/material/Drawer';
import Toolbar from '@mui/material/Toolbar';
import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import SettingsIcon from '@mui/icons-material/Settings';
import DashboardIcon from '@mui/icons-material/Dashboard';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks';
import ExtensionIcon from '@mui/icons-material/Extension';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import ChecklistIcon from '@mui/icons-material/Checklist';
import ScienceIcon from '@mui/icons-material/Science';
import InsightsIcon from '@mui/icons-material/Insights';
import DescriptionIcon from '@mui/icons-material/Description';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import TrackChangesIcon from '@mui/icons-material/TrackChanges';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline';
import KeyboardDoubleArrowLeftRoundedIcon from '@mui/icons-material/KeyboardDoubleArrowLeftRounded';
import KeyboardDoubleArrowRightRoundedIcon from '@mui/icons-material/KeyboardDoubleArrowRightRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import {Box, Icon, IconButton, Tooltip} from '@mui/material';
import {styled} from '@mui/material/styles';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useProject } from '../context/ProjectContext';
import { useInterface } from '../core/interfaces/InterfaceContext';
import {
    filterInterfaceNavigation,
    groupInterfaceNavigation,
} from '../core/interfaces/navigation';

// Roles are empty when AUTH is disabled, so the admin gate falls back to true
// (mirror of the backend: require_role bypasses when AUTH_ENABLED is false).
const AUTH_ENABLED =
    String(import.meta.env.VITE_AUTH_ENABLED || 'true').toLowerCase() !== 'false';

const normalizePath = (path: string) => path.replace(/\/+$/, '') || '/';

/**
 * Props interface for the MenuList component
 * @interface MenuListProps
 * @property {string} title - The title of the menu section
 * @property {Array<{text: string, icon: React.ReactNode, target: string}>} items - Array of menu items
 */
interface MenuListProps {
    title: string,
    items: { text: string, icon: React.ReactNode, target: string, nested?: boolean, needsConfig?: boolean, isActive?: (path: string) => boolean }[],
    collapsed?: boolean,
    onNavigate?: () => void,
}

/**
 * MenuList component
 * Renders a section of the navigation menu with a title and list of items
 * Each item has an icon and links to a specific route
 * Highlights the currently active route
 *
 * @param {MenuListProps} props - Component props
 * @returns {JSX.Element} A list of navigation items with icons and links
 */
function MenuList(props: MenuListProps) {

    const location = useLocation().pathname;
    const currentPath = normalizePath(decodeURIComponent(location));
    const collapsed = props.collapsed;

    return (
        <List sx={{px: collapsed ? 0.5 : 1, py: 0.5}}>

            {props.title && !collapsed && (
                <ListItem sx={{px: 1, py: 0.25}}>
                    <ListItemText
                        primary={props.title}
                        primaryTypographyProps={{
                            fontSize: 11,
                            fontWeight: 700,
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            color: 'text.secondary',
                        }}
                    />
                </ListItem>
            )}
            {props.title && collapsed && (
                <Divider sx={{my: 0.8, borderColor: '#d8dde5'}} />
            )}

            {props.items.map((item, index) => {
                const itemPath = normalizePath(item.target);
                const isSelected = item.isActive
                    ? item.isActive(currentPath)
                    : currentPath === itemPath || (item.nested && currentPath.startsWith(`${itemPath}/`));
                const listItemButtonSx = {
                    minHeight: 38,
                    display: "flex",
                    justifyContent: collapsed ? "center" : "space-between",
                    alignItems: "center",
                    borderRadius: 2,
                    mx: collapsed ? 0.5 : 1,
                    px: collapsed ? 1 : 1.25,
                    color: isSelected ? '#0a56c7' : 'text.primary',
                    bgcolor: isSelected ? '#d2e0f5' : 'transparent',
                    fontWeight: isSelected ? 700 : 400,
                    opacity: isSelected ? 1 : (item.nested ? 0.88 : 1),
                    '&:hover': {
                        opacity: 1,
                        bgcolor: isSelected ? '#c2d5f0' : '#eef2f7',
                    },
                    '&.Mui-selected': {
                        bgcolor: '#d2e0f5',
                        color: '#0a56c7',
                        fontWeight: 700,
                        '& .MuiListItemIcon-root': { color: '#0a56c7' },
                        '& .MuiTypography-root': { color: '#0a56c7', fontWeight: 700 },
                    },
                    '&.Mui-selected:hover': { bgcolor: '#c2d5f0' },
                };
                return (
                <ListItem
                    key={index}
                    disablePadding
                    sx={{
                        pl: collapsed ? 0 : (item.nested ? 4 : 0)
                    }}
                >
                    <Tooltip title={collapsed ? item.text : ''} placement="right" arrow>
                        <ListItemButton
                            component={Link}
                            to={item.target}
                            selected={isSelected}
                            sx={listItemButtonSx}
                            onClick={props.onNavigate}
                        >
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: collapsed ? "center" : "flex-start", minWidth: 0, flex: 1 }}>
                                <ListItemIcon sx={{ minWidth: collapsed ? 0 : (item.nested ? 36 : 40), justifyContent: 'center', mr: collapsed ? 0 : 0.5, color: isSelected ? '#0a56c7' : undefined }}>
                                    {item.icon}
                                </ListItemIcon>

                                {!collapsed && (
                                    <Tooltip title={item.text} placement="right" arrow>
                                        <ListItemText
                                            primary={item.text}
                                            primaryTypographyProps={{
                                                fontSize: item.nested ? 13 : 14,
                                                fontWeight: item.nested ? (isSelected ? 700 : 500) : (isSelected ? 700 : 600),
                                                color: isSelected ? '#0a56c7' : undefined,
                                                noWrap: true,
                                                sx: { overflow: 'hidden', textOverflow: 'ellipsis' },
                                            }}
                                        />
                                    </Tooltip>
                                )}
                            </Box>

                            {!collapsed && item.needsConfig && (
                                <Icon sx={{ color: "red", ml: 0.5, flexShrink: 0 }}>error</Icon>
                            )}
                        </ListItemButton>
                    </Tooltip>

                </ListItem>
                )
            })}

        </List>
    )
}

/** One navigation group; `compliance` marks the entries the assessment flow owns as its steps. */
type NavItem = { text: string, icon: React.ReactNode, target: string, nested?: boolean, needsConfig?: boolean, compliance?: boolean, isActive?: (path: string) => boolean };
type NavGroup = { title: string, compliance?: boolean, items: NavItem[] };

/**
 * Props interface for the LeftBar component
 * @interface LeftBarProps
 * @property {number} drawerWidth - The width of the drawer in pixels
 * @property {boolean} embedded - Render inline (for the embedded app view) instead of a fixed drawer
 * @property {boolean} hideCompliance - Drop the compliance entries (assessment steps 2/3: objectives, controls, qualification)
 */
interface LeftBarProps {
    drawerWidth: number;
    expandedDrawerWidth?: number;
    collapsed?: boolean;
    mobileOpen?: boolean;
    onToggle?: () => void;
    overlayMode?: boolean;
    embedded?: boolean;
    hideCompliance?: boolean;
}

const Drawer = styled(MuiDrawer, {
    shouldForwardProp: (prop) => prop !== 'drawerwidth',
})<{ open?: boolean; drawerwidth: number }>(({theme, open, drawerwidth}) => ({
    width: drawerwidth,
    flexShrink: 0,
    whiteSpace: 'nowrap',
    boxSizing: 'border-box',
    ...(open
        ? {
            [`& .MuiDrawer-paper`]: {
                width: drawerwidth,
                backgroundColor: '#f7f7f8',
                borderRight: '1px solid #e5e7eb',
                transition: theme.transitions.create('width', {
                    easing: theme.transitions.easing.sharp,
                    duration: theme.transitions.duration.enteringScreen,
                }),
                overflowX: 'hidden',
            },
        }
        : {
            [`& .MuiDrawer-paper`]: {
                width: drawerwidth,
                backgroundColor: '#f7f7f8',
                borderRight: '1px solid #e5e7eb',
                transition: theme.transitions.create('width', {
                    easing: theme.transitions.easing.sharp,
                    duration: theme.transitions.duration.leavingScreen,
                }),
                overflowX: 'hidden',
            },
        }),
}));

/**
 * LeftBar component — the standard (pre-existing) left navigation.
 *
 * Renders the permanent drawer navigation. When `embedded`, it renders inline (no fixed drawer, no
 * collapse control) so it can sit inside the assessment shell as the nested app; `hideCompliance` drops
 * the compliance entries the assessment flow already covers as its landing steps.
 */
export default function LeftBar({ drawerWidth, expandedDrawerWidth, collapsed, mobileOpen = false, onToggle, overlayMode = false, embedded = false, hideCompliance = false }: LeftBarProps) {

    const { roles } = useAuth();
    const showMonitoring = (!AUTH_ENABLED || roles.includes('admin')) && String(import.meta.env.VITE_SHOW_CELERY_TASKS).toLowerCase() === 'true';
    const { projectName } = useProject()

    const {projectUUID} = useProject();
    const { navigation } = useInterface();

    // The navigation, grouped. `compliance` entries are the assessment flow's steps 1–3.
    const groups: NavGroup[] = [
        {
            title: 'Project',
            items: [
                { text: 'Overview', icon: <DashboardIcon />, target: `/projects/${projectName}/overview` },
                { text: 'Settings', icon: <SettingsIcon />, target: `/projects/${projectName}/settings` },
            ],
        },
        {
            title: 'Assessment',
            compliance: true,
            items: [
                { text: 'Qualification', icon: <FactCheckIcon />, target: `/projects/${projectName}/qualification`, compliance: true },
                { text: 'Control objectives', icon: <TrackChangesIcon />, target: `/projects/${projectName}/control-objectives`, compliance: true },
            ],
        },
        {
            title: 'Catalogue',
            items: [
                { text: 'Checklists', icon: <ChecklistIcon />, target: `/projects/${projectName}/checklists`, compliance: true },
                { text: 'Plugins', icon: <ExtensionIcon />, target: `/projects/${projectName}/plugins` },
            ],
        },
        {
            title: 'Execution',
            items: [
                { text: 'Sandbox', icon: <ScienceIcon />, target: `/projects/${projectName}/sandbox` },
                { text: 'Collect evidence', icon: <LibraryBooksIcon />, target: `/projects/${projectName}/evidence` },
            ],
        },
        {
            title: 'Results',
            items: [
                { text: 'Dashboard', icon: <InsightsIcon />, target: `/projects/${projectName}/dashboard` },
                { text: 'Report', icon: <DescriptionIcon />, target: `/projects/${projectName}/report` },
                { text: 'Logs', icon: <ReceiptLongIcon />, target: `/projects/${projectName}/logs` },
            ],
        },
        {
            title: 'System',
            items: [
                ...(showMonitoring ? [{ text: 'Tasks', icon: <TaskAltIcon />, target: `/projects/${projectName}/tasks` }] : []),
            ],
        },
    ];

    // Inside the guided shell the classic app is reduced to the 5 runner items:
    // Overview (evaluations overview), Settings, Plugins, Start Evaluations, Evaluations.
    const runnerBase = projectName ? `/projects/${projectName}` : '';
    const runnerGroups: NavGroup[] = runnerBase
        ? [
              {
                  title: 'Project',
                  items: [
                      {
                          text: 'Overview',
                          icon: <DashboardIcon />,
                          target: `${runnerBase}/evaluations-overview`,
                          isActive: (path) => path === `${runnerBase}/evaluations-overview`,
                      },
                      {
                          text: 'Settings',
                          icon: <SettingsIcon />,
                          target: `${runnerBase}/settings`,
                          isActive: (path) => path === `${runnerBase}/settings`,
                      },
                  ],
              },
              {
                  title: 'Plugin management',
                  items: [
                      {
                          text: 'Plugins',
                          icon: <ExtensionIcon />,
                          target: `${runnerBase}/plugins`,
                          isActive: (path) =>
                              path === `${runnerBase}/plugins` ||
                              (path.startsWith(`${runnerBase}/plugins/`) &&
                                  path !== `${runnerBase}/plugins/evaluation` &&
                                  !path.startsWith(`${runnerBase}/plugins/evaluations`)),
                      },
                  ],
              },
              {
                  title: 'Evaluations',
                  items: [
                      {
                          text: 'Start Evaluations',
                          icon: <PlayCircleOutlineIcon />,
                          target: `${runnerBase}/plugins/evaluation`,
                          isActive: (path) => path === `${runnerBase}/plugins/evaluation`,
                      },
                      {
                          text: 'Evaluations',
                          icon: <InsightsIcon />,
                          target: `${runnerBase}/plugins/evaluations`,
                          isActive: (path) =>
                              path === `${runnerBase}/plugins/evaluations` ||
                              path.startsWith(`${runnerBase}/plugins/evaluations/`),
                      },
                  ],
              },
          ]
        : [];

    // In the nested app the compliance steps are shown on the landing, so drop them here.
    const shownGroups: NavGroup[] = groups
        .filter((group) => !(hideCompliance && group.compliance))
        .map((group) => ({
            ...group,
            items: hideCompliance ? group.items.filter((item) => !item.compliance) : group.items,
        }))
        .filter((group) => group.items.length > 0 || !hideCompliance);

    const extraGroups = (embeddedWorkspace: boolean): NavGroup[] =>
        groupInterfaceNavigation(
            filterInterfaceNavigation(navigation, {
                embedded: embeddedWorkspace,
                showMonitoring,
            }),
        ).map((group) => ({
            title: group.title,
            items: group.entries.map((entry) => ({
                text: entry.label,
                icon: <Icon fontSize="small">{entry.icon ?? 'apps'}</Icon>,
                target: entry.to,
            })),
        }));

    const mergeGroups = (base: NavGroup[], extras: NavGroup[]): NavGroup[] => {
        const merged = base.map((group) => ({ ...group, items: [...group.items] }));
        for (const extra of extras) {
            const existing = merged.find(
                (group) => group.title.toLowerCase() === extra.title.toLowerCase(),
            );
            if (existing) existing.items.push(...extra.items);
            else merged.push(extra);
        }
        return merged;
    };

    const visibleGroups = embedded
        ? mergeGroups(runnerGroups, extraGroups(true))
        : mergeGroups(shownGroups, extraGroups(false));

    const menuBody = (isCollapsedView: boolean, onNavigate?: () => void) => (
        <>
            {!embedded && <Toolbar className="brand-toolbar" />}
            {projectName &&
                <Box sx={{ overflow: 'auto' }}>
                    {!embedded && (isCollapsedView ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
                            <Tooltip title="Expand menu" placement="right" arrow>
                                <IconButton
                                    size="small"
                                    onClick={(e) => { e.stopPropagation(); onToggle?.(); }}
                                    aria-label="expand menu"
                                    className="toggle-icon-btn"
                                >
                                    <KeyboardDoubleArrowRightRoundedIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        </Box>
                    ) : (
                        <Box className="project-header">
                            <Box
                                component={Link}
                                to="/"
                                className="project-list-link"
                                onClick={onNavigate}
                            >
                                <Icon>view_list</Icon>
                                Project list
                            </Box>
                            <Tooltip title="Collapse menu" placement="right" arrow>
                                <IconButton
                                    size="small"
                                    onClick={(e) => { e.stopPropagation(); onToggle?.(); }}
                                    aria-label="collapse menu"
                                    className="toggle-icon-btn"
                                >
                                    <KeyboardDoubleArrowLeftRoundedIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        </Box>
                    ))}
                    {!isCollapsedView && <Divider sx={{borderColor: '#e6e8ed'}} />}
                    {visibleGroups.map((group, index) => (
                        <React.Fragment key={group.title}>
                            {index > 0 && !isCollapsedView && <Divider sx={{borderColor: '#e6e8ed'}} />}
                            <MenuList
                                title={group.title}
                                collapsed={isCollapsedView}
                                onNavigate={onNavigate}
                                items={group.items}
                            />
                        </React.Fragment>
                    ))}
                    {!isCollapsedView && <Divider sx={{borderColor: '#e6e8ed'}} />}
                 </Box>
             }
         </>
     );

    if (embedded) {
        return (
            <Box className="leftbar-embedded" sx={{ width: drawerWidth, bgcolor: '#f7f7f8', borderRight: '1px solid #e5e7eb' }}>
                {menuBody(false)}
            </Box>
        );
    }

    if (overlayMode) {
        return (
            <>
                <Drawer
                    variant="permanent"
                    open
                    drawerwidth={drawerWidth}
                    className={!projectUUID ? 'drawer-no-border' : ''}
                >
                    {menuBody(true)}
                </Drawer>

                {mobileOpen && (
                    <Drawer
                        variant="temporary"
                        open={mobileOpen}
                        onClose={onToggle}
                        drawerwidth={expandedDrawerWidth ?? 320}
                        className="drawer-overlay"
                        ModalProps={{ keepMounted: true }}
                    >
                        {menuBody(false, onToggle)}
                    </Drawer>
                )}

                {collapsed && !mobileOpen && projectName && (
                    <Tooltip title="Open menu" placement="right" arrow>
                        <IconButton
                            onClick={onToggle}
                            aria-label="open menu"
                            className="open-menu-btn"
                            sx={{ zIndex: (theme) => theme.zIndex.appBar + 2 }}
                        >
                            <MenuRoundedIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                )}
            </>
        );
    }

    return (
        <Drawer
            variant="permanent"
            open={!collapsed}
            drawerwidth={drawerWidth}
            className={!projectUUID ? 'drawer-no-border' : ''}
        >
            {menuBody(Boolean(collapsed))}
        </Drawer>
    )
};
