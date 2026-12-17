/**
 * Custom objective sets (assessment look): write a project's own objectives as
 * a draft, publish numbered immutable versions, compare the draft with the last
 * published version, apply a published version to the project, and delete a set.
 */
import { useCallback, useEffect, useState } from 'react';
import { useProject } from '../../context/ProjectContext';
import {
    applyObjectiveSet,
    createObjectiveSet,
    deleteObjectiveSet,
    describeSetDiff,
    getObjectiveSetDiff,
    listObjectiveCatalogue,
    listObjectiveSets,
    publishObjectiveSet,
    updateObjectiveSet,
    type ObjectiveCatalogueItem,
    type ObjectiveSet,
    type ObjectiveSetDiff,
    type ObjectiveSetRow,
} from '../../lib/qualification';
import {
    errorText,
    macroCode,
} from './controlObjectivesUi';

const EMPTY_ROW: ObjectiveSetRow = {
    objective_id: '',
    macro_requirement: '',
    text: '',
    legal_basis: '',
    sub_requirement_label: '',
    assessment_mode: '',
    target: '',
    standards_grounding: '',
    grounding_tier_flag: '',
    notes: '',
};

const ASSESSMENT_MODES = ['Control', 'Test', 'Control + Test'];

/** Suggested next id in a set: its code prefix followed by the next number. */
function nextRowId(prefix: string, rows: ObjectiveSetRow[]): string {
    const code = (prefix || 'O').trim().toUpperCase() || 'O';
    let max = 0;
    for (const row of rows) {
        const id = row.objective_id.trim().toUpperCase();
        if (!id.startsWith(code)) continue;
        const rest = id.slice(code.length);
        if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest));
    }
    return `${code}${max + 1}`;
}

