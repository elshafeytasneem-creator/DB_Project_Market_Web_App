import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api.js';

const money = (value) => `EGP ${Number(value || 0).toFixed(2)}`;
const localDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const today = localDate(new Date());
const monthStart = localDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const dateText = (value) => value ? new Date(value).toLocaleString() : '—';

export default function RiderWorkspace({ section }) {
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);

  const load = useCallback(async () => {
    setError('');
    try {
      if (!section) {
        const result = await apiRequest('/api/rider/profile');
        setData({ profile: result.profile });
      } else if (section === 'deliveries') {
        const [profile, deliveries] = await Promise.all([
          apiRequest('/api/rider/profile'), apiRequest('/api/rider/deliveries'),
        ]);
        setData({ profile: profile.profile, deliveries: deliveries.deliveries });
      } else if (section === 'performance') {
        setData(await apiRequest(`/api/rider/performance?fromDate=${fromDate}&toDate=${toDate}`));
      } else setData({});
    } catch (requestError) { setError(requestError.message); }
  }, [section, fromDate, toDate]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  async function act(operation) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await operation();
      if (result?.message) setNotice(result.message);
      await load();
      return result;
    } catch (requestError) { setError(requestError.message); return null; }
    finally { setBusy(false); }
  }

  if (loading) return <div className="workspace-loading" role="status"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading your workspace...</div>;

  const alerts = <>
    {error && <div className="alert alert-danger" role="alert">{error}</div>}
    {notice && <div className="alert alert-success" role="status">{notice}</div>}
  </>;

  if (section === 'deliveries') return <>{alerts}<DeliveriesPage data={data} busy={busy} act={act} /></>;
  if (section === 'performance') return <>{alerts}<PerformancePage data={data} fromDate={fromDate} toDate={toDate} setFromDate={setFromDate} setToDate={setToDate} load={load} busy={busy} /></>;
  if (section) return <div className="alert alert-warning">Unknown rider page.</div>;
  const profile = data.profile;
  return <>
    {alerts}
    <PageHeading title={`Welcome, ${profile?.riderName || 'Rider'}`} description="Your rider profile and availability." />
    <div className="row g-3 mb-4">
      <Metric label="Zone" value={profile?.zoneName || '—'} />
      <Metric label="Vehicle" value={profile?.vehicleType || '—'} />
      <Metric label="Plate number" value={profile?.plateNumber || '—'} />
      <Metric label="Availability" value={profile ? (profile.isAvailable ? 'Available' : 'Unavailable') : '—'} />
    </div>
    <div className="d-flex flex-wrap gap-2">
      {profile && <button className={`btn ${profile.isAvailable ? 'btn-outline-warning' : 'btn-success'}`} disabled={busy} onClick={() => act(() => apiRequest('/api/rider/availability', { method: 'PUT', body: JSON.stringify({ isAvailable: !profile.isAvailable }) }))}>{profile.isAvailable ? 'Switch to unavailable' : 'Switch to available'}</button>}
      <Link className="btn btn-outline-primary" to="/dashboard/rider/deliveries">View deliveries</Link>
    </div>
  </>;
}

