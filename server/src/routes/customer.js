import { Router } from 'express';
import { executeProcedure, executeQuery } from '../db/execute.js';
import { sql } from '../db/connection.js';
import { allowRoles, requireAuth } from '../middleware/authorization.js';

const router = Router();
router.use(requireAuth, allowRoles('customer'));

const customerId = (request) => request.auth.userId;
const numberParam = (name, value) => ({ name, type: sql.Int, value });
const stringParam = (name, size, value) => ({ name, type: sql.VarChar(size), value });
const dateParam = (name, value) => ({
  name,
  type: sql.Date,
  value: value ? new Date(`${value}T00:00:00.000Z`) : null,
});

const messages = {
  address: {
    '-1': 'Enter an address description and choose a valid zone.',
    '-3': 'That address is not available for your account.',
    '-4': 'This address is linked to a cart or an order in progress, so it cannot be changed or deleted yet.',
  },
  card: {
    '-1': 'Check the card number, holder name, and expiry date.',
    '-2': 'This card is already saved to your account.',
    '-3': 'Your customer account could not be found. Sign in again.',
  },
  cart: {
    '-1': 'Your active address is required. Add or choose an address first.',
    '-2': 'There is already an active cart for this address.',
    '-3': 'This account cannot create a cart. Contact support if you think this is a mistake.',
    '-4': 'The cart is no longer active for your current address, or the product is unavailable.',
    '-5': 'This business does not deliver to your active address. Change your address or choose another business.',
    '-6': 'You can order at most 10 of one product. Lower the quantity.',
    '-9': 'Your cart is empty. Add products before checking out.',
  },
  checkout: {
    '-1': 'Check your cart and voucher selection. The voucher may have expired or is unavailable.',
    '-3': 'Your account cannot use this checkout. Check your account status and voucher.',
    '-4': 'The cart, business, product, or opening status changed. Review your cart and try again.',
    '-5': 'A business in your cart does not deliver to your active address. Change your address or remove that item.',
    '-7': 'Your wallet balance or saved card is not sufficient. Choose another payment method or card.',
    '-8': 'No rider is available in your zone right now. Try again in a few minutes.',
    '-9': 'Your cart is empty. Add products before checking out.',
  },
  cancel: {
    '-1': 'This order could not be found in your order history.',
    '-4': 'This order cannot be cancelled because it is already cancelled or a part has been picked up or delivered.',
  },
  reorder: {
    '-1': 'The original order could not be found.',
    '-2': 'An active cart already exists for the selected address. Open that cart first.',
    '-3': 'This order cannot be reordered for the selected account or address.',
    '-5': 'Choose one of your addresses in the same zone as the original order.',
    '-9': 'None of the original products are available now.',
  },
  favorite: { '-1': 'That business or product could not be found.' },
  feedback: {
    '-1': 'Enter a headline and choose a rating from 1 to 5.',
    '-2': 'You have already submitted this feedback or rating.',
    '-4': 'Feedback and rider ratings are available after the order part is delivered.',
  },
};

function procedureResponse(response, result, messageSet, successMessage, successStatus = 200) {
  const code = result.returnValue;
  if (code === 0) return response.status(successStatus).json({ success: true, message: successMessage });
  const message = messageSet[String(code)] || 'The action could not be completed. Review your information and try again.';
  return response.status(400).json({ success: false, message });
}

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

function validDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function scalar(sqlText, parameterName, parameterType, value) {
  const result = await executeQuery(sqlText, [{ name: parameterName, type: parameterType, value }]);
  return result.recordset[0] ? Object.values(result.recordset[0])[0] : null;
}

async function getAddresses(id) {
  const result = await executeQuery('SELECT * FROM dbo.h_MyAddresses(@customerId);', [numberParam('customerId', id)]);
  return result.recordset;
}

async function getActiveCartId(id) {
  return scalar('SELECT dbo.h_MyActiveCart(@customerId) AS cartId;', 'customerId', sql.Int, id);
}

