/**
 * MembersSection — who is in this project and with which role.
 *
 * Lists the project's members (GET /projects/{pid}/members) and lets an owner add a member,
 * change a member's role and remove a member (POST/PUT/DELETE — the backend allows an owner/admin
 * only and enforces the last-owner rule; every error the API returns is surfaced here).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import MenuItem from '@mui/material/MenuItem';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useProject } from '../context/ProjectContext';
import {
    addProjectMember,
    listProjectMembers,
    removeProjectMember,
    setProjectMemberRole,
    type ProjectMember,
} from '../api/api';

export const MEMBER_ROLES = [
    { value: 'viewer', label: 'Viewer', help: 'Can read the project and its evidence.' },
    {
        value: 'editor',
        label: 'Editor',
        help: 'Can change the assessment work: components, tests, checklists and reports.',
    },
    {
        value: 'owner',
        label: 'Owner',
        help: 'Everything an editor can do, plus decide who is in the project.',
    },
];

/** The signed-in caller's Keycloak subject (`sub`), if a token is present. */
function subjectFromToken(token: string | undefined): string | null {
    if (!token) return null;
    const part = token.split('.')[1];
    if (!part) return null;
    try {
        const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
        const payload = JSON.parse(atob(padded)) as { sub?: unknown };
        return typeof payload.sub === 'string' && payload.sub ? payload.sub : null;
    } catch {
        return null;
    }
}

