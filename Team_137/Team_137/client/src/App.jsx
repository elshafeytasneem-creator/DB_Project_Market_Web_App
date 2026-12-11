import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import AppLayout from './components/AppLayout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AuthPage from './pages/AuthPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import StartPage from './pages/StartPage.jsx';
import SoundControl from './components/SoundControl.jsx';

function DashboardRoutes() {
  return (
    <AuthProvider>
      <SoundControl />
      <Routes>
        <Route path="/" element={<StartPage />} />
        <Route path="/login/:role" element={<AuthPage />} />
        <Route path="/register/:role" element={<AuthPage registering />} />
        <Route element={<ProtectedRoute role="customer" />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard/customer" element={<DashboardPage />} />
            <Route path="/dashboard/customer/:section" element={<DashboardPage />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute role="partner" />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard/partner" element={<DashboardPage />} />
            <Route path="/dashboard/partner/:section" element={<DashboardPage />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute role="rider" />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard/rider" element={<DashboardPage />} />
            <Route path="/dashboard/rider/:section" element={<DashboardPage />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute role="admin" />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard/admin" element={<DashboardPage />} />
            <Route path="/dashboard/admin/:section" element={<DashboardPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}

export default function App() {
  return <DashboardRoutes />;
}
