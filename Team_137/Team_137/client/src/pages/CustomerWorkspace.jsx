import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';

const money = (value) => `EGP ${Number(value || 0).toFixed(2)}`;
const dateText = (value) => value ? new Date(value).toLocaleString() : '—';

export default function CustomerWorkspace({ section }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [productNotes, setProductNotes] = useState({});
  const [voucherId, setVoucherId] = useState('');
  const [preview, setPreview] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [cardId, setCardId] = useState('');
  const [reorderAddress, setReorderAddress] = useState({});
  const [feedbackValues, setFeedbackValues] = useState({});
  const [favoriteBusy, setFavoriteBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      if (!section) {
        const result = await apiRequest('/api/customer/profile');
        setData({ profile: result.profile });
      } else if (section === 'addresses') {
        setData(await apiRequest('/api/customer/addresses'));
      } else if (section === 'cards') {
        setData(await apiRequest('/api/customer/cards'));
      } else if (section === 'browse') {
        const result = await apiRequest('/api/customer/browse/categories');
        setData({ categories: result.categories, businesses: [] });
      } else if (section === 'favorites') {
        const [favorites, recommendations] = await Promise.all([
          apiRequest('/api/customer/favorites'), apiRequest('/api/customer/recommendations'),
        ]);
        setData({ ...favorites, recommendations: recommendations.products });
      } else if (section === 'cart') {
        const [cart, options] = await Promise.all([
          apiRequest('/api/customer/cart'), apiRequest('/api/customer/checkout/options'),
        ]);
        setData({ ...cart, ...options });
      } else if (section === 'orders') {
        const [orders, addresses] = await Promise.all([
          apiRequest('/api/customer/orders'), apiRequest('/api/customer/addresses'),
        ]);
        setData({ orders: orders.orders, addresses: addresses.addresses });
      } else {
        setData({});
      }
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [section]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  async function act(operation) {
    setBusy(true);
    setError('');
    setNotice('');
    setNotice('');
    try {
      const result = await operation();
      setPreview(null);
      if (result?.message) setNotice(result.message);
      await load();
      return result;
    } catch (requestError) {
      setError(requestError.message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function searchBusinesses(event) {
    event.preventDefault();
    try {
      const result = await apiRequest(`/api/customer/browse/search?keyword=${encodeURIComponent(search)}`);
      setData((current) => ({ ...current, businesses: result.businesses }));
      setError('');
    } catch (requestError) { setError(requestError.message); }
  }

  async function browseCategory(event) {
    const category = event.target.value;
    if (!category) return;
    try {
      const result = await apiRequest(`/api/customer/browse/category?category=${encodeURIComponent(category)}`);
      setData((current) => ({ ...current, businesses: result.businesses }));
      setError('');
    } catch (requestError) { setError(requestError.message); }
  }

  async function showBusiness(id) {
    setSelectedBusiness(null);
    setError('');
    try { setSelectedBusiness(await apiRequest(`/api/customer/businesses/${id}`)); }
    catch (requestError) { setError(requestError.message); }
  }

  async function toggleFavorite(itemId, itemType) {
    setFavoriteBusy(true);
    try {
      const result = await apiRequest('/api/customer/favorites/toggle', {
        method: 'POST', body: JSON.stringify({ itemId, itemType }),
      });
      setNotice(result.message);
      if (section === 'favorites') await load();
      if (selectedBusiness) await showBusiness(selectedBusiness.business.business_id);
    } catch (requestError) { setError(requestError.message); }
    finally { setFavoriteBusy(false); }
  }

  async function previewCheckout(nextVoucherId = voucherId) {
    setVoucherId(nextVoucherId);
    setPreview(null);
    try {
      const result = await apiRequest('/api/customer/checkout/preview', {
        method: 'POST', body: JSON.stringify({ voucherId: nextVoucherId || null }),
      });
      setPreview(result);
      setError('');
    } catch (requestError) { setError(requestError.message); }
  }

  async function submitCheckout(event) {
    event.preventDefault();
    if (!preview) return setError('Review the checkout breakdown before confirming.');
    const confirmed = window.confirm(`Confirm checkout for ${money(preview.total)} using ${paymentMethod}?`);
    if (!confirmed) return;
    const result = await act(() => apiRequest('/api/customer/checkout', {
      method: 'POST', body: JSON.stringify({ paymentMethod, voucherId: voucherId || null, cardId: paymentMethod === 'Card' ? cardId : null }),
    }));
    if (result?.success) {
      setVoucherId('');
      setPreview(null);
      navigate('/dashboard/customer/orders');
    }
  }

  async function deleteAddress(address) {
    if (!window.confirm(`Delete “${address.description}”? This address will be removed from your account.`)) return;
    await act(() => apiRequest(`/api/customer/addresses/${address.address_id}`, { method: 'DELETE' }));
  }

  async function cancelOrder(order) {
    const refund = Math.max(0, Number(order.total_amount || 0) - Number(order.refunded_amount || 0));
    if (!window.confirm(`Cancel order #${order.order_id}? The remaining refundable amount is ${money(refund)}. This cannot be undone.`)) return;
    await act(() => apiRequest(`/api/customer/orders/${order.order_id}/cancel`, { method: 'POST' }));
  }

  if (loading) return <div className="workspace-loading" role="status"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading your workspace...</div>;

  const alerts = <>
    {error && <div className="alert alert-danger" role="alert">{error}</div>}
    {notice && <div className="alert alert-success" role="status">{notice}</div>}
  </>;

  if (section === 'addresses') return <>{alerts}<AddressesPage data={data} busy={busy} act={act} deleteAddress={deleteAddress} /></>;
  if (section === 'cards') return <>{alerts}<CardsPage data={data} busy={busy} act={act} /></>;
  if (section === 'browse') return <>{alerts}<BrowsePage data={data} search={search} setSearch={setSearch} searchBusinesses={searchBusinesses} browseCategory={browseCategory} showBusiness={showBusiness} selectedBusiness={selectedBusiness} toggleFavorite={toggleFavorite} favoriteBusy={favoriteBusy} busy={busy} act={act} productNotes={productNotes} setProductNotes={setProductNotes} /></>;
  if (section === 'favorites') return <>{alerts}<FavoritesPage data={data} toggleFavorite={toggleFavorite} favoriteBusy={favoriteBusy} showBusiness={showBusiness} /></>;
  if (section === 'cart') return <>{alerts}<CartPage data={data} busy={busy} act={act} preview={preview} previewCheckout={previewCheckout} voucherId={voucherId} paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod} cardId={cardId} setCardId={setCardId} submitCheckout={submitCheckout} /></>;
  if (section === 'orders') return <>{alerts}<OrdersPage data={data} busy={busy} act={act} cancelOrder={cancelOrder} reorderAddress={reorderAddress} setReorderAddress={setReorderAddress} feedbackValues={feedbackValues} setFeedbackValues={setFeedbackValues} /></>;

  const profile = data.profile;
  return (
    <>
      {alerts}
      <div className="mb-4">
        <p className="text-uppercase small fw-semibold text-primary mb-2">Customer account</p>
        <h1 className="h2">Welcome, {profile?.customer_name || user.displayName}</h1>
        <p className="text-secondary">Your profile, wallet, and active delivery address.</p>
      </div>
      <div className="row g-3 mb-4">
        <SummaryCard label="Wallet balance" value={profile ? money(profile.wallet_balance) : '—'} />
        <SummaryCard label="Active address" value={profile?.active_address || 'No active address'} />
        <SummaryCard label="Zone" value={profile?.active_zone || 'Choose an address'} />
      </div>
      <div className="row g-3">
        {[
          ['Address management', 'Add, edit, remove, or activate an address.', 'addresses'],
          ['Payment cards', 'Save cards and view masked card details.', 'cards'],
          ['Browse', 'Search businesses and browse product categories.', 'browse'],
          ['Favorites', 'Manage favorites and view recommendations.', 'favorites'],
          ['Cart and checkout', 'Review your cart and confirm an order.', 'cart'],
          ['Orders and feedback', 'Track orders, reorder, and provide ratings.', 'orders'],
        ].map(([title, description, path]) => <div className="col-md-6 col-xl-4" key={path}><div className="card h-100 shadow-sm"><div className="card-body"><h2 className="h5">{title}</h2><p className="text-secondary">{description}</p><Link className="btn btn-outline-primary" to={`/dashboard/customer/${path}`}>Open</Link></div></div></div>)}
      </div>
    </>
  );
}

function SummaryCard({ label, value }) {
  return <div className="col-md-4"><div className="card h-100"><div className="card-body"><div className="small text-secondary">{label}</div><div className="fw-semibold mt-1">{value}</div></div></div></div>;
}

function SectionHeading({ title, description }) {
  return <div className="mb-4"><p className="text-uppercase small text-primary fw-semibold mb-2">Customer</p><h1 className="h2">{title}</h1><p className="text-secondary mb-0">{description}</p></div>;
}

function AddressForm({ zones, address, busy, onSubmit, onCancel }) {
  const [description, setDescription] = useState(address?.description || '');
  const [zoneId, setZoneId] = useState(address?.zone_id || '');
  return <form className="card card-body mb-4" onSubmit={(event) => { event.preventDefault(); onSubmit({ description, zoneId }); }}>
    <h2 className="h5">{address ? 'Edit address' : 'Add an address'}</h2>
    <div className="row g-3">
      <div className="col-md-7"><label className="form-label">Address description</label><input className="form-control" maxLength="150" value={description} onChange={(event) => setDescription(event.target.value)} required /></div>
      <div className="col-md-5"><label className="form-label">Zone</label><select className="form-select" value={zoneId} onChange={(event) => setZoneId(event.target.value)} required><option value="">Choose a zone</option>{zones.map((zone) => <option key={zone.zone_id} value={zone.zone_id}>{zone.zone_name} · {money(zone.delivery_fee)} delivery</option>)}</select></div>
    </div>
    <div className="d-flex gap-2 mt-3"><button className="btn btn-primary" disabled={busy}>{address ? 'Save changes' : 'Add address'}</button>{address && <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button>}</div>
  </form>;
}

function AddressesPage({ data, busy, act, deleteAddress }) {
  const [editing, setEditing] = useState(null);
  return <>
    <SectionHeading title="Address management" description="Choose an active delivery address. Adding an address makes it active." />
    {data.zones && <AddressForm key={editing?.address_id || 'new'} zones={data.zones} address={editing} busy={busy} onCancel={() => setEditing(null)} onSubmit={async (form) => {
      const result = await act(() => apiRequest(editing ? `/api/customer/addresses/${editing.address_id}` : '/api/customer/addresses', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(form) }));
      if (result?.success) setEditing(null);
    }} />}
    <div className="list-group shadow-sm">{(data.addresses || []).map((address) => <div className="list-group-item" key={address.address_id}>
      <div className="d-flex flex-wrap justify-content-between gap-3"><div><div className="fw-semibold">{address.description} {address.is_active && <span className="badge text-bg-primary ms-1">Active</span>}</div><div className="small text-secondary">{address.zone_name}</div></div><div className="d-flex flex-wrap gap-2">{!address.is_active && <button className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => act(() => apiRequest(`/api/customer/addresses/${address.address_id}/active`, { method: 'PUT' }))}>Make active</button>}<button className="btn btn-sm btn-outline-secondary" onClick={() => setEditing(address)}>Edit</button><button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => deleteAddress(address)}>Delete</button></div></div>
    </div>)}{data.addresses?.length === 0 && <div className="list-group-item text-secondary">No addresses saved yet.</div>}</div>
  </>;
}