async function getCartItems(cartId) {
  const result = await executeQuery('SELECT * FROM dbo.h_CartItems(@cartId);', [numberParam('cartId', cartId)]);
  return result.recordset;
}

async function getOrders(id) {
  const result = await executeQuery('SELECT * FROM dbo.My_Order_History(@customerId) ORDER BY order_date DESC;', [numberParam('customerId', id)]);
  return result.recordset;
}

async function getOwnedOrder(id, orderId) {
  const orders = await getOrders(id);
  return orders.find((order) => Number(order.order_id) === Number(orderId)) || null;
}

async function getOwnedSuborder(id, suborderId) {
  const orders = await getOrders(id);
  for (const order of orders) {
    const result = await executeQuery('SELECT * FROM dbo.h_OrderSubOrders(@orderId);', [numberParam('orderId', order.order_id)]);
    const suborder = result.recordset.find((part) => Number(part.suborder_id) === Number(suborderId));
    if (suborder) return { order, suborder };
  }
  return null;
}

async function loadOrderParts(order) {
  const result = await executeQuery('SELECT * FROM dbo.h_OrderSubOrders(@orderId);', [numberParam('orderId', order.order_id)]);
  const speedResult = await executeQuery('SELECT zone_name, avg_tracking_time FROM dbo.ZoneDeliveryPerformance;');
  const averageMinutes = Number(speedResult.recordset.find((zone) => zone.zone_name === order.zone_name)?.avg_tracking_time || 0);
  const parts = result.recordset.map((part) => {
    let estimatedArrival = null;
    if (['Assigned', 'Picked Up'].includes(part.status)) {
      const startTime = part.status === 'Picked Up' ? part.picked_up_at : part.assigned_at;
      const elapsedMinutes = startTime ? Math.max(0, (Date.now() - new Date(startTime).getTime()) / 60000) : 0;
      const estimateMinutes = part.status === 'Picked Up'
        ? (averageMinutes > 0 ? averageMinutes : Number(part.expected_delivery_time || 0))
        : Math.max(Number(part.expected_delivery_time || 0), averageMinutes);
      estimatedArrival = new Date(Date.now() + Math.max(0, estimateMinutes - elapsedMinutes) * 60000).toISOString();
    }
    return { ...part, estimatedArrival };
  });
  return parts;
}

router.get('/profile', async (request, response) => {
  try {
    const result = await executeQuery('SELECT * FROM dbo.h_CustomerProfile(@customerId);', [numberParam('customerId', customerId(request))]);
    const row = result.recordset[0];
    response.json({ profile: row ? {
      customer_name: row.customer_name,
      wallet_balance: row.wallet_balance,
      active_address_id: row.active_address_id,
      active_address: row.active_address,
      active_zone_id: row.active_zone_id,
      active_zone: row.active_zone,
      account_status: row.account_status,
    } : null });
  } catch (error) {
    console.error('Customer profile lookup failed:', error.message);
    response.status(503).json({ message: 'Your profile is temporarily unavailable.' });
  }
});

router.get('/addresses', async (request, response) => {
  try {
    const [addresses, zones] = await Promise.all([
      getAddresses(customerId(request)),
      executeQuery('SELECT zone_id, zone_name, delivery_fee FROM dbo.h_ZoneList ORDER BY zone_name;'),
    ]);
    response.json({ addresses, zones: zones.recordset });
  } catch (error) {
    console.error('Address lookup failed:', error.message);
    response.status(503).json({ message: 'Addresses are temporarily unavailable.' });
  }
});