export default function MembersSection() {
    const { projectUUID: pid } = useProject();
    const { username, roles, token } = useAuth();
    const [members, setMembers] = useState<ProjectMember[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [subject, setSubject] = useState('');
    const [email, setEmail] = useState('');
    const [newRole, setNewRole] = useState('viewer');

    const refresh = useCallback(async () => {
        if (!pid) return;
        setError(null);
        try {
            setMembers(await listProjectMembers(pid));
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not load members');
            setMembers([]);
        }
    }, [pid]);

    useEffect(() => {
        setMembers(null);
        void refresh();
    }, [refresh]);

    const selfSubject = subjectFromToken(token);
    const callerMember = useMemo(() => {
        if (!members) return null;
        const name = username?.toLowerCase();
        return (
            members.find(
                (m) =>
                    (selfSubject && m.subject === selfSubject) ||
                    (!!name && m.email?.toLowerCase() === name) ||
                    (!!name && m.email?.toLowerCase().split('@')[0] === name),
            ) ?? null
        );
    }, [members, selfSubject, username]);
    const isAdmin = roles.includes('admin');
    // Owners and platform admins manage members. A matched non-owner is read-only; an unmatched
    // caller keeps the controls and the backend answers (403 or success) — never hide the surface.
    const canManage = isAdmin || !callerMember || callerMember.role === 'owner';
    const ownerCount = (members ?? []).filter((m) => m.role === 'owner').length;
    const isLastOwner = (m: ProjectMember) => m.role === 'owner' && ownerCount <= 1;

    const add = async () => {
        if (!pid || busy || !canManage || !subject.trim()) return;
        setBusy(true);
        setError(null);
        try {
            await addProjectMember(pid, {
                subject: subject.trim(),
                email: email.trim() || null,
                role: newRole,
            });
            setSubject('');
            setEmail('');
            setNewRole('viewer');
            toast.success('Member added', { position: 'bottom-right' });
            await refresh();
        } catch (e) {
            const message = e instanceof Error ? e.message : 'Could not add member';
            setError(message);
            toast.error(message, { position: 'bottom-right' });
        } finally {
            setBusy(false);
        }
    };

    const changeRole = async (member: ProjectMember, role: string) => {
        if (!pid || busy || !canManage || role === member.role) return;
        setBusy(true);
        setError(null);
        try {
            await setProjectMemberRole(pid, member.subject, role);
            await refresh();
        } catch (e) {
            const message = e instanceof Error ? e.message : 'Could not change role';
            setError(message);
            toast.error(message, { position: 'bottom-right' });
            await refresh();
        } finally {
            setBusy(false);
        }
    };

    const remove = async (member: ProjectMember) => {
        if (!pid || busy || !canManage) return;
        setBusy(true);
        setError(null);
        try {
            await removeProjectMember(pid, member.subject);
            toast.success('Member removed', { position: 'bottom-right' });
            await refresh();
        } catch (e) {
            const message = e instanceof Error ? e.message : 'Could not remove member';
            setError(message);
            toast.error(message, { position: 'bottom-right' });
        } finally {
            setBusy(false);
        }
    };

    const memberLabel = (m: ProjectMember) => m.email || m.subject;

    return (
        <Box className="members-section" id="members" sx={{ mt: 4 }}>
            <Typography component="h3" variant="h5" className="members-title" gutterBottom>
                Members
            </Typography>

            {selfSubject && (
                <p className="members-note">
                    Your account id is <code>{selfSubject}</code>. To be added to another project,
                    send it to one of its owners.
                </p>
            )}

            <p className="members-note">
                A <strong>viewer</strong> reads the project, an <strong>editor</strong> also changes
                its work, an <strong>owner</strong> also manages its members and connectivity. A
                project always keeps at least one owner.
            </p>

            {!canManage && (
                <p className="members-note members-note--readonly">
                    Only an owner can add, change or remove members.
                </p>
            )}

            {error && (
                <Typography color="error" role="alert" className="members-error" sx={{ mb: 1 }}>
                    {error}
                </Typography>
            )}

            {members === null ? (
                <CircularProgress size={24} />
            ) : members.length === 0 ? (
                <Typography color="text.secondary">No members yet.</Typography>
            ) : (
                <TableContainer className="members-table-wrap">
                    <Table size="small" className="members-table" aria-label="Project members">
                        <TableHead>
                            <TableRow>
                                <TableCell>Member</TableCell>
                                <TableCell>Account id</TableCell>
                                <TableCell>Role</TableCell>
                                <TableCell align="right">Actions</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {members.map((m) => {
                                const lastOwner = isLastOwner(m);
                                return (
                                    <TableRow key={m.subject}>
                                        <TableCell>
                                            <span className="members-email">{memberLabel(m)}</span>
                                        </TableCell>
                                        <TableCell>
                                            <span className="members-account">{m.subject}</span>
                                        </TableCell>
                                        <TableCell>
                                            <TextField
                                                select
                                                size="small"
                                                className="members-role-select"
                                                value={m.role}
                                                disabled={busy || !canManage || lastOwner}
                                                onChange={(e) => void changeRole(m, e.target.value)}
                                                slotProps={{
                                                    select: {
                                                        SelectDisplayProps: {
                                                            'aria-label': `Role for ${memberLabel(m)}`,
                                                        },
                                                    },
                                                    htmlInput: {
                                                        'aria-label': `Role for ${memberLabel(m)}`,
                                                    },
                                                }}
                                            >
                                                {MEMBER_ROLES.map((r) => (
                                                    <MenuItem key={r.value} value={r.value}>
                                                        {r.label}
                                                    </MenuItem>
                                                ))}
                                            </TextField>
                                        </TableCell>
                                        <TableCell align="right">
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                className="members-remove"
                                                disabled={busy || !canManage || lastOwner}
                                                title={
                                                    lastOwner
                                                        ? 'A project keeps at least one owner'
                                                        : undefined
                                                }
                                                onClick={() => void remove(m)}
                                            >
                                                Remove
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            {canManage && (
                <Box
                    component="form"
                    className="members-add-card"
                    onSubmit={(e) => {
                        e.preventDefault();
                        void add();
                    }}
                >
                    <h4 className="members-add-title">Add a member</h4>
                    <p className="members-add-help">
                        Account id (the person sees their own at the top of this page, from any
                        project's address; a platform admin also finds it in Keycloak, Users)
                    </p>
                    <label className="members-field">
                        <span>Account id</span>
                        <TextField
                            size="small"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            required
                            placeholder="95bef1b0-78a7-4c49-94f9-fc2104f82a76"
                            slotProps={{ htmlInput: { 'aria-label': 'Account id' } }}
                        />
                    </label>
                    <label className="members-field">
                        <span>Email (shown in this list)</span>
                        <TextField
                            size="small"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@example.org"
                            slotProps={{ htmlInput: { 'aria-label': 'Email (shown in this list)' } }}
                        />
                    </label>
                    <label className="members-field">
                        <span>Role</span>
                        <TextField
                            select
                            size="small"
                            value={newRole}
                            onChange={(e) => setNewRole(e.target.value)}
                            slotProps={{
                                select: {
                                    SelectDisplayProps: { 'aria-label': 'New member role' },
                                },
                                htmlInput: { 'aria-label': 'New member role' },
                            }}
                        >
                            {MEMBER_ROLES.map((r) => (
                                <MenuItem key={r.value} value={r.value}>
                                    {r.label}
                                </MenuItem>
                            ))}
                        </TextField>
                    </label>
                    <Button
                        type="submit"
                        variant="contained"
                        className="gradient-btn members-add-btn"
                        disabled={busy || !subject.trim()}
                    >
                        Add member
                    </Button>
                </Box>
            )}

            <div className="members-roles">
                {MEMBER_ROLES.map((r) => (
                    <div className="members-role-card" key={r.value}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                            {r.label}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            {r.help}
                        </Typography>
                    </div>
                ))}
            </div>
        </Box>
    );
}
