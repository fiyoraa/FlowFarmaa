import { ArrowLeft, Moon, Pill, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { FormField, TextInput } from '../../components/ui/FormField';
import { InlineBanner } from '../../components/ui/InlineBanner';
import { ErrorAlert } from '../../components/ui/StateFeedback';
import { getHomeRouteForRole, useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

export function RegisterPage() {
  const { user, isAuthenticated, registerPatient } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [medicalRecordNumber, setMedicalRecordNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated && user) {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }

  /** Fills the form with the seeded patient that is not linked to an account yet. */
  const useSamplePatient = () => {
    setMedicalRecordNumber('MRN-2026-0003');
    setDateOfBirth('1991-01-15');
    setEmail('citra.demo@flowfarmaa.test');
    setPassword('DemoPass123!');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    setSubmitError(null);

    if (!email.trim() || !email.includes('@')) {
      setValidationError('Enter an email address in the form name@hospital.test.');
      return;
    }
    if (password.length < 8) {
      setValidationError('Use a password of at least 8 characters.');
      return;
    }
    if (!medicalRecordNumber.trim()) {
      setValidationError('Enter the medical record number printed on your hospital card.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
      setValidationError('Choose your date of birth.');
      return;
    }

    setSubmitting(true);
    try {
      const registered = await registerPatient({
        email: email.trim(),
        password,
        medicalRecordNumber: medicalRecordNumber.trim(),
        dateOfBirth,
      });
      navigate(getHomeRouteForRole(registered.role), { replace: true });
    } catch (error) {
      setSubmitError(error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-page px-4 py-6 text-body text-primary sm:px-6">
      <div className="mx-auto max-w-xl space-y-4">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-control bg-accent text-accent-contrast">
              <Pill aria-hidden="true" className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-emphasis text-primary">FlowFarmaa</span>
              <span className="block text-caption text-tertiary">Patient portal</span>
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
        </header>

        <section className="rounded-panel border border-border bg-surface-panel p-4 sm:p-6">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-caption font-medium text-accent hover:underline"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Back to sign in
          </Link>

          <h1 className="mt-3 text-page-title text-primary">Register</h1>
          <p className="mt-1 text-body text-secondary">
            Link your hospital medical record to see your prescriptions and choose a pickup time.
          </p>

          <div className="mt-4 rounded-control border border-border bg-surface-subtle p-3">
            <p className="text-caption text-secondary">
              Demo only. Use the sample patient to see how registration works.{' '}
              <button
                type="button"
                onClick={useSamplePatient}
                className="font-medium text-accent underline"
              >
                Fill the sample patient
              </button>
              .
            </p>
          </div>

          <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-4 space-y-4">
            {validationError ? <InlineBanner family="danger">{validationError}</InlineBanner> : null}
            <ErrorAlert error={submitError} />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Medical record number" required>
                {({ controlId }) => (
                  <TextInput
                    id={controlId}
                    value={medicalRecordNumber}
                    onChange={(event) => setMedicalRecordNumber(event.target.value)}
                    placeholder="MRN-2026-0003"
                    className="font-mono"
                  />
                )}
              </FormField>
              <FormField label="Date of birth" required>
                {({ controlId }) => (
                  <TextInput
                    id={controlId}
                    type="date"
                    value={dateOfBirth}
                    onChange={(event) => setDateOfBirth(event.target.value)}
                  />
                )}
              </FormField>
            </div>

            <FormField label="Email address" required>
              {({ controlId }) => (
                <TextInput
                  id={controlId}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@flowfarmaa.test"
                />
              )}
            </FormField>

            <FormField label="Password" required helper="At least 8 characters.">
              {({ controlId, describedBy }) => (
                <TextInput
                  id={controlId}
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  aria-describedby={describedBy}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              )}
            </FormField>

            <Button
              type="submit"
              level="primary"
              size="touch"
              className="w-full"
              loading={submitting}
              loadingLabel="Creating your account"
            >
              Create account
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}