router.post('/addresses', async (request, response) => {
  const { description, zoneId } = request.body || {};
  if (typeof description !== 'string' || !description.trim() || description.length > 150 || !validId(zoneId)) {
    return response.status(400).json({ message: 'Enter an address description up to 150 characters and choose a zone.' });
  }
  try {
    const result = await executeProcedure('dbo.Add_Customer_Address', [
      numberParam('customer_id', customerId(request)), stringParam('description', 150, description.trim()), numberParam('zone_id', Number(zoneId)),
    ]);
    return procedureResponse(response, result, messages.address, 'Address added and set as active.', 201);
  } catch (error) {
    console.error('Address creation failed:', error.message);
    response.status(503).json({ message: 'The address could not be saved right now.' });
  }
});

router.put('/addresses/:addressId', async (request, response) => {
  const addressId = validId(request.params.addressId);
  const { description, zoneId } = request.body || {};
  if (!addressId || typeof description !== 'string' || !description.trim() || description.length > 150 || !validId(zoneId)) {
    return response.status(400).json({ message: 'Enter an address description up to 150 characters and choose a zone.' });
  }
  try {
    const result = await executeProcedure('dbo.Update_Delete_Customer_Address', [
      numberParam('customer_id', customerId(request)), numberParam('address_id', addressId),
      stringParam('description', 150, description.trim()), numberParam('zone_id', Number(zoneId)), stringParam('action', 20, 'Update'),
    ]);
    return procedureResponse(response, result, messages.address, 'Address updated.');
  } catch (error) {
    console.error('Address update failed:', error.message);
    response.status(503).json({ message: 'The address could not be updated right now.' });
  }
});

router.delete('/addresses/:addressId', async (request, response) => {
  const addressId = validId(request.params.addressId);
  if (!addressId) return response.status(400).json({ message: 'Choose a valid address.' });
  try {
    const result = await executeProcedure('dbo.Update_Delete_Customer_Address', [
      numberParam('customer_id', customerId(request)), numberParam('address_id', addressId),
      { name: 'description', type: sql.VarChar(150), value: null }, { name: 'zone_id', type: sql.Int, value: null },
      stringParam('action', 20, 'Delete'),
    ]);
    return procedureResponse(response, result, messages.address, 'Address deleted.');
  } catch (error) {
    console.error('Address deletion failed:', error.message);
    response.status(503).json({ message: 'The address could not be deleted right now.' });
  }
});

router.put('/addresses/:addressId/active', async (request, response) => {
  const addressId = validId(request.params.addressId);
  if (!addressId) return response.status(400).json({ message: 'Choose a valid address.' });
  try {
    const result = await executeProcedure('dbo.Change_Active_Address', [
      numberParam('customer_id', customerId(request)), numberParam('new_address_id', addressId),
    ]);
    return procedureResponse(response, result, messages.address, 'Active address changed.');
  } catch (error) {
    console.error('Active address update failed:', error.message);
    response.status(503).json({ message: 'The active address could not be changed right now.' });
  }
});

router.get('/cards', async (request, response) => {
  try {
    const result = await executeQuery('SELECT * FROM dbo.h_MyCards(@customerId) ORDER BY expiration_date DESC;', [numberParam('customerId', customerId(request))]);
    response.json({ cards: result.recordset });
  } catch (error) {
    console.error('Payment card lookup failed:', error.message);
    response.status(503).json({ message: 'Saved cards are temporarily unavailable.' });
  }
});

router.get('/checkout/options', async (request, response) => {
  try {
    const id = customerId(request);
    const [cards, vouchers] = await Promise.all([
      executeQuery('SELECT * FROM dbo.h_MyCards(@customerId);', [numberParam('customerId', id)]),
      executeQuery('SELECT * FROM dbo.h_MyVouchers(@customerId);', [numberParam('customerId', id)]),
    ]);
    response.json({ cards: cards.recordset, vouchers: vouchers.recordset });
  } catch (error) {
    console.error('Checkout option lookup failed:', error.message);
    response.status(503).json({ message: 'Cards and vouchers are temporarily unavailable.' });
  }
});

