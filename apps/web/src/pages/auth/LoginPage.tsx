import { AlertTriangle, Check, Moon, Pill, Sun, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ErrorAlert } from '../../components/ui/StateFeedback';
import { getHomeRouteForRole, useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { DEMO_ACCOUNT_PRESETS, type DemoAccountPreset } from './demo-accounts';

export function LoginPage() {
  const { user, isAuthenticated, login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedDemoEmail, setSelectedDemoEmail] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated && user) {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }

  const fromState = location.state as { from?: { pathname?: string } } | null;

  const handleFillDemo = (preset: DemoAccountPreset) => {
    setEmail(preset.email);
    setPassword(preset.password);
    setSelectedDemoEmail(preset.email);
    setValidationError(null);
    setSubmitError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    setSubmitError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setValidationError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setValidationError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login(trimmedEmail, password);
      const target = fromState?.from?.pathname || getHomeRouteForRole(signedInUser.role);
      navigate(target, { replace: true });
    } catch (error) {
      setSubmitError(error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] px-4 py-6 text-slate-900 sm:px-6 dark:bg-[#0D1414] dark:text-slate-100">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950">
              <Pill className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                FlowFarmaa
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Hospital Outpatient Pharmacy & Cold-Chain Portal
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-100 dark:border-[#1E2E2E] dark:bg-[#131D1D] dark:text-slate-200 dark:hover:bg-[#1A2828]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <div
          role="note"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">Educational Portfolio Project Disclaimer</p>
            <p className="mt-0.5 text-amber-900/90 dark:text-amber-200/90">
              All patients, drugs, stock batches, allergy conflicts, and drug interaction rules in
              FlowFarmaa are fictional seed data for portfolio demonstration only. Do not use this
              system for real medical or clinical decisions.
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Sign in form */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Sign in</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Access your doctor, pharmacist, patient, or pharmacy admin workspace.
            </p>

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

              <div>
                <label
                  htmlFor="login-email"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@flowfarmaa.test"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-100 dark:focus:border-teal-400"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-[#243636] dark:bg-[#0D1414] dark:text-slate-100 dark:focus:border-teal-400"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                {submitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-5 dark:border-[#1E2E2E]">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                New outpatient? Link your hospital medical record to create a portal account.
              </p>
              <Link
                to="/register"
                className="mt-2.5 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
              >
                <UserPlus className="h-4 w-4" />
                Register patient account
              </Link>
            </div>
          </section>

          {/* Demo accounts quick fill */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7 dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Demo accounts
                </h2>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                  Select any seeded role to fill the sign-in form automatically (shared password:{' '}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                    DemoPass123!
                  </code>
                  ).
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {DEMO_ACCOUNT_PRESETS.map((preset) => {
                const isSelected = selectedDemoEmail === preset.email;
                return (
                  <button
                    key={preset.email}
                    type="button"
                    onClick={() => handleFillDemo(preset)}
                    className={`group flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'border-teal-600 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40'
                        : 'border-slate-200 bg-slate-50/60 hover:border-teal-400 hover:bg-teal-50/40 dark:border-[#243636] dark:bg-[#0D1414] dark:hover:border-teal-700 dark:hover:bg-[#162424]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                        {preset.roleLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {isSelected ? <Check className="h-3.5 w-3.5 text-teal-600" /> : null}
                        {preset.scope}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {preset.name}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs text-slate-600 dark:text-slate-400">
                      {preset.email}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{preset.note}</p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
