/**
 * Objective catalogue (assessment look): browse the requirements by dimension,
 * search them, and add / edit / delete the project's own custom objectives.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useProject } from '../../context/ProjectContext';
import {
    addObjectiveCatalogueItem,
    deleteObjectiveCatalogueItem,
    listObjectiveCatalogue,
    updateObjectiveCatalogueItem,
    type ObjectiveCatalogueItem,
} from '../../lib/qualification';
import {
    errorText,
    groupByMacro,
    macroCode,
    objectiveDisplayName,
} from './controlObjectivesUi';

type CatalogueForm = {
    objective_id: string;
    macro_requirement: string;
    sub_requirement_label: string;
    text: string;
    legal_basis: string;
    assessment_mode: string;
    target: string;
    standards_grounding: string;
    grounding_tier_flag: string;
    notes: string;
};

const EMPTY_FORM: CatalogueForm = {
    objective_id: '',
    macro_requirement: '',
    sub_requirement_label: '',
    text: '',
    legal_basis: '',
    assessment_mode: 'Control',
    target: '',
    standards_grounding: '',
    grounding_tier_flag: '',
    notes: '',
};

const ASSESSMENT_MODES = ['Control', 'Test', 'Control + Test'];

function nextObjectiveId(items: ObjectiveCatalogueItem[]): string {
    let max = 0;
    for (const item of items) {
        const m = /^O(\d+)$/i.exec(item.id);
        if (m) max = Math.max(max, Number(m[1]));
    }
    return `O${max + 1}`;
}

export default function AssessmentObjectiveCatalogue() {
    const { projectUUID } = useProject();
    const pid = projectUUID ?? '';
    const [items, setItems] = useState<ObjectiveCatalogueItem[] | null>(null);
    const [query, setQuery] = useState('');
    const [macroFilter, setMacroFilter] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState<CatalogueForm>({ ...EMPTY_FORM });
    const [idError, setIdError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!pid) return;
        try {
            setItems(await listObjectiveCatalogue(pid));
        } catch (e) {
            setError(errorText(e, 'Could not load the objective catalogue.'));
            setItems([]);
        }
    }, [pid]);

    useEffect(() => {
        if (!pid) return;
        setItems(null);
        setError(null);
        setNotice(null);
        void load();
    }, [pid, load]);

    const allItems = items ?? [];
    const macros = useMemo(
        () => Array.from(new Set(allItems.map((c) => c.macro_requirement).filter(Boolean))),
        [allItems],
    );
    const dimensions = macros.length;

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return allItems.filter((c) => {
            if (macroFilter && c.macro_requirement !== macroFilter) return false;
            if (!q) return true;
            const haystack = [
                c.id,
                c.sub_requirement_label,
                c.text,
                c.legal_basis,
                c.macro_requirement,
                c.assessment_mode,
                c.standards_grounding,
            ]
                .join(' ')
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [allItems, query, macroFilter]);

    const groups = useMemo(() => groupByMacro(filtered), [filtered]);

    if (!pid) {
        return <p className="assessment-qual-hint">Select a project to open the objective catalogue.</p>;
    }

    const openAdd = () => {
        setEditingId(null);
        setIdError(null);
        setError(null);
        setNotice(null);
        setForm({ ...EMPTY_FORM, objective_id: nextObjectiveId(allItems) });
        setFormOpen(true);
    };

    const openEdit = (item: ObjectiveCatalogueItem) => {
        setEditingId(item.id);
        setIdError(null);
        setError(null);
        setNotice(null);
        const extra = item as ObjectiveCatalogueItem & {
            standards_grounding?: string;
            grounding_tier_flag?: string;
            target?: string;
            notes?: string;
        };
        setForm({
            objective_id: item.id,
            macro_requirement: item.macro_requirement ?? '',
            sub_requirement_label: item.sub_requirement_label ?? '',
            text: item.text ?? '',
            legal_basis: item.legal_basis ?? '',
            assessment_mode: item.assessment_mode || 'Control',
            target: extra.target ?? '',
            standards_grounding: extra.standards_grounding ?? '',
            grounding_tier_flag: extra.grounding_tier_flag ?? '',
            notes: extra.notes ?? '',
        });
        setFormOpen(true);
    };

    const closeForm = () => {
        if (busy) return;
        setFormOpen(false);
        setEditingId(null);
        setIdError(null);
    };

    const saveObjective = async () => {
        const data = {
            objective_id: form.objective_id.trim(),
            macro_requirement: form.macro_requirement.trim(),
            sub_requirement_label: form.sub_requirement_label.trim(),
            text: form.text.trim(),
            legal_basis: form.legal_basis.trim(),
            assessment_mode: form.assessment_mode || 'Control',
            target: form.target.trim(),
            standards_grounding: form.standards_grounding.trim(),
            grounding_tier_flag: form.grounding_tier_flag.trim(),
            notes: form.notes.trim(),
        };
        if (!data.objective_id || !data.macro_requirement || !data.text) {
            setError('ID, macro requirement and text are required.');
            return;
        }
        if (!editingId && allItems.some((c) => c.id.toLowerCase() === data.objective_id.toLowerCase())) {
            setIdError(`ID '${data.objective_id}' already exists in the catalogue.`);
            return;
        }
        setBusy(true);
        setError(null);
        setNotice(null);
        setIdError(null);
        try {
            if (editingId) {
                await updateObjectiveCatalogueItem(pid, editingId, data);
            } else {
                await addObjectiveCatalogueItem(pid, data);
            }
            setFormOpen(false);
            setEditingId(null);
            await load();
            setNotice(
                editingId
                    ? `Objective ${data.objective_id} updated.`
                    : `Objective ${data.objective_id} added.`,
            );
        } catch (e) {
            setError(errorText(e, 'Could not save the objective.'));
        } finally {
            setBusy(false);
        }
    };

    const removeObjective = async (item: ObjectiveCatalogueItem) => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await deleteObjectiveCatalogueItem(pid, item.id);
            await load();
            if (editingId === item.id) {
                setFormOpen(false);
                setEditingId(null);
            }
            setNotice(`Objective ${item.id} deleted.`);
        } catch (e) {
            setError(errorText(e, 'Could not delete the objective.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="assessment-qual-panel assessment-co-panel" aria-label="Objective catalogue">
            <div className="assessment-qual-panel-head">
                <div>
                    <h3 className="assessment-qual-panel-title">Objective catalogue</h3>
                    <p className="assessment-qual-lead">
                        The requirements an AI system has to satisfy, grouped by dimension. The
                        seeded catalogue is read-only; objectives your project adds carry a
                        custom badge and can be edited or deleted here.
                    </p>
                </div>
                <button
                    type="button"
                    className="assessment-qual-btn primary"
                    disabled={busy}
                    onClick={openAdd}
                >
                    Add objective
                </button>
            </div>

            <div className="assessment-co-stats">
                <div className="assessment-co-stat">
                    <span className="assessment-co-stat-v">{allItems.length}</span>
                    <span className="assessment-co-stat-k">Objectives</span>
                </div>
                <div className="assessment-co-stat">
                    <span className="assessment-co-stat-v">{dimensions}</span>
                    <span className="assessment-co-stat-k">Dimensions</span>
                </div>
            </div>

            <div className="assessment-co-toolbar assessment-co-toolbar--stack">
                <div className="assessment-co-field assessment-co-search">
                    <label className="assessment-qual-label" htmlFor="co-objective-search">
                        Search
                    </label>
                    <input
                        id="co-objective-search"
                        type="search"
                        className="assessment-qual-input"
                        aria-label="Search objectives"
                        placeholder="Objective, article, requirement…"
                        value={query}
                        autoComplete="off"
                        onChange={(e) => setQuery(e.target.value)}
                    />
                </div>
                <div className="assessment-co-field">
                    <label className="assessment-qual-label" htmlFor="co-objective-dimension">
                        Dimension
                    </label>
                    <select
                        id="co-objective-dimension"
                        className="assessment-qual-input assessment-qual-select"
                        aria-label="Dimension"
                        value={macroFilter}
                        onChange={(e) => setMacroFilter(e.target.value)}
                    >
                        <option value="">All dimensions</option>
                        {macros.map((m) => (
                            <option key={m} value={m}>
                                {m}
                            </option>
                        ))}
                    </select>
                </div>
            </div>
            <p className="assessment-qual-caption" aria-live="polite">
                {query.trim() || macroFilter
                    ? `Showing ${filtered.length} of ${allItems.length} objectives`
                    : `Showing all ${allItems.length} objectives`}
            </p>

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

            {formOpen && (
                <section
                    className="assessment-qual-section-card assessment-co-form-card"
                    aria-label={editingId ? `Edit objective ${editingId}` : 'Add objective'}
                >
                    <h4 className="assessment-qual-section-heading">
                        {editingId ? `Edit objective ${editingId}` : 'Add a custom objective'}
                    </h4>
                    <div className="assessment-qual-field-grid">
                        <div className="assessment-qual-field">
                            <label className="assessment-qual-label" htmlFor="co-form-id">
                                Objective ID {!editingId && <span className="assessment-co-optional">(suggested)</span>}
                            </label>
                            <input
                                id="co-form-id"
                                className="assessment-qual-input"
                                aria-label="Objective ID"
                                value={form.objective_id}
                                disabled={busy || editingId !== null}
                                onChange={(e) => {
                                    setForm((p) => ({ ...p, objective_id: e.target.value }));
                                    setIdError(null);
                                }}
                            />
                            {idError ? (
                                <span className="assessment-qual-error">{idError}</span>
                            ) : (
                                <span className="assessment-qual-caption">
                                    {editingId
                                        ? 'The ID identifies the objective in mappings and reports.'
                                        : `Suggested: ${nextObjectiveId(allItems)}`}
                                </span>
                            )}
                        </div>
                        <div className="assessment-qual-field">
                            <label className="assessment-qual-label" htmlFor="co-form-macro">
                                Macro requirement
                            </label>
                            <input
                                id="co-form-macro"
                                className="assessment-qual-input"
                                aria-label="Macro requirement"
                                list="assessment-co-macros"
                                placeholder="REQ1 Human Agency and Oversight"
                                value={form.macro_requirement}
                                disabled={busy}
                                onChange={(e) =>
                                    setForm((p) => ({ ...p, macro_requirement: e.target.value }))
                                }
                            />
                            <datalist id="assessment-co-macros">
                                {macros.map((m) => (
                                    <option key={m} value={m} />
                                ))}
                            </datalist>
                        </div>
                        <div className="assessment-qual-field">
                            <label className="assessment-qual-label" htmlFor="co-form-label">
                                Sub-requirement label
                            </label>
                            <input
                                id="co-form-label"
                                className="assessment-qual-input"
                                aria-label="Sub-requirement label"
                                placeholder="Human oversight"
                                value={form.sub_requirement_label}
                                disabled={busy}
                                onChange={(e) =>
                                    setForm((p) => ({ ...p, sub_requirement_label: e.target.value }))
                                }
                            />
                        </div>
                        <div className="assessment-qual-field">
                            <label className="assessment-qual-label" htmlFor="co-form-legal">
                                Legal basis
                            </label>
                            <input
                                id="co-form-legal"
                                className="assessment-qual-input"
                                aria-label="Legal basis"
                                placeholder="AI Act Art. 14"
                                value={form.legal_basis}
                                disabled={busy}
                                onChange={(e) =>
                                    setForm((p) => ({ ...p, legal_basis: e.target.value }))
                                }
                            />
                        </div>
                        <div className="assessment-qual-field">
                            <label className="assessment-qual-label" htmlFor="co-form-mode">
                                Assessment mode
                            </label>
                            <select
                                id="co-form-mode"
                                className="assessment-qual-input assessment-qual-select"
                                aria-label="Assessment mode"
                                value={form.assessment_mode || 'Control'}
                                disabled={busy}
                                onChange={(e) =>
                                    setForm((p) => ({ ...p, assessment_mode: e.target.value }))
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
                        <label className="assessment-qual-label" htmlFor="co-form-text">
                            Objective text
                        </label>
                        <textarea
                            id="co-form-text"
                            className="assessment-qual-input assessment-qual-textarea"
                            aria-label="Objective text"
                            rows={3}
                            placeholder="A state that must hold, e.g. every model change is approved before use."
                            value={form.text}
                            disabled={busy}
                            onChange={(e) => setForm((p) => ({ ...p, text: e.target.value }))}
                        />
                    </div>
                    <details className="assessment-co-details assessment-co-more">
                        <summary>More fields (optional)</summary>
                        <div className="assessment-qual-field-grid">
                            <div className="assessment-qual-field">
                                <label className="assessment-qual-label" htmlFor="co-form-target">
                                    Target
                                </label>
                                <input
                                    id="co-form-target"
                                    className="assessment-qual-input"
                                    aria-label="Target"
                                    placeholder="G, D, M, C, S"
                                    value={form.target}
                                    disabled={busy}
                                    onChange={(e) => setForm((p) => ({ ...p, target: e.target.value }))}
                                />
                            </div>
                            <div className="assessment-qual-field">
                                <label className="assessment-qual-label" htmlFor="co-form-grounding">
                                    Standards grounding
                                </label>
                                <input
                                    id="co-form-grounding"
                                    className="assessment-qual-input"
                                    aria-label="Standards grounding"
                                    placeholder="ISO/IEC 42001 Ann. A.6"
                                    value={form.standards_grounding}
                                    disabled={busy}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, standards_grounding: e.target.value }))
                                    }
                                />
                            </div>
                            <div className="assessment-qual-field">
                                <label className="assessment-qual-label" htmlFor="co-form-tier">
                                    Grounding tier
                                </label>
                                <input
                                    id="co-form-tier"
                                    className="assessment-qual-input"
                                    aria-label="Grounding tier"
                                    placeholder="Tier 3"
                                    value={form.grounding_tier_flag}
                                    disabled={busy}
                                    onChange={(e) =>
                                        setForm((p) => ({ ...p, grounding_tier_flag: e.target.value }))
                                    }
                                />
                            </div>
                            <div className="assessment-qual-field">
                                <label className="assessment-qual-label" htmlFor="co-form-notes">
                                    Notes
                                </label>
                                <input
                                    id="co-form-notes"
                                    className="assessment-qual-input"
                                    aria-label="Notes"
                                    value={form.notes}
                                    disabled={busy}
                                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                                />
                            </div>
                        </div>
                    </details>
                    <div className="assessment-qual-form-actions">
                        <button
                            type="button"
                            className="assessment-qual-btn"
                            disabled={busy}
                            onClick={closeForm}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="assessment-qual-btn primary"
                            disabled={busy}
                            onClick={() => void saveObjective()}
                        >
                            Save objective
                        </button>
                    </div>
                </section>
            )}

            {items === null ? (
                <p className="assessment-qual-hint">Loading the objective catalogue…</p>
            ) : groups.length === 0 ? (
                <div className="assessment-co-empty">
                    <p className="assessment-qual-hint">
                        No objective matches that search.
                    </p>
                </div>
            ) : (
                <div className="assessment-co-groups">
                    {groups.map((group) => (
                        <section key={group.macro} className="assessment-co-group">
                            <div className="assessment-co-macro-head">
                                <span className="assessment-co-id">{macroCode(group.macro)}</span>
                                <h4>{group.macro}</h4>
                                <span className="assessment-qual-caption">
                                    {group.items.length}{' '}
                                    {group.items.length === 1 ? 'objective' : 'objectives'}
                                </span>
                            </div>
                            {group.items.map((item) => (
                                <article key={item.id} className="assessment-co-row">
                                    <div className="assessment-co-row-head">
                                        <span className="assessment-co-id">{item.id}</span>
                                        <strong>{objectiveDisplayName(item)}</strong>
                                        {item.assessment_mode && (
                                            <span className="assessment-qual-field-chip">
                                                {item.assessment_mode}
                                            </span>
                                        )}
                                        {item.custom && (
                                            <span className="assessment-qual-field-chip assessment-co-custom">
                                                custom
                                            </span>
                                        )}
                                    </div>
                                    {item.sub_requirement_label && item.text && (
                                        <p className="assessment-co-text">{item.text}</p>
                                    )}
                                    <dl className="assessment-co-dl assessment-co-dl--inline">
                                        {item.legal_basis && (
                                            <>
                                                <dt>Legal basis</dt>
                                                <dd>{item.legal_basis}</dd>
                                            </>
                                        )}
                                        {item.standards_grounding && (
                                            <>
                                                <dt>Grounding</dt>
                                                <dd>
                                                    {item.standards_grounding}
                                                    {item.grounding_tier_flag
                                                        ? ` · ${item.grounding_tier_flag}`
                                                        : ''}
                                                </dd>
                                            </>
                                        )}
                                    </dl>
                                    {item.custom && (
                                        <div className="assessment-co-row-actions">
                                            <button
                                                type="button"
                                                className="assessment-qual-btn"
                                                aria-label={`Edit ${item.id}`}
                                                disabled={busy}
                                                onClick={() => openEdit(item)}
                                            >
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                className="assessment-qual-btn"
                                                aria-label={`Delete ${item.id}`}
                                                disabled={busy}
                                                onClick={() => void removeObjective(item)}
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    )}
                                </article>
                            ))}
                        </section>
                    ))}
                </div>
            )}
        </section>
    );
}
