/**
 * CurrentShell — the default webapp chrome (permanent left drawer under the TopBar).
 *
 * Rendered when `uiProfile === 'current'`. Provides the chrome only; the route table lives in
 * `MyApp` and is passed as `children`, so the same routes render under whichever shell is selected.
 */
import Box from '@mui/material/Box';
import Toolbar from '@mui/material/Toolbar';
import useMediaQuery from '@mui/material/useMediaQuery';
import { createTheme, ThemeProvider, useTheme } from '@mui/material/styles';
import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

import LeftBar from './LeftBar';
import TopBar from './TopBar';

/** Width of the left drawer in pixels (expanded / collapsed) */
const drawerWidth = 320;
const collapsedWidth = 72;

export default function CurrentShell({ children }: { children: React.ReactNode }) {
    const location = useLocation();
    const theme = useTheme();
    const autoCollapse = useMediaQuery(theme.breakpoints.down('lg'));
    const overlayMode = useMediaQuery('(max-width:899px)');
    // Keep the collapsed/expanded choice across refreshes (localStorage).
    const COLLAPSED_KEY = 'sidebarCollapsed';
    const [collapsed, setCollapsed] = useState(() => {
        const saved = localStorage.getItem(COLLAPSED_KEY);
        return saved !== null ? saved === 'true' : autoCollapse;
    });
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    // Once the user collapses/expands by hand, width changes stop overriding
    // their choice (in particular: no auto-uncollapse when crossing the lg
    // breakpoint). Mobile overlay still wins while in overlay mode.
    const [userToggled, setUserToggled] = useState(false);
    useEffect(() => {
        if (overlayMode) {
            setCollapsed(true);
            setMobileMenuOpen(false);
            return;
        }
        // Respect a saved choice; otherwise follow the breakpoint.
        if (!userToggled && localStorage.getItem(COLLAPSED_KEY) === null) setCollapsed(autoCollapse);
        setMobileMenuOpen(false);
    }, [autoCollapse, overlayMode, userToggled]);
    useEffect(() => {
        if (!overlayMode && userToggled) localStorage.setItem(COLLAPSED_KEY, String(collapsed));
    }, [collapsed, overlayMode, userToggled]);
    const effectiveWidth = overlayMode ? collapsedWidth : (collapsed ? collapsedWidth : drawerWidth);
    const isRootPage = location.pathname === '/';
    const showSidebar = !isRootPage;
    const layoutSidebarWidth = showSidebar && !overlayMode ? effectiveWidth : 0;

    const contentTheme = React.useMemo(() => {
        const values = theme.breakpoints.values;
        return createTheme({
            ...theme,
            components: {
                ...theme.components,
                MuiDialog: {
                    styleOverrides: {
                        paper: {
                            maxHeight: 'calc(100vh - 48px)',
                        },
                    },
                },
            },
            breakpoints: {
                unit: theme.breakpoints.unit,
                values: {
                    xs: values.xs,
                    sm: values.sm + layoutSidebarWidth,
                    md: values.md + layoutSidebarWidth,
                    lg: values.lg + layoutSidebarWidth,
                    xl: values.xl + layoutSidebarWidth,
                },
            },
        });
    }, [theme, layoutSidebarWidth]);

    const handleSidebarToggle = () => {
        if (overlayMode) {
            setMobileMenuOpen((open) => !open);
            return;
        }
        setUserToggled(true);
        setCollapsed((c) => !c);
    };

    return (
        <Box sx={{ display: 'flex', flexDirection: 'row' }}>
            <TopBar />
            {showSidebar && (
                <LeftBar
                    drawerWidth={effectiveWidth}
                    expandedDrawerWidth={drawerWidth}
                    collapsed={overlayMode ? true : collapsed}
                    mobileOpen={mobileMenuOpen}
                    onToggle={handleSidebarToggle}
                    overlayMode={overlayMode}
                />
            )}
            <ThemeProvider key={`content-theme-${layoutSidebarWidth}`} theme={contentTheme}>
                <Box
                    component="main"
                    sx={{
                        flexGrow: 1,
                        bgcolor: 'background.default',
                        p: 3,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-start',
                        alignItems: isRootPage ? 'center' : 'flex-start',
                        margin: '0 auto',
                        width: '100%',
                        minWidth: 0,
                        overflow: 'clip',
                    }}
                >
                    <Toolbar className="brand-toolbar" />

                    <Box sx={{ width: '100%', maxWidth: isRootPage ? 980 : 'none', mx: isRootPage ? 'auto' : 0 }}>
                        {children}
                    </Box>
                </Box>
            </ThemeProvider>
        </Box>
    );
}