function DeliveriesPage({ data, busy, act }) {
  return <>
    <PageHeading title="Active deliveries" description="Update each delivery as it moves from Assigned to Picked Up and Delivered." />
    <div className="row g-3">{(data.deliveries || []).map((delivery) => <div className="col-lg-6" key={delivery.delivery_id}><article className="card h-100 shadow-sm"><div className="card-body">
      <div className="d-flex justify-content-between gap-2"><h2 className="h5">{delivery.business_name}</h2><span className="badge text-bg-primary">{delivery.status}</span></div>
      <div className="small text-secondary mb-3">Order #{delivery.order_id} · {delivery.zone_name}</div>
      <dl className="row small"><dt className="col-sm-4">Customer</dt><dd className="col-sm-8">{delivery.customer_name}</dd><dt className="col-sm-4">Delivery address</dt><dd className="col-sm-8">{delivery.address_description}</dd><dt className="col-sm-4">Assigned</dt><dd className="col-sm-8">{dateText(delivery.assigned_at)}</dd></dl>
      {delivery.status === 'Assigned' && <button className="btn btn-primary" disabled={busy} onClick={() => act(() => apiRequest(`/api/rider/deliveries/${delivery.delivery_id}/pickup`, { method: 'POST' }))}>Mark Picked Up</button>}
      {delivery.status === 'Picked Up' && <button className="btn btn-success" disabled={busy} onClick={() => { if (window.confirm(`Mark the delivery for order #${delivery.order_id} as Delivered? This completes the delivery.`)) act(() => apiRequest(`/api/rider/deliveries/${delivery.delivery_id}/delivered`, { method: 'POST' })); }}>Mark Delivered</button>}
    </div></article></div>)}{data.deliveries?.length === 0 && <div className="col-12"><div className="alert alert-light border">No active deliveries assigned to you right now.</div></div>}</div>
  </>;
}

function PerformancePage({ data, fromDate, toDate, setFromDate, setToDate, load, busy }) {
  const earnings = data.earnings;
  const ratings = data.ratings;
  return <>
    <PageHeading title="Rider performance" description="Review earnings, delivery times, and customer ratings for a selected period." />
    <form className="card card-body mb-4" onSubmit={(event) => { event.preventDefault(); load(); }}><div className="row g-3 align-items-end"><div className="col-sm-5"><label className="form-label">From</label><input className="form-control" type="date" value={fromDate} max={toDate} onChange={(event) => setFromDate(event.target.value)} required /></div><div className="col-sm-5"><label className="form-label">To</label><input className="form-control" type="date" value={toDate} min={fromDate} onChange={(event) => setToDate(event.target.value)} required /></div><div className="col-sm-2"><button className="btn btn-primary" disabled={busy}>Refresh</button></div></div></form>
    <div className="row g-3 mb-4"><Metric label="Completed deliveries" value={earnings?.completed_deliveries ?? 0} /><Metric label="Delivery fees" value={money(earnings?.total_delivery_fees)} /><Metric label="Rider earnings" value={money(earnings?.total_earnings)} /><Metric label="Average rider rating" value={ratings?.avg_rating ?? 'No ratings'} /><Metric label="Ratings received" value={ratings?.ratings_count ?? 0} /></div>
    {ratings && <div className="small text-secondary mb-4">Rating counts: 5★ {ratings.five_star} · 4★ {ratings.four_star} · 3★ {ratings.three_star} · 2★ {ratings.two_star} · 1★ {ratings.one_star}</div>}
    <h2 className="h5">Delivery history</h2><div className="table-responsive"><table className="table table-striped align-middle bg-white"><thead><tr><th>Business</th><th>Order</th><th>Status</th><th>Assigned</th><th>Picked up</th><th>Delivered</th><th>Minutes</th></tr></thead><tbody>{(data.history || []).map((delivery) => <tr key={delivery.delivery_id}><td>{delivery.business_name}</td><td>#{delivery.order_id}</td><td>{delivery.status}</td><td>{dateText(delivery.assigned_at)}</td><td>{dateText(delivery.picked_up_at)}</td><td>{dateText(delivery.delivered_at)}</td><td>{delivery.tracking_time ?? '—'}</td></tr>)}{data.history?.length === 0 && <tr><td colSpan="7" className="text-secondary">No completed or cancelled deliveries in this period.</td></tr>}</tbody></table></div>
  </>;
}

function PageHeading({ title, description }) { return <div className="mb-4"><p className="text-uppercase small text-primary fw-semibold mb-2">Rider</p><h1 className="h2">{title}</h1><p className="text-secondary">{description}</p></div>; }
function Metric({ label, value }) { return <div className="col-sm-6 col-xl"><div className="card h-100"><div className="card-body"><div className="small text-secondary">{label}</div><div className="fw-semibold mt-1">{value}</div></div></div></div>; }