router.post('/cards', async (request, response) => {
  const { cardNumber, cardHolderName, expirationDate } = request.body || {};
  if (!/^\d{16}$/.test(cardNumber || '') || typeof cardHolderName !== 'string' || !cardHolderName.trim() || cardHolderName.length > 100 || !validDateOnly(expirationDate)) {
    return response.status(400).json({ message: 'Enter a 16-digit card number, cardholder name, and expiry date.' });
  }
  try {
    const result = await executeProcedure('dbo.Add_Card', [
      numberParam('customer_id', customerId(request)), { name: 'card_no', type: sql.Char(16), value: cardNumber },
      stringParam('card_holder_name', 100, cardHolderName.trim()), dateParam('expiration_date', expirationDate),
    ]);
    return procedureResponse(response, result, messages.card, `Card ending in ${cardNumber.slice(-4)} saved.`, 201);
  } catch (error) {
    console.error('Payment card save failed:', error.message);
    response.status(503).json({ message: 'The card could not be saved right now.' });
  }
});

router.get('/browse/categories', async (_request, response) => {
  try {
    const result = await executeQuery(
      "SELECT DISTINCT p.category FROM dbo.Product p JOIN dbo.Business b ON b.business_id = p.business_id WHERE p.is_available = 1 AND b.status = 'Active' ORDER BY p.category;",
    );
    response.json({ categories: result.recordset.map((row) => row.category) });
  } catch (error) {
    console.error('Product category lookup failed:', error.message);
    response.status(503).json({ message: 'Product categories are temporarily unavailable.' });
  }
});

router.get('/browse/search', async (request, response) => {
  const keyword = String(request.query.keyword || '').trim();
  if (!keyword) return response.json({ businesses: [] });
  if (keyword.length > 100) return response.status(400).json({ message: 'Search terms must be 100 characters or fewer.' });
  try {
    const result = await executeQuery('SELECT * FROM dbo.Search_Platform(@customerId, @keyword);', [
      numberParam('customerId', customerId(request)), stringParam('keyword', 100, keyword),
    ]);
    response.json({ businesses: result.recordset });
  } catch (error) {
    console.error('Business search failed:', error.message);
    response.status(503).json({ message: 'Business search is temporarily unavailable.' });
  }
});

router.get('/browse/category', async (request, response) => {
  const category = String(request.query.category || '').trim();
  if (!category || category.length > 50) return response.status(400).json({ message: 'Choose a product category.' });
  try {
    const profile = await executeQuery('SELECT active_address_id FROM dbo.h_CustomerProfile(@customerId);', [numberParam('customerId', customerId(request))]);
    const addressId = profile.recordset[0]?.active_address_id;
    if (!addressId) return response.status(400).json({ message: 'Add an address and make it active before browsing nearby businesses.' });
    const result = await executeQuery('SELECT * FROM dbo.Nearby_Businesses_By_Category(@addressId, @category);', [
      numberParam('addressId', addressId), stringParam('category', 50, category),
    ]);
    response.json({ businesses: result.recordset });
  } catch (error) {
    console.error('Category browse failed:', error.message);
    response.status(503).json({ message: 'Category browsing is temporarily unavailable.' });
  }
});

router.get('/businesses/:businessId', async (request, response) => {
  const businessId = validId(request.params.businessId);
  if (!businessId) return response.status(400).json({ message: 'Choose a valid business.' });
  try {
    const parameter = numberParam('businessId', businessId);
    const [details, products, ratings] = await Promise.all([
      executeQuery('SELECT * FROM dbo.h_BusinessDetails(@businessId);', [parameter]),
      executeQuery('SELECT * FROM dbo.h_BusinessProducts(@businessId);', [parameter]),
      executeQuery('SELECT * FROM dbo.BusinessRatingsSummary WHERE business_id = @businessId;', [parameter]),
    ]);
    if (!details.recordset[0] || details.recordset[0].status !== 'Active') return response.status(404).json({ message: 'This business is not currently available.' });
    response.json({ business: details.recordset[0], products: products.recordset, rating: ratings.recordset[0] || null });
  } catch (error) {
    console.error('Business detail lookup failed:', error.message);
    response.status(503).json({ message: 'Business details are temporarily unavailable.' });
  }
});