export default function AssessmentObjectiveSets() {
    const { projectUUID } = useProject();
    const pid = projectUUID ?? '';
    const [sets, setSets] = useState<ObjectiveSet[] | null>(null);
    const [catalogue, setCatalogue] = useState<ObjectiveCatalogueItem[]>([]);
    const [selectedPid, setSelectedPid] = useState<string | null>(null);
    const [newName, setNewName] = useState('');
    const [newPrefix, setNewPrefix] = useState('');
    const [rowEditor, setRowEditor] = useState<{
        originalId: string | null;
        row: ObjectiveSetRow;
    } | null>(null);
    const [rowError, setRowError] = useState<string | null>(null);
    const [diff, setDiff] = useState<{ setPid: string; diff: ObjectiveSetDiff } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!pid) return;
        try {
            const [list, cat] = await Promise.all([
                listObjectiveSets(pid),
                listObjectiveCatalogue(pid).catch(() => [] as ObjectiveCatalogueItem[]),
            ]);
            setSets(list);
            setCatalogue(cat);
        } catch (e) {
            setError(errorText(e, 'Could not load the objective sets.'));
            setSets([]);
            setCatalogue([]);
        }
    }, [pid]);

    useEffect(() => {
        if (!pid) return;
        setSets(null);
        setError(null);
        setNotice(null);
        void load();
    }, [pid, load]);

    if (!pid) {
        return <p className="assessment-qual-hint">Select a project to open the objective sets.</p>;
    }

    const allSets = sets ?? [];
    const selected = allSets.find((s) => s.pid === selectedPid) ?? null;
    const macroOptions = Array.from(
        new Set(catalogue.map((c) => c.macro_requirement).filter(Boolean)),
    );

    const selectSet = (setPid: string) => {
        setSelectedPid(setPid);
        setRowEditor(null);
        setRowError(null);
        setDiff(null);
        setError(null);
        setNotice(null);
    };

    const persistSet = async (
        set: ObjectiveSet,
        changes: { name?: string; code_prefix?: string; draft?: ObjectiveSetRow[] },
        successNotice: string,
    ): Promise<boolean> => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await updateObjectiveSet(pid, set.pid, {
                name: changes.name ?? set.name,
                code_prefix: changes.code_prefix ?? set.code_prefix,
                draft: changes.draft ?? set.draft,
            });
            await load();
            setNotice(successNotice);
            return true;
        } catch (e) {
            setError(errorText(e, 'Could not save the set.'));
            return false;
        } finally {
            setBusy(false);
        }
    };

    const createSet = async () => {
        const name = newName.trim();
        const prefix = newPrefix.trim().toUpperCase();
        if (!name) {
            setError('A set needs a name.');
            return;
        }
        if (!/^[A-Z]{2,6}$/.test(prefix)) {
            setError('The code prefix must be 2 to 6 capital letters.');
            return;
        }
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const created = await createObjectiveSet(pid, {
                name,
                code_prefix: prefix,
                draft: [],
            });
            setNewName('');
            setNewPrefix('');
            await load();
            setSelectedPid(created.pid);
            setDiff(null);
            setRowEditor(null);
            setNotice(`Set ${created.name} created.`);
        } catch (e) {
            setError(errorText(e, 'Could not create the set.'));
        } finally {
            setBusy(false);
        }
    };

    const openAddRow = (set: ObjectiveSet) => {
        setRowError(null);
        setRowEditor({
            originalId: null,
            row: {
                ...EMPTY_ROW,
                objective_id: nextRowId(set.code_prefix, set.draft),
                assessment_mode: 'Control',
            },
        });
    };

    const openEditRow = (row: ObjectiveSetRow) => {
        setRowError(null);
        setRowEditor({ originalId: row.objective_id, row: { ...row } });
    };

    const saveRow = async (set: ObjectiveSet) => {
        if (!rowEditor) return;
        const originalId = rowEditor.originalId;
        const row: ObjectiveSetRow = {
            ...rowEditor.row,
            objective_id: rowEditor.row.objective_id.trim(),
            macro_requirement: rowEditor.row.macro_requirement.trim(),
            text: rowEditor.row.text.trim(),
            legal_basis: rowEditor.row.legal_basis.trim(),
            sub_requirement_label: rowEditor.row.sub_requirement_label.trim(),
            assessment_mode: rowEditor.row.assessment_mode || 'Control',
        };
        if (!row.objective_id || !row.macro_requirement || !row.text) {
            setRowError('A row needs an ID, a macro requirement and its text.');
            return;
        }
        if (
            row.objective_id !== originalId &&
            set.draft.some((r) => r.objective_id === row.objective_id)
        ) {
            setRowError(`Objective ${row.objective_id} is already in the draft.`);
            return;
        }
        const draft = originalId
            ? set.draft.map((r) => (r.objective_id === originalId ? row : r))
            : [...set.draft, row];
        const ok = await persistSet(
            set,
            { draft },
            originalId ? `Row ${row.objective_id} saved.` : `Objective ${row.objective_id} added to the draft.`,
        );
        if (ok) {
            setRowEditor(null);
            setRowError(null);
        }
    };

    const removeRow = async (set: ObjectiveSet, row: ObjectiveSetRow) => {
        const ok = await persistSet(
            set,
            { draft: set.draft.filter((r) => r.objective_id !== row.objective_id) },
            `Objective ${row.objective_id} removed from the draft.`,
        );
        if (ok && rowEditor?.originalId === row.objective_id) setRowEditor(null);
    };

    const publishSet = async (set: ObjectiveSet) => {
        if (set.draft.length === 0) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const published = await publishObjectiveSet(pid, set.pid);
            await load();
            setDiff(null);
            setNotice(
                `Version ${published.published_version ?? (set.published_version ?? 0) + 1} published.`,
            );
        } catch (e) {
            setError(errorText(e, 'Could not publish the set.'));
        } finally {
            setBusy(false);
        }
    };

    const applySet = async (set: ObjectiveSet) => {
        if (set.published_version == null) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const applied = await applyObjectiveSet(pid, set.pid, set.published_version);
            await load();
            const parts: string[] = [];
            if (applied.created.length > 0) parts.push(`${applied.created.length} created`);
            if (applied.updated.length > 0) parts.push(`${applied.updated.length} updated`);
            setNotice(
                `Applied version ${applied.version || set.published_version}${
                    parts.length ? ` (${parts.join(', ')})` : ''
                }. Its objectives are selected in the project's profile.`,
            );
        } catch (e) {
            setError(errorText(e, 'Could not apply the set.'));
        } finally {
            setBusy(false);
        }
    };

    const removeSet = async (set: ObjectiveSet) => {
        if (
            !window.confirm(
                `Delete the set "${set.name}"? Its published versions are removed; objectives already applied to the project stay.`,
            )
        ) {
            return;
        }
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await deleteObjectiveSet(pid, set.pid);
            if (selectedPid === set.pid) {
                setSelectedPid(null);
                setRowEditor(null);
                setDiff(null);
            }
            await load();
            setNotice(`Set ${set.name} deleted.`);
        } catch (e) {
            setError(errorText(e, 'Could not delete the set.'));
        } finally {
            setBusy(false);
        }
    };

    const loadDiff = async (set: ObjectiveSet) => {
        setBusy(true);
        setError(null);
        try {
            const result = await getObjectiveSetDiff(pid, set.pid);
            setDiff({ setPid: set.pid, diff: result });
        } catch (e) {
            setError(errorText(e, 'Could not compare the set versions.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="assessment-co-page-content">
            <section className="assessment-qual-panel assessment-co-panel" aria-label="Custom objective sets">
                <h3 className="assessment-qual-panel-title">Custom objective sets</h3>
                <p className="assessment-qual-lead">
                    A set is where a project writes its own control objectives. Its code prefix
                    starts every id in it: a set coded BNK has BNK1, BNK2, … Write the objectives
                    as a draft, then publish: a published version never changes, and applying a
                    published version copies its rows into the project&apos;s objectives.
                </p>

                <div className="assessment-qual-section-card assessment-co-form-card">
                    <h4 className="assessment-qual-section-heading">Create a set</h4>
                    <div className="assessment-qual-field-grid">
                        <div className="assessment-qual-field">
                            <label className="assessment-qual-label" htmlFor="co-set-prefix">
                                Code prefix{' '}
                                <span className="assessment-co-optional">
                                    (2 to 6 capital letters, fixed once created)
                                </span>
                            </label>
                            <input
                                id="co-set-prefix"
                                className="assessment-qual-input"
                                aria-label="Code prefix"
                                placeholder="BNK"
                                maxLength={6}
                                value={newPrefix}
                                disabled={busy}
                                onChange={(e) => setNewPrefix(e.target.value.toUpperCase())}
                            />
                        </div>
                        <div className="assessment-qual-field">
                            <label className="assessment-qual-label" htmlFor="co-set-name">
                                Set name
                            </label>
                            <input
                                id="co-set-name"
                                className="assessment-qual-input"
                                aria-label="Set name"
                                placeholder="Bank policies"
                                value={newName}
                                disabled={busy}
                                onChange={(e) => setNewName(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="assessment-qual-form-actions">
                        <button
                            type="button"
                            className="assessment-qual-btn primary"
                            disabled={busy}
                            onClick={() => void createSet()}
                        >
                            Create set
                        </button>
                    </div>
                </div>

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

                <h4 className="assessment-qual-section-heading">
                    Sets{' '}
                    <span className="assessment-qual-caption">
                        {allSets.length} {allSets.length === 1 ? 'set' : 'sets'}
                    </span>
                </h4>
                {sets === null ? (
                    <p className="assessment-qual-hint">Loading objective sets…</p>
                ) : allSets.length === 0 ? (
                    <p className="assessment-qual-hint">
                        No custom objective set yet. Create one above to start writing objectives.
                    </p>
                ) : (
                    <div className="assessment-co-set-list">
                        {allSets.map((set) => {
                            const active = selectedPid === set.pid;
                            return (
                                <article
                                    key={set.pid}
                                    className={`assessment-co-row${active ? ' is-selected' : ''}`}
                                >
                                    <div className="assessment-co-row-head">
                                        <span className="assessment-co-id">{set.code_prefix}</span>
                                        <button
                                            type="button"
                                            className="assessment-co-linklike"
                                            aria-current={active ? 'true' : undefined}
                                            onClick={() => selectSet(set.pid)}
                                        >
                                            {set.name}
                                        </button>
                                        {set.published_version == null ? (
                                            <span className="assessment-qual-field-chip">
                                                Not published yet
                                            </span>
                                        ) : (
                                            <span className="assessment-qual-field-chip">
                                                Version {set.published_version}
                                            </span>
                                        )}
                                    </div>
                                    <p className="assessment-qual-caption">
                                        {set.draft.length}{' '}
                                        {set.draft.length === 1 ? 'objective' : 'objectives'} in the
                                        draft
                                        {set.versions.length > 0
                                            ? ` · ${set.versions.length} published ${
                                                  set.versions.length === 1 ? 'version' : 'versions'
                                              }`
                                            : ''}
                                    </p>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            {selected && (
                <section
                    className="assessment-qual-panel assessment-co-panel"
                    aria-label={`Set detail ${selected.name}`}
                    data-testid="set-detail"
                >
                    <div className="assessment-qual-panel-head">
                        <div>
                            <h3 className="assessment-qual-panel-title">
                                <span className="assessment-co-id">{selected.code_prefix}</span>{' '}
                                {selected.name}
                            </h3>
                            <p className="assessment-qual-meta">
                                {selected.published_version == null
                                    ? 'Not published yet'
                                    : `Version ${selected.published_version} published`}
                                {' · '}
                                {selected.draft.length} in the draft
                            </p>
                        </div>
                        <div className="assessment-qual-actions">
                            <button
                                type="button"
                                className="assessment-qual-btn primary"
                                disabled={busy || selected.draft.length === 0}
                                onClick={() => void publishSet(selected)}
                            >
                                Publish version {(selected.published_version ?? 0) + 1}
                            </button>
                            <button
                                type="button"
                                className="assessment-qual-btn"
                                disabled={busy || selected.published_version == null}
                                onClick={() => void loadDiff(selected)}
                            >
                                Changes since v{selected.published_version ?? '—'}
                            </button>
                            <button
                                type="button"
                                className="assessment-qual-btn"
                                disabled={busy || selected.published_version == null}
                                onClick={() => void applySet(selected)}
                            >
                                Apply published version
                            </button>
                            <button
                                type="button"
                                className="assessment-qual-btn"
                                disabled={busy}
                                onClick={() => void removeSet(selected)}
                            >
                                Delete set
                            </button>
                        </div>
                    </div>

                    {selected.published_version == null && (
                        <p className="assessment-qual-hint">
                            Publish a version before applying this set to the project.
                        </p>
                    )}

                    <div className="assessment-co-row-actions assessment-co-row-actions--left">
                        <button
                            type="button"
                            className="assessment-qual-btn"
                            disabled={busy}
                            onClick={() => openAddRow(selected)}
                        >
                            Add a row
                        </button>
                    </div>

                    {rowEditor && (
                        <section
                            className="assessment-qual-section-card assessment-co-form-card"
                            aria-label={rowEditor.originalId ? 'Edit row' : 'Add a row'}
                        >
                            <h4 className="assessment-qual-section-heading">
                                {rowEditor.originalId
                                    ? `Edit ${rowEditor.originalId}`
                                    : `Add a row (suggested ${rowEditor.row.objective_id})`}
                            </h4>
                            <div className="assessment-qual-field-grid">
                                <div className="assessment-qual-field">
                                    <label className="assessment-qual-label" htmlFor="co-row-id">
                                        Objective ID
                                    </label>
                                    <input
                                        id="co-row-id"
                                        className="assessment-qual-input"
                                        aria-label="Row objective ID"
                                        value={rowEditor.row.objective_id}
                                        disabled={busy}
                                        onChange={(e) =>
                                            setRowEditor((p) =>
                                                p
                                                    ? {
                                                          ...p,
                                                          row: {
                                                              ...p.row,
                                                              objective_id: e.target.value,
                                                          },
                                                      }
                                                    : p,
                                            )
                                        }
                                    />
                                </div>
                                <div className="assessment-qual-field">
                                    <label className="assessment-qual-label" htmlFor="co-row-macro">
                                        Macro requirement
                                    </label>
                                    <input
                                        id="co-row-macro"
                                        className="assessment-qual-input"
                                        aria-label="Row macro requirement"
                                        list="assessment-co-set-macros"
                                        placeholder="REQ1 Human Agency and Oversight"
                                        value={rowEditor.row.macro_requirement}
                                        disabled={busy}
                                        onChange={(e) =>
                                            setRowEditor((p) =>
                                                p
                                                    ? {
                                                          ...p,
                                                          row: {
                                                              ...p.row,
                                                              macro_requirement: e.target.value,
                                                          },
                                                      }
                                                    : p,
                                            )
                                        }
                                    />
                                    <datalist id="assessment-co-set-macros">
                                        {macroOptions.map((m) => (
                                            <option key={m} value={m} />
                                        ))}
                                    </datalist>
                                </div>
                                <div className="assessment-qual-field">
                                    <label className="assessment-qual-label" htmlFor="co-row-label">
                                        Sub-requirement label
                                    </label>
                                    <input
                                        id="co-row-label"
                                        className="assessment-qual-input"
                                        aria-label="Row sub-requirement label"
                                        placeholder="Model change approval"
                                        value={rowEditor.row.sub_requirement_label}
                                        disabled={busy}
                                        onChange={(e) =>
                                            setRowEditor((p) =>
                                                p
                                                    ? {
                                                          ...p,
                                                          row: {
                                                              ...p.row,
                                                              sub_requirement_label: e.target.value,
                                                          },
                                                      }
                                                    : p,
                                            )
                                        }
                                    />
                                </div>
                                <div className="assessment-qual-field">
                                    <label className="assessment-qual-label" htmlFor="co-row-legal">
                                        Legal basis
                                    </label>
                                    <input
                                        id="co-row-legal"
                                        className="assessment-qual-input"
                                        aria-label="Row legal basis"
                                        placeholder="AI Act Art. 9; internal policy 7"
                                        value={rowEditor.row.legal_basis}
                                        disabled={busy}
                                        onChange={(e) =>
                                            setRowEditor((p) =>
                                                p
                                                    ? {
                                                          ...p,
                                                          row: {
                                                              ...p.row,
                                                              legal_basis: e.target.value,
                                                          },
                                                      }
                                                    : p,
                                            )
                                        }
                                    />
                                </div>
                                <div className="assessment-qual-field">
                                    <label className="assessment-qual-label" htmlFor="co-row-mode">
                                        Assessment mode
                                    </label>
                                    <select
                                        id="co-row-mode"
                                        className="assessment-qual-input assessment-qual-select"
                                        aria-label="Row assessment mode"
                                        value={rowEditor.row.assessment_mode || 'Control'}
                                        disabled={busy}
                                        onChange={(e) =>
                                            setRowEditor((p) =>
                                                p
                                                    ? {
                                                          ...p,
                                                          row: {
                                                              ...p.row,
                                                              assessment_mode: e.target.value,
                                                          },
                                                      }
                                                    : p,
                                            )
                                        }
                                    >
                                        {ASSESSMENT_MODES.map((mode) => (
                                            <option key={mode} value={mode}>
                                                {mode}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="assessment-qual-field">
                                <label className="assessment-qual-label" htmlFor="co-row-text">
                                    Objective text
                                </label>
                                <textarea
                                    id="co-row-text"
                                    className="assessment-qual-input assessment-qual-textarea"
                                    aria-label="Row objective text"
                                    rows={3}
                                    placeholder="A state that must hold, e.g. every model change is approved before use."
                                    value={rowEditor.row.text}
                                    disabled={busy}
                                    onChange={(e) =>
                                        setRowEditor((p) =>
                                            p
                                                ? { ...p, row: { ...p.row, text: e.target.value } }
                                                : p,
                                        )
                                    }
                                />
                            </div>
                            {rowError && (
                                <p className="assessment-qual-error" role="alert">
                                    {rowError}
                                </p>
                            )}
                            <div className="assessment-qual-form-actions">
                                <button
                                    type="button"
                                    className="assessment-qual-btn"
                                    disabled={busy}
                                    onClick={() => {
                                        setRowEditor(null);
                                        setRowError(null);
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className="assessment-qual-btn primary"
                                    disabled={busy}
                                    onClick={() => void saveRow(selected)}
                                >
                                    {rowEditor.originalId ? 'Save row' : 'Add row'}
                                </button>
                            </div>
                        </section>
                    )}

                    <h4 className="assessment-qual-section-heading">
                        Draft objectives{' '}
                        <span className="assessment-qual-caption">
                            {selected.draft.length} active
                        </span>
                    </h4>
                    {selected.draft.length === 0 ? (
                        <p className="assessment-qual-hint">
                            No objective yet: add the first one above.
                        </p>
                    ) : (
                        <div className="assessment-co-set-draft">
                            {selected.draft.map((row) => (
                                <article key={row.objective_id} className="assessment-co-row">
                                    <div className="assessment-co-row-head">
                                        <span className="assessment-co-id">{row.objective_id}</span>
                                        <strong>
                                            {row.sub_requirement_label || row.objective_id}
                                        </strong>
                                        {row.macro_requirement && (
                                            <span className="assessment-qual-field-chip">
                                                {macroCode(row.macro_requirement)} ·{' '}
                                                {row.macro_requirement}
                                            </span>
                                        )}
                                        {row.assessment_mode && (
                                            <span className="assessment-qual-field-chip">
                                                {row.assessment_mode}
                                            </span>
                                        )}
                                    </div>
                                    {row.text && <p className="assessment-co-text">{row.text}</p>}
                                    {row.legal_basis && (
                                        <p className="assessment-qual-caption">
                                            Legal basis: {row.legal_basis}
                                        </p>
                                    )}
                                    <div className="assessment-co-row-actions">
                                        <button
                                            type="button"
                                            className="assessment-qual-btn"
                                            aria-label={`Edit row ${row.objective_id}`}
                                            disabled={busy}
                                            onClick={() => openEditRow(row)}
                                        >
                                            Edit
                                        </button>
                                        <button
                                            type="button"
                                            className="assessment-qual-btn"
                                            aria-label={`Remove row ${row.objective_id}`}
                                            disabled={busy}
                                            onClick={() => void removeRow(selected, row)}
                                        >
                                            Remove
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}

                    {diff && diff.setPid === selected.pid && (
                        <div className="assessment-co-diff" data-testid="set-diff">
                            <h4 className="assessment-qual-section-heading">Changes</h4>
                            <p className="assessment-qual-caption">
                                {diff.diff.from_version == null
                                    ? 'Nothing published yet; the draft holds:'
                                    : `v${diff.diff.from_version} → ${
                                          diff.diff.to_version == null
                                              ? 'the draft'
                                              : `v${diff.diff.to_version}`
                                      }:`}
                            </p>
                            <p className="assessment-co-mono">
                                {describeSetDiff(diff.diff)}
                            </p>
                            {diff.diff.changed.map((row) => (
                                <p key={row.objective_id} className="assessment-qual-caption">
                                    {row.objective_id}:{' '}
                                    {row.fields
                                        .map((f) => `${f.field} “${f.before}” → “${f.after}”`)
                                        .join('; ')}
                                </p>
                            ))}
                        </div>
                    )}

                    {selected.versions.length > 0 && (
                        <>
                            <h4 className="assessment-qual-section-heading">
                                Published versions{' '}
                                <span className="assessment-qual-caption">
                                    {selected.versions.length}
                                </span>
                            </h4>
                            <ul className="assessment-co-versions">
                                {selected.versions.map((v) => (
                                    <li key={v.number}>
                                        <strong>Version {v.number}</strong> · {v.created_at}
                                        {v.created_by ? ` · ${v.created_by}` : ''} ·{' '}
                                        {v.objectives.length}{' '}
                                        {v.objectives.length === 1 ? 'objective' : 'objectives'}
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </section>
            )}
        </div>
    );
}
