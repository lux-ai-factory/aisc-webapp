/**
 * Guided Checklists / answer-checklist experience (Step 4).
 *
 * Replaces the classic right-side drawer only in the assessment shell:
 * - `/checklists` is the installed-checklist library in assessment look;
 * - `/checklists/:checklist_pid` is the inline answer form (draft save,
 *   finalise, versions and amend) built from the shared AssessmentForm
 *   primitives. The classic ChecklistsPage + SideDrawer stays unchanged for
 *   the standard app profile.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useProject } from '../context/ProjectContext';
import CatalogueExploreDialog from '../components/CatalogueExploreDialog';
import {
    CHECKLIST_LIBRARY_QUERY_KEY,
    useCatalogue,
    useInstalledChecklists,
    useProjectDimensions,
} from '../lib/cache';
import {
    SCORE_LABELS,
    checklistChipColor,
    checklistChips,
    closeSubmission,
    createSubmission,
    getChecklist,
    getSubmission,
    listSubmissions,
    reinstallChecklist,
    reopenSubmission,
    saveSubmissionAnswers,
    uninstallChecklist,
    type ChecklistDetail,
    type ChecklistQuestion,
    type ChecklistSubmission,
    type InstalledChecklist,
} from '../lib/checklists';
import {
    AssessmentButton,
    AssessmentCarouselNav,
    AssessmentField,
    AssessmentFieldTags,
    AssessmentFormActions,
    AssessmentFormSection,
    AssessmentMaturityScale,
    AssessmentTextArea,
    AssessmentTextInput,
} from '../components/assessment/AssessmentForm';

function isDraftSubmission(sub: ChecklistSubmission | null | undefined): boolean {
    return Boolean(sub && (sub.status ?? '').toLowerCase() === 'draft');
}

function submissionStatusLabel(sub: ChecklistSubmission): string {
    return isDraftSubmission(sub) ? 'Draft' : 'Final';
}

function errorMessage(error: unknown, fallback: string): string {
    return error instanceof Error && error.message ? error.message : fallback;
}

/** Last submission version picked/viewed per checklist (a client-side UI
 *  preference): drives the library version chip and reopens that version. */
function pickedVersionKey(pid: string, checklistPid: string): string {
    return `aisc.checklistPickedVersion.${pid}.${checklistPid}`;
}

function rememberedVersion(pid: string, checklistPid: string): number | null {
    try {
        const raw = window.sessionStorage.getItem(pickedVersionKey(pid, checklistPid));
        if (raw === null) return null;
        const n = Number(raw);
        return Number.isFinite(n) ? n : null;
    } catch {
        return null;
    }
}

function rememberVersion(pid: string, checklistPid: string, version: number): void {
    try {
        window.sessionStorage.setItem(pickedVersionKey(pid, checklistPid), String(version));
    } catch {
        /* storage is a convenience only */
    }
}

function groupQuestions(questions: ChecklistQuestion[]): Map<string, ChecklistQuestion[]> {
    const groups = new Map<string, ChecklistQuestion[]>();
    for (const q of questions) {
        const key = q.category || 'General';
        groups.set(key, [...(groups.get(key) ?? []), q]);
    }
    return groups;
}

function emptyAnswerState(questions: ChecklistQuestion[]): {
    answers: Record<string, string>;
    scores: Record<string, number | null>;
} {
    const answers: Record<string, string> = {};
    const scores: Record<string, number | null> = {};
    for (const q of questions) {
        answers[String(q.order)] = '';
        scores[String(q.order)] = null;
    }
    return { answers, scores };
}

function actionLabelFor(checklist: InstalledChecklist): string {
    if (isDraftSubmission({ status: checklist.latest_status ?? '' } as ChecklistSubmission)) {
        return 'Continue draft';
    }
    if ((checklist.submission_count ?? 0) > 0) return 'View submission';
    return 'Start submission';
}