router.get('/favorites', async (request, response) => {
  try {
    const id = customerId(request);
    const [products, businesses] = await Promise.all([
      executeQuery('SELECT * FROM dbo.My_Favorites(@customerId);', [numberParam('customerId', id)]),
      executeQuery('SELECT b.business_id, b.name AS business_name, z.zone_name FROM dbo.Favorite_Business f JOIN dbo.Business b ON b.business_id = f.business_id JOIN dbo.Zone z ON z.zone_id = b.zone_id WHERE f.customer_id = @customerId ORDER BY b.name;', [numberParam('customerId', id)]),
    ]);
    response.json({ products: products.recordset, businesses: businesses.recordset });
  } catch (error) {
    console.error('Favorites lookup failed:', error.message);
    response.status(503).json({ message: 'Favorites are temporarily unavailable.' });
  }
});

router.post('/favorites/toggle', async (request, response) => {
  const itemId = validId(request.body?.itemId);
  const itemType = request.body?.itemType;
  if (!itemId || !['Business', 'Product'].includes(itemType)) return response.status(400).json({ message: 'Choose a business or product to update favorites.' });
  try {
    const result = await executeProcedure('dbo.Toggle_Favorite', [
      numberParam('customer_id', customerId(request)), numberParam('item_id', itemId), stringParam('item_type', 20, itemType),
    ]);
    return procedureResponse(response, result, messages.favorite, 'Favorites updated.');
  } catch (error) {
    console.error('Favorite update failed:', error.message);
    response.status(503).json({ message: 'Favorites could not be updated right now.' });
  }
});

router.get('/recommendations', async (request, response) => {
  try {
    const result = await executeQuery('SELECT * FROM dbo.Recommended_Products(@customerId);', [numberParam('customerId', customerId(request))]);
    response.json({ products: result.recordset });
  } catch (error) {
    console.error('Recommendations lookup failed:', error.message);
    response.status(503).json({ message: 'Recommendations are temporarily unavailable.' });
  }
});

router.get('/cart', async (request, response) => {
  try {
    const id = customerId(request);
    const cartId = await getActiveCartId(id);
    const [items, profile, zones] = await Promise.all([
      cartId ? getCartItems(cartId) : Promise.resolve([]),
      executeQuery('SELECT active_address_id, active_address, active_zone_id, active_zone, wallet_balance FROM dbo.h_CustomerProfile(@customerId);', [numberParam('customerId', id)]),
      executeQuery('SELECT zone_id, zone_name, delivery_fee FROM dbo.h_ZoneList;'),
    ]);
    const currentProfile = profile.recordset[0];
    const zone = zones.recordset.find((row) => row.zone_id === currentProfile?.active_zone_id);
    response.json({ cartId, items, activeAddress: currentProfile?.active_address, deliveryFee: zone?.delivery_fee ?? 0, walletBalance: currentProfile?.wallet_balance ?? 0 });
  } catch (error) {
    console.error('Cart lookup failed:', error.message);
    response.status(503).json({ message: 'Your cart is temporarily unavailable.' });
  }
});

router.post('/cart', async (request, response) => {
  try {
    const result = await executeProcedure('dbo.Create_Cart', [numberParam('customer_id', customerId(request))]);
    return procedureResponse(response, result, messages.cart, 'Cart created for your active address.', 201);
  } catch (error) {
    console.error('Cart creation failed:', error.message);
    response.status(503).json({ message: 'A cart could not be created right now.' });
  }
});

