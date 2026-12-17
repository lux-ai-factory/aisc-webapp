/**
 * Step 2 workbench (assessment look): rate the AI card's risks, link control
 * objectives to them, and choose the priority (key) objectives.
 *
 * Presentation only: every action goes through the existing qualification
 * helpers (risk register, mappings, matrix, profile). The app-profile
 * RiskRegisterSection / ObjectiveProfileSection stay untouched.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useProject } from '../../context/ProjectContext';
import {
    addRiskMapping,
    deleteRiskMapping,
    describeSuggestion,
    getObjectiveProfile,
    getObjectivesMatrix,
    importCardRisks,
    latestCardHasRisks,
    listObjectiveCatalogue,
    listObjectiveProfiles,
    listQualifications,
    listRiskMappings,
    listRiskRegister,
    rateRisk,
    setObjectiveProfile,
    suggestMappings,
    undoPriorityChoices,
    type BuiltinProfiles,
    type ObjectiveCatalogueItem,
    type ObjectiveMapping,
    type ObjectivePriority,
    type ObjectiveProfile,
    type ObjectiveRisk,
    type ObjectivesMatrix,
    type Qualification,
} from '../../lib/qualification';
import {
    errorText,
    groupByMacro,
    riskBand,
} from './controlObjectivesUi';

type RatingDraft = { impact: string; likelihood: string; comment: string };
type Drafts = Record<string, RatingDraft>;

type Core = {
    risks: ObjectiveRisk[];
    mappings: ObjectiveMapping[];
    catalogue: ObjectiveCatalogueItem[];
    profile: ObjectiveProfile | null;
    matrix: ObjectivesMatrix;
    profilesInfo: BuiltinProfiles | null;
};

type CardContext = {
    pid: string;
    name: string;
    version: string;
    number: number | null;
    revision: number;
};

async function coreFrom(pid: string): Promise<Core> {
    const [risks, mappings, catalogue, profile, matrix, profilesInfo] = await Promise.all([
        listRiskRegister(pid),
        listRiskMappings(pid),
        listObjectiveCatalogue(pid),
        getObjectiveProfile(pid),
        getObjectivesMatrix(pid),
        listObjectiveProfiles(pid).catch(() => null),
    ]);
    return { risks, mappings, catalogue, profile, matrix, profilesInfo };
}

function draftFromRisk(risk: ObjectiveRisk): RatingDraft {
    return {
        impact: risk.impact == null ? '' : String(risk.impact),
        likelihood: risk.likelihood == null ? '' : String(risk.likelihood),
        comment: risk.comment ?? '',
    };
}

function draftsFromRisks(risks: ObjectiveRisk[]): Drafts {
    const out: Drafts = {};
    for (const risk of risks) out[risk.pid] = draftFromRisk(risk);
    return out;
}

function draftFor(risk: ObjectiveRisk, drafts: Drafts): RatingDraft {
    return drafts[risk.pid] ?? draftFromRisk(risk);
}

function latestCardFrom(quals: Qualification[]): CardContext | null {
    const latest = quals
        .filter((q) => q.status === 'completed' && q.system_card)
        .sort(
            (a, b) =>
                (b.system_version?.number ?? 0) - (a.system_version?.number ?? 0) ||
                (b.system_version?.revision ?? 1) - (a.system_version?.revision ?? 1),
        )[0];
    if (!latest) return null;
    const sv = latest.system_version;
    const answers = latest.answers ?? {};
    const name =
        (sv?.name || (typeof answers['systemName'] === 'string' ? answers['systemName'] : '') || 'System').trim();
    const version = (
        sv?.version ||
        (typeof answers['systemVersion'] === 'string' ? answers['systemVersion'] : '') ||
        ''
    ).trim();
    return {
        pid: latest.pid,
        name,
        version,
        number: sv?.number ?? null,
        revision: sv?.revision ?? 1,
    };
}

const RATING_OPTIONS = [5, 4, 3, 2, 1];

export default function AssessmentControlAssessments() {
    const { projectUUID, projectName } = useProject();
    const pid = projectUUID ?? '';
    const { project_name } = useParams<{ project_name: string }>();
    const basePath = `/projects/${project_name ?? projectName ?? ''}`;

    const [risks, setRisks] = useState<ObjectiveRisk[] | null>(null);
    const [mappings, setMappings] = useState<ObjectiveMapping[]>([]);
    const [catalogue, setCatalogue] = useState<ObjectiveCatalogueItem[]>([]);
    const [profile, setProfile] = useState<ObjectiveProfile | null>(null);
    const [matrix, setMatrix] = useState<ObjectivesMatrix | null>(null);
    const [profilesInfo, setProfilesInfo] = useState<BuiltinProfiles | null>(null);
    const [cardContext, setCardContext] = useState<CardContext | null>(null);
    const [drafts, setDrafts] = useState<Drafts>({});
    const [selectedObjectiveId, setSelectedObjectiveId] = useState<string | null>(null);
    const [linkChoice, setLinkChoice] = useState<Record<string, string>>({});
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [suggesting, setSuggesting] = useState(false);
    const [alsoReplace, setAlsoReplace] = useState(false);
    const [suggestionLine, setSuggestionLine] = useState('');
    const autoImportedRef = useRef(false);

    const applyCore = useCallback((core: Core, resetDrafts: boolean) => {
        setRisks(core.risks);
        setMappings(core.mappings);
        setCatalogue(core.catalogue);
        setProfile(core.profile);
        setMatrix(core.matrix);
        setProfilesInfo(core.profilesInfo);
        if (resetDrafts) setDrafts(draftsFromRisks(core.risks));
    }, []);

    const refresh = useCallback(
        async (resetDrafts = false) => {
            if (!pid) return;
            try {
                const core = await coreFrom(pid);
                applyCore(core, resetDrafts);
            } catch (e) {
                setError(errorText(e, 'Could not refresh the control objectives.'));
            }
        },
        [pid, applyCore],
    );

    useEffect(() => {
        if (!pid) return;
        let cancelled = false;
        autoImportedRef.current = false;
        setRisks(null);
        setMappings([]);
        setCatalogue([]);
        setProfile(null);
        setMatrix(null);
        setProfilesInfo(null);
        setDrafts({});
        setSelectedObjectiveId(null);
        setError(null);
        setNotice(null);
        setSuggestionLine('');
        (async () => {
            try {
                let core = await coreFrom(pid);
                if (cancelled) return;
                if (core.risks.length === 0 && !autoImportedRef.current) {
                    autoImportedRef.current = true;
                    let hasRisks = false;
                    try {
                        hasRisks = await latestCardHasRisks(pid);
                    } catch {
                        hasRisks = false;
                    }
                    if (hasRisks) {
                        setBusy(true);
                        try {
                            await importCardRisks(pid);
                            core = await coreFrom(pid);
                            if (!cancelled) setNotice('Risks loaded from the saved AI card.');
                        } catch (e) {
                            if (!cancelled) {
                                setError(errorText(e, 'Could not load risks from the AI card.'));
                            }
                        } finally {
                            if (!cancelled) setBusy(false);
                        }
                    }
                }
                if (cancelled) return;
                applyCore(core, true);
            } catch (e) {
                if (!cancelled) {
                    setError(errorText(e, 'Could not load the risk register.'));
                    setRisks([]);
                }
            }
            try {
                const quals = await listQualifications(pid);
                if (!cancelled) setCardContext(latestCardFrom(quals));
            } catch {
                // The card context is optional; the workbench still works without it.
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [pid, applyCore]);

    const derived = useMemo(
        () =>
            (risks ?? []).map((risk) => {
                const draft = draftFor(risk, drafts);
                const impact = draft.impact === '' ? null : Number(draft.impact);
                const likelihood = draft.likelihood === '' ? null : Number(draft.likelihood);
                const changed =
                    impact !== (risk.impact ?? null) ||
                    likelihood !== (risk.likelihood ?? null) ||
                    draft.comment !== (risk.comment ?? '');
                return { risk, draft, impact, likelihood, band: riskBand(impact, likelihood), changed };
            }),
        [risks, drafts],
    );
    const ratedCount = derived.filter((d) => d.impact != null && d.likelihood != null).length;
    const changedCount = derived.filter((d) => d.changed).length;

    const profileIds = profile?.objectives ?? profilesInfo?.selected ?? [];
    const profileObjectives = catalogue.filter((c) => profileIds.includes(c.id));
    const priorityById = new Map((matrix?.priorities ?? []).map((p) => [p.objective_id, p]));
    const catalogueById = new Map(catalogue.map((c) => [c.id, c]));
    const keyCount = (matrix?.priorities ?? []).filter((p) => p.key).length;
    const loading = risks === null;

    if (!pid) {
        return <p className="assessment-qual-hint">Select a project to open control objectives.</p>;
    }

    const setDraftField = (
        risk: ObjectiveRisk,
        field: keyof RatingDraft,
        value: string,
    ) => {
        setDrafts((prev) => ({
            ...prev,
            [risk.pid]: { ...draftFor(risk, prev), [field]: value },
        }));
    };

    const saveRatings = async () => {
        if (changedCount === 0) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            for (const row of derived.filter((d) => d.changed)) {
                await rateRisk(pid, row.risk.pid, {
                    impact: row.impact,
                    likelihood: row.likelihood,
                    comment: row.draft.comment,
                });
            }
            await refresh(true);
            setNotice('Ratings saved.');
        } catch (e) {
            setError(errorText(e, 'Could not save the ratings.'));
        } finally {
            setBusy(false);
        }
    };

    const reloadFromCard = async () => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            if (!(await latestCardHasRisks(pid))) {
                setNotice('The saved AI card has no risks to load.');
                return;
            }
            await importCardRisks(pid);
            await refresh(true);
            setNotice('Risks reloaded from the AI card. Ratings and links are kept.');
        } catch (e) {
            setError(errorText(e, 'Could not load risks from the AI card.'));
        } finally {
            setBusy(false);
        }
    };

    const linkObjective = async (risk: ObjectiveRisk) => {
        const objectiveId = linkChoice[risk.pid];
        if (!objectiveId) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await addRiskMapping(pid, risk.pid, objectiveId);
            setLinkChoice((prev) => ({ ...prev, [risk.pid]: '' }));
            setSelectedObjectiveId(objectiveId);
            await refresh(false);
        } catch (e) {
            setError(errorText(e, 'Could not link the objective.'));
        } finally {
            setBusy(false);
        }
    };

    const unlinkObjective = async (mapping: ObjectiveMapping) => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await deleteRiskMapping(pid, mapping.pid);
            await refresh(false);
        } catch (e) {
            setError(errorText(e, 'Could not unlink the objective.'));
        } finally {
            setBusy(false);
        }
    };

    const togglePriority = async (objectiveId: string, key: boolean) => {
        const current =
            profile?.key_objectives ??
            (matrix?.priorities ?? []).filter((p) => p.key).map((p) => p.objective_id);
        const next = key
            ? [...current.filter((id) => id !== objectiveId), objectiveId]
            : current.filter((id) => id !== objectiveId);
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await setObjectiveProfile(pid, {
                objectives: profile?.objectives ?? profilesInfo?.selected ?? [],
                key_objectives: next,
            });
            await refresh(false);
            setNotice('Priority choices saved.');
        } catch (e) {
            setError(errorText(e, 'Could not update the priority objective.'));
        } finally {
            setBusy(false);
        }
    };

    const undoPriorities = async () => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await undoPriorityChoices(pid);
            await refresh(false);
            setNotice('Priority choices reset to the computed defaults.');
        } catch (e) {
            setError(errorText(e, 'Could not undo the priority choices.'));
        } finally {
            setBusy(false);
        }
    };

    const suggest = async () => {
        setSuggesting(true);
        setError(null);
        setSuggestionLine('');
        try {
            const result = await suggestMappings(pid, alsoReplace);
            setSuggestionLine(describeSuggestion(result));
            await refresh(false);
        } catch (e) {
            setSuggestionLine('');
            setError(errorText(e, 'The risk mapper could not run.'));
        } finally {
            setSuggesting(false);
        }
    };

    const selectedDetail = selectedObjectiveId ? catalogueById.get(selectedObjectiveId) ?? null : null;
    const selectedPriority: ObjectivePriority | undefined = selectedObjectiveId
        ? priorityById.get(selectedObjectiveId)
        : undefined;

    return (
        <div className="assessment-co-page-content">
            <section className="assessment-co-context" aria-label="Assessment context">
                <div className="assessment-co-context-item">
                    <span className="assessment-co-context-k">AI card</span>
                    {cardContext ? (
                        <strong>
                            {cardContext.name}
                            {cardContext.number != null
                                ? ` · AI card v${cardContext.number}${
                                      cardContext.revision > 1 ? `.${cardContext.revision}` : ''
                                  }`
                                : ''}
                            {cardContext.version ? ` · release ${cardContext.version}` : ''}
                        </strong>
                    ) : (
                        <span className="assessment-qual-hint">
                            No completed AI card yet.{' '}
                            <Link to={`${basePath}/qualification`}>Open Step 1, Qualification</Link>.
                        </span>
                    )}
                </div>
                <div className="assessment-co-context-item">
                    <span className="assessment-co-context-k">Objective profile</span>
                    <strong>
                        {profile && !profile.profile_key
                            ? profile.name || 'Custom selection'
                            : profilesInfo?.current_name || profilesInfo?.current || 'Default'}
                    </strong>
                    <Link to={`${basePath}/control-objectives/profiles`}>Change profile</Link>
                </div>
                <button
                    type="button"
                    className="assessment-qual-btn"
                    disabled={busy || loading}
                    onClick={() => void reloadFromCard()}
                >
                    Reload risks from the AI card
                </button>
            </section>

            {error && (
                <p className="assessment-qual-error" role="alert">
                    {error}
                </p>
            )}
            {notice && (
                <p className="assessment-qual-notice" role="status">
                    {notice}
                </p>
            )}

            {loading ? (
                <section className="assessment-qual-panel assessment-co-panel">
                    <p className="assessment-qual-hint">Loading the risk register…</p>
                </section>
            ) : derived.length === 0 ? (
                <section className="assessment-qual-panel assessment-co-panel assessment-co-empty">
                    <h3 className="assessment-qual-section-heading">No risks to assess yet</h3>
                    <p className="assessment-qual-lead">
                        The risk register is empty and the saved AI card lists no risks. Save an
                        AI card with risks in Step 1, Qualification, then reload them here.
                    </p>
                    <div className="assessment-qual-form-actions">
                        <Link
                            className="assessment-qual-btn primary assessment-co-link-btn"
                            to={`${basePath}/qualification`}
                        >
                            Go to Step 1, Qualification
                        </Link>
                        <button
                            type="button"
                            className="assessment-qual-btn"
                            disabled={busy}
                            onClick={() => void reloadFromCard()}
                        >
                            Reload risks from the AI card
                        </button>
                    </div>
                </section>
            ) : (
                <>
                    <section className="assessment-qual-panel assessment-co-panel" aria-label="Rate the risks">
                        <div className="assessment-qual-panel-head">
                            <div>
                                <h3 className="assessment-qual-section-heading">
                                    <span className="assessment-co-step">1</span> Rate the risks
                                </h3>
                                <p className="assessment-qual-hint">
                                    Rate each risk&apos;s impact and likelihood, 1 to 5. The risk
                                    level is their product: Low 1–4, Medium 5–9, High 10–16,
                                    Critical 17–25. A risk counts in the priority scores once both
                                    are rated; saving one as Not rated clears it.
                                </p>
                            </div>
                            <span className="assessment-qual-field-chip">
                                {ratedCount} of {derived.length} rated
                            </span>
                        </div>

                        <div className="assessment-co-table-wrap">
                            <table className="assessment-risk-table assessment-co-table">
                                <thead>
                                    <tr>
                                        <th>Risk</th>
                                        <th>Impact</th>
                                        <th>Likelihood</th>
                                        <th>Risk level</th>
                                        <th>
                                            Rationale <span className="assessment-co-optional">(optional)</span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {derived.map(({ risk, draft, band }) => {
                                        const riskName = risk.name || `Risk ${risk.position}`;
                                        return (
                                            <Fragment key={risk.pid}>
                                                <tr>
                                                    <td className="assessment-co-risk-cell">
                                                        <strong>{riskName}</strong>
                                                    </td>
                                                    <td>
                                                        <select
                                                            className="assessment-qual-input assessment-qual-select assessment-co-inline-select"
                                                            aria-label={`Impact of ${riskName}`}
                                                            value={draft.impact}
                                                            disabled={busy}
                                                            onChange={(e) =>
                                                                setDraftField(risk, 'impact', e.target.value)
                                                            }
                                                        >
                                                            <option value="">Not rated</option>
                                                            {RATING_OPTIONS.map((n) => (
                                                                <option key={n} value={String(n)}>
                                                                    {n}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </td>
                                                    <td>
                                                        <select
                                                            className="assessment-qual-input assessment-qual-select assessment-co-inline-select"
                                                            aria-label={`Likelihood of ${riskName}`}
                                                            value={draft.likelihood}
                                                            disabled={busy}
                                                            onChange={(e) =>
                                                                setDraftField(risk, 'likelihood', e.target.value)
                                                            }
                                                        >
                                                            <option value="">Not rated</option>
                                                            {RATING_OPTIONS.map((n) => (
                                                                <option key={n} value={String(n)}>
                                                                    {n}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </td>
                                                    <td>
                                                        <span
                                                            className={`assessment-risk-level assessment-risk-level--${band.tone}`}
                                                        >
                                                            {band.tone === 'unrated'
                                                                ? 'Not rated'
                                                                : `${band.rating} · ${band.label}`}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <textarea
                                                            className="assessment-qual-input assessment-qual-textarea assessment-co-rationale"
                                                            aria-label={`Rationale for ${riskName}`}
                                                            rows={2}
                                                            maxLength={1000}
                                                            placeholder="Why this rating"
                                                            value={draft.comment}
                                                            disabled={busy}
                                                            onChange={(e) =>
                                                                setDraftField(risk, 'comment', e.target.value)
                                                            }
                                                        />
                                                    </td>
                                                </tr>
                                                <tr className="assessment-co-detail-row">
                                                    <td colSpan={5}>
                                                        <details className="assessment-co-details">
                                                            <summary>
                                                                Risk details (from the AI card)
                                                            </summary>
                                                            <dl className="assessment-co-dl">
                                                                <dt>Risk</dt>
                                                                <dd>{riskName}</dd>
                                                                {risk.airo_text && (
                                                                    <>
                                                                        <dt>AIRO chain</dt>
                                                                        <dd>{risk.airo_text}</dd>
                                                                    </>
                                                                )}
                                                            </dl>
                                                        </details>
                                                    </td>
                                                </tr>
                                            </Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <div className="assessment-qual-form-actions">
                            {changedCount > 0 && (
                                <span className="assessment-qual-caption">
                                    {changedCount} changed {changedCount === 1 ? 'risk' : 'risks'} not
                                    saved yet
                                </span>
                            )}
                            <button
                                type="button"
                                className="assessment-qual-btn primary"
                                disabled={busy || changedCount === 0}
                                onClick={() => void saveRatings()}
                            >
                                Save the ratings
                            </button>
                        </div>
                    </section>

                    <section
                        className="assessment-qual-panel assessment-co-panel"
                        aria-label="Link objectives to risks"
                    >
                        <div className="assessment-qual-panel-head">
                            <div>
                                <h3 className="assessment-qual-section-heading">
                                    <span className="assessment-co-step">2</span> Link objectives to
                                    risks
                                </h3>
                                <p className="assessment-qual-hint">
                                    Each risk with the control objectives linked to it. Click an
                                    objective to see its priority score and whether it is a
                                    priority objective. Only the project&apos;s current profile
                                    objectives are offered for linking.
                                </p>
                            </div>
                            <span className="assessment-qual-field-chip">
                                {keyCount} priority {keyCount === 1 ? 'objective' : 'objectives'}
                            </span>
                        </div>

                        <div className="assessment-co-legend">
                            <span className="assessment-co-chip is-key">
                                <span className="assessment-co-chip-label">O1</span>
                            </span>
                            <span className="assessment-qual-caption">Priority objective</span>
                            <span className="assessment-co-chip is-plain">
                                <span className="assessment-co-chip-label">O2</span>
                            </span>
                            <span className="assessment-qual-caption">Lower priority</span>
                        </div>

                        <div className="assessment-co-toolbar">
                            <button
                                type="button"
                                className="assessment-qual-btn"
                                disabled={busy || suggesting}
                                onClick={() => void suggest()}
                            >
                                {suggesting ? 'Suggesting…' : 'Suggest with AI'}
                            </button>
                            <label className="assessment-co-inline-check">
                                <input
                                    type="checkbox"
                                    checked={alsoReplace}
                                    disabled={busy || suggesting}
                                    onChange={(e) => setAlsoReplace(e.target.checked)}
                                />
                                Also replace objectives I linked by hand
                            </label>
                            <button
                                type="button"
                                className="assessment-qual-btn"
                                disabled={busy || keyCount === 0}
                                onClick={() => void undoPriorities()}
                            >
                                Undo priority choices
                            </button>
                        </div>
                        {suggestionLine && (
                            <p className="assessment-qual-notice" role="status">
                                {suggestionLine}
                            </p>
                        )}

                        <div className="assessment-co-table-wrap">
                            <table className="assessment-risk-table assessment-co-table assessment-co-matrix">
                                <thead>
                                    <tr>
                                        <th>Risk</th>
                                        <th>Risk level</th>
                                        <th>Control objectives</th>
                                        <th>Link an objective</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {derived.map(({ risk, band }) => {
                                        const riskName = risk.name || `Risk ${risk.position}`;
                                        const linked = mappings.filter((m) => m.risk_pid === risk.pid);
                                        const linkedIds = new Set(linked.map((m) => m.objective_id));
                                        const offered = profileObjectives.filter(
                                            (c) => !linkedIds.has(c.id),
                                        );
                                        const chosen = linkChoice[risk.pid] ?? '';
                                        return (
                                            <tr key={risk.pid}>
                                                <td className="assessment-co-risk-cell">
                                                    <strong>{riskName}</strong>
                                                </td>
                                                <td>
                                                    <span
                                                        className={`assessment-risk-level assessment-risk-level--${band.tone}`}
                                                    >
                                                        {band.tone === 'unrated'
                                                            ? 'Not rated'
                                                            : `${band.rating} · ${band.label}`}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="assessment-co-chips">
                                                        {linked.length === 0 && (
                                                            <em className="assessment-qual-caption">
                                                                No objective linked yet.
                                                            </em>
                                                        )}
                                                        {linked.map((mapping) => {
                                                            const obj = catalogueById.get(mapping.objective_id);
                                                            const priority = priorityById.get(mapping.objective_id);
                                                            const isKey = Boolean(priority?.key);
                                                            return (
                                                                <span
                                                                    key={mapping.pid}
                                                                    className={`assessment-co-chip ${
                                                                        isKey ? 'is-key' : 'is-plain'
                                                                    }`}
                                                                >
                                                                    <button
                                                                        type="button"
                                                                        className="assessment-co-chip-main"
                                                                        aria-label={`Open objective ${mapping.objective_id}`}
                                                                        title={obj ? obj.sub_requirement_label || obj.text : mapping.objective_id}
                                                                        onClick={() =>
                                                                            setSelectedObjectiveId(mapping.objective_id)
                                                                        }
                                                                    >
                                                                        {mapping.objective_id}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className="assessment-co-chip-x"
                                                                        aria-label={`Unlink ${mapping.objective_id} from ${riskName}`}
                                                                        disabled={busy}
                                                                        onClick={() => void unlinkObjective(mapping)}
                                                                    >
                                                                        ×
                                                                    </button>
                                                                </span>
                                                            );
                                                        })}
                                                    </div>
                                                </td>
                                                <td>
                                                    <div className="assessment-co-link">
                                                        <select
                                                            className="assessment-qual-input assessment-qual-select assessment-co-link-select"
                                                            aria-label={`Link objective to ${riskName}`}
                                                            value={chosen}
                                                            disabled={busy || offered.length === 0}
                                                            onChange={(e) =>
                                                                setLinkChoice((prev) => ({
                                                                    ...prev,
                                                                    [risk.pid]: e.target.value,
                                                                }))
                                                            }
                                                        >
                                                            <option value="">
                                                                {offered.length > 0
                                                                    ? 'Choose an objective…'
                                                                    : 'No more profile objectives'}
                                                            </option>
                                                            {groupByMacro(offered).map((group) => (
                                                                <optgroup key={group.macro} label={group.macro}>
                                                                    {group.items.map((c) => (
                                                                        <option key={c.id} value={c.id}>
                                                                            {c.id}
                                                                            {c.sub_requirement_label
                                                                                ? ` · ${c.sub_requirement_label}`
                                                                                : c.text
                                                                                  ? ` · ${c.text.slice(0, 60)}`
                                                                                  : ''}
                                                                        </option>
                                                                    ))}
                                                                </optgroup>
                                                            ))}
                                                        </select>
                                                        <button
                                                            type="button"
                                                            className="assessment-qual-btn"
                                                            disabled={busy || !chosen}
                                                            onClick={() => void linkObjective(risk)}
                                                        >
                                                            Link
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {selectedObjectiveId && (
                            <section className="assessment-co-objective-detail" aria-label="Objective detail">
                                <div className="assessment-co-detail-head">
                                    <div>
                                        <span className="assessment-co-id">{selectedObjectiveId}</span>{' '}
                                        <strong>
                                            {selectedDetail
                                                ? selectedDetail.sub_requirement_label ||
                                                  selectedDetail.text ||
                                                  selectedObjectiveId
                                                : 'Not in the catalogue'}
                                        </strong>
                                    </div>
                                    <button
                                        type="button"
                                        className="assessment-qual-btn ghost"
                                        onClick={() => setSelectedObjectiveId(null)}
                                    >
                                        Close
                                    </button>
                                </div>
                                {selectedDetail && (
                                    <>
                                        <p className="assessment-qual-caption">
                                            {selectedDetail.macro_requirement}
                                            {selectedDetail.legal_basis
                                                ? ` · ${selectedDetail.legal_basis}`
                                                : ''}
                                            {selectedDetail.assessment_mode
                                                ? ` · ${selectedDetail.assessment_mode}`
                                                : ''}
                                        </p>
                                        <p className="assessment-co-text">{selectedDetail.text}</p>
                                    </>
                                )}
                                <dl className="assessment-co-dl">
                                    <dt>Priority score</dt>
                                    <dd>
                                        {selectedPriority
                                            ? `${Math.round(selectedPriority.score)} (sum of the risk levels of its ${selectedPriority.risk_ids.length} risk${
                                                  selectedPriority.risk_ids.length === 1 ? '' : 's'
                                              })`
                                            : 'Not scored yet'}
                                    </dd>
                                    <dt>Rank</dt>
                                    <dd>{selectedPriority ? selectedPriority.rank : '—'}</dd>
                                    <dt>Priority objective</dt>
                                    <dd>
                                        <label className="assessment-co-inline-check">
                                            <input
                                                type="checkbox"
                                                aria-label="Priority objective"
                                                checked={Boolean(selectedPriority?.key)}
                                                disabled={
                                                    busy || !profileIds.includes(selectedObjectiveId)
                                                }
                                                onChange={(e) =>
                                                    void togglePriority(
                                                        selectedObjectiveId,
                                                        e.target.checked,
                                                    )
                                                }
                                            />
                                            Key objective
                                            {selectedPriority?.key_default && !selectedPriority.key
                                                ? ' (computed default)'
                                                : ''}
                                        </label>
                                        {selectedPriority?.key_default && selectedPriority.key && (
                                            <span className="assessment-qual-caption">
                                                {' '}
                                                priority because its score is high
                                            </span>
                                        )}
                                    </dd>
                                </dl>
                                {(selectedPriority?.reasons ?? []).length > 0 && (
                                    <ul className="assessment-co-reasons">
                                        {selectedPriority!.reasons.map((reason, i) => (
                                            <li key={i}>{reason}</li>
                                        ))}
                                    </ul>
                                )}
                                {!profileIds.includes(selectedObjectiveId) && (
                                    <p className="assessment-qual-hint">
                                        This objective is not in the project&apos;s current profile.
                                    </p>
                                )}
                            </section>
                        )}
                    </section>
                </>
            )}
        </div>
    );
}
