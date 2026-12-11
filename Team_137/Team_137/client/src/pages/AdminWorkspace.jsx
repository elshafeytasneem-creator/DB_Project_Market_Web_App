import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';

const money = (value) => `EGP ${Number(value || 0).toFixed(2)}`;
const localDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const today = localDate(new Date());
const monthStart = localDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const dateText = (value) => value ? new Date(value).toLocaleDateString() : '—';

export default function AdminWorkspace({ section }) {
  const { user } = useAuth();
  const isSuperAdmin = user.adminRole === 'Super Admin';
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [insight, setInsight] = useState('zones');
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [reportDate, setReportDate] = useState(today);

  const load = useCallback(async () => {
    setError('');
    try {
      if (!section) {
        const [profile, dashboard] = await Promise.all([
          apiRequest('/api/admin/profile'), apiRequest('/api/admin/dashboard'),
        ]);
        setData({ profile: profile.profile, ...dashboard });
      } else if (section === 'approvals') {
        setData(await apiRequest('/api/admin/businesses/pending'));
      } else if (section === 'businesses') {
        setData(await apiRequest('/api/admin/businesses'));
      } else if (section === 'customers') {
        setData(await apiRequest('/api/admin/customers'));
      } else if (section === 'zones') {
        setData(await apiRequest('/api/admin/zones'));
      } else if (section === 'super-admin') {
        await apiRequest('/api/dashboard/admin/super-admin');
        setData(await apiRequest('/api/admin/admins'));
      } else if (section === 'insights') {
        let result;
        if (insight === 'zones') result = await apiRequest(`/api/admin/insights/zone-comparison?fromDate=${fromDate}&toDate=${toDate}`);
        if (insight === 'revenue') result = await apiRequest(`/api/admin/insights/revenue?date=${reportDate}`);
        if (insight === 'riders') result = await apiRequest(`/api/admin/insights/riders?fromDate=${fromDate}&toDate=${toDate}`);
        if (insight === 'market') result = await apiRequest('/api/admin/insights/market');
        setData(result || {});
      } else setData({});
    } catch (requestError) { setError(requestError.message); }
  }, [section, insight, fromDate, toDate, reportDate]);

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

  if (section === 'approvals') return <>{alerts}<ApprovalsPage data={data} busy={busy} act={act} /></>;
  if (section === 'businesses') return <>{alerts}<BusinessesPage data={data} busy={busy} act={act} isSuperAdmin={isSuperAdmin} statusFilter={statusFilter} setStatusFilter={setStatusFilter} typeFilter={typeFilter} setTypeFilter={setTypeFilter} /></>;
  if (section === 'customers') return <>{alerts}<CustomersPage data={data} busy={busy} act={act} /></>;
  if (section === 'zones') return <>{alerts}<ZonesPage data={data} busy={busy} act={act} isSuperAdmin={isSuperAdmin} /></>;
  if (section === 'super-admin') {
    if (!isSuperAdmin) return <div className="alert alert-warning">This section is available to Super Admins only.</div>;
    return <>{alerts}<SuperAdminPage data={data} busy={busy} act={act} /></>;
  }
  if (section === 'insights') return <>{alerts}<InsightsPage data={data} insight={insight} setInsight={setInsight} fromDate={fromDate} toDate={toDate} reportDate={reportDate} setFromDate={setFromDate} setToDate={setToDate} setReportDate={setReportDate} load={load} busy={busy} /></>;
  if (section) return <div className="alert alert-warning">Unknown admin page.</div>;
  return <>{alerts}<AdminHome data={data} user={user} /></>;
}

