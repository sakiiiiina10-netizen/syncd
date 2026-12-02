import { Navigate } from 'react-router-dom';
import { ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import LoadingScreen from '@/components/LoadingScreen';

interface Props {
  children: ReactNode;
  /**
   * 'staff' — teachers, parents redirected to their portal.
   * 'parent' — parents only.
   * When set, users with a different role are sent to their own home page.
   */
  allowed?: 'staff' | 'parent';
}

export default function ProtectedRoute({ children, allowed }: Props) {
  const { user, loading, role, roleLoading } = useAuth();

  if (loading || roleLoading) return <LoadingScreen message="Checking your session..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (!role) return <LoadingScreen message="Loading your profile..." />;

  if (allowed === 'staff' && role === 'parent') {
    return <Navigate to="/parent" replace />;
  }
  if (allowed === 'parent' && role !== 'parent') {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