function ChecklistLibraryView({ presentation }: { presentation: 'app' | 'assessment' }) {
    const { projectUUID, projectName } = useProject();
    const { project_name } = useParams<{ project_name: string }>();
    const pid = projectUUID ?? '';
    const base = `/projects/${project_name ?? projectName ?? ''}/checklists`;
    const assessment = presentation === 'assessment';
    const queryClient = useQueryClient();
    const [exploreOpen, setExploreOpen] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const { catalogue, loading: catalogueLoading } = useCatalogue();
    const { projectDimensions } = useProjectDimensions(pid || null);
    const installed = useInstalledChecklists(pid || null);
    const library = installed.library;

    const refresh = useCallback(async () => {
        if (!pid) return;
        await queryClient.invalidateQueries({ queryKey: [...CHECKLIST_LIBRARY_QUERY_KEY, pid] });
    }, [queryClient, pid]);

    const run = async (key: string, fn: () => Promise<unknown>, doneNotice?: string) => {
        setBusy(key);
        setError(null);
        setNotice(null);
        try {
            await fn();
            await refresh();
            if (doneNotice) setNotice(doneNotice);
        } catch (e) {
            setError(errorMessage(e, 'request failed'));
        } finally {
            setBusy(null);
        }
    };

    const uninstallByCatalogue = async (catalogueId: string) => {
        if (!pid) return;
        const target = (library ?? []).find(
            (cl) => cl.template?.catalogue_id === catalogueId,
        );
        if (!target) return;
        await uninstallChecklist(pid, target.pid);
        await refresh();
    };

    if (!pid) {
        return <p className="assessment-qual-hint">Select a project to open checklists.</p>;
    }

    const loading = library === null;
    const displayError =
        error ??
        (installed.error
            ? errorMessage(installed.error, 'Could not load checklists.')
            : null);
    const query = search.trim().toLowerCase();
    const items = (library ?? []).filter((cl) => {
        if (!query) return true;
        const haystack = [
            cl.template?.title,
            cl.template?.source,
            cl.template?.control_topic,
            ...(cl.template?.regulation_ids ?? []),
        ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
        return haystack.includes(query);
    });

    return (
        <div
            className={`assessment-qual-page assessment-checklist-page checklists-page checklists-page--${presentation}`}
            data-testid={assessment ? 'guided-checklists-page' : 'checklists-page'}
        >
            <div className="assessment-qual-top">
                <div>
                    <span className="assessment-qual-kicker">
                        {assessment ? 'Step 4 · Answer checklists' : 'Checklists'}
                    </span>
                    <h2 className="assessment-qual-title">Checklists</h2>
                    <p className="assessment-qual-sub">
                        {library === null
                            ? 'Installed checklists for this project'
                            : `${library.length} installed ${library.length === 1 ? 'checklist' : 'checklists'}`}
                    </p>
                </div>
                <div
                    className="assessment-qual-actions"
                    role="toolbar"
                    aria-label="Checklists actions"
                >
                    <AssessmentButton variant="primary" onClick={() => setExploreOpen(true)}>
                        Explore catalogue
                    </AssessmentButton>
                </div>
            </div>

            {displayError && (
                <p className="assessment-qual-error" role="alert">
                    {displayError}
                </p>
            )}
            {notice && (
                <p className="assessment-qual-notice" role="status">
                    {notice}
                </p>
            )}

            {loading ? (
                <section className="assessment-qual-panel assessment-co-panel">
                    <p className="assessment-qual-hint">Loading installed checklists…</p>
                </section>
            ) : (library ?? []).length === 0 ? (
                <section className="assessment-qual-panel assessment-co-panel">
                    <h3 className="assessment-qual-section-heading">No checklists installed</h3>
                    <p className="assessment-qual-lead">
                        Install a checklist from the public catalogue to start answering it.
                    </p>
                    <div className="assessment-qual-form-actions">
                        <AssessmentButton variant="primary" onClick={() => setExploreOpen(true)}>
                            Explore catalogue
                        </AssessmentButton>
                    </div>
                </section>
            ) : (
                <>
                    <div className="assessment-checklist-toolbar">
                        <div className="assessment-co-field assessment-co-search">
                            <label className="assessment-qual-label" htmlFor="checklist-search">
                                Search installed checklists
                            </label>
                            <AssessmentTextInput
                                id="checklist-search"
                                type="search"
                                ariaLabel="Search checklists"
                                placeholder="Title, source, topic or regulation…"
                                value={search}
                                onChange={setSearch}
                            />
                        </div>
                        <span className="assessment-qual-caption" aria-live="polite">
                            {query
                                ? `Showing ${items.length} of ${(library ?? []).length} checklists`
                                : `Showing all ${(library ?? []).length} checklists`}
                        </span>
                    </div>
                    {items.length === 0 ? (
                        <section className="assessment-qual-panel assessment-co-panel">
                            <p className="assessment-qual-hint">
                                No installed checklist matches that search.
                            </p>
                        </section>
                    ) : (
                        <div className="assessment-checklist-list">
                            {items.map((cl) => {
                                const title = cl.template?.title ?? 'Checklist';
                                const picked = rememberedVersion(pid, cl.pid);
                                const chips = checklistChips(cl).map((chip) =>
                                    picked !== null && /^v\d+$/.test(chip) ? `v${picked}` : chip,
                                );
                                return (
                                    <article key={cl.pid} className="assessment-checklist-card">
                                        <div className="assessment-checklist-card-head">
                                            <div className="assessment-checklist-card-title">
                                                <span className="assessment-checklist-meta">
                                                    {[
                                                        cl.template?.source,
                                                        cl.template?.control_topic,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ') || 'Checklist'}
                                                </span>
                                                <h3>
                                                    <Link
                                                        className="assessment-checklist-title-link"
                                                        to={`${base}/${cl.pid}`}
                                                    >
                                                        {title}
                                                    </Link>
                                                </h3>
                                            </div>
                                            <Link
                                                className="assessment-qual-btn primary assessment-checklist-action"
                                                to={`${base}/${cl.pid}`}
                                            >
                                                {actionLabelFor(cl)}
                                            </Link>
                                        </div>
                                        <div className="assessment-checklist-chips">
                                            {chips.map((chip) => (
                                                <span
                                                    key={chip}
                                                    className={`assessment-checklist-chip assessment-checklist-chip--${checklistChipColor(chip)}`}
                                                >
                                                    {chip}
                                                </span>
                                            ))}
                                        </div>
                                        <p className="assessment-qual-caption">
                                            {cl.question_count} questions ·{' '}
                                            {cl.submission_count ?? 0}{' '}
                                            {(cl.submission_count ?? 0) === 1
                                                ? 'submission'
                                                : 'submissions'}
                                            {cl.latest_version
                                                ? ` · latest v${cl.latest_version}`
                                                : ''}
                                        </p>
                                        <div className="assessment-checklist-card-actions">
                                            <Link
                                                className="assessment-qual-btn ghost assessment-checklist-view"
                                                aria-label={`View ${title}`}
                                                to={`${base}/${cl.pid}`}
                                            >
                                                View checklist
                                            </Link>
                                            {cl.template && (
                                                <AssessmentButton
                                                    ariaLabel={`Update ${title}`}
                                                    disabled={busy !== null}
                                                    onClick={() =>
                                                        void run(
                                                            `update-${cl.pid}`,
                                                            () =>
                                                                reinstallChecklist(
                                                                    pid,
                                                                    cl.template!.catalogue_id,
                                                                ),
                                                            'Checklist updated.',
                                                        )
                                                    }
                                                >
                                                    Update
                                                </AssessmentButton>
                                            )}
                                            <AssessmentButton
                                                variant="ghost"
                                                ariaLabel={`Remove ${title}`}
                                                disabled={busy !== null}
                                                onClick={() =>
                                                    void run(
                                                        `remove-${cl.pid}`,
                                                        () => uninstallChecklist(pid, cl.pid),
                                                        `Checklist ${title} removed.`,
                                                    )
                                                }
                                            >
                                                Remove
                                            </AssessmentButton>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </>
            )}

            <CatalogueExploreDialog
                open={exploreOpen}
                onClose={() => setExploreOpen(false)}
                projectPid={pid}
                kind="control"
                catalogue={catalogue}
                loading={catalogueLoading}
                projectDimensions={projectDimensions}
                installedKeys={
                    new Set(
                        (library ?? [])
                            .map((cl) => cl.template?.catalogue_id)
                            .filter((x): x is string => Boolean(x)),
                    )
                }
                onInstalled={() => {
                    void refresh();
                }}
                onUninstall={(id) => uninstallByCatalogue(String(id))}
            />
        </div>
    );
}

function ChecklistDetailView({
    checklistPid,
    presentation,
}: {
    checklistPid: string;
    presentation: 'app' | 'assessment';
}) {
    const { projectUUID, projectName } = useProject();
    const { project_name } = useParams<{ project_name: string }>();
    const pid = projectUUID ?? '';
    const base = `/projects/${project_name ?? projectName ?? ''}/checklists`;
    const assessment = presentation === 'assessment';
    const queryClient = useQueryClient();

    const [detail, setDetail] = useState<ChecklistDetail | null>(null);
    const [submissions, setSubmissions] = useState<ChecklistSubmission[] | null>(null);
    const [selectedPid, setSelectedPid] = useState<string | null>(null);
    const [answersDraft, setAnswersDraft] = useState<Record<string, string>>({});
    const [scoresDraft, setScoresDraft] = useState<Record<string, number | null>>({});
    const [label, setLabel] = useState('');
    const [activeCategory, setActiveCategory] = useState<string | null>(null);
    const [sectionPages, setSectionPages] = useState<Record<string, number>>({});
    const [loading, setLoading] = useState(true);
    const [loadingVersion, setLoadingVersion] = useState(false);
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [answerError, setAnswerError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const refreshLibrary = useCallback(async () => {
        if (!pid) return;
        await queryClient.invalidateQueries({ queryKey: [...CHECKLIST_LIBRARY_QUERY_KEY, pid] });
    }, [queryClient, pid]);

    const applySubmission = useCallback(
        (
            sub: ChecklistSubmission,
            questionList: ChecklistQuestion[],
            answers: { question_order: number; answer: string; score: number | null }[],
            rememberForPid: string,
        ) => {
            const empty = emptyAnswerState(questionList);
            for (const a of answers) {
                empty.answers[String(a.question_order)] = a.answer;
                empty.scores[String(a.question_order)] = a.score;
            }
            setAnswersDraft(empty.answers);
            setScoresDraft(empty.scores);
            setSelectedPid(sub.pid);
            setLabel(sub.label ?? '');
            setAnswerError(null);
            if (rememberForPid) rememberVersion(rememberForPid, sub.checklist_pid, sub.version);
        },
        [],
    );

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setLoadError(null);
        setAnswerError(null);
        setNotice(null);
        setDetail(null);
        setSubmissions(null);
        setSelectedPid(null);
        setAnswersDraft({});
        setScoresDraft({});
        setLabel('');
        setActiveCategory(null);
        setSectionPages({});
        if (!pid || !checklistPid) {
            setLoading(false);
            return;
        }
        (async () => {
            try {
                const [full, subs] = await Promise.all([
                    getChecklist(pid, checklistPid),
                    listSubmissions(pid, checklistPid),
                ]);
                if (cancelled) return;
                const sorted = [...subs].sort((a, b) => b.version - a.version);
                setDetail(full);
                setSubmissions(sorted);
                const groups = groupQuestions(full.questions);
                setActiveCategory(groups.keys().next().value ?? null);
                const remembered = rememberedVersion(pid, full.pid);
                const picked =
                    remembered !== null
                        ? (sorted.find((s) => s.version === remembered) ?? null)
                        : null;
                const active = picked ?? sorted.find(isDraftSubmission) ?? sorted[0] ?? null;
                if (active) {
                    const saved = await getSubmission(pid, active.pid);
                    if (cancelled) return;
                    applySubmission(active, full.questions, saved.answers, pid);
                } else {
                    const empty = emptyAnswerState(full.questions);
                    setAnswersDraft(empty.answers);
                    setScoresDraft(empty.scores);
                    setLabel('');
                    setSelectedPid(null);
                }
                setLoading(false);
            } catch (e) {
                if (!cancelled) {
                    setLoadError(errorMessage(e, 'Could not load the checklist.'));
                    setLoading(false);
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [pid, checklistPid, applySubmission]);

    const selectedSubmission = useMemo(
        () => (submissions ?? []).find((s) => s.pid === selectedPid) ?? null,
        [submissions, selectedPid],
    );
    const editable = selectedSubmission === null || isDraftSubmission(selectedSubmission);
    const groups = useMemo(
        () => (detail ? groupQuestions(detail.questions) : new Map<string, ChecklistQuestion[]>()),
        [detail],
    );
    const groupKeys = Array.from(groups.keys());
    const currentCategory =
        activeCategory && groups.has(activeCategory)
            ? activeCategory
            : (groupKeys[0] ?? 'General');
    const categoryQuestions = groups.get(currentCategory) ?? [];
    const pages = useMemo(() => {
        const out: ChecklistQuestion[][] = [];
        for (let i = 0; i < categoryQuestions.length; i += 5) {
            out.push(categoryQuestions.slice(i, i + 5));
        }
        return out.length > 0 ? out : [[]];
    }, [categoryQuestions]);
    const pageIndex = Math.min(
        sectionPages[currentCategory] ?? 0,
        Math.max(pages.length - 1, 0),
    );
    const pageQuestions = pages[pageIndex] ?? [];

    const latestClosed = useMemo(
        () =>
            (submissions ?? [])
                .filter((s) => !isDraftSubmission(s))
                .sort((a, b) => b.version - a.version)[0] ?? null,
        [submissions],
    );
    const draftExists = (submissions ?? []).some(isDraftSubmission);
    const scoredCount = (detail?.questions ?? []).filter(
        (q) => scoresDraft[String(q.order)] !== null && scoresDraft[String(q.order)] !== undefined,
    ).length;

    const loadVersion = async (submissionPid: string) => {
        if (!detail || !pid) return;
        setLoadingVersion(true);
        setAnswerError(null);
        setNotice(null);
        try {
            const saved = await getSubmission(pid, submissionPid);
            const sub =
                (submissions ?? []).find((s) => s.pid === submissionPid) ??
                ({
                    pid: saved.pid,
                    checklist_pid: saved.checklist_pid,
                    label: saved.label,
                    status: saved.status,
                    version: saved.version,
                    coverage: saved.coverage,
                    readiness: saved.readiness,
                } as ChecklistSubmission);
            applySubmission(sub, detail.questions, saved.answers, pid);
        } catch (e) {
            setAnswerError(errorMessage(e, 'Could not load this version.'));
        } finally {
            setLoadingVersion(false);
        }
    };

    const persist = async (finalise: boolean) => {
        if (!detail || !pid) return;
        setSaving(true);
        setAnswerError(null);
        setNotice(null);
        try {
            const entries = detail.questions.map((q) => ({
                question_order: q.order,
                answer: (answersDraft[String(q.order)] ?? '').trim(),
                score: scoresDraft[String(q.order)] ?? null,
            }));
            const hasContent = entries.some((e) => e.answer !== '' || e.score !== null);
            if (!hasContent) {
                setAnswerError('Nothing to save: fill in at least one answer or score.');
                return;
            }
            let target = selectedSubmission;
            if (!target) {
                target = await createSubmission(pid, detail.pid, label.trim());
            } else if (!isDraftSubmission(target)) {
                setAnswerError('This version is final. Use Amend to create a new draft.');
                return;
            }
            await saveSubmissionAnswers(pid, target.pid, entries);
            if (finalise) await closeSubmission(pid, target.pid);
            const after = [...(await listSubmissions(pid, detail.pid))].sort(
                (a, b) => b.version - a.version,
            );
            setSubmissions(after);
            setSelectedPid(target.pid);
            const fresh = after.find((s) => s.pid === target!.pid) ?? target;
            setLabel(fresh.label ?? '');
            rememberVersion(pid, detail.pid, fresh.version);
            setAnswersDraft(
                Object.fromEntries(entries.map((e) => [String(e.question_order), e.answer])),
            );
            setScoresDraft(
                Object.fromEntries(entries.map((e) => [String(e.question_order), e.score])),
            );
            await refreshLibrary();
            setNotice(finalise ? 'Submission finalised.' : 'Draft saved.');
        } catch (e) {
            setAnswerError(
                errorMessage(
                    e,
                    finalise
                        ? 'Could not finalise the submission.'
                        : 'Could not save the draft.',
                ),
            );
        } finally {
            setSaving(false);
        }
    };

    const amendSubmission = async () => {
        if (!detail || !pid || !latestClosed) return;
        setSaving(true);
        setAnswerError(null);
        setNotice(null);
        try {
            await reopenSubmission(pid, latestClosed.pid);
            const after = [...(await listSubmissions(pid, detail.pid))].sort(
                (a, b) => b.version - a.version,
            );
            setSubmissions(after);
            const newDraft = after.find(isDraftSubmission);
            if (newDraft) {
                const saved = await getSubmission(pid, newDraft.pid);
                applySubmission(newDraft, detail.questions, saved.answers, pid);
                setNotice(`Version ${newDraft.version} draft created.`);
            }
            await refreshLibrary();
        } catch (e) {
            setAnswerError(errorMessage(e, 'Could not amend the submission.'));
        } finally {
            setSaving(false);
        }
    };

    const closeDraft = async () => {
        if (!detail || !pid) return;
        const draftTarget =
            (submissions ?? []).find((s) => s.pid === selectedPid && isDraftSubmission(s)) ??
            (submissions ?? []).find(isDraftSubmission) ??
            null;
        if (!draftTarget) return;
        setSaving(true);
        setAnswerError(null);
        setNotice(null);
        try {
            await closeSubmission(pid, draftTarget.pid);
            const after = [...(await listSubmissions(pid, detail.pid))].sort(
                (a, b) => b.version - a.version,
            );
            setSubmissions(after);
            setSelectedPid(draftTarget.pid);
            const fresh = after.find((s) => s.pid === draftTarget.pid) ?? draftTarget;
            rememberVersion(pid, detail.pid, fresh.version);
            await refreshLibrary();
            setNotice('Submission version closed.');
        } catch (e) {
            setAnswerError(errorMessage(e, 'Could not close the submission.'));
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className={`assessment-qual-page assessment-checklist-page checklists-page checklists-page--${presentation}`}>
                <section className="assessment-qual-panel assessment-co-panel">
                    <p className="assessment-qual-hint">Loading checklist…</p>
                </section>
            </div>
        );
    }

    if (loadError || !detail) {
        return (
            <div className={`assessment-qual-page assessment-checklist-page checklists-page checklists-page--${presentation}`} data-testid={assessment ? 'guided-checklist-detail' : 'checklist-detail'}>
                <p className="assessment-qual-error" role="alert">
                    {loadError ?? 'Checklist not found.'}
                </p>
                <AssessmentFormActions>
                    <Link className="assessment-qual-btn" to={`${base}`}>
                        Back to checklists
                    </Link>
                </AssessmentFormActions>
            </div>
        );
    }

    const title = detail.template?.title ?? 'Checklist';
    const meta = [
        detail.template?.source,
        detail.template?.control_topic,
        `${detail.questions.length} questions`,
        ...(detail.template?.regulation_ids ?? []),
    ]
        .filter(Boolean)
        .join(' · ');
    const busy = saving || loadingVersion;

    return (
        <div
            className={`assessment-qual-page assessment-checklist-page checklists-page checklists-page--${presentation}`}
            data-testid={assessment ? 'guided-checklist-detail' : 'checklist-detail'}
        >
            <Link className="assessment-qual-back" to={base}>
                ← Back to checklists
            </Link>
            <div className="assessment-qual-top">
                <div>
                    <span className="assessment-qual-kicker">
                        {assessment ? 'Step 4 · Answer checklists' : 'Checklist'}
                    </span>
                    <h2 className="assessment-qual-title">{title}</h2>
                    <p className="assessment-qual-sub">{meta}</p>
                </div>
                <div className="assessment-qual-actions">
                    {selectedSubmission && (
                        <span className="assessment-qual-field-chip">
                            v{selectedSubmission.version} ·{' '}
                            {submissionStatusLabel(selectedSubmission)}
                        </span>
                    )}
                    {selectedSubmission?.readiness != null && (
                        <span className="assessment-qual-field-chip">
                            {selectedSubmission.readiness}% ready
                        </span>
                    )}
                    <span className="assessment-qual-field-chip">
                        {scoredCount} of {detail.questions.length} scored
                    </span>
                </div>
            </div>

            {notice && (
                <p className="assessment-qual-notice" role="status">
                    {notice}
                </p>
            )}

            <div className="assessment-qual-layout">
                <nav
                    className="assessment-section-nav assessment-qual-nav"
                    aria-label="Checklist sections"
                >
                    <span className="assessment-qual-nav-title">Sections</span>
                    {groupKeys.map((key) => {
                        const active = key === currentCategory;
                        return (
                            <button
                                key={key}
                                type="button"
                                className={active ? 'is-active' : undefined}
                                aria-current={active ? 'true' : undefined}
                                onClick={() => setActiveCategory(key)}
                            >
                                {key}
                            </button>
                        );
                    })}
                    <div
                        className="assessment-qual-nav-divider"
                        role="separator"
                        aria-orientation="horizontal"
                    />
                    <div className="assessment-qual-nav-card">
                        <span className="assessment-qual-nav-title">Versions</span>
                        {(submissions ?? []).length === 0 ? (
                            <span className="assessment-qual-caption">No saved versions yet.</span>
                        ) : (
                            (submissions ?? []).map((sub) => {
                                const active = sub.pid === selectedPid;
                                return (
                                    <button
                                        key={sub.pid}
                                        type="button"
                                        className={active ? 'is-active' : undefined}
                                        aria-current={active ? 'true' : undefined}
                                        disabled={busy}
                                        onClick={() => void loadVersion(sub.pid)}
                                    >
                                        <span className="assessment-checklist-version-line">
                                            v{sub.version} · {submissionStatusLabel(sub)}
                                        </span>
                                        {sub.label && (
                                            <span className="assessment-checklist-version-label">
                                                {sub.label}
                                            </span>
                                        )}
                                        {sub.readiness != null && (
                                            <span className="assessment-checklist-version-readiness">
                                                {sub.readiness}% ready
                                            </span>
                                        )}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </nav>

                <div className="assessment-qual-main">
                    {loadingVersion ? (
                        <section className="assessment-qual-section-card">
                            <p className="assessment-qual-hint">Loading version…</p>
                        </section>
                    ) : (
                        <>
                            {selectedSubmission && (
                                <div className="assessment-checklist-summary">
                                    <span className="assessment-qual-label">Name</span>
                                    <strong className="assessment-checklist-submission-label">
                                        {selectedSubmission.label || title || 'Untitled submission'}
                                    </strong>
                                    {selectedSubmission.readiness != null && (
                                        <span className="assessment-qual-caption">
                                            {selectedSubmission.readiness}% ready
                                        </span>
                                    )}
                                </div>
                            )}
                            {editable && !selectedSubmission && (
                                <AssessmentField
                                    label="Name"
                                    htmlFor="checklist-submission-name"
                                    help="A short name so you can find this submission later."
                                >
                                    <AssessmentTextInput
                                        id="checklist-submission-name"
                                        ariaLabel="Submission name"
                                        placeholder="A short name so you can find this submission later"
                                        value={label}
                                        onChange={setLabel}
                                        disabled={saving}
                                        maxLength={120}
                                    />
                                </AssessmentField>
                            )}

                            {answerError && (
                                <p className="assessment-qual-error" role="alert">
                                    {answerError}
                                </p>
                            )}

                            <AssessmentFormSection
                                id={`checklist-section-${currentCategory}`}
                                title={currentCategory}
                                help={
                                    categoryQuestions.length > 0
                                        ? `${categoryQuestions.length} ${categoryQuestions.length === 1 ? 'question' : 'questions'} in this section`
                                        : undefined
                                }
                            >
                                <div className="assessment-checklist-questions">
                                    {pageQuestions.map((q) => {
                                        const key = String(q.order);
                                        if (editable) {
                                            return (
                                                <article
                                                    key={q.order}
                                                    className="assessment-checklist-question"
                                                >
                                                    <AssessmentField
                                                        label={`${q.order}. ${q.text}`}
                                                        htmlFor={`checklist-q-${q.order}`}
                                                        citation={q.article}
                                                    >
                                                        <AssessmentTextArea
                                                            id={`checklist-q-${q.order}`}
                                                            name={`checklist-question-${q.order}`}
                                                            ariaLabel={`Question ${q.order}`}
                                                            rows={3}
                                                            value={answersDraft[key] ?? ''}
                                                            onChange={(value) =>
                                                                setAnswersDraft((prev) => ({
                                                                    ...prev,
                                                                    [key]: value,
                                                                }))
                                                            }
                                                            disabled={saving}
                                                        />
                                                    </AssessmentField>
                                                    <div className="assessment-qual-field assessment-checklist-score-field">
                                                        <span className="assessment-qual-label">
                                                            Maturity
                                                        </span>
                                                        <AssessmentMaturityScale
                                                            name={`maturity-${q.order}`}
                                                            value={scoresDraft[key] ?? null}
                                                            onChange={(score) =>
                                                                setScoresDraft((prev) => ({
                                                                    ...prev,
                                                                    [key]: score,
                                                                }))
                                                            }
                                                            disabled={saving}
                                                            ariaLabel={`Maturity of question ${q.order}`}
                                                        />
                                                    </div>
                                                </article>
                                            );
                                        }
                                        const answer = (answersDraft[key] ?? '').trim();
                                        const score = scoresDraft[key] ?? null;
                                        return (
                                            <article
                                                key={q.order}
                                                className="assessment-checklist-question assessment-checklist-question--readonly"
                                            >
                                                <div className="assessment-checklist-question-readonly-head">
                                                    <span className="assessment-qual-label">
                                                        {q.order}. {q.text}
                                                    </span>
                                                    <AssessmentFieldTags citation={q.article} />
                                                </div>
                                                <p className="assessment-checklist-readonly-answer">
                                                    {answer || 'No answer recorded.'}
                                                </p>
                                                <p className="assessment-checklist-score-readonly">
                                                    Maturity:{' '}
                                                    {score != null
                                                        ? `${score} — ${SCORE_LABELS[score] ?? score}`
                                                        : 'No score'}
                                                </p>
                                            </article>
                                        );
                                    })}
                                </div>
                                <AssessmentCarouselNav
                                    index={pageIndex}
                                    total={pages.length}
                                    onChange={(i) =>
                                        setSectionPages((prev) => ({
                                            ...prev,
                                            [currentCategory]: i,
                                        }))
                                    }
                                    countText={`Page ${pageIndex + 1} of ${pages.length}`}
                                    itemLabel={(i) => `Page ${i + 1}`}
                                />
                            </AssessmentFormSection>

                            {editable ? (
                                <AssessmentFormActions>
                                    <Link
                                        className="assessment-qual-btn ghost"
                                        to={`${base}`}
                                    >
                                        Cancel
                                    </Link>
                                    <AssessmentButton
                                        variant="primary"
                                        disabled={saving}
                                        onClick={() => void persist(false)}
                                    >
                                        Save draft
                                    </AssessmentButton>
                                    <AssessmentButton
                                        disabled={saving}
                                        onClick={() => void persist(true)}
                                    >
                                        Finalise
                                    </AssessmentButton>
                                    <AssessmentButton
                                        variant="ghost"
                                        disabled={saving || !draftExists}
                                        onClick={() => void closeDraft()}
                                    >
                                        Close version
                                    </AssessmentButton>
                                </AssessmentFormActions>
                            ) : (
                                <>
                                    {draftExists && (
                                        <p className="assessment-qual-hint">
                                            A draft version exists; open it in Versions to edit, or
                                            amend the latest final version.
                                        </p>
                                    )}
                                    <AssessmentFormActions>
                                        <Link className="assessment-qual-btn ghost" to={`${base}`}>
                                            Back to checklists
                                        </Link>
                                        {!draftExists && latestClosed && (
                                            <AssessmentButton
                                                variant="primary"
                                                disabled={saving}
                                                onClick={() => void amendSubmission()}
                                            >
                                                Amend (creates version{' '}
                                                {latestClosed.version + 1})
                                            </AssessmentButton>
                                        )}
                                    </AssessmentFormActions>
                                </>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

export type ChecklistsPageProps = {
    presentation?: 'app' | 'assessment';
};

function ChecklistsFeature({ presentation = 'app' }: ChecklistsPageProps = {}) {
    const { checklist_pid } = useParams<{ checklist_pid?: string }>();
    if (checklist_pid) {
        return <ChecklistDetailView checklistPid={checklist_pid} presentation={presentation} />;
    }
    return <ChecklistLibraryView presentation={presentation} />;
}

/** Shared checklist library/detail page (classic default presentation). */
export default function ChecklistsPage(props: ChecklistsPageProps = {}) {
    return <ChecklistsFeature {...props} />;
}

export { ChecklistsFeature };
