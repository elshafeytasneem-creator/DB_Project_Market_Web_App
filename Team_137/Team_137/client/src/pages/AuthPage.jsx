import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';

const allowedRoles = ['customer', 'partner', 'rider', 'admin'];
const roleLabels = { customer: 'Customer', partner: 'Partner', rider: 'Rider', admin: 'Admin' };

function validateForm(role, values, registering) {
  if (!values.username || !values.password) return 'Enter your username and password.';
  if (!registering) return '';
  if (!values.firstName || !values.lastName || !values.email) return 'Enter your first name, last name, and email.';
  if (values.phone && !/^\d{11}$/.test(values.phone)) return 'Enter a phone number with exactly 11 digits.';
  if (values.password.length > 30) return 'Password must be 30 characters or fewer.';
  if (role === 'rider' && (!values.vehicleType || !values.plateNo || !values.licenseNo || !values.zoneId)) {
    return 'Complete the rider and zone fields.';
  }
  return '';
}

export default function AuthPage({ registering = false }) {
  const { role } = useParams();
  const { user, loading, login, register } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({});
  const [zones, setZones] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (registering && role === 'rider') {
      apiRequest('/api/auth/zones').then((result) => setZones(result.zones)).catch((requestError) => setError(requestError.message));
    }
  }, [registering, role]);

  if (!allowedRoles.includes(role) || (registering && role === 'admin')) return <Navigate to="/" replace />;
  if (loading) return <main className="container py-5 text-center"><div className="spinner-border text-primary" role="status" /></main>;
  if (user) return <Navigate to={`/dashboard/${user.role}`} replace />;

  const label = roleLabels[role];
  const isRider = role === 'rider' && registering;

  function update(event) {
    setValues((previous) => ({ ...previous, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    const validationError = validateForm(role, values, registering);
    if (validationError) return setError(validationError);

    setBusy(true);
    try {
      if (registering) {
        const result = await register(role, values);
        setNotice(result.message);
        setValues({});
      } else {
        await login({ role, username: values.username, password: values.password });
        navigate(`/dashboard/${role}`, { replace: true });
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={'auth-page auth-page--' + role}>
      <div className="auth-layout">
        <aside className="auth-intro">
          <Link to="/" className="brand"><span className="brand-mark">✳</span><span>local<span className="brand-dot">.</span></span></Link>
          <div><span className="section-kicker">YOUR NEIGHBORHOOD, CONNECTED</span><h2>A little closer.<br /><em>A lot more local.</em></h2><p>Good things happen when a community comes together. Welcome to yours.</p></div>
          <span className="auth-side-note">LOCAL DELIVERY MARKETPLACE &nbsp; ✳</span>
        </aside>
        <div className="auth-form-wrap">
          <Link to="/" className="auth-back">← Back to the marketplace</Link>
          <div className="card auth-card mt-3">
            <div className="card-body p-4">
              <p className="section-kicker mb-3">{label.toUpperCase()} ACCESS</p>
              <h1 className="h3 mb-1">{registering ? `${label} registration` : `${label} login`}</h1>
              <p className="text-secondary mb-4">{registering ? 'Create your account to get started.' : 'Enter your account credentials.'}</p>
              {error && <div className="alert alert-danger" role="alert">{error}</div>}
              {notice && <div className="alert alert-success" role="status">{notice} <Link to={`/login/${role}`}>Log in</Link></div>}
              <form onSubmit={submit}>
                {registering && <>
                  <div className="row g-3">
                    <div className="col-sm-6"><label className="form-label" htmlFor="firstName">First name</label><input className="form-control" id="firstName" name="firstName" maxLength="30" value={values.firstName || ''} onChange={update} required /></div>
                    <div className="col-sm-6"><label className="form-label" htmlFor="middleName">Middle name <span className="text-secondary">(optional)</span></label><input className="form-control" id="middleName" name="middleName" maxLength="30" value={values.middleName || ''} onChange={update} /></div>
                    <div className="col-sm-6"><label className="form-label" htmlFor="lastName">Last name</label><input className="form-control" id="lastName" name="lastName" maxLength="30" value={values.lastName || ''} onChange={update} required /></div>
                    <div className="col-sm-6"><label className="form-label" htmlFor="email">Email</label><input className="form-control" id="email" name="email" type="email" maxLength="100" value={values.email || ''} onChange={update} required /></div>
                    <div className="col-sm-6"><label className="form-label" htmlFor="phone">Phone <span className="text-secondary">(optional)</span></label><input className="form-control" id="phone" name="phone" inputMode="numeric" maxLength="11" pattern="[0-9]{11}" title="Enter exactly 11 digits." value={values.phone || ''} onChange={update} /></div>
                    <div className="col-sm-6"><label className="form-label" htmlFor="dob">Date of birth <span className="text-secondary">(optional)</span></label><input className="form-control" id="dob" name="dob" type="date" max={new Date().toISOString().slice(0, 10)} value={values.dob || ''} onChange={update} /></div>
                  </div>
                  {isRider && <div className="row g-3 mt-1">
                    <div className="col-sm-6"><label className="form-label" htmlFor="vehicleType">Vehicle type</label><input className="form-control" id="vehicleType" name="vehicleType" maxLength="30" value={values.vehicleType || ''} onChange={update} required /></div>
                    <div className="col-sm-6"><label className="form-label" htmlFor="plateNo">Plate number</label><input className="form-control" id="plateNo" name="plateNo" maxLength="15" value={values.plateNo || ''} onChange={update} required /></div>
                    <div className="col-sm-6"><label className="form-label" htmlFor="licenseNo">License number</label><input className="form-control" id="licenseNo" name="licenseNo" maxLength="20" value={values.licenseNo || ''} onChange={update} required /></div>
                    <div className="col-sm-6"><label className="form-label" htmlFor="zoneId">Zone</label><select className="form-select" id="zoneId" name="zoneId" value={values.zoneId || ''} onChange={update} required><option value="">Choose a zone</option>{zones.map((zone) => <option key={zone.zone_id} value={zone.zone_id}>{zone.zone_name}</option>)}</select></div>
                  </div>}
                </>}
                <div className={registering ? 'row g-3 mt-1' : 'row g-3'}>
                  <div className="col-sm-6"><label className="form-label" htmlFor="username">Username</label><input className="form-control" id="username" name="username" autoComplete="username" maxLength="30" value={values.username || ''} onChange={update} required /></div>
                  <div className="col-sm-6"><label className="form-label" htmlFor="password">Password</label><input className="form-control" id="password" name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} maxLength="30" value={values.password || ''} onChange={update} required /></div>
                </div>
                <button className="btn btn-primary mt-4 w-100" type="submit" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Create account' : 'Log in'}</button>
              </form>
              <p className="small text-secondary mt-3 mb-0">
                {registering ? <>Already registered? <Link to={`/login/${role}`}>Log in</Link></> : role !== 'admin' ? <>Need an account? <Link to={`/register/${role}`}>Register</Link></> : 'Admin accounts are created by a Super Admin.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