function CardsPage({ data, busy, act }) {
  const [form, setForm] = useState({ cardNumber: '', cardHolderName: '', expirationDate: '' });
  function update(event) { setForm((old) => ({ ...old, [event.target.name]: event.target.value })); }
  return <>
    <SectionHeading title="Payment cards" description="Save a card for checkout. Saved card numbers are only displayed by their last four digits." />
    <div className="card card-body mb-4"><form onSubmit={async (event) => {
      event.preventDefault();
      if (!window.confirm(`Save the payment card ending in ${form.cardNumber.slice(-4)} for future checkout?`)) return;
      const result = await act(() => apiRequest('/api/customer/cards', { method: 'POST', body: JSON.stringify(form) }));
      if (result?.success) setForm({ cardNumber: '', cardHolderName: '', expirationDate: '' });
    }}><div className="row g-3">
      <div className="col-md-5"><label className="form-label">Card number</label><input className="form-control" name="cardNumber" type="password" inputMode="numeric" autoComplete="cc-number" maxLength="16" pattern="[0-9]{16}" value={form.cardNumber} onChange={update} required /></div>
      <div className="col-md-4"><label className="form-label">Cardholder name</label><input className="form-control" name="cardHolderName" autoComplete="cc-name" maxLength="100" value={form.cardHolderName} onChange={update} required /></div>
      <div className="col-md-3"><label className="form-label">Expiry date</label><input className="form-control" name="expirationDate" type="date" min={new Date().toISOString().slice(0, 10)} value={form.expirationDate} onChange={update} required /></div>
    </div><button className="btn btn-primary mt-3" disabled={busy}>Save card</button></form></div>
    <div className="table-responsive"><table className="table table-striped align-middle bg-white"><thead><tr><th>Cardholder</th><th>Card</th><th>Expiry</th></tr></thead><tbody>{(data.cards || []).map((card) => <tr key={card.card_id}><td>{card.card_holder_name}</td><td>•••• •••• •••• {card.last_four_digits}</td><td>{new Date(card.expiration_date).toLocaleDateString()}</td></tr>)}{data.cards?.length === 0 && <tr><td colSpan="3" className="text-secondary">No saved cards.</td></tr>}</tbody></table></div>
  </>;
}

