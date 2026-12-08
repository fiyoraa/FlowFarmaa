import { Moon, Pill, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { FormField, TextInput } from '../../components/ui/FormField';
import { InlineBanner } from '../../components/ui/InlineBanner';
import { ErrorAlert } from '../../components/ui/StateFeedback';
import { getHomeRouteForRole, useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { DEMO_ACCOUNT_PRESETS, type DemoAccountPreset } from './demo-accounts';
import { InstrumentMotif } from './InstrumentMotif';

/** The role order, and one sentence describing what each role does here. */
const DEMO_GROUPS = [
  { role: 'PHARMACIST' as const, heading: 'Pharmacist', note: 'Verify, prepare, and dispense.' },
  { role: 'PHARMACY_ADMIN' as const, heading: 'Pharmacy admin', note: 'Stock, slots, and cold chain.' },
  { role: 'DOCTOR' as const, heading: 'Doctor', note: 'Write prescriptions.' },
  { role: 'PATIENT' as const, heading: 'Patient', note: 'Track and collect.' },
];

export function LoginPage() {
  const { user, isAuthenticated, login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated && user) {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  const fillDemo = (preset: DemoAccountPreset) => {
    setEmail(preset.email);
    setPassword(preset.password);
    setSelectedEmail(preset.email);
    setValidationError(null);
    setSubmitError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    setSubmitError(null);

    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setValidationError('Enter an email address in the form name@hospital.test.');
      return;
    }
    if (!password) {
      setValidationError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const signedIn = await login(trimmed, password);
      navigate(from || getHomeRouteForRole(signedIn.role), { replace: true });
    } catch (error) {
      setSubmitError(error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Sign-in area: the form first, then the demo accounts as the main element. */}
      <div className="flex flex-1 flex-col px-4 py-6 sm:px-6 lg:overflow-y-auto lg:px-12 lg:py-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-control bg-action text-action-contrast">
              <Pill aria-hidden="true" className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-condensed text-emphasis text-primary">FlowFarmaa</span>
              <span className="block text-caption text-tertiary">Outpatient pharmacy</span>
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="rounded-control border border-border p-2 text-secondary hover:bg-surface-subtle"
          >
            {isDark ? <Sun aria-hidden="true" className="h-4 w-4" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
          </button>
        </div>

        <div className="mx-auto w-full max-w-xl flex-1 py-8">
          <h1 className="font-condensed text-page-title text-primary">Sign in</h1>
          <p className="mt-1 text-body text-secondary">
            A hospital outpatient pharmacy with a cold chain. Pick a demo account to open one role.
          </p>

          <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-5 space-y-4">
            {validationError ? <InlineBanner family="danger">{validationError}</InlineBanner> : null}
            <ErrorAlert error={submitError} />

            <FormField label="Email address" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@flowfarmaa.test"
                  aria-invalid={validationError ? true : undefined}
                />
              )}
            </FormField>

            <FormField label="Password" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="DemoPass123!"
                />
              )}
            </FormField>

            <Button type="submit" level="primary" size="touch" className="w-full" loading={submitting} loadingLabel="Signing in">
              Sign in
            </Button>
          </form>

          <section aria-labelledby="demo-accounts-heading" className="mt-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="demo-accounts-heading" className="text-section-title text-primary">
                Demo accounts
              </h2>
              <p className="text-caption text-tertiary">
                Every account uses the password{' '}
                <span className="font-mono text-secondary">DemoPass123!</span>
              </p>
            </div>
            <p className="mt-1 text-caption text-secondary">Click an account to fill the form.</p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {DEMO_GROUPS.map((group) => {
                const presets = DEMO_ACCOUNT_PRESETS.filter((preset) => preset.role === group.role);
                if (presets.length === 0) return null;
                return (
                  <div key={group.role}>
                    <h3 className="text-subsection-title text-primary">{group.heading}</h3>
                    <p className="text-caption text-tertiary">{group.note}</p>
                    <ul className="mt-2 divide-y divide-border overflow-hidden rounded-panel border border-border bg-surface-panel">
                      {presets.map((preset) => {
                        const selected = selectedEmail === preset.email;
                        return (
                          <li key={preset.email}>
                            <button
                              type="button"
                              onClick={() => fillDemo(preset)}
                              aria-pressed={selected}
                              className={[
                                'flex min-h-[44px] w-full items-center justify-between gap-3 px-3 py-2 text-left',
                                'transition-colors duration-fast ease-out-token',
                                selected ? 'bg-action-subtle' : 'hover:bg-surface-subtle',
                              ].join(' ')}
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-body font-medium text-primary">{preset.name}</span>
                                <span className="block text-caption text-tertiary">{preset.note}</span>
                              </span>
                              <span className="shrink-0 font-mono text-caption text-secondary">{preset.scope}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>

          <p className="mt-6 border-t border-border pt-4 text-caption text-tertiary">
            Demo only. All people, prescriptions, and stock in this app are fictional and it must not be used for real
            clinical decisions.
          </p>

          <p className="mt-2 text-caption text-secondary">
            New patient?{' '}
            <Link to="/register" className="font-medium text-action hover:underline">
              Register a patient account
            </Link>
          </p>
        </div>
      </div>

      {/* Brand panel: ink, a thermal strip and trace as a quiet instrument motif. */}
      <aside className="hidden w-[42%] max-w-xl flex-col justify-between bg-sidebar-gradient p-10 lg:flex">
        <div>
          <p className="font-condensed text-figure text-ink-text">FlowFarmaa</p>
          <p className="mt-2 max-w-sm text-body text-ink-muted">
            Outpatient prescriptions, stock, and cold chain in one calm workspace.
          </p>
        </div>
        <InstrumentMotif />
        <p className="max-w-sm text-caption text-ink-muted">
          Every reading, reservation, and dispense is recorded. Nothing changes stock without a ledger entry.
        </p>
      </aside>
    </div>
  );
}
