import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { usePageTitle } from '../../components/routing/usePageTitle';
import { PrescriptionDetailPanel } from './PrescriptionDetailPanel';

/**
 * The standalone prescription route.
 *
 * The queue reviews a prescription inside its detail panel. This route keeps the
 * deep link working for a shared URL, a notification, or a cold-chain review
 * link. It shows the same panel, in the middle of the page, so there is one
 * verification screen and not two.
 */
export function PrescriptionDetailPage() {
  const { id } = useParams<{ id: string }>();

  // The panel reports its status through the document title once loaded.
  usePageTitle(null);

  return (
    <AppShell title="Prescription">
      <div className="mx-auto max-w-3xl">
        <Link to="/pharmacist" className="text-body text-action hover:underline">
          Back to the prescription queue
        </Link>
        {id ? (
          <div className="panel-surface mt-4 overflow-hidden">
            <PrescriptionDetailPanel
              prescriptionId={id}
              onClose={() => undefined}
              onChanged={() => undefined}
            />
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
