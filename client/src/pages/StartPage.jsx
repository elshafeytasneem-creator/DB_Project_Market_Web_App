import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

const roles = [
  ['Customer', 'customer', 'Browse local businesses and manage orders.'],
  ['Partner', 'partner', 'Manage your business and products.'],
  ['Rider', 'rider', 'View deliveries and rider performance.'],
  ['Admin', 'admin', 'Review and manage the marketplace.'],
];

export default function StartPage() {
  const { user, loading } = useAuth();
  if (loading) return <main className="container py-5 text-center"><div className="spinner-border text-primary" role="status" /></main>;
  if (user) return <Navigate to={`/dashboard/${user.role}`} replace />;

  return (
    <main className="container py-5">
      <section className="text-center mb-5">
        <p className="text-uppercase fw-semibold text-primary small mb-2">Database Systems · Milestone 3</p>
        <h1 className="display-5 fw-semibold">Local Delivery Marketplace</h1>
        <p className="text-secondary lead">Sign in or create an account to continue.</p>
      </section>
      <div className="row g-3 justify-content-center">
        {roles.map(([name, role, description]) => (
          <div className="col-sm-6 col-lg-3" key={role}>
            <article className="card h-100 shadow-sm">
              <div className="card-body d-flex flex-column">
                <h2 className="h5">{name}</h2>
                <p className="text-secondary flex-grow-1">{description}</p>
                <div className="d-grid gap-2">
                  <Link className="btn btn-primary" to={`/login/${role}`}>Log in</Link>
                  {role !== 'admin' && <Link className="btn btn-outline-primary" to={`/register/${role}`}>Register</Link>}
                </div>
              </div>
            </article>
          </div>
        ))}
      </div>
    </main>
  );
}
