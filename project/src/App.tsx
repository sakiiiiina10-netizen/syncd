import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import LoadingScreen from '@/components/LoadingScreen';
import Landing from '@/pages/Landing';
import Login from '@/pages/Login';
import Signup from '@/pages/Signup';
import ParentLogin from '@/pages/ParentLogin';
import ParentPortal from '@/pages/ParentPortal';
import Dashboard from '@/pages/Dashboard';
import Students from '@/pages/Students';
import StudentProfile from '@/pages/StudentProfile';
import Attendance from '@/pages/Attendance';
import Fees from '@/pages/Fees';
import FeeSetupPage from '@/pages/FeeSetupPage';
import Reports from '@/pages/Reports';
import Analytics from '@/pages/Analytics';
import Settings from '@/pages/Settings';

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen message="Loading..." />;

  const staff = (element: React.ReactElement) => (
    <ProtectedRoute allowed="staff">
      <div key={user?.id ?? 'staff'}>{element}</div>
    </ProtectedRoute>
  );

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/parent/login" element={<ParentLogin />} />
      <Route path="/parent" element={<ProtectedRoute allowed="parent"><ParentPortal key={user?.id} /></ProtectedRoute>} />
      <Route path="/dashboard" element={staff(<Dashboard />)} />
      <Route path="/students" element={staff(<Students />)} />
      <Route path="/students/:id" element={staff(<StudentProfile />)} />
      <Route path="/attendance" element={staff(<Attendance />)} />
      <Route path="/fees" element={staff(<Fees />)} />
      <Route path="/fees/setup" element={staff(<FeeSetupPage />)} />
      <Route path="/reports" element={staff(<Reports />)} />
      <Route path="/analytics" element={staff(<Analytics />)} />
      <Route path="/settings" element={staff(<Settings />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
