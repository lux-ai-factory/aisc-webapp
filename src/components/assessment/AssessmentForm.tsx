/**
 * Shared assessment-look form primitives used by the guided Qualification form
 * and the guided Checklists / answer form. Presentation only: the same
 * `.assessment-qual-*` classes and markup so both forms look and behave alike.
 */
import type { ReactNode } from 'react';
import type { SelectOption } from '../../data/annexIvForm';
import { SCORE_LABELS } from '../../lib/checklists';

export function AssessmentFieldTags({
    citation,
    optional,
}: {
    citation?: string | null;
    optional?: string | null;
}) {
    if (!citation && !optional) return null;
    return (
        <span className="assessment-qual-tags">
            {citation && (
                <span className="assessment-qual-field-chip assessment-qual-field-chip--cite">
                    {citation}
                </span>
            )}
            {optional && (
                <span className="assessment-qual-field-chip assessment-qual-field-chip--optional">
                    {optional}
                </span>
            )}
        </span>
    );
}

export function AssessmentSelect({
    id,
    name,
    value,
    onChange,
    options,
    ariaLabel,
    required,
    disabled,
}: {
    id?: string;
    name?: string;
    value: string;
    onChange: (value: string) => void;
    options: SelectOption[] | undefined;
    ariaLabel?: string;
    required?: boolean;
    disabled?: boolean;
}) {
    const groups: Array<{ name: string | null; items: SelectOption[] }> = [];
    for (const opt of options ?? []) {
        const group = opt.group ?? null;
        const last = groups[groups.length - 1];
        if (last && last.name === group) last.items.push(opt);
        else groups.push({ name: group, items: [opt] });
    }
    const option = (o: SelectOption) => (
        <option key={o.value} value={o.value} disabled={o.disabled} title={o.title}>
            {o.label ?? o.value}
        </option>
    );
    return (
        <select
            id={id}
            name={name}
            className="assessment-qual-input assessment-qual-select"
            value={value}
            aria-label={ariaLabel}
            required={required}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
        >
            {groups.map((g, i) =>
                g.name ? (
                    <optgroup key={`${g.name}-${i}`} label={g.name}>
                        {g.items.map(option)}
                    </optgroup>
                ) : (
                    g.items.map(option)
                ),
            )}
        </select>
    );
}

export function AssessmentCarouselNav({
    index,
    total,
    onChange,
    countText,
    itemLabel,
}: {
    index: number;
    total: number;
    onChange: (index: number) => void;
    countText: string;
    itemLabel: (index: number) => string;
}) {
    if (total <= 1) return null;
    return (
        <div className="assessment-qual-carousel-nav">
            <button
                type="button"
                className="assessment-qual-carousel-btn assessment-qual-carousel-prev"
                disabled={index === 0}
                onClick={() => onChange(index - 1)}
            >
                ‹ Previous
            </button>
            <div className="assessment-qual-carousel-dots">
                {Array.from({ length: total }, (_, i) => (
                    <button
                        key={i}
                        type="button"
                        aria-label={itemLabel(i)}
                        aria-current={i === index ? 'step' : undefined}
                        className={`assessment-qual-carousel-dot${i === index ? ' is-active' : ''}`}
                        onClick={() => onChange(i)}
                    >
                        {i + 1}
                    </button>
                ))}
            </div>
            <span className="assessment-qual-carousel-count">{countText}</span>
            <button
                type="button"
                className="assessment-qual-carousel-btn assessment-qual-carousel-next"
                disabled={index === total - 1}
                onClick={() => onChange(index + 1)}
            >
                Next ›
            </button>
        </div>
    );
}

export function AssessmentToggleChips({
    options,
    selected,
    onToggle,
}: {
    options: SelectOption[];
    selected: string[];
    onToggle: (value: string) => void;
}) {
    return (
        <div className="assessment-qual-chips">
            {options.map((o) => {
                const active = selected.includes(o.value);
                return (
                    <button
                        key={o.value}
                        type="button"
                        title={o.title}
                        aria-pressed={active}
                        className={`assessment-qual-chip-toggle${active ? ' is-selected' : ''}`}
                        onClick={() => onToggle(o.value)}
                    >
                        {o.label ?? o.value}
                    </button>
                );
            })}
        </div>
    );
}

export function AssessmentField({
    label,
    htmlFor,
    citation,
    optional,
    help,
    children,
    className,
}: {
    label?: ReactNode;
    htmlFor?: string;
    citation?: string | null;
    optional?: string | null;
    help?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <div className={`assessment-qual-field${className ? ` ${className}` : ''}`}>
            {label !== undefined && (
                <label className="assessment-qual-label" htmlFor={htmlFor}>
                    {label}
                    <AssessmentFieldTags citation={citation} optional={optional} />
                </label>
            )}
            {help && <span className="assessment-qual-help">{help}</span>}
            {children}
        </div>
    );
}

