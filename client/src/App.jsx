import { Link, Route, Routes } from 'react-router-dom';

function HomePage() {
  return (
    <main className="container py-5">
      <div className="row justify-content-center">
        <div className="col-lg-8">
          <div className="card shadow-sm">
            <div className="card-body p-4 p-md-5">
              <p className="text-uppercase text-primary fw-semibold small mb-2">Database Systems · Milestone 3</p>
              <h1 className="h2 mb-3">Local Delivery Marketplace</h1>
              <p className="text-secondary mb-4">
                The React client is connected to the Express API. Use the checks below to verify the server and database setup.
              </p>
              <div className="d-flex flex-wrap gap-2">
                <Link className="btn btn-primary" to="/connection">Check connection</Link>
                <a className="btn btn-outline-secondary" href="/api/health">Check API</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function ConnectionPage() {
  return (
    <main className="container py-5">
      <div className="row justify-content-center">
        <div className="col-lg-8">
          <Link to="/" className="link-secondary">← Home</Link>
          <h1 className="h3 mt-3">Connection checks</h1>
          <p className="text-secondary">These endpoints report whether the API can reach SQL Server and execute a read-only Milestone 2 procedure check.</p>
          <div className="list-group shadow-sm">
            <a className="list-group-item list-group-item-action" href="/api/health/db">Database connection (SELECT 1)</a>
            <a className="list-group-item list-group-item-action" href="/api/health/procedure">Stored procedure check (h_ValidateAccount)</a>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/connection" element={<ConnectionPage />} />
      <Route path="*" element={<main className="container py-5"><h1 className="h3">Page not found</h1><Link to="/">Return home</Link></main>} />
    </Routes>
  );
}