router.post('/cart/items', async (request, response) => {
  const productId = validId(request.body?.productId);
  const quantity = Number(request.body?.quantity);
  const notes = request.body?.notes ? String(request.body.notes) : null;
  if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 10 || (notes && notes.length > 255)) {
    return response.status(400).json({ message: 'Choose a product, a quantity from 1 to 10, and a note up to 255 characters.' });
  }
  try {
    const cartId = await getActiveCartId(customerId(request));
    if (!cartId) return response.status(400).json({ message: 'Create a cart for your active address first.' });
    const result = await executeProcedure('dbo.Add_To_Cart', [
      numberParam('cart_id', cartId), numberParam('product_id', productId), numberParam('quantity', quantity),
      { name: 'notes', type: sql.VarChar(255), value: notes },
    ]);
    return procedureResponse(response, result, messages.cart, 'Product added to your cart.');
  } catch (error) {
    console.error('Cart item add failed:', error.message);
    response.status(503).json({ message: 'The product could not be added right now.' });
  }
});

router.delete('/cart/items/:productId', async (request, response) => {
  const productId = validId(request.params.productId);
  if (!productId) return response.status(400).json({ message: 'Choose a valid product.' });
  try {
    const cartId = await getActiveCartId(customerId(request));
    if (!cartId) return response.status(400).json({ message: 'There is no active cart for your current address.' });
    const result = await executeProcedure('dbo.Remove_From_Cart', [numberParam('cart_id', cartId), numberParam('product_id', productId)]);
    return procedureResponse(response, result, messages.cart, 'Product removed from your cart.');
  } catch (error) {
    console.error('Cart item removal failed:', error.message);
    response.status(503).json({ message: 'The product could not be removed right now.' });
  }
});

async function makeCheckoutPreview(id, voucherId) {
  const cartId = await getActiveCartId(id);
  if (!cartId) return { cartId: null, items: [], businesses: [], subtotal: 0, deliveryFees: 0, discount: 0, total: 0, message: 'Create a cart and add products before checkout.' };
  const [items, profile, cards, vouchers, zones] = await Promise.all([
    getCartItems(cartId),
    executeQuery('SELECT active_address_id, active_zone_id FROM dbo.h_CustomerProfile(@customerId);', [numberParam('customerId', id)]),
    executeQuery('SELECT * FROM dbo.h_MyCards(@customerId);', [numberParam('customerId', id)]),
    executeQuery('SELECT * FROM dbo.h_MyVouchers(@customerId);', [numberParam('customerId', id)]),
    executeQuery('SELECT zone_id, delivery_fee FROM dbo.h_ZoneList;'),
  ]);
  const subtotal = items.reduce((sum, item) => sum + Number(item.line_total || 0), 0);
  const businessMap = new Map();
  for (const item of items) {
    const key = item.business_id;
    const current = businessMap.get(key) || { businessId: key, businessName: item.business_name, itemsTotal: 0 };
    current.itemsTotal += Number(item.line_total || 0);
    businessMap.set(key, current);
  }
  const zoneId = profile.recordset[0]?.active_zone_id;
  const feeEach = Number(zones.recordset.find((zone) => zone.zone_id === zoneId)?.delivery_fee || 0);
  const businesses = [...businessMap.values()].map((business) => ({ ...business, deliveryFee: feeEach, totalBeforeVoucher: business.itemsTotal + feeEach }));
  let discount = 0;
  if (voucherId) {
    const ownedVoucher = vouchers.recordset.find((voucher) => Number(voucher.voucher_id) === Number(voucherId));
    if (!ownedVoucher) throw Object.assign(new Error('Choose one of your unused, unexpired vouchers.'), { status: 400 });
    // The database function remains authoritative for the selected voucher discount.
    const discountResult = await executeQuery('SELECT dbo.Calculate_Voucher_Discount(@voucherId, @subtotal) AS discount;', [
      numberParam('voucherId', Number(voucherId)), { name: 'subtotal', type: sql.Decimal(10, 2), value: subtotal },
    ]);
    discount = Number(discountResult.recordset[0]?.discount || 0);
  } else {
    const discountResult = await executeQuery('SELECT dbo.Calculate_Voucher_Discount(@voucherId, @subtotal) AS discount;', [
      { name: 'voucherId', type: sql.Int, value: null }, { name: 'subtotal', type: sql.Decimal(10, 2), value: subtotal },
    ]);
    discount = Number(discountResult.recordset[0]?.discount || 0);
  }
  const deliveryFees = businesses.reduce((sum, business) => sum + business.deliveryFee, 0);
  return {
    cartId,
    items,
    businesses,
    subtotal,
    deliveryFees,
    discount,
    total: subtotal + deliveryFees - discount,
    cards: cards.recordset,
    vouchers: vouchers.recordset,
  };
}

