import { Navigate, Outlet, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

export default function ProtectedRoute({ role }) {
  const { user, loading } = useAuth();
  const params = useParams();
  const requiredRole = role || params.role;
  if (loading) return <main className="container py-5"><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading</span></div></main>;
  if (!user) return <Navigate to="/" replace />;
  if (requiredRole && user.role !== requiredRole) return <Navigate to={`/dashboard/${user.role}`} replace />;
  return <Outlet />;
}