function AdminHome({ data, user }) {
  const health = data.health;
  const discrepancyCount = data.discrepancies?.length || 0;
  return <>
    <PageHeading title={`Welcome, ${user.displayName}`} description={`${data.profile?.role || user.adminRole}${data.profile?.zoneName ? ` · ${data.profile.zoneName}` : ''} administrator dashboard.`} />
    <div className={`alert ${discrepancyCount ? 'alert-warning' : 'alert-success'}`} role="status">
      {discrepancyCount ? <><strong>Order total warning:</strong> {discrepancyCount} order(s) have a total or payment mismatch. Review reconciliation details below.</> : 'Order reconciliation found no total or payment mismatches.'}
    </div>
    <div className="row g-3 mb-4">
      <Metric label="Active businesses" value={health?.active_businesses ?? '—'} />
      <Metric label="Available riders" value={health?.available_riders ?? '—'} />
      <Metric label="Orders today" value={health?.orders_today ?? '—'} />
      <Metric label="Average delivery today" value={health?.avg_delivery_time_today == null ? '—' : `${health.avg_delivery_time_today} min`} />
      <Metric label="Low ratings today" value={health?.low_ratings_today ?? '—'} />
    </div>
    <h2 className="h5">Order total reconciliation</h2>
    <div className="table-responsive"><table className="table table-striped bg-white"><thead><tr><th>Order</th><th>Expected</th><th>Order total</th><th>Payment</th></tr></thead><tbody>
      {(data.discrepancies || []).map((row) => <tr key={row.order_id}><td>#{row.order_id}</td><td>{money(row.expected_total)}</td><td>{money(row.order_total)}</td><td>{row.payment_amount == null ? 'Missing payment' : money(row.payment_amount)}</td></tr>)}
      {data.discrepancies?.length === 0 && <tr><td colSpan="4" className="text-secondary">No reconciliation warnings.</td></tr>}
    </tbody></table></div>
  </>;
}

function ApprovalsPage({ data, busy, act }) {
  return <>
    <PageHeading title="Pending business approvals" description="Approve or reject business applications from this page." />
    <div className="row g-3">{(data.businesses || []).map((business) => <div className="col-lg-6" key={business.business_id}><article className="card h-100 shadow-sm"><div className="card-body"><div className="d-flex justify-content-between"><h2 className="h5">{business.business_name}</h2><span className="badge text-bg-warning">Pending</span></div><div className="small text-secondary mb-3">{business.business_type} · {business.zone_name} · Partner: {business.partner_name}</div><div className="d-flex gap-2"><button className="btn btn-success" disabled={busy} onClick={() => act(() => apiRequest(`/api/admin/businesses/${business.business_id}/approve`, { method: 'POST' }))}>Approve</button><button className="btn btn-outline-danger" disabled={busy} onClick={() => { if (window.confirm(`Reject the application for ${business.business_name}?`)) act(() => apiRequest(`/api/admin/businesses/${business.business_id}/reject`, { method: 'POST' })); }}>Reject</button></div></div></article></div>)}{data.businesses?.length === 0 && <div className="col-12"><div className="alert alert-light border">There are no pending business applications.</div></div>}</div>
  </>;
}

function BusinessesPage({ data, busy, act, isSuperAdmin, statusFilter, setStatusFilter, typeFilter, setTypeFilter }) {
  const businesses = (data.businesses || []).filter((business) => (statusFilter === 'All' || business.status === statusFilter) && (typeFilter === 'All' || business.business_type === typeFilter));
  async function suspend(business) {
    const reason = window.prompt(`Enter a suspension reason for ${business.business_name}:`);
    if (!reason?.trim()) return;
    if (!window.confirm(`Suspend ${business.business_name}? Its products will be disabled and eligible orders cancelled/refunded.`)) return;
    await act(() => apiRequest(`/api/admin/businesses/${business.business_id}/suspend`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) }));
  }
  return <>
    <PageHeading title="Businesses" description="Browse and filter business profiles. Admin scope is checked by the database when a business is changed." />
    <div className="row g-3 mb-3"><div className="col-sm-6 col-md-4"><label className="form-label">Status</label><select className="form-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>{['All', 'Pending', 'Active', 'Suspended', 'Rejected'].map((value) => <option key={value}>{value}</option>)}</select></div><div className="col-sm-6 col-md-4"><label className="form-label">Business type</label><select className="form-select" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>{['All', 'Restaurant', 'Pharmacy'].map((value) => <option key={value}>{value}</option>)}</select></div></div>
    <div className="table-responsive"><table className="table table-striped align-middle bg-white"><thead><tr><th>Business</th><th>Type</th><th>Zone</th><th>Partner</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      {businesses.map((business) => <tr key={business.business_id}><td>{business.business_name}{business.status === 'Suspended' && <div className="small text-danger mt-1">Suspension reason: {business.suspension_reason || 'No reason recorded.'}</div>}</td><td>{business.business_type}</td><td>{business.zone_name}</td><td>{business.partner_name}</td><td><span className={`badge ${business.status === 'Active' ? 'text-bg-success' : business.status === 'Suspended' ? 'text-bg-danger' : 'text-bg-secondary'}`}>{business.status}</span></td><td><div className="d-flex gap-2">{business.status === 'Active' && Number(business.can_manage) === 1 && <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => suspend(business)}>Suspend</button>}{business.status === 'Suspended' && isSuperAdmin && <button className="btn btn-sm btn-outline-success" disabled={busy} onClick={() => { if (window.confirm(`Reinstate ${business.business_name}?`)) act(() => apiRequest(`/api/admin/businesses/${business.business_id}/reinstate`, { method: 'POST' })); }}>Reinstate</button>}</div></td></tr>)}
      {businesses.length === 0 && <tr><td colSpan="6" className="text-secondary">No businesses match these filters.</td></tr>}
    </tbody></table></div>
  </>;
}

