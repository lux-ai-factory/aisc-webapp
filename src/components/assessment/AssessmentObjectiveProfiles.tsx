/**
 * Objective profiles (assessment look): the choice of objectives an assessment
 * works with. Switch between the two built-in profiles, edit the project's own
 * selected objectives (and their priority/key flags), or take the objectives of
 * a published custom objective set. There is one editable project profile, as
 * the backend models it; built-in profiles are presets over it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useProject } from '../../context/ProjectContext';
import {
    applyObjectiveSet,
    chooseBuiltinProfile,
    getObjectiveProfile,
    getObjectivesMatrix,
    listObjectiveCatalogue,
    listObjectiveProfiles,
    listObjectiveSets,
    setObjectiveProfile,
    type BuiltinProfile,
    type BuiltinProfiles,
    type ObjectiveCatalogueItem,
    type ObjectiveProfile,
    type ObjectiveSet,
    type ObjectivePriority,
} from '../../lib/qualification';
import {
    errorText,
    groupByMacro,
    objectiveDisplayName,
} from './controlObjectivesUi';

type ProfilesData = {
    catalogue: ObjectiveCatalogueItem[];
    info: BuiltinProfiles;
    profile: ObjectiveProfile | null;
    priorities: ObjectivePriority[];
    sets: ObjectiveSet[];
};

async function dataFrom(pid: string): Promise<ProfilesData> {
    const [catalogue, info, profile, matrix, sets] = await Promise.all([
        listObjectiveCatalogue(pid),
        listObjectiveProfiles(pid),
        getObjectiveProfile(pid),
        getObjectivesMatrix(pid).catch(() => ({ priorities: [] as ObjectivePriority[] })),
        listObjectiveSets(pid).catch(() => [] as ObjectiveSet[]),
    ]);
    return { catalogue, info, profile, priorities: matrix.priorities ?? [], sets };
}

export default function AssessmentObjectiveProfiles() {
    const { projectUUID, projectName } = useProject();
    const pid = projectUUID ?? '';
    const { project_name } = useParams<{ project_name: string }>();
    const basePath = `/projects/${project_name ?? projectName ?? ''}/control-objectives`;

    const [catalogue, setCatalogue] = useState<ObjectiveCatalogueItem[]>([]);
    const [info, setInfo] = useState<BuiltinProfiles | null>(null);
    const [profile, setProfile] = useState<ObjectiveProfile | null>(null);
    const [priorities, setPriorities] = useState<ObjectivePriority[]>([]);
    const [sets, setSets] = useState<ObjectiveSet[]>([]);
    const [selectedDraft, setSelectedDraft] = useState<string[]>([]);
    const [keyDraft, setKeyDraft] = useState<string[]>([]);
    const [filterText, setFilterText] = useState('');
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const load = useCallback(
        async (resetDrafts = true) => {
            if (!pid) return;
            try {
                const data = await dataFrom(pid);
                setCatalogue(data.catalogue);
                setInfo(data.info);
                setProfile(data.profile);
                setPriorities(data.priorities);
                setSets(data.sets);
                if (resetDrafts) {
                    setSelectedDraft(data.profile?.objectives ?? data.info.selected ?? []);
                    setKeyDraft(data.profile?.key_objectives ?? []);
                }
            } catch (e) {
                setError(errorText(e, 'Could not load the objective profile.'));
            }
        },
        [pid],
    );

    useEffect(() => {
        if (!pid) return;
        let cancelled = false;
        setLoading(true);
        setError(null);
        setNotice(null);
        setFilterText('');
        setSelectedDraft([]);
        setKeyDraft([]);
        void load(true).finally(() => {
            if (!cancelled) setLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, [pid, load]);

    const priorityById = useMemo(
        () => new Map(priorities.map((p) => [p.objective_id, p])),
        [priorities],
    );
    const currentIsCustom = Boolean(profile && !profile.profile_key);
    const currentName = currentIsCustom
        ? profile?.name || 'Custom selection'
        : info?.current_name || info?.current || 'Default';

    const filteredCatalogue = useMemo(() => {
        const q = filterText.trim().toLowerCase();
        if (!q) return catalogue;
        return catalogue.filter((c) =>
            [c.id, c.sub_requirement_label, c.text, c.macro_requirement, c.legal_basis]
                .join(' ')
                .toLowerCase()
                .includes(q),
        );
    }, [catalogue, filterText]);
    const groups = useMemo(() => groupByMacro(filteredCatalogue), [filteredCatalogue]);

    if (!pid) {
        return <p className="assessment-qual-hint">Select a project to open the objective profiles.</p>;
    }

    const toggleSelected = (id: string, checked: boolean) => {
        setSelectedDraft((prev) =>
            checked ? [...prev.filter((x) => x !== id), id] : prev.filter((x) => x !== id),
        );
        if (!checked) setKeyDraft((prev) => prev.filter((x) => x !== id));
    };

    const toggleKey = (id: string, checked: boolean) => {
        setKeyDraft((prev) =>
            checked ? [...prev.filter((x) => x !== id), id] : prev.filter((x) => x !== id),
        );
    };

    const switchBuiltin = async (preset: BuiltinProfile) => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await chooseBuiltinProfile(pid, preset.key, preset.name);
            await load(true);
            setNotice(`Profile switched to ${preset.name}.`);
        } catch (e) {
            setError(errorText(e, 'Could not switch the profile.'));
        } finally {
            setBusy(false);
        }
    };

    const saveSelection = async () => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await setObjectiveProfile(pid, {
                name: profile?.profile_key ? '' : (profile?.name ?? ''),
                profile_key: '',
                objectives: selectedDraft,
                key_objectives: keyDraft.filter((id) => selectedDraft.includes(id)),
            });
            await load(true);
            setNotice('Objectives saved.');
        } catch (e) {
            setError(errorText(e, 'Could not save the objectives.'));
        } finally {
            setBusy(false);
        }
    };

    const useSetObjectives = async (set: ObjectiveSet) => {
        if (set.published_version == null) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const applied = await applyObjectiveSet(pid, set.pid, set.published_version);
            const published = set.versions.find((v) => v.number === set.published_version);
            const objectives =
                applied.objectives.length > 0
                    ? applied.objectives
                    : (published?.objectives.map((r) => r.objective_id) ?? []);
            await setObjectiveProfile(pid, { objectives, key_objectives: [] });
            await load(true);
            setNotice(`Objectives from ${set.name} applied.`);
        } catch (e) {
            setError(errorText(e, 'Could not use the set objectives.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="assessment-co-page-content">
            <section className="assessment-qual-panel assessment-co-panel" aria-label="Objective profiles">
                <h3 className="assessment-qual-panel-title">Objective profiles</h3>
                <p className="assessment-qual-lead">
                    A profile is the choice of control objectives an assessment works with. Start
                    from a built-in preset, edit the selected objectives and their priorities, or
                    use the objectives of a published custom objective set. A project keeps one
                    profile, edited in place.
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

                {loading ? (
                    <p className="assessment-qual-hint">Loading the objective profile…</p>
                ) : (
                    <>
                        <div className="assessment-co-current">
                            <div>
                                <span className="assessment-co-context-k">Current profile</span>
                                <strong>{currentName}</strong>
                                {currentIsCustom && (
                                    <span className="assessment-qual-field-chip assessment-co-custom">
                                        Custom
                                    </span>
                                )}
                            </div>
                            <span className="assessment-qual-caption">
                                {selectedDraft.length} of {catalogue.length} objectives selected ·{' '}
                                {keyDraft.length} priority{' '}
                                {keyDraft.length === 1 ? 'objective' : 'objectives'}
                            </span>
                        </div>

                        <h4 className="assessment-qual-section-heading">Built-in profiles</h4>
                        <div className="assessment-co-profile-grid">
                            {(info?.profiles ?? []).map((preset) => {
                                const active = !currentIsCustom && info?.current === preset.key;
                                return (
                                    <article
                                        key={preset.key}
                                        className={`assessment-co-profile-card${
                                            active ? ' is-current' : ''
                                        }`}
                                    >
                                        <div className="assessment-co-row-head">
                                            <strong>{preset.name}</strong>
                                            <span className="assessment-qual-field-chip">
                                                {preset.objectives.length} objectives
                                            </span>
                                            {active && (
                                                <span className="assessment-qual-field-chip">
                                                    Current
                                                </span>
                                            )}
                                        </div>
                                        {preset.description && (
                                            <p className="assessment-qual-hint">{preset.description}</p>
                                        )}
                                        <button
                                            type="button"
                                            className="assessment-qual-btn"
                                            disabled={busy || active}
                                            onClick={() => void switchBuiltin(preset)}
                                        >
                                            {active ? 'Current profile' : `Use ${preset.name}`}
                                        </button>
                                    </article>
                                );
                            })}
                        </div>

                        <h4 className="assessment-qual-section-heading">
                            Edit the project&apos;s objectives{' '}
                            <span className="assessment-qual-caption">
                                {selectedDraft.length} selected
                            </span>
                        </h4>
                        <div className="assessment-co-toolbar assessment-co-toolbar--stack">
                            <div className="assessment-co-field assessment-co-search">
                                <label className="assessment-qual-label" htmlFor="co-profile-filter">
                                    Filter objectives
                                </label>
                                <input
                                    id="co-profile-filter"
                                    type="search"
                                    className="assessment-qual-input"
                                    aria-label="Filter objectives"
                                    placeholder="Objective, label, dimension…"
                                    value={filterText}
                                    autoComplete="off"
                                    onChange={(e) => setFilterText(e.target.value)}
                                />
                            </div>
                            <span className="assessment-qual-caption">
                                Tick the objectives to include; tick Priority to mark a key
                                objective. Saving clears the built-in preset to a custom selection.
                            </span>
                        </div>

                        {groups.length === 0 ? (
                            <p className="assessment-qual-hint">No objective matches that filter.</p>
                        ) : (
                            <div className="assessment-co-groups">
                                {groups.map((group) => (
                                    <fieldset key={group.macro} className="assessment-co-fieldset">
                                        <legend className="assessment-co-macro-head">
                                            <span className="assessment-co-id">{group.macro}</span>
                                            <span className="assessment-qual-caption">
                                                {group.items.length}{' '}
                                                {group.items.length === 1
                                                    ? 'objective'
                                                    : 'objectives'}
                                            </span>
                                        </legend>
                                        {group.items.map((item) => {
                                            const selected = selectedDraft.includes(item.id);
                                            const key =
                                                keyDraft.includes(item.id) ||
                                                Boolean(priorityById.get(item.id)?.key);
                                            return (
                                                <div
                                                    key={item.id}
                                                    className={`assessment-co-pick${
                                                        selected ? ' is-selected' : ''
                                                    }`}
                                                >
                                                    <div className="assessment-co-pick-main">
                                                        <label className="assessment-co-check">
                                                            <input
                                                                type="checkbox"
                                                                aria-label={`Select ${item.id}`}
                                                                checked={selected}
                                                                disabled={busy}
                                                                onChange={(e) =>
                                                                    toggleSelected(
                                                                        item.id,
                                                                        e.target.checked,
                                                                    )
                                                                }
                                                            />
                                                            <span className="assessment-co-id">
                                                                {item.id}
                                                            </span>
                                                            <span className="assessment-co-pick-name">
                                                                {objectiveDisplayName(item)}
                                                            </span>
                                                        </label>
                                                        {key && (
                                                            <span className="assessment-co-key-badge">
                                                                key
                                                            </span>
                                                        )}
                                                        <label className="assessment-co-key-toggle">
                                                            <input
                                                                type="checkbox"
                                                                aria-label={`Priority ${item.id}`}
                                                                checked={keyDraft.includes(item.id)}
                                                                disabled={busy || !selected}
                                                                onChange={(e) =>
                                                                    toggleKey(
                                                                        item.id,
                                                                        e.target.checked,
                                                                    )
                                                                }
                                                            />
                                                            Priority
                                                        </label>
                                                    </div>
                                                    {item.sub_requirement_label && item.text && (
                                                        <p className="assessment-co-pick-text">
                                                            {item.text}
                                                        </p>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </fieldset>
                                ))}
                            </div>
                        )}

                        <div className="assessment-qual-form-actions">
                            <span className="assessment-qual-caption">
                                {keyDraft.length} priority of {selectedDraft.length} selected
                            </span>
                            <button
                                type="button"
                                className="assessment-qual-btn primary"
                                disabled={busy}
                                onClick={() => void saveSelection()}
                            >
                                Save objectives
                            </button>
                        </div>

                        <h4 className="assessment-qual-section-heading">
                            Published custom objective sets
                        </h4>
                        <p className="assessment-qual-hint">
                            Use a published set&apos;s objectives as this project&apos;s selection.{' '}
                            <Link to={`${basePath}/sets`}>Manage custom objective sets</Link>.
                        </p>
                        {sets.length === 0 ? (
                            <p className="assessment-qual-hint">
                                No custom objective set yet. Create and publish one on Custom
                                objective sets to use it here.
                            </p>
                        ) : (
                            <div className="assessment-co-set-list">
                                {sets.map((set) => {
                                    const published = set.published_version != null;
                                    const publishedVersion = published
                                        ? set.versions.find(
                                              (v) => v.number === set.published_version,
                                          )
                                        : undefined;
                                    const count = publishedVersion
                                        ? publishedVersion.objectives.length
                                        : set.draft.length;
                                    return (
                                        <article key={set.pid} className="assessment-co-row">
                                            <div className="assessment-co-row-head">
                                                <span className="assessment-co-id">
                                                    {set.code_prefix}
                                                </span>
                                                <strong>{set.name}</strong>
                                                {published ? (
                                                    <span className="assessment-qual-field-chip">
                                                        Version {set.published_version}
                                                    </span>
                                                ) : (
                                                    <span className="assessment-qual-field-chip">
                                                        Not published yet
                                                    </span>
                                                )}
                                            </div>
                                            <p className="assessment-qual-caption">
                                                {count} {count === 1 ? 'objective' : 'objectives'}
                                                {published
                                                    ? ''
                                                    : ' — publish a version before using it'}
                                            </p>
                                            <div className="assessment-co-row-actions">
                                                <button
                                                    type="button"
                                                    className="assessment-qual-btn"
                                                    disabled={busy || !published}
                                                    onClick={() => void useSetObjectives(set)}
                                                >
                                                    Use this set&apos;s objectives
                                                </button>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </>
                )}
            </section>
        </div>
    );
}
