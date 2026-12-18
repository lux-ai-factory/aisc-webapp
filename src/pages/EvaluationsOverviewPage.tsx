/**
 * Evaluations overview — the classic runner landing (stats dashboard):
 * KPI cards, All runs and Metric Details from SummaryTable. Used inside the
 * guided Step 4 embedded classic view (and usable in the classic app).
 */
import { Box, Typography } from '@mui/material';
import { useProject } from '../context/ProjectContext';
import SummaryTable from '../components/SummaryTable';
import '../styles/common.css';

export default function EvaluationsOverviewPage() {
    const { projectUUID: pid } = useProject();
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%' }}>
            <Box className="page-header">
                <Typography variant="h4" className="page-header-title">
                    Overview
                </Typography>
            </Box>
            <SummaryTable projectPid={pid} />
        </Box>
    );
}