function CustomersPage({ data, busy, act }) {
  const [voucher, setVoucher] = useState({ customerId: '', promoCode: '', isPercentage: false, amount: '', expiryDate: '' });
  const [blacklist, setBlacklist] = useState({ customerId: '', reason: '' });
  const blacklistedIds = new Set((data.blacklists || []).map((row) => Number(row.customer_id)));
  const eligibleCustomers = (data.customers || []).filter((customer) => !blacklistedIds.has(Number(customer.customer_id)) && customer.account_status !== 'Blacklisted');
  const manageableCustomers = eligibleCustomers.filter((customer) => Number(customer.can_manage) === 1);
  return <>
    <PageHeading title="Customers, vouchers, and blacklists" description="Issue customer vouchers, blacklist customers, and lift only blacklists that you set." />
    <div className="row g-4 mb-4"><div className="col-lg-6"><form className="card card-body h-100" onSubmit={async (event) => { event.preventDefault(); const customer = data.customers?.find((row) => Number(row.customer_id) === Number(voucher.customerId)); if (!window.confirm(`Issue voucher ${voucher.promoCode} to ${customer?.customer_name || 'this customer'}? The voucher cannot be withdrawn after issue.`)) return; const result = await act(() => apiRequest('/api/admin/vouchers', { method: 'POST', body: JSON.stringify({ ...voucher, customerId: Number(voucher.customerId), amount: Number(voucher.amount) }) })); if (result?.success) setVoucher({ customerId: '', promoCode: '', isPercentage: false, amount: '', expiryDate: '' }); }}>
      <h2 className="h5">Issue voucher</h2><div className="mb-3"><label className="form-label">Customer</label><select className="form-select" value={voucher.customerId} onChange={(event) => setVoucher((old) => ({ ...old, customerId: event.target.value }))} required><option value="">Choose customer</option>{eligibleCustomers.map((customer) => <option key={customer.customer_id} value={customer.customer_id}>{customer.customer_name} · {customer.username}</option>)}</select></div>
      <div className="row g-3"><div className="col-md-6"><label className="form-label">Promo code</label><input className="form-control" maxLength="30" value={voucher.promoCode} onChange={(event) => setVoucher((old) => ({ ...old, promoCode: event.target.value }))} required /></div><div className="col-md-6"><label className="form-label">Discount type</label><select className="form-select" value={String(voucher.isPercentage)} onChange={(event) => setVoucher((old) => ({ ...old, isPercentage: event.target.value === 'true' }))}><option value="false">Fixed amount (EGP)</option><option value="true">Percentage</option></select></div><div className="col-md-6"><label className="form-label">Amount</label><input className="form-control" type="number" min="0.01" step="0.01" value={voucher.amount} onChange={(event) => setVoucher((old) => ({ ...old, amount: event.target.value }))} required /></div><div className="col-md-6"><label className="form-label">Expiry date</label><input className="form-control" type="date" min={today} value={voucher.expiryDate} onChange={(event) => setVoucher((old) => ({ ...old, expiryDate: event.target.value }))} required /></div></div>
      <button className="btn btn-primary align-self-start mt-3" disabled={busy}>Issue voucher</button>
    </form></div><div className="col-lg-6"><form className="card card-body h-100" onSubmit={async (event) => { event.preventDefault(); const customer = manageableCustomers.find((row) => Number(row.customer_id) === Number(blacklist.customerId)); if (!customer || !window.confirm(`Blacklist ${customer.customer_name}? Eligible orders may be cancelled, refunds processed, and unused vouchers removed.`)) return; const result = await act(() => apiRequest(`/api/admin/customers/${blacklist.customerId}/blacklist`, { method: 'POST', body: JSON.stringify({ reason: blacklist.reason }) })); if (result?.success) setBlacklist({ customerId: '', reason: '' }); }}>
      <h2 className="h5">Blacklist customer</h2><div className="mb-3"><label className="form-label">Customer</label><select className="form-select" value={blacklist.customerId} onChange={(event) => setBlacklist((old) => ({ ...old, customerId: event.target.value }))} required><option value="">Choose customer</option>{manageableCustomers.map((customer) => <option key={customer.customer_id} value={customer.customer_id}>{customer.customer_name} · {customer.username} · {customer.active_zone || 'No zone'}</option>)}</select></div><div><label className="form-label">Reason</label><textarea className="form-control" maxLength="255" value={blacklist.reason} onChange={(event) => setBlacklist((old) => ({ ...old, reason: event.target.value }))} required /></div><button className="btn btn-outline-danger align-self-start mt-3" disabled={busy}>Blacklist customer</button>
    </form></div></div>
    <h2 className="h5">Active vouchers</h2><div className="table-responsive mb-4"><table className="table table-striped bg-white"><thead><tr><th>Code</th><th>Customer</th><th>Discount</th><th>Expires</th></tr></thead><tbody>{(data.vouchers || []).map((item) => <tr key={item.voucher_id}><td>{item.promo_code}</td><td>{data.customers?.find((customer) => Number(customer.customer_id) === Number(item.customer_id))?.customer_name || `Customer #${item.customer_id}`}</td><td>{item.is_percentage ? `${item.amount}%` : money(item.amount)}</td><td>{dateText(item.expiry_date)}</td></tr>)}{data.vouchers?.length === 0 && <tr><td colSpan="4" className="text-secondary">No active vouchers.</td></tr>}</tbody></table></div>
    <h2 className="h5">Blacklisted customers</h2><div className="table-responsive"><table className="table table-striped bg-white"><thead><tr><th>Customer</th><th>Reason</th><th>Set by</th><th>Action</th></tr></thead><tbody>{(data.blacklists || []).map((item) => <tr key={item.customer_id}><td>{item.customer_name}</td><td>{item.reason}</td><td>{item.blacklisted_by}</td><td>{item.canLift ? <button className="btn btn-sm btn-outline-success" disabled={busy} onClick={() => act(() => apiRequest(`/api/admin/customers/${item.customer_id}/lift-blacklist`, { method: 'POST' }))}>Lift blacklist</button> : <span className="small text-secondary">Only the setting admin can lift</span>}</td></tr>)}{data.blacklists?.length === 0 && <tr><td colSpan="4" className="text-secondary">No blacklisted customers.</td></tr>}</tbody></table></div>
  </>;
}