function BrowsePage({ data, search, setSearch, searchBusinesses, browseCategory, showBusiness, selectedBusiness, toggleFavorite, favoriteBusy, busy, act, productNotes, setProductNotes }) {
  const [quantity, setQuantity] = useState({});
  return <>
    <SectionHeading title="Browse businesses" description="Search by business name or browse businesses that offer a product category." />
    <div className="row g-3 mb-4">
      <div className="col-lg-7"><form className="input-group" onSubmit={searchBusinesses}><input className="form-control" placeholder="Business name" maxLength="100" value={search} onChange={(event) => setSearch(event.target.value)} /><button className="btn btn-primary">Search</button></form></div>
      <div className="col-lg-5"><select className="form-select" defaultValue="" onChange={browseCategory}><option value="">Browse by product category</option>{(data.categories || []).map((category) => <option key={category}>{category}</option>)}</select></div>
    </div>
    <div className="row g-3 mb-4">{(data.businesses || []).map((business) => <div className="col-md-6 col-xl-4" key={business.business_id}><article className="card h-100"><div className="card-body"><h2 className="h5">{business.business_name}</h2>{business.zone_name && <p className="small text-secondary">{business.zone_name}{business.same_zone ? ' · Same zone' : ''}</p>}<button className="btn btn-sm btn-outline-primary" onClick={() => showBusiness(business.business_id)}>View business</button></div></article></div>)}</div>
    {selectedBusiness && <section className="card shadow-sm mb-4"><div className="card-body">
      <div className="d-flex flex-wrap justify-content-between gap-2"><div><p className="text-uppercase small text-primary fw-semibold mb-1">Business details</p><h2 className="h3">{selectedBusiness.business.business_name}</h2></div><button className="btn btn-sm btn-outline-danger align-self-start" disabled={favoriteBusy} onClick={() => toggleFavorite(selectedBusiness.business.business_id, 'Business')}>Toggle favorite</button></div>
      <p className="text-secondary">{selectedBusiness.business.description || 'No description'} · {selectedBusiness.business.zone_name}</p>
      <div className="d-flex flex-wrap gap-3 small mb-3"><span className={`badge ${selectedBusiness.business.is_open_now ? 'text-bg-success' : 'text-bg-secondary'}`}>{selectedBusiness.business.is_open_now ? 'Open now' : 'Closed now'}</span><span>Hours: {String(selectedBusiness.business.opening_hour).slice(0, 5)}–{String(selectedBusiness.business.closing_hour).slice(0, 5)}</span><span>Rating: {selectedBusiness.rating?.avg_rating ?? 'No ratings'} ({selectedBusiness.rating?.ratings_count ?? 0})</span><span>Expected delivery: {selectedBusiness.business.expected_delivery_time} min</span></div>
      <h3 className="h5">Available products</h3>
      {selectedBusiness.products.length === 0 && <p className="text-secondary">No products are currently available.</p>}
      <div className="row g-2">{selectedBusiness.products.map((product) => <div className="col-md-6" key={product.product_id}><div className="border rounded p-3 h-100"><div className="fw-semibold">{product.product_name}</div><div className="small text-secondary">{product.category} · {money(product.final_price)}{product.discount_amount > 0 ? ` (was ${money(product.price)})` : ''}</div><label className="form-label small mt-2 mb-1" htmlFor={`note-${product.product_id}`}>Optional note</label><input id={`note-${product.product_id}`} className="form-control form-control-sm" maxLength="255" placeholder="For example, no onions" value={productNotes[product.product_id] || ''} onChange={(event) => setProductNotes((old) => ({ ...old, [product.product_id]: event.target.value }))} /><div className="d-flex gap-2 mt-2"><input aria-label={`Quantity for ${product.product_name}`} className="form-control form-control-sm quantity-input" type="number" min="1" max="10" value={quantity[product.product_id] || 1} onChange={(event) => setQuantity((old) => ({ ...old, [product.product_id]: event.target.value }))} /><button className="btn btn-sm btn-primary" disabled={busy} onClick={() => act(() => apiRequest('/api/customer/cart/items', { method: 'POST', body: JSON.stringify({ productId: product.product_id, quantity: Number(quantity[product.product_id] || 1), notes: productNotes[product.product_id] || null }) }))}>Add to cart</button><button aria-label={`Favorite ${product.product_name}`} className="btn btn-sm btn-outline-secondary" disabled={favoriteBusy} onClick={() => toggleFavorite(product.product_id, 'Product')}>♡</button></div></div></div>)}</div>
    </div></section>}
  </>;
}

