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
    <div className="min-h-screen bg-surface-page px-4 py-6 text-body text-primary sm:px-6">
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex items-center justify-between lg:col-span-2">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-control bg-accent text-accent-contrast">
              <Pill aria-hidden="true" className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-emphasis text-primary">FlowFarmaa</span>
              <span className="block text-caption text-tertiary">Outpatient pharmacy</span>
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="rounded-control border border-border p-2 text-secondary hover:bg-surface-subtle"
          >
            {isDark ? (
              <Sun aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Moon aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>

        <section className="rounded-panel border border-border bg-surface-panel p-4 sm:p-6">
          <h1 className="text-page-title text-primary">Sign in</h1>
          <p className="mt-1 text-body text-secondary">
            Use a demo account to open the pharmacy as a pharmacist, admin, doctor, or patient.
          </p>

          <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-4 space-y-4">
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

            <Button
              type="submit"
              level="primary"
              size="touch"
              className="w-full"
              loading={submitting}
              loadingLabel="Signing in"
            >
              Sign in
            </Button>
          </form>

          <p className="mt-4 border-t border-border pt-4 text-caption text-tertiary">
            Demo only. All people, prescriptions, and stock in this app are fictional and it must not
            be used for real clinical decisions.
          </p>

          <p className="mt-2 text-caption text-secondary">
            New patient?{' '}
            <Link to="/register" className="font-medium text-accent hover:underline">
              Register a patient account
            </Link>
          </p>
        </section>

        <section aria-labelledby="demo-accounts-heading" className="rounded-panel border border-border bg-surface-panel p-4 sm:p-6">
          <h2 id="demo-accounts-heading" className="text-section-title text-primary">
            Demo accounts
          </h2>
          <p className="mt-1 text-caption text-secondary">
            Click one to fill the form. Every account uses the password{' '}
            <span className="font-mono text-primary">DemoPass123!</span>
          </p>

          <div className="mt-4 space-y-4">
            {DEMO_GROUPS.map((group) => {
              const presets = DEMO_ACCOUNT_PRESETS.filter((preset) => preset.role === group.role);
              if (presets.length === 0) return null;
              return (
                <div key={group.role}>
                  <h3 className="text-subsection-title text-primary">{group.heading}</h3>
                  <p className="text-caption text-tertiary">{group.note}</p>
                  <ul className="mt-2 divide-y divide-border border-y border-border">
                    {presets.map((preset) => {
                      const selected = selectedEmail === preset.email;
                      return (
                        <li key={preset.email}>
                          <button
                            type="button"
                            onClick={() => fillDemo(preset)}
                            aria-pressed={selected}
                            className={[
                              'flex min-h-[44px] w-full items-center justify-between gap-3 px-2 py-2 text-left',
                              selected ? 'bg-accent-subtle' : 'hover:bg-surface-subtle',
                            ].join(' ')}
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-body font-medium text-primary">
                                {preset.name}
                              </span>
                              <span className="block text-caption text-tertiary">{preset.note}</span>
                            </span>
                            <span className="shrink-0 font-mono text-caption text-secondary">
                              {preset.scope}
                            </span>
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
      </div>
    </div>
  );
}