function ZonesPage({ data, busy, act, isSuperAdmin }) {
  const [zoneName, setZoneName] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('');
  const [fees, setFees] = useState({});
  return <>
    <PageHeading title="Zones" description="View delivery fees for all zones. Only Super Admins can create zones or change their fees." />
    {isSuperAdmin && <form className="card card-body mb-4" onSubmit={async (event) => { event.preventDefault(); if (!window.confirm(`Create zone ${zoneName.trim()} with a delivery fee of ${money(deliveryFee)}? Zones cannot be deleted from this application.`)) return; const result = await act(() => apiRequest('/api/admin/zones', { method: 'POST', body: JSON.stringify({ zoneName, deliveryFee: Number(deliveryFee) }) })); if (result?.success) { setZoneName(''); setDeliveryFee(''); } }}><h2 className="h5">Create zone</h2><div className="row g-3"><div className="col-md-6"><label className="form-label">Zone name</label><input className="form-control" maxLength="50" value={zoneName} onChange={(event) => setZoneName(event.target.value)} required /></div><div className="col-md-4"><label className="form-label">Delivery fee (EGP)</label><input className="form-control" type="number" min="0" step="0.01" value={deliveryFee} onChange={(event) => setDeliveryFee(event.target.value)} required /></div><div className="col-md-2 d-flex align-items-end"><button className="btn btn-primary" disabled={busy}>Create</button></div></div></form>}
    <div className="table-responsive"><table className="table table-striped align-middle bg-white"><thead><tr><th>Zone</th><th>Delivery fee</th>{isSuperAdmin && <th>Update fee</th>}</tr></thead><tbody>{(data.zones || []).map((zone) => <tr key={zone.zone_id}><td>{zone.zone_name}</td><td>{money(zone.delivery_fee)}</td>{isSuperAdmin && <td><div className="input-group input-group-sm zone-fee-input"><input className="form-control" type="number" min="0" step="0.01" aria-label={`Delivery fee for ${zone.zone_name}`} value={fees[zone.zone_id] ?? zone.delivery_fee} onChange={(event) => setFees((old) => ({ ...old, [zone.zone_id]: event.target.value }))} /><button className="btn btn-outline-primary" disabled={busy} onClick={() => act(() => apiRequest(`/api/admin/zones/${zone.zone_id}/fee`, { method: 'PUT', body: JSON.stringify({ deliveryFee: Number(fees[zone.zone_id] ?? zone.delivery_fee) }) }))}>Save</button></div></td>}</tr>)}{data.zones?.length === 0 && <tr><td colSpan={isSuperAdmin ? 3 : 2} className="text-secondary">No zones available.</td></tr>}</tbody></table></div>
  </>;
}