function FavoritesPage({ data, toggleFavorite, favoriteBusy }) {
  return <>
    <SectionHeading title="Favorites and recommendations" description="Manage saved businesses and products, then explore recommendations based on your order history." />
    <div className="row g-4"><div className="col-lg-6"><h2 className="h5">Favorite businesses</h2><div className="list-group">{(data.businesses || []).map((business) => <div className="list-group-item d-flex justify-content-between align-items-center gap-2" key={business.business_id}><div><div className="fw-semibold">{business.business_name}</div><div className="small text-secondary">{business.zone_name}</div></div><button className="btn btn-sm btn-outline-danger" disabled={favoriteBusy} onClick={() => toggleFavorite(business.business_id, 'Business')}>Remove</button></div>)}{data.businesses?.length === 0 && <div className="list-group-item text-secondary">No favorite businesses yet.</div>}</div>
      <h2 className="h5 mt-4">Favorite products</h2><div className="list-group">{(data.products || []).map((product) => <div className="list-group-item d-flex justify-content-between align-items-center gap-2" key={product.product_id}><div><div className="fw-semibold">{product.product_name}</div><div className="small text-secondary">{product.business_name} · {product.is_orderable ? 'Available' : 'Unavailable'}</div></div><button className="btn btn-sm btn-outline-danger" disabled={favoriteBusy} onClick={() => toggleFavorite(product.product_id, 'Product')}>Remove</button></div>)}{data.products?.length === 0 && <div className="list-group-item text-secondary">No favorite products yet.</div>}</div>
    </div><div className="col-lg-6"><h2 className="h5">Recommended products</h2><div className="list-group">{(data.recommendations || []).map((product) => <div className="list-group-item d-flex justify-content-between align-items-center gap-2" key={product.product_id}><div><div className="fw-semibold">{product.product_name}</div><div className="small text-secondary">{product.business_name} · {product.category} · {money(product.final_price)}</div></div><div className="d-flex gap-2"><button className="btn btn-sm btn-outline-secondary" disabled={favoriteBusy} onClick={() => toggleFavorite(product.product_id, 'Product')}>♡</button><Link className="btn btn-sm btn-primary" to="/dashboard/customer/browse">Browse</Link></div></div>)}{data.recommendations?.length === 0 && <div className="list-group-item text-secondary">Recommendations will appear when your order history provides a category preference.</div>}</div></div></div>
  </>;
}

