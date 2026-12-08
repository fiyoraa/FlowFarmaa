import { CircleAlert, OctagonAlert, ShieldCheck, ShieldQuestion, Snowflake } from 'lucide-react';
import type { PatientAllergy } from '../../api/types';
import { plural } from '../../lib/labels';

export interface LiveSafetyItem {
  drugId: string;
  drugName: string;
  isControlled: boolean;
  requiresColdChain: boolean;
}

export interface LiveSafetyPanelProps {
  patientName: string | null;
  allergies: PatientAllergy[];
  items: LiveSafetyItem[];
}

/**
 * The live safety panel beside the doctor's form, per DESIGN.md section 7.7.
 *
 * It updates as medications are added, so warnings arrive while the doctor is
 * still writing, not after submitting. Each check states its result in words
 * and carries an icon, never colour alone.
 */
export function LiveSafetyPanel({ patientName, allergies, items }: LiveSafetyPanelProps) {
  const allergyMatched = items.filter((item) =>
    allergies.some((allergy) => allergy.drugId === item.drugId),
  );
  const controlled = items.filter((item) => item.isControlled);
  const coldChain = items.filter((item) => item.requiresColdChain);

  const rows: Array<{
    key: string;
    state: 'ok' | 'block' | 'warn' | 'idle';
    label: string;
    detail: string;
  }> = [
    {
      key: 'allergy',
      state: allergyMatched.length === 0 ? (allergies.length > 0 ? 'ok' : 'idle') : 'block',
      label: 'Allergy',
      detail:
        allergyMatched.length > 0
          ? `${allergyMatched.map((item) => item.drugName).join(', ')} conflicts with a recorded allergy. The pharmacist will need an override reason.`
          : allergies.length > 0
            ? `No conflict with the ${plural(allergies.length, 'recorded allergy', 'recorded allergies')}.`
            : 'No allergies are recorded for this patient. Confirm with the patient if you are unsure.',
    },
    {
      key: 'controlled',
      state: controlled.length > 0 ? 'warn' : 'ok',
      label: 'Controlled',
      detail:
        controlled.length > 0
          ? `${controlled.map((item) => item.drugName).join(', ')}. A second pharmacist must approve before dispensing.`
          : 'No controlled drug on this prescription.',
    },
    {
      key: 'cold',
      state: coldChain.length > 0 ? 'warn' : 'idle',
      label: 'Cold chain',
      detail:
        coldChain.length > 0
          ? `${coldChain.map((item) => item.drugName).join(', ')} must stay between 2 and 8 °C until collection.`
          : 'No cold-chain medication on this prescription.',
    },
  ];

  return (
    <section aria-labelledby="live-safety-heading" className="panel-surface p-4">
      <h2 id="live-safety-heading" className="flex items-center gap-2 text-subsection-title text-primary">
        <ShieldCheck aria-hidden="true" className="h-4 w-4" />
        Safety as you write
      </h2>
      <p className="mt-1 text-caption text-tertiary">
        {patientName ? `For ${patientName}.` : 'Choose a patient to begin.'} Updates as you add medications.
      </p>

      <ul className="mt-3 space-y-2">
        {rows.map((row) => {
          const Icon =
            row.state === 'ok'
              ? ShieldCheck
              : row.state === 'block'
                ? OctagonAlert
                : row.state === 'warn'
                  ? row.key === 'cold'
                    ? Snowflake
                    : ShieldQuestion
                  : ShieldQuestion;
          const tone =
            row.state === 'ok'
              ? 'text-ok'
              : row.state === 'block'
                ? 'text-danger'
                : row.state === 'warn'
                  ? 'text-warn'
                  : 'text-tertiary';
          return (
            <li
              key={row.key}
              className={[
                'rounded-control border p-2.5',
                row.state === 'block'
                  ? 'border-danger bg-danger-subtle'
                  : row.state === 'warn'
                    ? 'border-warn bg-warn-subtle'
                    : 'border-border bg-surface-panel',
              ].join(' ')}
            >
              <p className={['flex items-center gap-1.5 text-body font-medium', tone].join(' ')}>
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                {row.label}
              </p>
              <p className="mt-0.5 text-caption text-secondary">{row.detail}</p>
            </li>
          );
        })}
      </ul>

      {items.length === 0 ? (
        <p className="mt-3 flex items-center gap-2 text-caption text-tertiary">
          <CircleAlert aria-hidden="true" className="h-3.5 w-3.5" />
          Warnings appear here the moment a medication is added.
        </p>
      ) : null}

      {allergyMatched.length > 0 ? (
        <p className="mt-3 flex items-start gap-2 text-caption text-danger">
          <OctagonAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          You can still submit, but the pharmacy cannot dispense without a recorded override reason.
        </p>
      ) : null}

      <p className="mt-3 flex items-center gap-1.5 border-t border-border pt-3 text-caption text-tertiary">
        <Snowflake aria-hidden="true" className="h-3.5 w-3.5" />
        Interaction checks run in the pharmacy before verification.
      </p>
    </section>
  );
}