function SuperAdminPage({ data, busy, act }) {
  const [form, setForm] = useState({ role: 'Zone Admin' });
  const [assignedZones, setAssignedZones] = useState({});
  function change(event) { setForm((old) => ({ ...old, [event.target.name]: event.target.value })); }
  const admins = (data.admins || []).filter((admin) => admin.role === 'Zone Admin');
  return <>
    <PageHeading title="Super Admin controls" description="Create administrators and assign or move Zone Admins between zones." />
    <form className="card card-body shadow-sm mb-4" onSubmit={async (event) => { event.preventDefault(); if (!window.confirm(`Create a ${form.role} account for ${form.firstName} ${form.lastName}? Admin accounts cannot be removed from this application.`)) return; const result = await act(() => apiRequest('/api/admin/admins', { method: 'POST', body: JSON.stringify({ ...form, zoneId: form.role === 'Zone Admin' ? Number(form.zoneId) : null }) })); if (result?.success) setForm({ role: 'Zone Admin' }); }}>
      <h2 className="h5">Create admin</h2><div className="row g-3">
        <div className="col-md-4"><label className="form-label">First name</label><input className="form-control" name="firstName" maxLength="30" value={form.firstName || ''} onChange={change} required /></div><div className="col-md-4"><label className="form-label">Middle name (optional)</label><input className="form-control" name="middleName" maxLength="30" value={form.middleName || ''} onChange={change} /></div><div className="col-md-4"><label className="form-label">Last name</label><input className="form-control" name="lastName" maxLength="30" value={form.lastName || ''} onChange={change} required /></div>
        <div className="col-md-4"><label className="form-label">Username</label><input className="form-control" name="username" maxLength="30" value={form.username || ''} onChange={change} required /></div><div className="col-md-4"><label className="form-label">Password</label><input className="form-control" name="password" type="password" maxLength="30" value={form.password || ''} onChange={change} required /></div><div className="col-md-4"><label className="form-label">Email</label><input className="form-control" name="email" type="email" maxLength="100" value={form.email || ''} onChange={change} required /></div>
        <div className="col-md-4"><label className="form-label">Phone (optional)</label><input className="form-control" name="phone" inputMode="numeric" maxLength="11" pattern="[0-9]{11}" title="Enter exactly 11 digits." value={form.phone || ''} onChange={change} /></div><div className="col-md-4"><label className="form-label">Date of birth (optional)</label><input className="form-control" name="dob" type="date" max={today} value={form.dob || ''} onChange={change} /></div><div className="col-md-4"><label className="form-label">Admin role</label><select className="form-select" name="role" value={form.role} onChange={change}><option>Zone Admin</option><option>Super Admin</option></select></div>
        {form.role === 'Zone Admin' && <div className="col-md-4"><label className="form-label">Assigned zone</label><select className="form-select" name="zoneId" value={form.zoneId || ''} onChange={change} required><option value="">Choose a zone</option>{(data.zones || []).map((zone) => <option key={zone.zone_id} value={zone.zone_id}>{zone.zone_name}</option>)}</select></div>}
      </div><button className="btn btn-primary align-self-start mt-3" disabled={busy}>Create admin</button>
    </form>
    <h2 className="h5">Assign or move a Zone Admin</h2><div className="list-group">{admins.map((admin) => <div className="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-3" key={admin.admin_id}><div><div className="fw-semibold">{admin.admin_name}</div><div className="small text-secondary">{admin.username} · Current zone: {admin.zone_name || 'Unassigned'}</div></div><div className="d-flex gap-2"><select className="form-select form-select-sm" aria-label={`New zone for ${admin.admin_name}`} value={assignedZones[admin.admin_id] || ''} onChange={(event) => setAssignedZones((old) => ({ ...old, [admin.admin_id]: event.target.value }))}><option value="">Choose zone</option>{(data.zones || []).map((zone) => <option key={zone.zone_id} value={zone.zone_id}>{zone.zone_name}</option>)}</select><button className="btn btn-sm btn-outline-primary" disabled={busy || !assignedZones[admin.admin_id]} onClick={() => act(() => apiRequest(`/api/admin/admins/${admin.admin_id}/zone`, { method: 'PUT', body: JSON.stringify({ zoneId: Number(assignedZones[admin.admin_id]) }) }))}>Assign</button></div></div>)}{admins.length === 0 && <div className="list-group-item text-secondary">No Zone Admins have been created yet.</div>}</div>
  </>;
}