function CartPage({ data, busy, act, preview, previewCheckout, voucherId, paymentMethod, setPaymentMethod, cardId, setCardId, submitCheckout }) {
  return <>
    <SectionHeading title="Cart and checkout" description={`Active address: ${data.activeAddress || 'none selected'}. Delivery fees and voucher discounts are included in the checkout preview.`} />
    {!data.cartId ? <div className="card card-body"><p className="text-secondary">There is no cart for your active address yet.</p><button className="btn btn-primary align-self-start" disabled={busy || !data.activeAddress} onClick={() => act(() => apiRequest('/api/customer/cart', { method: 'POST' }))}>Create cart</button></div> : <>
      <div className="list-group shadow-sm mb-4">{(data.items || []).map((item) => <div className="list-group-item" key={item.product_id}><div className="d-flex flex-wrap justify-content-between gap-3"><div><div className="fw-semibold">{item.product_name}</div><div className="small text-secondary">{item.business_name} · {item.quantity} × {money(item.unit_price)} = {money(item.line_total)}</div>{item.notes && <div className="small">Note: {item.notes}</div>}{!item.is_available && <span className="badge text-bg-warning">Currently unavailable</span>}</div><button className="btn btn-sm btn-outline-danger align-self-center" disabled={busy} onClick={() => act(() => apiRequest(`/api/customer/cart/items/${item.product_id}`, { method: 'DELETE' }))}>Remove</button></div></div>)}{data.items?.length === 0 && <div className="list-group-item text-secondary">Your cart is empty. Browse businesses to add products.</div>}</div>
      {(data.items || []).length > 0 && <div className="card shadow-sm"><div className="card-body"><h2 className="h4">Checkout</h2><div className="row g-3 align-items-end mb-3"><div className="col-md-5"><label className="form-label">Voucher (optional)</label><select className="form-select" value={voucherId} onChange={(event) => previewCheckout(event.target.value)}><option value="">No voucher</option>{(data.vouchers || []).map((voucher) => <option key={voucher.voucher_id} value={voucher.voucher_id}>{voucher.promo_code} · {voucher.is_percentage ? `${voucher.amount}% off` : `${money(voucher.amount)} off`} · expires {new Date(voucher.expiry_date).toLocaleDateString()}</option>)}</select></div><div className="col-md-3"><button className="btn btn-outline-primary" onClick={() => previewCheckout(voucherId)}>Calculate price</button></div></div>
        {preview && <><h3 className="h6">Price breakdown</h3><div className="table-responsive"><table className="table table-sm"><thead><tr><th>Business</th><th>Items</th><th>Delivery</th><th>Total</th></tr></thead><tbody>{preview.businesses.map((business) => <tr key={business.businessId}><td>{business.businessName}</td><td>{money(business.itemsTotal)}</td><td>{money(business.deliveryFee)}</td><td>{money(business.totalBeforeVoucher)}</td></tr>)}</tbody></table></div><div className="ms-auto checkout-total"><div className="d-flex justify-content-between"><span>Subtotal</span><span>{money(preview.subtotal)}</span></div><div className="d-flex justify-content-between"><span>Delivery fees</span><span>{money(preview.deliveryFees)}</span></div><div className="d-flex justify-content-between text-success"><span>Voucher discount</span><span>− {money(preview.discount)}</span></div><div className="d-flex justify-content-between border-top pt-2 fw-bold fs-5"><span>Total</span><span>{money(preview.total)}</span></div></div>
          <form className="mt-4" onSubmit={submitCheckout}><div className="row g-3"><div className="col-md-5"><label className="form-label">Payment method</label><select className="form-select" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="Cash">Cash</option><option value="Wallet">Wallet ({money(data.walletBalance)})</option><option value="Card">Saved card</option></select></div>{paymentMethod === 'Card' && <div className="col-md-5"><label className="form-label">Card</label><select className="form-select" value={cardId} onChange={(event) => setCardId(event.target.value)} required><option value="">Choose card</option>{(data.cards || []).map((card) => <option key={card.card_id} value={card.card_id}>{card.card_holder_name} ···· {card.last_four_digits} · expires {new Date(card.expiration_date).toLocaleDateString()}</option>)}</select></div>}<div className="col-12"><button className="btn btn-primary" disabled={busy || !preview}>Confirm checkout</button></div></div></form>
        </>}
      </div></div>}</>}
    </>;
}

