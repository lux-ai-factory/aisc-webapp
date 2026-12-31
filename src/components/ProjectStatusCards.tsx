import { Box, Button, Icon, Typography } from '@mui/material';
import Grid from '@mui/material/Grid2';
import { Link } from 'react-router-dom';
import AppCard from './AppCard';
import type { OverviewData } from '../lib/overview';
import './ProjectStatusCards.css';

interface StatusSection {
    label: string;
    value: string;
    to: string | null;
    icon: string;
    tone: string;
}

function statusSections(overview: OverviewData | null, link: (to: string) => string | null): StatusSection[] {
    if (!overview) return [];
    const ai = (overview.aiCard ?? null) as Record<string, unknown> | null;
    const aiView = (ai?.view ?? {}) as Record<string, unknown>;
    const aiSummary = (aiView.summary ?? {}) as Record<string, unknown>;
    const aiLabel = typeof aiSummary.label === 'string' ? aiSummary.label : null;
    return [
        {
            label: 'AI card',
            value:
                overview.latestCardVersion === null
                    ? (aiLabel ?? 'not configured')
                    : `${aiLabel ? `${aiLabel} · ` : ''}v${overview.latestCardVersion} built`,
            to: link('qualification'),
            icon: 'badge',
            tone: overview.latestCardVersion === null ? '#9ca3af' : '#0a56c7',
        },
        {
            label: 'Qualification',
            value: overview.qualificationDone ? 'done' : 'not done',
            to: link('qualification'),
            icon: 'fact_check',
            tone: overview.qualificationDone ? '#16a34a' : '#9ca3af',
        },
        {
            label: 'Control objectives',
            value: `${overview.objectives.keyCovered}/${overview.objectives.key} key covered · ${overview.objectives.total} objectives`,
            to: link('control-objectives'),
            icon: 'track_changes',
            tone: '#7c3aed',
        },
        {
            label: 'Checklists',
            value: `${overview.checklists.configured}/${overview.checklists.installed} configured · ${overview.checklists.questions} questions`,
            to: link('checklists'),
            icon: 'checklist',
            tone: '#0ea5e9',
        },
        {
            label: 'Plugins',
            value: `${overview.plugins.configured}/${overview.plugins.enabled} configured`,
            to: link('plugins'),
            icon: 'extension',
            tone: '#f59e0b',
        },
        {
            label: 'Sandbox',
            value: overview.sandboxReady ? `ready (${overview.sandboxDetail})` : overview.sandboxDetail,
            to: link('sandbox'),
            icon: 'science',
            tone: overview.sandboxReady ? '#16a34a' : '#9ca3af',
        },
    ];
}

/** Shared six project status cards (overview data), used in both looks. */
export default function ProjectStatusCards({
    overview,
    base,
    presentation = 'app',
}: {
    overview: OverviewData | null;
    base: string | null;
    presentation?: 'app' | 'assessment';
}) {
    const link = (to: string) => (base ? `${base}/${to}` : null);
    const sections = statusSections(overview, link);

    if (presentation === 'assessment') {
        return (
            <div className="assessment-status-cards" data-testid="project-status-cards">
                {sections.map((section) => (
                    <div key={section.label} className="assessment-status-card" data-testid={`project-status-card-${section.label.toLowerCase().replace(/\s+/g, '-')}`}>
                        <div className="assessment-status-card-head">
                            <span className="assessment-status-dot" style={{ background: section.tone }} />
                            <span className="assessment-status-label">{section.label}</span>
                        </div>
                        <div className="assessment-status-value">{section.value}</div>
                        {section.to && (
                            <Link className="assessment-status-open" to={section.to}>
                                Open →
                            </Link>
                        )}
                    </div>
                ))}
            </div>
        );
    }

    return (
        <Grid container spacing={2} data-testid="project-status-cards">
            {sections.map((section) => (
                <Grid key={section.label} size={{ xs: 12, sm: 6, md: 4 }}>
                    <AppCard
                        active
                        header={
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Box
                                    sx={{
                                        width: 34,
                                        height: 34,
                                        borderRadius: '50%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        bgcolor: `${section.tone}1f`,
                                        color: section.tone,
                                        flexShrink: 0,
                                    }}
                                >
                                    <Icon fontSize="small">{section.icon}</Icon>
                                </Box>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{
                                        fontWeight: 600,
                                        textTransform: 'uppercase',
                                        letterSpacing: '0.05em',
                                    }}
                                >
                                    {section.label}
                                </Typography>
                            </Box>
                        }
                        footer={
                            section.to ? (
                                <Box sx={{ ml: 'auto' }}>
                                    <Button
                                        component={Link}
                                        to={section.to}
                                        size="small"
                                        variant="outlined"
                                        sx={{ textTransform: 'none', borderRadius: '8px' }}
                                    >
                                        Open
                                    </Button>
                                </Box>
                            ) : undefined
                        }
                    >
                        <Typography variant="h6" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
                            {section.value}
                        </Typography>
                    </AppCard>
                </Grid>
            ))}
        </Grid>
    );
}