function InsightsPage({ data, insight, setInsight, fromDate, toDate, reportDate, setFromDate, setToDate, setReportDate, load, busy }) {
  const tabs = [['zones', 'Zone comparison'], ['revenue', 'Daily revenue'], ['riders', 'Riders'], ['market', 'Market']];
  return <>
    <PageHeading title="Platform insights" description="Review zone performance, daily revenue, rider performance, product sales, and business ratings." />
    <div className="nav nav-pills gap-2 mb-4">{tabs.map(([value, label]) => <button key={value} className={`nav-link${insight === value ? ' active' : ''}`} onClick={() => setInsight(value)}>{label}</button>)}</div>
    {(insight === 'zones' || insight === 'riders') && <DateRange fromDate={fromDate} toDate={toDate} setFromDate={setFromDate} setToDate={setToDate} load={load} busy={busy} />}
    {insight === 'revenue' && <form className="card card-body mb-4" onSubmit={(event) => { event.preventDefault(); load(); }}><div className="row g-3 align-items-end"><div className="col-md-5"><label className="form-label">Report date</label><input className="form-control" type="date" max={today} value={reportDate} onChange={(event) => setReportDate(event.target.value)} required /></div><div className="col-md-2"><button className="btn btn-primary" disabled={busy}>Run report</button></div></div></form>}
    {insight === 'zones' && <><div className="small text-secondary mb-2">Orders, commission, completed delivery count, and average delivery time use {data.deliverySpeedPeriod?.fromDate || fromDate} to {data.deliverySpeedPeriod?.toDate || toDate}.</div><DataTable headers={['Zone', 'Active businesses', 'Orders', 'Average order', 'Platform commission', 'Delivered count', 'Average minutes']} rows={(data.zones || []).map((row) => [row.zone_name, row.business_count, row.number_of_orders ?? 0, money(row.avg_order_total), money(row.platform_commission), row.delivery_count, row.avg_tracking_time == null ? '—' : `${row.avg_tracking_time} min`])} empty="No zone comparison data." /></>}
    {insight === 'revenue' && <DataTable headers={['Zone', 'Business type', 'Suborders', 'Gross sales', 'Delivery fees', 'Platform commission']} rows={(data.report || []).map((row) => [row.zone_name, row.business_type, row.number_of_suborders, money(row.gross_sales), money(row.delivery_fees), money(row.platform_commission)])} empty="No revenue rows for this date." />}
    {insight === 'riders' && <><h2 className="h5">Top riders for this period</h2><DataTable headers={['Rank', 'Rider', 'Completed deliveries']} rows={(data.topRiders || []).map((row) => [row.rider_rank, row.rider_name, row.completed_delivery_count])} empty="No completed deliveries in this period." /><h2 className="h5 mt-4">Rider performance summary (all-time)</h2><DataTable headers={['Rider', 'Zone', 'Completed deliveries', 'Average rating']} rows={(data.performance || []).map((row) => [row.rider_name, row.zone_name, row.completed_deliveries, row.avg_rating ?? 'No ratings'])} empty="No rider performance rows." /></>}
    {insight === 'market' && <><h2 className="h5">Top-selling products</h2><DataTable headers={['Product', 'Business', 'Type', 'Units sold', 'Revenue']} rows={(data.topProducts || []).map((row) => [row.product_name, row.business_name, row.business_type, row.units_sold, money(row.total_revenue)])} empty="No product sales data." /><h2 className="h5 mt-4">Business ratings</h2><DataTable headers={['Business', 'Average rating', 'Ratings']} rows={(data.businessRatings || []).map((row) => [row.business_name, row.avg_rating ?? 'No ratings', row.ratings_count])} empty="No business ratings." /></>}
  </>;
}

