/**
 * View / Interface — the in-app control for the single Classic / Guided mode.
 *
 * Classic is the standard webapp look and runner workflow (classic shell/LeftBar and
 * classic pages); Guided is the assessment/pilot look and compliance workflow (guided
 * landing and pages). It is a per-user client-side preference: toggling re-renders the
 * shell/flow live, with no page reload and no route change.
 */
import { Box, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import PaletteIcon from '@mui/icons-material/Palette';
import { useUiMode } from '../context/UiModeContext';
import type { UiMode } from '../lib/presentation';

export default function ViewInterfaceSection() {
    const { mode, setMode } = useUiMode();

    // ToggleButtonGroup passes `null` when the active button is clicked again; ignore that.
    const onMode = (_: unknown, next: UiMode | null) => {
        if (next) setMode(next);
    };

    return (
        <Box id="view-interface" sx={{ mt: 4 }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                <Box sx={{ color: 'primary.main', display: 'flex' }}>
                    <PaletteIcon />
                </Box>
                <Typography component="h3" variant="h5">
                    View / Interface
                </Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Classic is the standard webapp and its flow; Guided is the assessment landing and
                flow. Switching applies immediately and is your own preference.
            </Typography>

            <Box>
                <Typography
                    component="div"
                    variant="caption"
                    className="brand-mono"
                    color="text.secondary"
                >
                    Mode
                </Typography>
                <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={mode}
                    onChange={onMode}
                    aria-label="Interface mode"
                >
                    <ToggleButton value="classic">Classic</ToggleButton>
                    <ToggleButton value="guided">Guided</ToggleButton>
                </ToggleButtonGroup>
            </Box>
        </Box>
    );
}
