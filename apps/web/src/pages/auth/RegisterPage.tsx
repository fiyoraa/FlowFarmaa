import { ArrowLeft, Moon, Pill, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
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

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    setSubmitError(null);

    if (!email.trim() || !email.includes('@')) {
      setValidationError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setValidationError('Password must be at least 8 characters long.');
      return;
    }
    if (!medicalRecordNumber.trim()) {
      setValidationError('Enter your hospital Medical Record Number (MRN).');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
      setValidationError('Select a valid date of birth (YYYY-MM-DD).');
      return;
    }

    setSubmitting(true);
    try {
      const registeredUser = await registerPatient({
        email: email.trim(),
        password,
        medicalRecordNumber: medicalRecordNumber.trim(),
        dateOfBirth,
      });
      navigate(getHomeRouteForRole(registeredUser.role), { replace: true });
    } catch (error) {
      setSubmitError(error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] px-4 py-6 text-slate-900 sm:px-6 dark:bg-[#0D1414] dark:text-slate-100">
      <div className="mx-auto max-w-xl space-y-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950">
              <Pill className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-white">FlowFarmaa</h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Patient Portal Registration
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-100 dark:border-[#1E2E2E] dark:bg-[#131D1D] dark:text-slate-200"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to sign in
          </Link>

          <h2 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">
            Create patient portal account
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Verify your hospital Medical Record Number and date of birth to view prescriptions and
            book pharmacy pickup slots.
          </p>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Demo registration hint
            </p>
            <p className="mt-1">
              Try unlinked seeded patient{' '}
              <code className="font-mono font-semibold">MRN-2026-0003</code> with date of birth{' '}
              <code className="font-mono font-semibold">1991-01-15</code> (or fill directly{' '}
              <button
                type="button"
                onClick={() => {
                  setMedicalRecordNumber('MRN-2026-0003');
                  setDateOfBirth('1991-01-15');
                  setEmail('citra.demo@flowfarmaa.test');
                  setPassword('DemoPass123!');
                }}
                className="font-semibold text-teal-700 underline hover:text-teal-800 dark:text-teal-400"
              >
                using sample patient
              </button>
              ).
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
            {validationError ? (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
              >
                {validationError}
              </div>
            ) : null}

            <ErrorAlert error={submitError} />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-mrn"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Medical Record Number (MRN)
                </label>
                <input
                  id="reg-mrn"
                  type="text"
                  value={medicalRecordNumber}
                  onChange={(e) => setMedicalRecordNumber(e.target.value)}
                  placeholder="MRN-2026-0003"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-100"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="reg-dob"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Date of birth
                </label>
                <input
                  id="reg-dob"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-100"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Email address
              </label>
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@flowfarmaa.test"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-100"
                required
              />
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Password (minimum 8 characters)
              </label>
              <input
                id="reg-password"
                type="password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-100"
                required
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              {submitting ? 'Creating account...' : 'Register & sign in'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
