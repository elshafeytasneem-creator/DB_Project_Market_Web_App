import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import CustomerWorkspace from './CustomerWorkspace.jsx';
import PartnerWorkspace from './PartnerWorkspace.jsx';
import RiderWorkspace from './RiderWorkspace.jsx';
import AdminWorkspace from './AdminWorkspace.jsx';

const sections = {
  customer: [
    ['Browse businesses', 'Find businesses and products near your active address.', 'browse'],
    ['Cart and checkout', 'Review items, delivery fees, and available vouchers.', 'cart'],
    ['My orders', 'Track orders, reorder, and leave feedback.', 'orders'],
    ['Addresses', 'Manage saved delivery addresses.', 'addresses'],
  ],
  partner: [
    ['My business', 'Register your business and check its approval status.', 'business'],
    ['Products', 'Manage product details, availability, and promotions.', 'products'],
    ['Performance', 'Review sales and customer feedback.', 'performance'],
  ],
  rider: [
    ['Deliveries', 'See active deliveries and update their progress.', 'deliveries'],
    ['Performance', 'Review earnings, ratings, and delivery history.', 'performance'],
  ],
  admin: [
    ['Approvals', 'Review pending business applications.', 'approvals'],
    ['Businesses', 'Browse and manage business status.', 'businesses'],
    ['Customers and vouchers', 'Issue vouchers and manage blacklists.', 'customers'],
    ['Zones', 'Review zones and delivery fees.', 'zones'],
    ['Platform insights', 'Review health and marketplace reports.', 'insights'],
  ],
};

export default function DashboardPage() {
  const { section } = useParams();
  const { user } = useAuth();
  const { role } = user;
  const [serverCheck, setServerCheck] = useState('Checking server permissions…');
  const [forbidden, setForbidden] = useState(false);
  const superAdminPage = role === 'admin' && section === 'super-admin';

  useEffect(() => {
    let active = true;
    async function check() {
      try {
        await apiRequest('/api/dashboard');
        if (role === 'admin') await apiRequest('/api/dashboard/admin');
        if (superAdminPage) await apiRequest('/api/dashboard/admin/super-admin');
        if (active) setServerCheck('Access confirmed by the server.');
      } catch (error) {
        if (!active) return;
        setServerCheck(error.message);
        setForbidden(error.status === 403);
      }
    }
    check();
    return () => { active = false; };
  }, [role, superAdminPage]);

  if (role === 'customer') return <CustomerWorkspace section={section} />;
  if (role === 'partner') return <PartnerWorkspace section={section} />;
  if (role === 'rider') return <RiderWorkspace section={section} />;
  if (role === 'admin') return <AdminWorkspace section={section} />;

  if (forbidden) return <div className="alert alert-warning" role="alert">{serverCheck}</div>;
  if (section === 'super-admin' && user.adminRole !== 'Super Admin') {
    return <div className="alert alert-warning" role="alert">This section is available to Super Admins only.</div>;
  }

  if (section) {
    const item = (sections[role] || []).find((entry) => entry[2] === section);
    if (!item && section !== 'super-admin') return <div className="alert alert-danger">Unknown dashboard section.</div>;
    const title = section === 'super-admin' ? 'Super Admin controls' : item[0];
    const description = section === 'super-admin'
      ? 'Create admins, assign zones, and manage platform-wide settings.'
      : item[1];
    return (
      <>
        <p className="text-uppercase small text-primary fw-semibold mb-2">{user.adminRole || role}</p>
        <h1 className="h2">{title}</h1>
        <p className="text-secondary">{description}</p>
        <div className="alert alert-info mt-4">Authentication and role protection are ready. This Milestone 3 module can now be connected to its database objects.</div>
        <Link to={`/dashboard/${role}`} className="btn btn-outline-primary">Back to dashboard</Link>
      </>
    );
  }

  return (
    <>
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-3 mb-4">
        <div>
          <p className="text-uppercase small text-primary fw-semibold mb-2">{user.adminRole || role} dashboard</p>
          <h1 className="h2 mb-1">Welcome, {user.displayName}</h1>
          <p className="text-secondary mb-0">{serverCheck}</p>
        </div>
        <RoleSummary user={user} />
      </div>
      <div className="row g-3">
        {(sections[role] || []).map(([title, description, key]) => (
          <div className="col-md-6 col-xl-4" key={key}>
            <article className="card h-100 shadow-sm">
              <div className="card-body d-flex flex-column">
                <h2 className="h5">{title}</h2>
                <p className="text-secondary flex-grow-1">{description}</p>
                <Link className="btn btn-outline-primary align-self-start" to={`/dashboard/${role}/${key}`}>Open</Link>
              </div>
            </article>
          </div>
        ))}
        {role === 'admin' && user.adminRole === 'Super Admin' && (
          <div className="col-md-6 col-xl-4">
            <article className="card h-100 border-primary shadow-sm">
              <div className="card-body d-flex flex-column">
                <h2 className="h5">Super Admin controls</h2>
                <p className="text-secondary flex-grow-1">Create admins, assign zones, and manage platform-wide settings.</p>
                <Link className="btn btn-primary align-self-start" to="/dashboard/admin/super-admin">Open</Link>
              </div>
            </article>
          </div>
        )}
      </div>
    </>
  );
}

function RoleSummary({ user }) {
  const value = user.role === 'customer'
    ? user.activeAddress || 'No active address yet'
    : user.role === 'partner'
      ? user.businessStatus ? `${user.businessName}: ${user.businessStatus}` : 'Business not registered yet'
      : user.role === 'rider'
        ? `${user.zoneName || 'Zone not assigned'} · ${user.isAvailable ? 'Available' : 'Unavailable'}`
        : user.zoneName ? `Zone: ${user.zoneName}` : 'Platform-wide access';
  return <div className="rounded border bg-white px-3 py-2 small"><span className="text-secondary">{user.role === 'customer' ? 'Active address' : user.role === 'partner' ? 'Business' : user.role === 'rider' ? 'Rider status' : 'Access'}</span><div className="fw-semibold">{value}</div></div>;
}
