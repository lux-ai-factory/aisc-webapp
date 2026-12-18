/**
 * ComponentsModeNotice — the optional pointer on the components view (rendered by an
 * interface-owned presentation, never by a global mode read).
 */
import { Box, Typography } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { Link } from 'react-router-dom';

import { useProject } from '../context/ProjectContext';

export default function ComponentsModeNotice({ show = false }: { show?: boolean }) {
    const { projectName } = useProject();

    if (!show) return null;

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
