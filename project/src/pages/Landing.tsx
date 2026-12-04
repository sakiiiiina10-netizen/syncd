import { Link } from 'react-router-dom';
import { GraduationCap, ArrowRight, Users } from 'lucide-react';
import { SCHOOL_NAME } from '@/lib/constants';

export default function Landing() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-blue-50 via-white to-blue-50/30 px-4 dark:from-gray-900 dark:via-gray-950 dark:to-gray-900">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-600">
          <GraduationCap className="h-9 w-9 text-white" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
          {SCHOOL_NAME}
        </h1>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          School Management System
        </p>

        <div className="mt-8 space-y-3">
          <Link to="/login" className="btn-primary w-full justify-center py-3 text-base">
            Staff Login
            <ArrowRight className="h-5 w-5" />
          </Link>
          <Link
            to="/parent/login"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-3 text-base font-semibold text-emerald-700 transition-all hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
          >
            <Users className="h-5 w-5" />
            Parent Portal
          </Link>
        </div>

        <p className="mt-6 text-xs text-gray-400 dark:text-gray-500">
          Teachers can create an account with Staff Login. Parents need their child's name and admission number.
        </p>
      </div>
    </div>
  );
}
