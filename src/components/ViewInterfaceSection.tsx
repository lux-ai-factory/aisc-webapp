/**
 * View / Interface — lists every registered interface (auto-discovered from
 * `src/interfaces/<id>/`) as a radio group. Selecting one switches live
 * (shell, pages and look) and persists the per-user choice client-side.
 *
 * New interfaces are added as folders under `src/interfaces/` — see
 * `apps/webapp/AGENTS.md`; there is no no-code creation UI.
 */
import {
    Box,
    Chip,
    FormControlLabel,
    Radio,
    RadioGroup,
    Stack,
    Typography,
} from '@mui/material';
import PaletteIcon from '@mui/icons-material/Palette';
import { useInterface } from '../core/interfaces/InterfaceContext';

export default function ViewInterfaceSection() {
    const {
        interface: activeInterface,
        interfaces,
        defaultInterface,
        setInterface,
    } = useInterface();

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
                Choose the interface for this browser. Switching applies immediately and is
                your own preference. New interfaces are added as folders under{' '}
                <code>src/interfaces/</code> and documented in{' '}
                <code>apps/webapp/AGENTS.md</code>.
            </Typography>

            <Box>
                <Typography
                    component="div"
                    variant="caption"
                    className="brand-mono"
                    color="text.secondary"
                    sx={{ mb: 0.5 }}
                >
                    Interface
                </Typography>
                <RadioGroup
                    aria-label="Interface"
                    value={activeInterface.id}
                    onChange={(_, value) => setInterface(value)}
                >
                    {interfaces.map((descriptor) => (
                        <Box
                            key={descriptor.id}
                            sx={{
                                border: '1px solid',
                                borderColor:
                                    descriptor.id === activeInterface.id
                                        ? 'primary.main'
                                        : 'divider',
                                bgcolor: 'background.paper',
                                px: 1.5,
                                py: 1,
                                mb: 1,
                            }}
                        >
                            <FormControlLabel
                                value={descriptor.id}
                                control={<Radio size="small" />}
                                sx={{ m: 0, alignItems: 'flex-start', width: '100%' }}
                                label={
                                    <Box>
                                        <Stack direction="row" spacing={1} alignItems="center">
                                            <Typography component="span" sx={{ fontWeight: 600 }}>
                                                {descriptor.name}
                                            </Typography>
                                            {descriptor.id === defaultInterface.id && (
                                                <Chip
                                                    label="Default"
                                                    size="small"
                                                    variant="outlined"
                                                    data-testid={`interface-default-${descriptor.id}`}
                                                />
                                            )}
                                        </Stack>
                                        {descriptor.description && (
                                            <Typography
                                                component="span"
                                                variant="body2"
                                                color="text.secondary"
                                                sx={{ display: 'block', mt: 0.25 }}
                                            >
                                                {descriptor.description}
                                            </Typography>
                                        )}
                                    </Box>
                                }
                            />
                        </Box>
                    ))}
                </RadioGroup>
            </Box>
        </Box>
    );
}
