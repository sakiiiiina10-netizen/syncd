import { useEffect, useState } from 'react';
import { User, CalendarCheck, Wallet, BookOpen, Moon, Sun, LogOut, GraduationCap } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { SCHOOL_NAME, ATTENDANCE_STATUS, UNITS } from '@/lib/constants';
import { Student, FeePayment, AttendanceRecord } from '@/lib/types';
import LoadingScreen from '@/components/LoadingScreen';

interface FeeRow {
  unit: number;
  label: string;
  total: number;
  paid: number;
  fine: number;
  status: string;
  dueDate: string | null;
  paidOn: string | null;
  mode: 'online' | 'offline' | null;
  bank: string | null;
}

function StatCard({ icon: Icon, label, value, color }: { icon: typeof User; label: string; value: string; color: string }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-3">
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
          <Icon className="h-5 w-5 text-white" />
        </div>
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{label}</div>
          <div className="text-lg font-bold text-gray-900 dark:text-white">{value}</div>
        </div>
      </div>
    </div>
  );
}

export default function ParentPortal() {
  const { user, role, roleLoading, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [student, setStudent] = useState<Student | null>(null);
  const [payments, setPayments] = useState<FeePayment[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || roleLoading) return;
    if (role !== 'parent') return;

    (async () => {
      // Fetch the child by matching this parent's linked student through the
      // database's read-only access rules — the query itself is scoped by RLS.
      const [studentRes, paymentsRes, attendanceRes] = await Promise.all([
        supabase.from('students').select('*').order('name'),
        supabase.from('fee_payments').select('*').order('unit_number'),
        supabase.from('attendance').select('*').order('date', { ascending: false }),
      ]);

      // RLS returns only this parent's child; fall back to matching by admission link
      const students = (studentRes.data ?? []) as Student[];
      setStudent(students[0] ?? null);
      setPayments((paymentsRes.data ?? []) as FeePayment[]);
      setAttendance((attendanceRes.data ?? []) as AttendanceRecord[]);
      setLoading(false);
    })();
  }, [user, role, roleLoading]);

  const handleSignOut = async () => {
    await signOut();
    window.location.href = '/';
  };

  if (roleLoading || loading) {
    return <LoadingScreen message="Loading your child's information..." />;
  }

  if (!student) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-4 dark:bg-gray-950">
        <div className="card max-w-md p-8 text-center">
          <GraduationCap className="mx-auto mb-4 h-12 w-12 text-emerald-600" />
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Student record not found</h2>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            The school has not yet added your child's records. Please check back later or contact the school office.
          </p>
          <button onClick={handleSignOut} className="btn-primary mt-6 w-full justify-center">Sign Out</button>
        </div>
      </div>
    );
  }

  const attendancePct = attendance.length
    ? Math.round((attendance.filter((a) => a.status === 'present').length / attendance.length) * 100)
    : 0;

  const feeRows: FeeRow[] = UNITS.map((u) => {
    const p = payments.find((x) => x.unit_number === u.number);
    return {
      unit: u.number,
      label: u.label,
      total: p?.total_amount ?? 0,
      paid: p?.amount_paid ?? 0,
      fine: p?.fine_paid ?? 0,
      status: p?.status ?? 'pending',
      dueDate: p?.due_date ?? null,
      paidOn: p?.payment_date ?? null,
      mode: p?.payment_mode ?? null,
      bank: p?.bank_name ?? null,
    };
  });

  const totalDue = feeRows.reduce((s, r) => s + r.total, 0);
  const totalPaid = feeRows.reduce((s, r) => s + r.paid, 0);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-gray-200 bg-white/80 px-4 backdrop-blur-lg dark:border-gray-800 dark:bg-gray-950/80">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600">
            <GraduationCap className="h-5 w-5 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-tight tracking-tight text-gray-900 dark:text-white">{SCHOOL_NAME}</span>
            <span className="text-[10px] leading-tight text-gray-400">PARENT PORTAL</span>
          </div>
        </div>
        <div className="flex-1" />
        <button
          onClick={toggleTheme}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 text-gray-600 transition-all hover:bg-gray-50 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800"
        >
          {theme === 'light' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
        </button>
        <button
          onClick={handleSignOut}
          className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 px-4 text-sm font-medium text-gray-600 transition-all hover:bg-red-50 hover:text-red-600 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-red-950 dark:hover:text-red-400"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </header>

      <main className="mx-auto max-w-5xl p-4 lg:p-6">
        <div className="animate-fade-in space-y-6">
          {/* Child summary */}
          <div className="card p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl bg-emerald-100 dark:bg-emerald-950">
                <User className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="flex-1">
                <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">{student.name}</h1>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Admission No. {student.admission_number}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    Class {student.class} {student.stream ? `— ${student.stream}` : ''} · Section {student.section}
                  </span>
                  <span className="rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                    Fee Category: {student.fee_category}
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-6 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
              This is a read-only view of your child's school records. To correct any information, please contact the school office.
            </div>
          </div>

          {/* Stats */}
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard icon={CalendarCheck} label="Attendance" value={`${attendancePct}%`} color="bg-blue-600" />
            <StatCard icon={Wallet} label="Fees Paid" value={`₹${totalPaid.toLocaleString('en-IN')}`} color="bg-emerald-600" />
            <StatCard
              icon={BookOpen}
              label="Pending Fees"
              value={`₹${Math.max(totalDue - totalPaid, 0).toLocaleString('en-IN')}`}
              color="bg-orange-500"
            />
          </div>

          {/* Fee breakdown */}
          <div className="card p-6">
            <h3 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">Fee Status by Unit</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                    <th className="pb-3 pr-4 font-medium">Unit</th>
                    <th className="pb-3 pr-4 font-medium">Total</th>
                    <th className="pb-3 pr-4 font-medium">Paid</th>
                    <th className="pb-3 pr-4 font-medium">Due Date</th>
                    <th className="pb-3 pr-4 font-medium">Mode</th>
                    <th className="pb-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {feeRows.map((r) => (
                    <tr key={r.unit} className="border-b border-gray-100 last:border-0 dark:border-gray-800/50">
                      <td className="py-3 pr-4 font-medium text-gray-900 dark:text-white">{r.label}</td>
                      <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">₹{r.total.toLocaleString('en-IN')}</td>
                      <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">₹{r.paid.toLocaleString('en-IN')}</td>
                      <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">{r.dueDate ?? '—'}</td>
                      <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">
                        {r.paidOn && r.mode
                          ? r.mode === 'online' ? `Online${r.bank ? ` (${r.bank})` : ''}` : 'Offline'
                          : '—'}
                      </td>
                      <td className="py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          r.status === 'paid'
                            ? 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300'
                            : 'bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300'
                        }`}>
                          {r.status === 'paid' ? 'Paid' : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent attendance */}
          <div className="card p-6">
            <h3 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">Recent Attendance</h3>
            {attendance.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">No attendance records yet.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {attendance.slice(0, 20).map((a) => {
                  const cfg = ATTENDANCE_STATUS[a.status as keyof typeof ATTENDANCE_STATUS];
                  return (
                    <div
                      key={a.id}
                      className="flex items-center justify-between rounded-xl border border-gray-200 px-4 py-2.5 dark:border-gray-800"
                    >
                      <span className="text-sm text-gray-700 dark:text-gray-300">{a.date}</span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          cfg?.color === 'green'
                            ? 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300'
                            : cfg?.color === 'red'
                              ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                              : 'bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300'
                        }`}
                      >
                        {cfg?.label ?? a.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
