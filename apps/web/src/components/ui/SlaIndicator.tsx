import { SlaMeter, type SlaMeterProps } from './SlaMeter';

export type SlaIndicatorProps = SlaMeterProps;

/**
 * Elapsed time against target, stated in text: "72 min, 42 over target".
 *
 * Kept as the historic name used by the pharmacist screens; it now renders the
 * SLA meter from DESIGN.md section 4.4 so the bar, the tick, and the text can
 * never disagree.
 */
export function SlaIndicator(props: SlaIndicatorProps) {
  return <SlaMeter {...props} />;
}
