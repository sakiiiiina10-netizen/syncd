import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowLeft, AlertCircle, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { CLASSES, SECTIONS } from '@/lib/constants';

export default function ParentLogin() {
  const { signIn, signUp, registerParent, validateParentInfo } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<'verify' | 'password'>('verify');
  const [childName, setChildName] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [childClass, setChildClass] = useState('');
  const [childSection, setChildSection] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!childName.trim() || !admissionNumber.trim() || !childClass || !childSection) {
      setError('Please enter the child\u2019s name, admission number, class and section');
      return;
    }
    setLoading(true);
    const ok = await validateParentInfo(childName, admissionNumber, childClass, childSection);
    setLoading(false);
    if (!ok) {
      setError('No student found with those details. Please check with the school office.');
      return;
    }
    setStep('password');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email || !password) {
      setError('Please enter your email and password');
      return;
    }

    setLoading(true);
    const { error: signInError } = await signIn(email, password);
    if (signInError) {
      const invalidCredentials = signInError.includes('Invalid login');
      if (!invalidCredentials) {
        setLoading(false);
        setError(signInError);
        return;
      }
      // First time: create the parent account with this email and password
      const { error: signUpError } = await signUp(email, password);
      if (signUpError) {
        setLoading(false);
        setError(signUpError);
        return;
      }
    }
    const { error: linkError } = await registerParent(childName, admissionNumber, childClass, childSection);
    setLoading(false);
    if (linkError) {
      setError(linkError);
      return;
    }
    navigate('/parent');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-emerald-50/40 px-4 dark:from-gray-900 dark:via-gray-950 dark:to-gray-900">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
          <ArrowLeft className="h-4 w-4" />
          Back to home
        </Link>

        <div className="card p-8">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600">
              <Users className="h-8 w-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Parent Portal</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">POLICE MODERN SCHOOL — View your child's progress</p>
          </div>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {step === 'verify' ? (
            <form onSubmit={handleVerify} className="space-y-4">
              <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                First, verify your identity with your child's details as recorded by the school.
              </p>
              <div>
                <label className="label">Child's Full Name</label>
                <input
                  type="text"
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  placeholder="As recorded in the school register"
                  className="input"
                  autoComplete="off"
                />
              </div>
              <div>
                <label className="label">Admission Number</label>
                <input
                  type="text"
                  value={admissionNumber}
                  onChange={(e) => setAdmissionNumber(e.target.value)}
                  placeholder="e.g. 1024"
                  className="input"
                  autoComplete="off"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Class</label>
                  <select
                    value={childClass}
                    onChange={(e) => setChildClass(e.target.value)}
                    className="input"
                  >
                    <option value="">Select class</option>
                    {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Section</label>
                  <select
                    value={childSection}
                    onChange={(e) => setChildSection(e.target.value)}
                    className="input"
                  >
                    <option value="">Select section</option>
                    {SECTIONS.map((s) => <option key={s} value={s}>Section {s}</option>)}
                  </select>
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full bg-emerald-600 hover:bg-emerald-700">
                {loading ? 'Verifying...' : 'Verify Details'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                Verified. Now sign in or set up your parent account for
                {' '}<span className="font-semibold">{childName.trim()}</span>.
              </div>
              <div>
                <label className="label">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="input"
                  autoComplete="email"
                />
              </div>
              <div>
                <label className="label">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password (min 6 characters)"
                    className="input pr-11"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full bg-emerald-600 hover:bg-emerald-700">
                {loading ? 'Signing in...' : 'Continue'}
              </button>
              <p className="text-center text-xs text-gray-500 dark:text-gray-400">
                New here? This creates your read-only parent account. Existing parent accounts: sign in with the same child's details.
              </p>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-gray-500 dark:text-gray-400">
            School staff?{' '}
            <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400">
              Staff Login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