function OrdersPage({ data, busy, act, cancelOrder, reorderAddress, setReorderAddress, feedbackValues, setFeedbackValues }) {
  return <>
    <SectionHeading title="Orders and feedback" description="Track each business part separately. Arrival estimates use the business delivery estimate and historical zone delivery times." />
    {(data.orders || []).map((order) => <article className="card shadow-sm mb-3" key={order.order_id}><div className="card-header bg-white d-flex flex-wrap justify-content-between gap-2"><div><strong>Order #{order.order_id}</strong> · {dateText(order.order_date)}</div><span className="badge text-bg-secondary">{order.status}</span></div><div className="card-body"><div className="row small mb-3"><div className="col-md-4">Zone: {order.zone_name}</div><div className="col-md-4">Payment: {order.payment_method || '—'}</div><div className="col-md-4">Total: {money(order.total_amount)} · refunded {money(order.refunded_amount)}</div></div>
      <div className="row g-3">{(order.parts || []).map((part) => <div className="col-lg-6" key={part.suborder_id}><div className="border rounded p-3 h-100"><div className="d-flex justify-content-between gap-2"><h3 className="h6 mb-1">{part.business_name}</h3><span className="badge text-bg-light">{part.status}</span></div><div className="small text-secondary">Items {money(part.total_price)} + delivery {money(part.delivery_fee)}</div><div className="small mt-2">Rider: {part.rider_name || 'Not assigned'} · Assigned {dateText(part.assigned_at)}</div>{part.picked_up_at && <div className="small">Picked up: {dateText(part.picked_up_at)}</div>}{part.delivered_at && <div className="small">Delivered: {dateText(part.delivered_at)}</div>}{part.estimatedArrival && <div className="small text-primary fw-semibold mt-1">Estimated arrival: {dateText(part.estimatedArrival)}</div>}
        {part.status === 'Delivered' && <div className="mt-3">{!part.has_feedback && <FeedbackForm busy={busy} kind="feedback" value={feedbackValues[part.suborder_id] || {}} onChange={(value) => setFeedbackValues((old) => ({ ...old, [part.suborder_id]: value }))} onSubmit={(payload) => act(() => apiRequest(`/api/customer/suborders/${part.suborder_id}/feedback`, { method: 'POST', body: JSON.stringify(payload) }))} />}<div className="mt-2">{part.rider_rating ? <span className="small">Rider rating: {part.rider_rating}/5</span> : <FeedbackForm busy={busy} kind="rider-rating" value={feedbackValues[`rider-${part.suborder_id}`] || {}} onChange={(value) => setFeedbackValues((old) => ({ ...old, [`rider-${part.suborder_id}`]: value }))} onSubmit={(payload) => act(() => apiRequest(`/api/customer/suborders/${part.suborder_id}/rider-rating`, { method: 'POST', body: JSON.stringify(payload) }))} />}</div></div>}
      </div></div>)}</div>
      <div className="d-flex flex-wrap gap-2 mt-3">{!['Cancelled', 'Delivered'].includes(order.status) && <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => cancelOrder(order)}>Cancel order</button>}<select className="form-select form-select-sm address-select" aria-label={`Address for reorder ${order.order_id}`} value={reorderAddress[order.order_id] || ''} onChange={(event) => setReorderAddress((old) => ({ ...old, [order.order_id]: event.target.value }))}><option value="">Reorder to address…</option>{(data.addresses || []).map((address) => <option key={address.address_id} value={address.address_id}>{address.description} · {address.zone_name}</option>)}</select><button className="btn btn-sm btn-outline-primary" disabled={busy || !reorderAddress[order.order_id]} onClick={() => act(() => apiRequest(`/api/customer/orders/${order.order_id}/reorder`, { method: 'POST', body: JSON.stringify({ addressId: Number(reorderAddress[order.order_id]) }) }))}>Reorder</button></div>
    </div></article>)}
    {data.orders?.length === 0 && <div className="alert alert-light border">You have no orders yet.</div>}
  </>;
}