function DateRange({ fromDate, toDate, setFromDate, setToDate, load, busy }) {
  return <form className="card card-body mb-4" onSubmit={(event) => { event.preventDefault(); load(); }}><div className="row g-3 align-items-end"><div className="col-sm-5"><label className="form-label">From</label><input className="form-control" type="date" value={fromDate} max={toDate} onChange={(event) => setFromDate(event.target.value)} required /></div><div className="col-sm-5"><label className="form-label">To</label><input className="form-control" type="date" value={toDate} min={fromDate} onChange={(event) => setToDate(event.target.value)} required /></div><div className="col-sm-2"><button className="btn btn-primary" disabled={busy}>Run report</button></div></div></form>;
}

function DataTable({ headers, rows, empty }) {
  return <div className="table-responsive"><table className="table table-striped align-middle bg-white"><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}{rows.length === 0 && <tr><td colSpan={headers.length} className="text-secondary">{empty}</td></tr>}</tbody></table></div>;
}

function PageHeading({ title, description }) { return <div className="mb-4"><p className="text-uppercase small text-primary fw-semibold mb-2">Admin</p><h1 className="h2">{title}</h1><p className="text-secondary">{description}</p></div>; }
function Metric({ label, value }) { return <div className="col-sm-6 col-xl"><div className="card h-100"><div className="card-body"><div className="small text-secondary">{label}</div><div className="fw-semibold mt-1">{value}</div></div></div></div>; }