export function AssessmentTextInput({
    id,
    name,
    type = 'text',
    value,
    onChange,
    ariaLabel,
    placeholder,
    required,
    disabled,
    maxLength,
    autoComplete,
}: {
    id?: string;
    name?: string;
    type?: string;
    value: string;
    onChange: (value: string) => void;
    ariaLabel?: string;
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    maxLength?: number;
    autoComplete?: string;
}) {
    return (
        <input
            id={id}
            name={name}
            type={type}
            className="assessment-qual-input"
            value={value}
            aria-label={ariaLabel}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            maxLength={maxLength}
            autoComplete={autoComplete}
            onChange={(e) => onChange(e.target.value)}
        />
    );
}

export function AssessmentTextArea({
    id,
    name,
    value,
    onChange,
    ariaLabel,
    placeholder,
    rows,
    required,
    disabled,
    maxLength,
}: {
    id?: string;
    name?: string;
    value: string;
    onChange: (value: string) => void;
    ariaLabel?: string;
    placeholder?: string;
    rows?: number;
    required?: boolean;
    disabled?: boolean;
    maxLength?: number;
}) {
    return (
        <textarea
            id={id}
            name={name}
            className="assessment-qual-input assessment-qual-textarea"
            value={value}
            aria-label={ariaLabel}
            placeholder={placeholder}
            rows={rows}
            required={required}
            disabled={disabled}
            maxLength={maxLength}
            onChange={(e) => onChange(e.target.value)}
        />
    );
}

export function AssessmentFormSection({
    id,
    title,
    citation,
    optional,
    help,
    children,
    className,
}: {
    id?: string;
    title: ReactNode;
    citation?: string | null;
    optional?: string | null;
    help?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section
            className={`assessment-qual-section-card${className ? ` ${className}` : ''}`}
            id={id}
        >
            <h2 className="assessment-qual-section-heading">
                {title}
                <AssessmentFieldTags citation={citation} optional={optional} />
            </h2>
            {help && <p className="assessment-qual-section-help">{help}</p>}
            {children}
        </section>
    );
}

export function AssessmentButton({
    children,
    variant,
    type = 'button',
    disabled,
    onClick,
    className,
    title,
    ariaLabel,
}: {
    children: ReactNode;
    variant?: 'primary' | 'ghost';
    type?: 'button' | 'submit';
    disabled?: boolean;
    onClick?: () => void;
    className?: string;
    title?: string;
    ariaLabel?: string;
}) {
    const classes = ['assessment-qual-btn'];
    if (variant && variant !== 'ghost') classes.push(variant);
    if (variant === 'ghost') classes.push('ghost');
    if (className) classes.push(className);
    return (
        <button
            type={type}
            className={classes.join(' ')}
            disabled={disabled}
            onClick={onClick}
            title={title}
            aria-label={ariaLabel}
        >
            {children}
        </button>
    );
}

export function AssessmentFormActions({ children }: { children: ReactNode }) {
    return <div className="assessment-qual-form-actions">{children}</div>;
}

/** A reusable 1-5 maturity/readiness radio scale plus "No score". */
export function AssessmentMaturityScale({
    name,
    value,
    onChange,
    disabled,
    ariaLabel,
}: {
    name: string;
    value: number | null;
    onChange: (value: number | null) => void;
    disabled?: boolean;
    ariaLabel?: string;
}) {
    const option = (score: number | null, label: string, num: string) => (
        <label
            key={score ?? 'none'}
            className={`assessment-maturity-option${
                value === score ? ' is-selected' : ''
            }${score === null ? ' assessment-maturity-option--none' : ''}`}
        >
            <input
                type="radio"
                name={name}
                value={score === null ? '' : String(score)}
                checked={value === score}
                disabled={disabled}
                aria-label={score === null ? 'No score' : `Score ${score}: ${label}`}
                onChange={() => onChange(score)}
            />
            <span className="assessment-maturity-num">{num}</span>
            <span className="assessment-maturity-label">{label}</span>
        </label>
    );
    return (
        <div
            className="assessment-maturity-scale"
            role="radiogroup"
            aria-label={ariaLabel ?? name}
        >
            {([1, 2, 3, 4, 5] as const).map((n) =>
                option(n, SCORE_LABELS[n], String(n)),
            )}
            {option(null, 'No score', '—')}
        </div>
    );
}
