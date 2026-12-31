import ReportPage, {
    GUIDED_REPORT_LAYOUT_TO_DRAFT,
    GUIDED_REPORT_LOOK_DEFAULTS,
} from '../../../pages/ReportPage';

/** Guided Step 4 Report: thin wrapper around the shared report page in the
 *  assessment presentation. Every report capability lives in the shared page. */
export default function GuidedReportPage() {
    return <ReportPage presentation="assessment" />;
}

export { GUIDED_REPORT_LOOK_DEFAULTS, GUIDED_REPORT_LAYOUT_TO_DRAFT };