function FeedbackForm({ busy, kind, value, onChange, onSubmit }) {
  const rider = kind === 'rider-rating';
  return <form className="border-top pt-2" onSubmit={(event) => {
    event.preventDefault();
    const message = rider
      ? 'Submit this rider rating? A submitted rating cannot be changed.'
      : 'Submit this feedback? Feedback for this order part cannot be changed.';
    if (!window.confirm(message)) return;
    onSubmit(rider ? { rating: Number(value.rating) } : { headline: value.headline, description: value.description, rating: Number(value.rating) });
  }}>
    <div className="row g-2 align-items-end">{!rider && <><div className="col-sm-5"><label className="form-label small mb-1">Feedback headline</label><input className="form-control form-control-sm" maxLength="100" value={value.headline || ''} onChange={(event) => onChange({ ...value, headline: event.target.value })} required /></div><div className="col-sm-4"><label className="form-label small mb-1">Comment (optional)</label><input className="form-control form-control-sm" maxLength="500" value={value.description || ''} onChange={(event) => onChange({ ...value, description: event.target.value })} /></div></>}
      <div className="col-sm-2"><label className="form-label small mb-1">{rider ? 'Rider rating' : 'Rating'}</label><select className="form-select form-select-sm" value={value.rating || ''} onChange={(event) => onChange({ ...value, rating: event.target.value })} required><option value="">1–5</option>{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating}</option>)}</select></div><div className="col-sm-3"><button className="btn btn-sm btn-outline-primary" disabled={busy}>{rider ? 'Rate rider' : 'Submit feedback'}</button></div>
    </div>
  </form>;
}

