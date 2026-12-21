import type { ReactNode } from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import './AppCard.css';

/**
 * A grid card following DESIGN.md section 4: stretches to its cell, title and
 * body on top, chips/actions pinned to the bottom row.
 * `active` picks the enabled/selected surface (gradient-card); otherwise the
 * default surface (plugins-card).
 *
 * Most cards share the same header shape — a leading `icon`, the `title` and
 * right-aligned `actions` icons — and pass body content as children plus
 * status `footer` chips. `header` overrides that standard header for cards
 * with a custom layout (catalogue cards).
 */
export default function AppCard({
    active = false,
    theme,
    onClick,
    icon,
    title,
    titleTooltip,
    truncateTitle = true,
    actions,
    header,
    footer,
    children,
}: {
    active?: boolean;
    theme?: 'catalogue';
    onClick?: () => void;
    /** leading icon, left of the title in the standard header */
    icon?: ReactNode;
    /** card title in the standard header */
    title?: ReactNode;
    /** tooltip wrapping the title (e.g. a long identifier) */
    titleTooltip?: string;
    /** truncate an overflowing title with an ellipsis; false keeps the whole text (wraps) */
    truncateTitle?: boolean;
    /** right-aligned action icons in the standard header */
    actions?: ReactNode;
    /** fully-custom header; takes precedence over icon/title/actions */
    header?: ReactNode;
    footer?: ReactNode;
    children?: ReactNode;
}) {
    const catalogueTheme = theme === 'catalogue';
    const surface = catalogueTheme
        ? `catalogue-card${active ? ' is-enabled' : ''}`
        : active
          ? 'gradient-card'
          : 'plugins-card';
    const titleClassName = `app-card-title${truncateTitle ? '' : ' app-card-title--wrap'}`;
    const titleTag = title !== undefined ? (
        <Typography variant="subtitle1" className={titleClassName} noWrap={truncateTitle}>
            {title}
        </Typography>
    ) : null;
    const standardHeader =
        icon !== undefined || title !== undefined || actions !== undefined ? (
            <div className="app-card-header">
                {icon !== undefined && <span className="app-card-icon">{icon}</span>}
                {titleTag &&
                    (titleTooltip ? (
                        <Tooltip title={titleTooltip} placement="top">
                            {titleTag}
                        </Tooltip>
                    ) : (
                        titleTag
                    ))}
                {actions !== undefined && (
                    <span className="app-card-actions" onClick={(e) => e.stopPropagation()}>
                        {actions}
                    </span>
                )}
            </div>
        ) : null;
    return (
        <Card
            variant="outlined"
            className={`app-card ${surface}${onClick ? ' app-card--clickable' : ''}`}
            onClick={onClick}
            role={onClick ? 'button' : undefined}
            tabIndex={onClick ? 0 : undefined}
            onKeyDown={onClick ? (event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onClick();
                }
            } : undefined}
        >
            <CardContent className="app-card-content">
                {header ?? standardHeader}
                {children}
                {footer && <div className="app-card-footer">{footer}</div>}
            </CardContent>
        </Card>
    );
}