router.post('/checkout/preview', async (request, response) => {
  const voucherId = request.body?.voucherId ? validId(request.body.voucherId) : null;
  if (request.body?.voucherId && !voucherId) return response.status(400).json({ message: 'Choose a valid voucher.' });
  try {
    response.json(await makeCheckoutPreview(customerId(request), voucherId));
  } catch (error) {
    response.status(error.status || 503).json({ message: error.status ? error.message : 'Checkout details are temporarily unavailable.' });
  }
});

router.post('/checkout', async (request, response) => {
  const { paymentMethod } = request.body || {};
  const voucherId = request.body?.voucherId ? validId(request.body.voucherId) : null;
  const cardId = request.body?.cardId ? validId(request.body.cardId) : null;
  if (!['Cash', 'Wallet', 'Card'].includes(paymentMethod)) return response.status(400).json({ message: 'Choose Cash, Wallet, or Card.' });
  if (request.body?.voucherId && !voucherId) return response.status(400).json({ message: 'Choose a valid voucher.' });
  if (paymentMethod === 'Card' && !cardId) return response.status(400).json({ message: 'Choose one of your saved cards.' });
  try {
    const cartId = await getActiveCartId(customerId(request));
    if (!cartId) return response.status(400).json({ message: 'There is no active cart for your current address.' });
    const result = await executeProcedure('dbo.Checkout_Cart', [
      numberParam('cart_id', cartId), { name: 'voucher_id', type: sql.Int, value: voucherId }, stringParam('payment_method', 20, paymentMethod),
      { name: 'card_id', type: sql.Int, value: paymentMethod === 'Card' ? cardId : null },
    ]);
    const outcome = procedureResponse(response, result, messages.checkout, 'Checkout complete. Your order is now in order history.');
    return outcome;
  } catch (error) {
    console.error('Checkout failed:', error.message);
    response.status(503).json({ message: 'Checkout is temporarily unavailable. Your cart has not been submitted.' });
  }
});

router.get('/orders', async (request, response) => {
  try {
    const orders = await getOrders(customerId(request));
    const enriched = await Promise.all(orders.map(async (order) => ({ ...order, parts: await loadOrderParts(order) })));
    response.json({ orders: enriched });
  } catch (error) {
    console.error('Order history lookup failed:', error.message);
    response.status(503).json({ message: 'Order history is temporarily unavailable.' });
  }
});

router.get('/orders/:orderId', async (request, response) => {
  const orderId = validId(request.params.orderId);
  if (!orderId) return response.status(400).json({ message: 'Choose a valid order.' });
  try {
    const order = await getOwnedOrder(customerId(request), orderId);
    if (!order) return response.status(404).json({ message: 'This order is not in your order history.' });
    response.json({ order: { ...order, parts: await loadOrderParts(order) } });
  } catch (error) {
    console.error('Order detail lookup failed:', error.message);
    response.status(503).json({ message: 'Order details are temporarily unavailable.' });
  }
});

