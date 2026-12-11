import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api.js';

const money = (value) => `EGP ${Number(value || 0).toFixed(2)}`;
const localDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const today = localDate(new Date());
const monthStart = localDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1));

export default function PartnerWorkspace({ section }) {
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
      if (!section || section === 'business') {
        setData(await apiRequest('/api/partner/business'));
      } else if (section === 'products') {
        setData(await apiRequest('/api/partner/products'));
      } else if (section === 'performance') {
        const [business, sales, feedback] = await Promise.all([
          apiRequest('/api/partner/business'),
          apiRequest(`/api/partner/reports/sales?fromDate=${fromDate}&toDate=${toDate}`),
          apiRequest('/api/partner/reports/feedback'),
        ]);
        setData({ ...business, sales: sales.sales, feedback: feedback.overview });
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

  if (section === 'products') return <>{alerts}<ProductsPage data={data} busy={busy} act={act} /></>;
  if (section === 'performance') return <>{alerts}<PerformancePage data={data} busy={busy} load={load} fromDate={fromDate} toDate={toDate} setFromDate={setFromDate} setToDate={setToDate} /></>;
  if (section && section !== 'business') return <div className="alert alert-warning">Unknown partner page.</div>;

  return <>{alerts}<BusinessPage data={data} busy={busy} act={act} /></>;
}

function BusinessPage({ data, busy, act }) {
  const [businessForm, setBusinessForm] = useState({ businessType: 'Restaurant' });
  const [updateForm, setUpdateForm] = useState({ openingHour: '', closingHour: '', website: '', phone: '' });
  const business = data.business;

  useEffect(() => {
    if (business?.status === 'Rejected') {
      setBusinessForm({
        name: business.business_name, description: business.description || '', website: business.link_website || '', zoneId: String(business.zone_id),
        openingHour: formatTime(business.opening_hour), closingHour: formatTime(business.closing_hour), expectedDeliveryTime: business.expected_delivery_time,
        businessType: business.business_type, cuisineType: business.cuisine_type || '', foodCategory: business.food_category || '', pharmacyType: business.pharmacy_type || '',
      });
    }
  }, [business]);

  function updateBusinessField(event) {
    setBusinessForm((old) => ({ ...old, [event.target.name]: event.target.value }));
  }

  function updateInfoField(event) {
    setUpdateForm((old) => ({ ...old, [event.target.name]: event.target.value }));
  }

  async function registerBusiness(event) {
    event.preventDefault();
    const body = { ...businessForm, zoneId: Number(businessForm.zoneId), expectedDeliveryTime: Number(businessForm.expectedDeliveryTime) };
    const result = await act(() => apiRequest('/api/partner/business', { method: 'POST', body: JSON.stringify(body) }));
    if (result?.success) setBusinessForm({ businessType: 'Restaurant' });
  }

  async function updateBusiness(event) {
    event.preventDefault();
    const result = await act(() => apiRequest('/api/partner/business', { method: 'PUT', body: JSON.stringify(updateForm) }));
    if (result?.success) setUpdateForm({ openingHour: '', closingHour: '', website: '', phone: '' });
  }

  return <>
    <PageHeading title="My business" description="Register your business, track its status, and manage its hours, website, and phone numbers." />
    {!business ? <>
      <div className="alert alert-info">You have not registered a business yet. Business applications are reviewed by an admin.</div>
      <BusinessRegistrationForm businessForm={businessForm} onChange={updateBusinessField} zones={data.zones || []} busy={busy} onSubmit={registerBusiness} />
    </> : <>
      <div className="card shadow-sm mb-4"><div className="card-body">
        <div className="d-flex flex-wrap justify-content-between gap-2"><div><p className="text-uppercase small text-primary fw-semibold mb-1">Business status</p><h2 className="h3">{business.business_name}</h2></div><span className={`badge align-self-start ${business.status === 'Active' ? 'text-bg-success' : business.status === 'Suspended' ? 'text-bg-danger' : 'text-bg-secondary'}`}>{business.status}</span></div>
        <div className="row small mt-2"><div className="col-md-4">Type: {business.business_type}</div><div className="col-md-4">Zone: {business.zone_name}</div><div className="col-md-4">Hours: {formatTime(business.opening_hour)}–{formatTime(business.closing_hour)}</div></div>
        {business.status === 'Suspended' && <div className="alert alert-warning mt-3 mb-0"><strong>Suspension reason:</strong> {business.suspension_reason || 'No reason provided.'}</div>}
        {business.status === 'Rejected' && <div className="alert alert-warning mt-3 mb-0">Your business was rejected. Update its details below and submit a new application for review.</div>}
        {business.description && <p className="text-secondary mt-3 mb-1">{business.description}</p>}
        <div className="small">Website: {business.link_website || 'Not set'} · Expected delivery: {business.expected_delivery_time} minutes</div>
        <div className="small mt-2">Phones: {(data.phones || []).length ? data.phones.map((phone) => phone.phone).join(', ') : 'None saved'}</div>
      </div></div>
      {business.status === 'Rejected' && <BusinessRegistrationForm businessForm={businessForm} onChange={updateBusinessField} zones={data.zones || []} busy={busy} onSubmit={registerBusiness} />}
      {business.status !== 'Rejected' && <form className="card card-body shadow-sm" onSubmit={updateBusiness}>
        <h2 className="h5">Update business information</h2><p className="small text-secondary">Leave a field blank to keep its current value. Enter a phone number to add it.</p>
        <div className="row g-3">
          <div className="col-sm-6 col-lg-3"><label className="form-label">Opening time</label><input className="form-control" type="time" name="openingHour" value={updateForm.openingHour} onChange={updateInfoField} /></div>
          <div className="col-sm-6 col-lg-3"><label className="form-label">Closing time</label><input className="form-control" type="time" name="closingHour" value={updateForm.closingHour} onChange={updateInfoField} /></div>
          <div className="col-lg-3"><label className="form-label">Website</label><input className="form-control" name="website" maxLength="255" value={updateForm.website} onChange={updateInfoField} placeholder="Leave blank to keep" /></div>
          <div className="col-lg-3"><label className="form-label">Add phone</label><input className="form-control" name="phone" inputMode="numeric" maxLength="11" pattern="[0-9]{11}" title="Enter exactly 11 digits." value={updateForm.phone} onChange={updateInfoField} placeholder="11 digits" /></div>
        </div>
        <button className="btn btn-primary align-self-start mt-3" disabled={busy}>Save business information</button>
      </form>}
    </>}
  </>;
}

function BusinessRegistrationForm({ businessForm, onChange, zones, busy, onSubmit }) {
  const isRestaurant = businessForm.businessType === 'Restaurant';
  return <form className="card card-body shadow-sm" onSubmit={onSubmit}>
    <h2 className="h4">{businessForm.name ? 'Resubmit business application' : 'Business registration'}</h2>
    <div className="row g-3">
      <div className="col-md-6"><label className="form-label">Business name</label><input className="form-control" name="name" maxLength="100" value={businessForm.name || ''} onChange={onChange} required /></div>
      <div className="col-md-6"><label className="form-label">Business type</label><select className="form-select" name="businessType" value={businessForm.businessType || 'Restaurant'} onChange={onChange}><option>Restaurant</option><option>Pharmacy</option></select></div>
      <div className="col-12"><label className="form-label">Description (optional)</label><textarea className="form-control" name="description" maxLength="255" rows="2" value={businessForm.description || ''} onChange={onChange} /></div>
      <div className="col-md-6"><label className="form-label">Website (optional)</label><input className="form-control" name="website" maxLength="255" value={businessForm.website || ''} onChange={onChange} /></div>
      <div className="col-md-6"><label className="form-label">Zone</label><select className="form-select" name="zoneId" value={businessForm.zoneId || ''} onChange={onChange} required><option value="">Choose a zone</option>{zones.map((zone) => <option key={zone.zone_id} value={zone.zone_id}>{zone.zone_name}</option>)}</select></div>
      <div className="col-sm-6 col-lg-3"><label className="form-label">Opening time</label><input className="form-control" name="openingHour" type="time" value={businessForm.openingHour || ''} onChange={onChange} required /></div>
      <div className="col-sm-6 col-lg-3"><label className="form-label">Closing time</label><input className="form-control" name="closingHour" type="time" value={businessForm.closingHour || ''} onChange={onChange} required /></div>
      <div className="col-sm-6 col-lg-3"><label className="form-label">Expected delivery (minutes)</label><input className="form-control" name="expectedDeliveryTime" type="number" min="1" value={businessForm.expectedDeliveryTime || ''} onChange={onChange} required /></div>
      <div className="col-sm-6 col-lg-3"><label className="form-label">Phone (optional)</label><input className="form-control" name="phone" inputMode="numeric" maxLength="11" pattern="[0-9]{11}" title="Enter exactly 11 digits." value={businessForm.phone || ''} onChange={onChange} /></div>
      {isRestaurant ? <><div className="col-md-6"><label className="form-label">Cuisine type</label><input className="form-control" name="cuisineType" maxLength="50" value={businessForm.cuisineType || ''} onChange={onChange} required /></div><div className="col-md-6"><label className="form-label">Food category</label><input className="form-control" name="foodCategory" maxLength="50" value={businessForm.foodCategory || ''} onChange={onChange} required /></div></> : <div className="col-md-6"><label className="form-label">Pharmacy type</label><input className="form-control" name="pharmacyType" maxLength="50" value={businessForm.pharmacyType || ''} onChange={onChange} required /></div>}
    </div>
    <button className="btn btn-primary align-self-start mt-3" disabled={busy}>Submit for approval</button>
  </form>;
}

function ProductsPage({ data, busy, act }) {
  const [form, setForm] = useState(null);
  const [discountValues, setDiscountValues] = useState({});
  const suspended = data.business?.status === 'Suspended';
  function change(event) { setForm((old) => ({ ...old, [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value })); }

  async function save(event) {
    event.preventDefault();
    const payload = { ...form, price: Number(form.price), productId: form.productId || null };
    const result = await act(() => apiRequest('/api/partner/products', { method: 'POST', body: JSON.stringify(payload) }));
    if (result?.success) setForm(null);
  }

  return <>
    <PageHeading title="My products" description="Add and edit products, change availability, and set discounts." />
    {!data.business && <div className="alert alert-warning">Register a business before managing products. <Link to="/dashboard/partner/business">Register business</Link></div>}
    {suspended && <div className="alert alert-warning">The business is suspended, so product changes are currently disabled.</div>}
    {data.business && !suspended && <form className="card card-body mb-4 shadow-sm" onSubmit={save}>
      <h2 className="h5">{form?.productId ? 'Edit product' : 'Add product'}</h2><div className="row g-3">
        <div className="col-md-4"><label className="form-label">Name</label><input className="form-control" name="name" maxLength="100" value={form?.name || ''} onChange={change} required /></div>
        <div className="col-md-4"><label className="form-label">Category</label><input className="form-control" name="category" maxLength="50" value={form?.category || ''} onChange={change} required /></div>
        <div className="col-md-4"><label className="form-label">Price (EGP)</label><input className="form-control" name="price" type="number" min="0.01" step="0.01" value={form?.price || ''} onChange={change} required /></div>
        <div className="col-md-9"><label className="form-label">Description (optional)</label><input className="form-control" name="description" maxLength="255" value={form?.description || ''} onChange={change} /></div>
        <div className="col-md-3 d-flex align-items-end"><div className="form-check mb-2"><input className="form-check-input" name="isAvailable" type="checkbox" checked={form?.isAvailable ?? true} onChange={change} /><label className="form-check-label">Available</label></div></div>
      </div><div className="d-flex gap-2 mt-3"><button className="btn btn-primary" disabled={busy}>{form?.productId ? 'Save product' : 'Add product'}</button>{form && <button type="button" className="btn btn-outline-secondary" onClick={() => setForm(null)}>Cancel</button>}</div>
    </form>}
    <div className="table-responsive"><table className="table table-striped align-middle bg-white"><thead><tr><th>Product</th><th>Price</th><th>Discount</th><th>Final price</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      {(data.products || []).map((product) => <tr key={product.product_id}><td><div className="fw-semibold">{product.product_name}</div><div className="small text-secondary">{product.category}</div></td><td>{money(product.price)}</td><td>{money(product.discount_amount)}</td><td>{money(product.final_price)}</td><td>{product.is_available ? 'Available' : 'Unavailable'}</td><td><div className="d-flex flex-wrap gap-2">{!suspended && <><button className="btn btn-sm btn-outline-secondary" onClick={() => setForm({ productId: product.product_id, name: product.product_name, category: product.category, description: product.description || '', price: product.price, isAvailable: Boolean(product.is_available) })}>Edit</button><button className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => act(() => apiRequest(`/api/partner/products/${product.product_id}/availability`, { method: 'PUT', body: JSON.stringify({ isAvailable: !product.is_available }) }))}>{product.is_available ? 'Deactivate' : 'Activate'}</button><div className="input-group input-group-sm discount-input"><input aria-label={`Discount for ${product.product_name}`} className="form-control" type="number" min="0" max={product.price / 2} step="0.01" value={discountValues[product.product_id] ?? product.discount_amount} onChange={(event) => setDiscountValues((old) => ({ ...old, [product.product_id]: event.target.value }))} /><button className="btn btn-outline-success" disabled={busy} onClick={() => act(() => apiRequest(`/api/partner/products/${product.product_id}/promotion`, { method: 'PUT', body: JSON.stringify({ discountAmount: Number(discountValues[product.product_id] ?? product.discount_amount) }) }))}>Set discount</button><button className="btn btn-outline-secondary" title="Remove discount" disabled={busy} onClick={() => act(() => apiRequest(`/api/partner/products/${product.product_id}/promotion`, { method: 'PUT', body: JSON.stringify({ discountAmount: 0 }) }))}>Clear</button></div></>}</div></td></tr>)}
      {data.products?.length === 0 && <tr><td colSpan="6" className="text-secondary">No products registered yet.</td></tr>}
    </tbody></table></div>
  </>;
}

function PerformancePage({ data, fromDate, toDate, setFromDate, setToDate, load, busy }) {
  return <>
    <PageHeading title="Business performance" description="Review product sales for a selected period and the feedback overview for your business." />
    {!data.business && <div className="alert alert-warning">Register a business before viewing its reports.</div>}
    {data.business && <>
      <form className="card card-body mb-4" onSubmit={(event) => { event.preventDefault(); load(); }}>
        <div className="row g-3 align-items-end"><div className="col-sm-5"><label className="form-label">From</label><input className="form-control" type="date" value={fromDate} max={toDate} onChange={(event) => setFromDate(event.target.value)} required /></div><div className="col-sm-5"><label className="form-label">To</label><input className="form-control" type="date" value={toDate} min={fromDate} onChange={(event) => setToDate(event.target.value)} required /></div><div className="col-sm-2"><button className="btn btn-primary" disabled={busy}>Refresh</button></div></div>
      </form>
      <div className="row g-3 mb-4"><div className="col-md-3"><Metric label="Average rating" value={data.feedback?.avg_rating ?? 'No ratings'} /></div><div className="col-md-3"><Metric label="Feedback" value={data.feedback?.number_of_feedbacks ?? 0} /></div><div className="col-md-6"><Metric label="Rating breakdown" value={data.feedback ? `5★ ${data.feedback.five_star} · 4★ ${data.feedback.four_star} · 3★ ${data.feedback.three_star} · 2★ ${data.feedback.two_star} · 1★ ${data.feedback.one_star}` : '—'} /></div></div>
      <h2 className="h5">Sales by product</h2><div className="table-responsive"><table className="table table-striped bg-white"><thead><tr><th>Product</th><th>Units sold</th><th>Revenue</th></tr></thead><tbody>{(data.sales || []).map((row) => <tr key={row.product_id}><td>{row.product_name}</td><td>{row.units_sold}</td><td>{money(row.revenue_per_product)}</td></tr>)}{data.sales?.length === 0 && <tr><td colSpan="3" className="text-secondary">No sales in this period.</td></tr>}</tbody></table></div>
    </>}
  </>;
}

function PageHeading({ title, description }) { return <div className="mb-4"><p className="text-uppercase small text-primary fw-semibold mb-2">Partner</p><h1 className="h2">{title}</h1><p className="text-secondary">{description}</p></div>; }
function Metric({ label, value }) { return <div className="card h-100"><div className="card-body"><div className="small text-secondary">{label}</div><div className="fw-semibold mt-1">{value}</div></div></div>; }
function formatTime(value) {
  const text = String(value || '');
  return text.includes('T') ? text.slice(11, 16) : text.slice(0, 5);
}
