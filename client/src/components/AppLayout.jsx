import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';

const navigation = {
  customer: [
    ['Home', ''], ['Browse', 'browse'], ['Favorites', 'favorites'], ['Cart', 'cart'], ['Orders', 'orders'], ['Addresses', 'addresses'], ['Cards', 'cards'],
  ],
  partner: [
    ['Home', ''], ['My Business', 'business'], ['Products', 'products'], ['Performance', 'performance'],
  ],
  rider: [
    ['Home', ''], ['Deliveries', 'deliveries'], ['Performance', 'performance'],
  ],
  admin: [
    ['Home', ''], ['Approvals', 'approvals'], ['Businesses', 'businesses'], ['Vouchers & Customers', 'customers'], ['Zones', 'zones'], ['Insights', 'insights'],
  ],
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  async function handleLogout() {
    try {
      await logout();
      navigate('/', { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const items = navigation[user.role] || [];

  return (
    <>
      <nav className="navbar navbar-expand-lg bg-white border-bottom sticky-top">
        <div className="container">
          <Link className="navbar-brand fw-semibold" to={`/dashboard/${user.role}`}>Local Delivery</Link>
          <div className="d-flex align-items-center gap-2 order-lg-2">
            <span className="small text-secondary d-none d-sm-inline">{user.displayName} · {user.adminRole || user.role}</span>
            <button className="btn btn-outline-secondary btn-sm" onClick={handleLogout}>Log out</button>
          </div>
          <button className="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#main-navigation" aria-controls="main-navigation" aria-expanded="false" aria-label="Toggle navigation">
            <span className="navbar-toggler-icon" />
          </button>
          <div className="collapse navbar-collapse" id="main-navigation">
            <div className="navbar-nav me-auto">
              {items.map(([label, section]) => {
                const to = section ? `/dashboard/${user.role}/${section}` : `/dashboard/${user.role}`;
                return <NavLink end={!section} key={label} className={({ isActive }) => `nav-link${isActive ? ' active fw-semibold' : ''}`} to={to}>{label}</NavLink>;
              })}
              {user.role === 'admin' && user.adminRole === 'Super Admin' && (
                <NavLink className={({ isActive }) => `nav-link${isActive ? ' active fw-semibold' : ''}`} to="/dashboard/admin/super-admin">Super Admin</NavLink>
              )}
            </div>
          </div>
        </div>
      </nav>
      <main className="container py-4">
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <Outlet />
      </main>
    </>
  );
}