router.post('/orders/:orderId/cancel', async (request, response) => {
  const orderId = validId(request.params.orderId);
  if (!orderId) return response.status(400).json({ message: 'Choose a valid order.' });
  try {
    const order = await getOwnedOrder(customerId(request), orderId);
    if (!order) return response.status(404).json({ message: 'This order is not in your order history.' });
    const refundAmount = Math.max(0, Number(order.total_amount || 0) - Number(order.refunded_amount || 0));
    const result = await executeProcedure('dbo.Cancel_Order', [numberParam('order_id', orderId)]);
    if (result.returnValue === 0) {
      return response.json({ success: true, message: `Order cancelled. The remaining refundable amount is EGP ${refundAmount.toFixed(2)}.`, refundAmount });
    }
    const message = messages.cancel[String(result.returnValue)] || 'The order could not be cancelled. Review its current status.';
    return response.status(400).json({ success: false, message });
  } catch (error) {
    console.error('Order cancellation failed:', error.message);
    response.status(503).json({ message: 'This order could not be cancelled right now.' });
  }
});

router.post('/orders/:orderId/reorder', async (request, response) => {
  const orderId = validId(request.params.orderId);
  const addressId = validId(request.body?.addressId);
  if (!orderId || !addressId) return response.status(400).json({ message: 'Choose an order and one of your saved addresses.' });
  try {
    const [order, addresses] = await Promise.all([getOwnedOrder(customerId(request), orderId), getAddresses(customerId(request))]);
    if (!order) return response.status(404).json({ message: 'This order is not in your order history.' });
    if (!addresses.some((address) => Number(address.address_id) === addressId)) return response.status(403).json({ message: 'Choose one of your saved addresses.' });
    const result = await executeProcedure('dbo.Reorder', [numberParam('order_id', orderId), numberParam('address_id', addressId)]);
    return procedureResponse(response, result, messages.reorder, 'Available items from the past order were placed in a new cart.');
  } catch (error) {
    console.error('Reorder failed:', error.message);
    response.status(503).json({ message: 'The order could not be reordered right now.' });
  }
});

router.post('/suborders/:suborderId/feedback', async (request, response) => {
  const suborderId = validId(request.params.suborderId);
  const { headline, description, rating } = request.body || {};
  const numericRating = Number(rating);
  if (!suborderId || typeof headline !== 'string' || !headline.trim() || headline.length > 100 || !Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5 || (description != null && (typeof description !== 'string' || description.length > 500))) {
    return response.status(400).json({ message: 'Enter a headline up to 100 characters, optional feedback up to 500 characters, and a rating from 1 to 5.' });
  }
  try {
    const owned = await getOwnedSuborder(customerId(request), suborderId);
    if (!owned) return response.status(404).json({ message: 'This order part is not in your order history.' });
    const result = await executeProcedure('dbo.Submit_Feedback', [
      numberParam('suborder_id', suborderId), stringParam('headline', 100, headline.trim()),
      { name: 'description', type: sql.VarChar(500), value: description || null }, numberParam('rating', numericRating),
    ]);
    return procedureResponse(response, result, messages.feedback, 'Your feedback was submitted.');
  } catch (error) {
    console.error('Feedback submission failed:', error.message);
    response.status(503).json({ message: 'Feedback could not be submitted right now.' });
  }
});

router.post('/suborders/:suborderId/rider-rating', async (request, response) => {
  const suborderId = validId(request.params.suborderId);
  const rating = Number(request.body?.rating);
  if (!suborderId || !Number.isInteger(rating) || rating < 1 || rating > 5) return response.status(400).json({ message: 'Choose a rider rating from 1 to 5.' });
  try {
    const owned = await getOwnedSuborder(customerId(request), suborderId);
    if (!owned) return response.status(404).json({ message: 'This order part is not in your order history.' });
    const result = await executeProcedure('dbo.Rate_Rider', [numberParam('suborder_id', suborderId), numberParam('rider_rating', rating)]);
    return procedureResponse(response, result, messages.feedback, 'Your rider rating was submitted.');
  } catch (error) {
    console.error('Rider rating submission failed:', error.message);
    response.status(503).json({ message: 'The rider rating could not be submitted right now.' });
  }
});

export default router;
