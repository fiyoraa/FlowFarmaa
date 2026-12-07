import { Snowflake } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { isSandboxMode } from '../../api/client';
import { triggerSandboxFridgeExcursion } from '../../api/demo-sandbox';
import { Button } from './Button';

/**
 * The one simulation control in the app. It appears on Analytics and Cold chain
 * only, never in a page banner. Outside the static demo it renders nothing.
 */
export function SimulateFridgeFailure({ variant = 'secondary' }: { variant?: 'secondary' | 'tertiary' }) {
  const queryClient = useQueryClient();

  if (!isSandboxMode()) return null;

  return (
    <Button
      level={variant}
      icon={<Snowflake aria-hidden="true" className="h-4 w-4" />}
      onClick={() => {
        triggerSandboxFridgeExcursion();
        void queryClient.invalidateQueries();
      }}
    >
      Simulate fridge failure
    </Button>
  );
}
