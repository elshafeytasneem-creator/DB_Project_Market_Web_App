import { Router } from 'express';
import { executeProcedure, executeQuery } from '../db/execute.js';
import { sql } from '../db/connection.js';
import { allowRoles, requireAuth } from '../middleware/authorization.js';

const router = Router();
router.use(requireAuth, allowRoles('partner'));

const idParam = (name, value) => ({ name, type: sql.Int, value });
const varcharParam = (name, length, value) => ({ name, type: sql.VarChar(length), value });

const resultMessages = {
  registration: {
    '-1': 'Check the required business details, zone, hours, delivery estimate, and business type fields.',
    '-2': 'Your business can only be registered again after it has been rejected.',
    '-3': 'The partner account could not be found. Sign in again.',
  },
  businessUpdate: {
    '-1': 'Check the business and phone number details.',
    '-2': 'That phone number is already saved for this business.',
  },
  product: {
    '-1': 'Check the product name, category, price, and availability.',
    '-3': 'That product does not belong to your business.',
    '-4': 'Products cannot be edited while the business is suspended.',
  },
  availability: {
    '-1': 'That product or availability value is invalid.',
    '-4': 'A product cannot be reactivated while the business is suspended.',
  },
  promotion: { '-1': 'The discount must be between zero and half of the product price.' },
};

function procedureResponse(response, result, messages, successMessage, successStatus = 200) {
  if (result.returnValue === 0) return response.status(successStatus).json({ success: true, message: successMessage });
  return response.status(400).json({ success: false, message: messages[String(result.returnValue)] || 'The action could not be completed. Check the information and try again.' });
}

function validId(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number <= 2147483647 ? number : null;
}

function validDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validTime(value) {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [hours, minutes] = value.split(':').map(Number);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

function toSqlDate(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

async function getBusiness(partnerId) {
  const result = await executeQuery('SELECT * FROM dbo.h_MyBusiness(@partnerId);', [idParam('partnerId', partnerId)]);
  return result.recordset[0] || null;
}

async function getProducts(partnerId) {
  const result = await executeQuery('SELECT * FROM dbo.h_MyProducts(@partnerId) ORDER BY product_name;', [idParam('partnerId', partnerId)]);
  return result.recordset;
}

async function getOwnedProduct(partnerId, productId) {
  const products = await getProducts(partnerId);
  return products.find((product) => Number(product.product_id) === productId) || null;
}

router.get('/business', async (request, response) => {
  try {
    const partnerId = request.auth.userId;
    const business = await getBusiness(partnerId);
    const [phones, zones] = await Promise.all([
      business ? executeQuery('SELECT * FROM dbo.h_BusinessPhones(@businessId);', [idParam('businessId', business.business_id)]) : Promise.resolve({ recordset: [] }),
      executeQuery('SELECT zone_id, zone_name, delivery_fee FROM dbo.h_ZoneList ORDER BY zone_name;'),
    ]);
    response.json({ business, phones: phones.recordset, zones: zones.recordset });
  } catch (error) {
    console.error('Partner business lookup failed:', error.message);
    response.status(503).json({ message: 'Your business information is temporarily unavailable.' });
  }
});

router.post('/business', async (request, response) => {
  const body = request.body || {};
  const businessType = body.businessType;
  const optionalTextIsValid = ['description', 'website', 'cuisineType', 'foodCategory', 'pharmacyType', 'phone'].every((key) => body[key] == null || typeof body[key] === 'string');
  if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 100
      || !optionalTextIsValid || (body.description && body.description.length > 255) || (body.website && body.website.length > 255)
      || (body.cuisineType && body.cuisineType.length > 50) || (body.foodCategory && body.foodCategory.length > 50) || (body.pharmacyType && body.pharmacyType.length > 50)
      || !validId(body.zoneId) || !validTime(body.openingHour)
      || !validTime(body.closingHour) || !Number.isInteger(Number(body.expectedDeliveryTime))
      || Number(body.expectedDeliveryTime) <= 0 || !['Restaurant', 'Pharmacy'].includes(businessType)
      || (body.phone && !/^\d{11}$/.test(body.phone))
      || (businessType === 'Restaurant' && (!body.cuisineType?.trim() || !body.foodCategory?.trim()))
      || (businessType === 'Pharmacy' && !body.pharmacyType?.trim())) {
    return response.status(400).json({ message: 'Complete the required business details and choose a valid zone, opening hours, and business type.' });
  }
  try {
    const result = await executeProcedure('dbo.Register_Business', [
      idParam('partner_id', request.auth.userId), varcharParam('name', 100, body.name.trim()),
      { name: 'description', type: sql.VarChar(255), value: body.description?.trim() || null },
      { name: 'link_website', type: sql.VarChar(255), value: body.website?.trim() || null },
      idParam('zone_id', Number(body.zoneId)),
      { name: 'opening_hour', type: sql.Time, value: new Date(`1970-01-01T${body.openingHour}:00.000Z`) },
      { name: 'closing_hour', type: sql.Time, value: new Date(`1970-01-01T${body.closingHour}:00.000Z`) },
      idParam('expected_delivery_time', Number(body.expectedDeliveryTime)),
      { name: 'phone', type: sql.Char(11), value: body.phone || null }, varcharParam('business_type', 20, businessType),
      { name: 'cuisine_type', type: sql.VarChar(50), value: businessType === 'Restaurant' ? body.cuisineType.trim() : null },
      { name: 'food_category', type: sql.VarChar(50), value: businessType === 'Restaurant' ? body.foodCategory.trim() : null },
      { name: 'pharmacy_type', type: sql.VarChar(50), value: businessType === 'Pharmacy' ? body.pharmacyType.trim() : null },
    ]);
    return procedureResponse(response, result, resultMessages.registration, 'Business application submitted. Its status is Pending.', 201);
  } catch (error) {
    console.error('Business registration failed:', error.message);
    response.status(503).json({ message: 'The business application could not be submitted right now.' });
  }
});

router.put('/business', async (request, response) => {
  const body = request.body || {};
  const phone = typeof body.phone === 'string' ? body.phone.trim() || null : null;
  const website = typeof body.website === 'string' ? body.website.trim() || null : null;
  if ((body.openingHour && !validTime(body.openingHour))
      || (body.closingHour && !validTime(body.closingHour))
      || (phone && !/^\d{11}$/.test(phone))
      || (body.phone != null && typeof body.phone !== 'string')
      || (body.website != null && (typeof body.website !== 'string' || body.website.length > 255))) {
    return response.status(400).json({ message: 'Enter valid business hours, a website up to 255 characters, and an optional 11-digit phone number.' });
  }
  if (!body.openingHour && !body.closingHour && !website && !phone) {
    return response.status(400).json({ message: 'Change at least one business field or add a phone number.' });
  }
  try {
    const business = await getBusiness(request.auth.userId);
    if (!business) return response.status(404).json({ message: 'Register your business before updating it.' });
    const result = await executeProcedure('dbo.Update_Business_Info', [
      idParam('business_id', business.business_id),
      { name: 'opening_hour', type: sql.Time, value: body.openingHour ? new Date(`1970-01-01T${body.openingHour}:00.000Z`) : null },
      { name: 'closing_hour', type: sql.Time, value: body.closingHour ? new Date(`1970-01-01T${body.closingHour}:00.000Z`) : null },
      { name: 'phone', type: sql.Char(11), value: phone },
      { name: 'link_website', type: sql.VarChar(255), value: website },
    ]);
    return procedureResponse(response, result, resultMessages.businessUpdate, 'Business information updated.');
  } catch (error) {
    console.error('Business update failed:', error.message);
    response.status(503).json({ message: 'Business information could not be updated right now.' });
  }
});

router.get('/products', async (request, response) => {
  try {
    response.json({ products: await getProducts(request.auth.userId), business: await getBusiness(request.auth.userId) });
  } catch (error) {
    console.error('Partner products lookup failed:', error.message);
    response.status(503).json({ message: 'Your products are temporarily unavailable.' });
  }
});

router.post('/products', async (request, response) => {
  const body = request.body || {};
  const productId = body.productId ? validId(body.productId) : null;
  const price = Number(body.price);
  const isAvailable = body.isAvailable === undefined ? true : body.isAvailable;
  if ((body.productId && !productId) || typeof body.name !== 'string' || !body.name.trim() || body.name.length > 100
      || typeof body.category !== 'string' || !body.category.trim() || body.category.length > 50
      || !Number.isFinite(price) || price <= 0 || (body.description && (typeof body.description !== 'string' || body.description.length > 255))
      || typeof isAvailable !== 'boolean') {
    return response.status(400).json({ message: 'Enter a product name, category, positive price, and description up to 255 characters.' });
  }
  try {
    const business = await getBusiness(request.auth.userId);
    if (!business) return response.status(400).json({ message: 'Register your business before managing products.' });
    if (productId && !(await getOwnedProduct(request.auth.userId, productId))) return response.status(404).json({ message: 'That product does not belong to your business.' });
    const result = await executeProcedure('dbo.Upsert_Product', [
      idParam('business_id', business.business_id), { name: 'product_id', type: sql.Int, value: productId },
      varcharParam('name', 100, body.name.trim()), { name: 'description', type: sql.VarChar(255), value: body.description?.trim() || null },
      varcharParam('category', 50, body.category.trim()), { name: 'price', type: sql.Decimal(10, 2), value: price },
      { name: 'is_available', type: sql.Bit, value: isAvailable },
    ]);
    return procedureResponse(response, result, resultMessages.product, productId ? 'Product updated.' : 'Product added.', 201);
  } catch (error) {
    console.error('Product save failed:', error.message);
    response.status(503).json({ message: 'The product could not be saved right now.' });
  }
});

router.put('/products/:productId/availability', async (request, response) => {
  const productId = validId(request.params.productId);
  const isAvailable = request.body?.isAvailable;
  if (!productId || typeof isAvailable !== 'boolean') return response.status(400).json({ message: 'Choose a valid product and availability status.' });
  try {
    if (!(await getOwnedProduct(request.auth.userId, productId))) return response.status(404).json({ message: 'That product does not belong to your business.' });
    const result = await executeProcedure('dbo.Toggle_Product_Status', [idParam('product_id', productId), { name: 'is_available', type: sql.Bit, value: isAvailable }]);
    return procedureResponse(response, result, resultMessages.availability, isAvailable ? 'Product activated.' : 'Product deactivated.');
  } catch (error) {
    console.error('Product availability update failed:', error.message);
    response.status(503).json({ message: 'Product availability could not be changed right now.' });
  }
});

router.put('/products/:productId/promotion', async (request, response) => {
  const productId = validId(request.params.productId);
  const discountAmount = Number(request.body?.discountAmount);
  if (!productId || !Number.isFinite(discountAmount) || discountAmount < 0) return response.status(400).json({ message: 'Enter a valid non-negative discount amount.' });
  try {
    if (!(await getOwnedProduct(request.auth.userId, productId))) return response.status(404).json({ message: 'That product does not belong to your business.' });
    const result = await executeProcedure('dbo.Set_Product_Promotion', [
      idParam('product_id', productId), { name: 'discount_amount', type: sql.Decimal(10, 2), value: discountAmount },
    ]);
    return procedureResponse(response, result, resultMessages.promotion, discountAmount === 0 ? 'Product discount removed.' : 'Product discount updated.');
  } catch (error) {
    console.error('Product promotion update failed:', error.message);
    response.status(503).json({ message: 'The product discount could not be changed right now.' });
  }
});

router.get('/reports/sales', async (request, response) => {
  const { fromDate, toDate } = request.query;
  if (!validDateOnly(fromDate) || !validDateOnly(toDate) || fromDate > toDate) return response.status(400).json({ message: 'Choose a valid date range where the start date is not after the end date.' });
  try {
    const business = await getBusiness(request.auth.userId);
    if (!business) return response.status(400).json({ message: 'Register your business before viewing sales.' });
    const result = await executeQuery('SELECT * FROM dbo.BusinessSalesReport(@businessId, @fromDate, @toDate);', [
      idParam('businessId', business.business_id), { name: 'fromDate', type: sql.Date, value: toSqlDate(fromDate) }, { name: 'toDate', type: sql.Date, value: toSqlDate(toDate) },
    ]);
    response.json({ sales: result.recordset });
  } catch (error) {
    console.error('Business sales report failed:', error.message);
    response.status(503).json({ message: 'The sales report is temporarily unavailable.' });
  }
});

router.get('/reports/feedback', async (request, response) => {
  try {
    const business = await getBusiness(request.auth.userId);
    if (!business) return response.status(400).json({ message: 'Register your business before viewing feedback.' });
    const result = await executeQuery('SELECT * FROM dbo.BusinessFeedbackOverview(@businessId);', [idParam('businessId', business.business_id)]);
    response.json({ overview: result.recordset[0] || null });
  } catch (error) {
    console.error('Business feedback report failed:', error.message);
    response.status(503).json({ message: 'The feedback overview is temporarily unavailable.' });
  }
});

export default router;
