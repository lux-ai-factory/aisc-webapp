/**
 * ComponentsModeNotice — the compliance-mode pointer on the components view.
 *
 * In `compliance` mode components are declared from the AI card (step 1, Qualify); the Manage
 * components view is read-mostly, so it points back to the AI card. In `runner` mode it renders
 * nothing (the direct add-components flow is the entry point). Presentation only.
 */
import { Box, Typography } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { Link } from 'react-router-dom';

import { useProject } from '../context/ProjectContext';
import { useUiMode } from '../context/UiModeContext';

export default function ComponentsModeNotice() {
    const { complianceFlow } = useUiMode();
    const { projectName } = useProject();

    if (!complianceFlow) return null;

    return (
        <Box
            className="info-banner"
            data-testid="compliance-components-banner"
            sx={{ bgcolor: 'grey.100', color: 'text.secondary', mb: 2 }}
        >
            <InfoOutlinedIcon fontSize="small" color="inherit" />
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
                In compliance mode, components are declared from the AI card in step 1 (Qualify).{' '}
                <Link to={`/projects/${projectName}/qualification`}>Open the AI card</Link> to add or refresh
                them; this view is read-mostly.
            </Typography>
        </Box>
    );
}
