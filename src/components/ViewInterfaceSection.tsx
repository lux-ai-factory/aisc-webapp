/**
 * View / Interface — the in-app control for the two presentation/workflow profiles.
 *
 * - Look (`uiProfile`): Standard | Guided — a per-user preference.
 *   Standard is the app shell (left navigation); Guided is the assessment/landing look.
 * - Assessment mode (`assessmentMode`): Runner | Compliance — a per-project preference.
 *
 * Both are client-side preferences (localStorage via `UiModeProvider`); toggling re-renders the
 * shell/flow live, with no page reload and no route change. Any authenticated user may toggle.
 */
import { Box, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import PaletteIcon from '@mui/icons-material/Palette';
import { useUiMode } from '../context/UiModeContext';
import type { AssessmentMode, UiProfile } from '../lib/presentation';

export default function ViewInterfaceSection() {
    const { uiProfile, assessmentMode, setUiProfile, setAssessmentMode } = useUiMode();

    // ToggleButtonGroup passes `null` when the active button is clicked again; ignore that.
    const onLook = (_: unknown, next: UiProfile | null) => {
        if (next) setUiProfile(next);
    };
    const onMode = (_: unknown, next: AssessmentMode | null) => {
        if (next) setAssessmentMode(next);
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
                How the app looks and which assessment workflow it shows. These are your own
                preferences and apply immediately.
            </Typography>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={4}>
                <Box>
                    <Typography variant="caption" className="brand-mono" color="text.secondary">
                        Look
                    </Typography>
                    <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={uiProfile}
                        onChange={onLook}
                        aria-label="Interface look"
                    >
                        <ToggleButton value="app">Standard</ToggleButton>
                        <ToggleButton value="assessment">Guided</ToggleButton>
                    </ToggleButtonGroup>
                </Box>

                <Box>
                    <Typography variant="caption" className="brand-mono" color="text.secondary">
                        Assessment mode
                    </Typography>
                    <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={assessmentMode}
                        onChange={onMode}
                        aria-label="Assessment mode"
                    >
                        <ToggleButton value="runner">Runner</ToggleButton>
                        <ToggleButton value="compliance">Compliance</ToggleButton>
                    </ToggleButtonGroup>
                </Box>
            </Stack>
        </Box>
    );
}
