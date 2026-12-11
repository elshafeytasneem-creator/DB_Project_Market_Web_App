import { Router } from 'express';
import { executeProcedure, executeQuery } from '../db/execute.js';
import { sql } from '../db/connection.js';
import { allowRoles, requireAuth, requireSuperAdmin } from '../middleware/authorization.js';

const router = Router();
router.use(requireAuth, allowRoles('admin'));

const id = (name, value) => ({ name, type: sql.Int, value });
const text = (name, size, value) => ({ name, type: sql.VarChar(size), value });

function validId(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number <= 2147483647 ? number : null;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const asSqlDate = (value) => new Date(`${value}T00:00:00.000Z`);

function finishProcedure(response, result, successMessage, errors = {}, successStatus = 200) {
  if (result.returnValue === 0) return response.status(successStatus).json({ success: true, message: successMessage });
  const message = errors[String(result.returnValue)] || 'The action could not be completed. Review the information and try again.';
  const status = result.returnValue === -3 ? 403 : 400;
  return response.status(status).json({ success: false, message });
}

const businessErrors = {
  '-1': 'The business or reason is invalid. Check the selected business and enter a reason.',
  '-3': 'You do not have permission to manage this business.',
  '-4': 'This business status does not allow that action.',
};

router.get('/profile', async (request, response) => {
  try {
    const result = await executeQuery('SELECT * FROM dbo.h_AdminProfile(@adminId);', [id('adminId', request.auth.userId)]);
    const profile = result.recordset[0];
    if (!profile) return response.status(404).json({ message: 'Admin profile could not be found.' });
    response.json({ profile: { adminName: profile.admin_name, role: profile.role, zoneName: profile.zone_name } });
  } catch (error) {
    console.error('Admin profile lookup failed:', error.message);
    response.status(503).json({ message: 'Admin profile is temporarily unavailable.' });
  }
});

router.get('/dashboard', async (_request, response) => {
  try {
    const [health, discrepancies] = await Promise.all([
      executeQuery('SELECT * FROM dbo.Platform_Health_Snapshot();'),
      executeQuery('SELECT * FROM dbo.Reconcile_Order_Totals() ORDER BY order_id DESC;'),
    ]);
    response.json({ health: health.recordset[0] || null, discrepancies: discrepancies.recordset });
  } catch (error) {
    console.error('Admin dashboard lookup failed:', error.message);
    response.status(503).json({ message: 'Platform dashboard data is temporarily unavailable.' });
  }
});

router.get('/businesses/pending', async (request, response) => {
  try {
    const result = await executeQuery(
      'SELECT p.* FROM dbo.PendingBusinessApprovals p WHERE dbo.h_AdminCanManageBusiness(@adminId, p.business_id) = 1 ORDER BY p.business_name;',
      [id('adminId', request.auth.userId)],
    );
    response.json({ businesses: result.recordset });
  } catch (error) {
    console.error('Pending approvals lookup failed:', error.message);
    response.status(503).json({ message: 'Pending business approvals are temporarily unavailable.' });
  }
});

router.post('/businesses/:businessId/approve', async (request, response) => {
  const businessId = validId(request.params.businessId);
  if (!businessId) return response.status(400).json({ message: 'Choose a valid business.' });
  try {
    const result = await executeProcedure('dbo.Approve_Business', [id('business_id', businessId), id('admin_id', request.auth.userId)]);
    return finishProcedure(response, result, 'Business approved and activated.', {
      '-1': 'This business could not be found.', '-3': 'You cannot manage this business in your admin role or zone.', '-4': 'Only a Pending business can be approved.',
    });
  } catch (error) {
    console.error('Business approval failed:', error.message);
    response.status(503).json({ message: 'The business could not be approved right now.' });
  }
});

router.post('/businesses/:businessId/reject', async (request, response) => {
  const businessId = validId(request.params.businessId);
  if (!businessId) return response.status(400).json({ message: 'Choose a valid business.' });
  try {
    const result = await executeProcedure('dbo.Reject_Business', [id('business_id', businessId), id('admin_id', request.auth.userId)]);
    return finishProcedure(response, result, 'Business application rejected.', {
      '-1': 'This business could not be found.', '-3': 'You cannot manage this business in your admin role or zone.', '-4': 'Only a Pending business can be rejected.',
    });
  } catch (error) {
    console.error('Business rejection failed:', error.message);
    response.status(503).json({ message: 'The business could not be rejected right now.' });
  }
});

router.get('/businesses', async (request, response) => {
  try {
    const [businesses, suspended] = await Promise.all([
      executeQuery(
        'SELECT b.*, dbo.h_AdminCanManageBusiness(@adminId, b.business_id) AS can_manage FROM dbo.allBusinessProfiles b ORDER BY b.business_name;',
        [id('adminId', request.auth.userId)],
      ),
      executeQuery('SELECT business_id, suspension_reason FROM dbo.h_SuspendedBusinesses;'),
    ]);
    const suspensionReasons = new Map(suspended.recordset.map((row) => [row.business_id, row.suspension_reason]));
    response.json({ businesses: businesses.recordset.map((business) => ({
      ...business,
      suspension_reason: suspensionReasons.get(business.business_id) || null,
    })) });
  } catch (error) {
    console.error('Business profile list failed:', error.message);
    response.status(503).json({ message: 'Business profiles are temporarily unavailable.' });
  }
});

router.post('/businesses/:businessId/suspend', async (request, response) => {
  const businessId = validId(request.params.businessId);
  const reason = request.body?.reason;
  if (!businessId || typeof reason !== 'string' || !reason.trim() || reason.length > 255) return response.status(400).json({ message: 'Choose a business and enter a suspension reason up to 255 characters.' });
  try {
    const result = await executeProcedure('dbo.Suspend_Business', [
      id('business_id', businessId), id('admin_id', request.auth.userId), text('reason', 255, reason.trim()),
    ]);
    return finishProcedure(response, result, 'Business suspended. Its products and eligible orders were handled by the database.', businessErrors);
  } catch (error) {
    console.error('Business suspension failed:', error.message);
    response.status(503).json({ message: 'The business could not be suspended right now.' });
  }
});

router.post('/businesses/:businessId/reinstate', requireSuperAdmin, async (request, response) => {
  const businessId = validId(request.params.businessId);
  if (!businessId) return response.status(400).json({ message: 'Choose a valid business.' });
  try {
    const result = await executeProcedure('dbo.Reinstate_Business', [id('business_id', businessId), id('super_admin_id', request.auth.userId)]);
    return finishProcedure(response, result, 'Business reinstated.', {
      '-1': 'This business could not be found.', '-3': 'Super Admin permission is required.', '-4': 'Only a Suspended business can be reinstated.',
    });
  } catch (error) {
    console.error('Business reinstatement failed:', error.message);
    response.status(503).json({ message: 'The business could not be reinstated right now.' });
  }
});

router.get('/customers', async (request, response) => {
  try {
    const [customers, blacklists, vouchers] = await Promise.all([
      executeQuery(
        'SELECT c.*, dbo.h_AdminCanManageCustomer(@adminId, c.customer_id) AS can_manage FROM dbo.h_CustomerList c ORDER BY c.customer_name;',
        [id('adminId', request.auth.userId)],
      ),
      executeQuery('SELECT * FROM dbo.h_BlacklistedCustomers ORDER BY customer_name;'),
      executeQuery('SELECT * FROM dbo.ActiveVouchers ORDER BY expiry_date, promo_code;'),
    ]);
    const blacklisted = blacklists.recordset.map((row) => ({
      ...row,
      canLift: Number(row.admin_id) === request.auth.userId,
      admin_id: undefined,
    }));
    response.json({ customers: customers.recordset, blacklists: blacklisted, vouchers: vouchers.recordset });
  } catch (error) {
    console.error('Admin customer data lookup failed:', error.message);
    response.status(503).json({ message: 'Customer, blacklist, and voucher lists are temporarily unavailable.' });
  }
});

router.post('/vouchers', async (request, response) => {
  const body = request.body || {};
  const customerId = validId(body.customerId);
  const amount = Number(body.amount);
  if (!customerId || typeof body.promoCode !== 'string' || !body.promoCode.trim() || body.promoCode.length > 30
      || typeof body.isPercentage !== 'boolean' || !Number.isFinite(amount) || amount <= 0 || !validDate(body.expiryDate)) {
    return response.status(400).json({ message: 'Choose a customer and enter a code, discount type, positive amount, and valid expiry date.' });
  }
  try {
    const result = await executeProcedure('dbo.Issue_Voucher', [
      id('customer_id', customerId), text('promo_code', 30, body.promoCode.trim()), { name: 'is_percentage', type: sql.Bit, value: body.isPercentage },
      { name: 'amount', type: sql.Decimal(10, 2), value: amount }, { name: 'expiry_date', type: sql.Date, value: asSqlDate(body.expiryDate) },
      id('admin_id', request.auth.userId),
    ]);
    return finishProcedure(response, result, `Voucher ${body.promoCode.trim()} issued.`, {
      '-1': 'Check the customer, voucher amount, type, and expiry date. Percentage vouchers must be between 1% and 100%.',
      '-2': 'That promo code already exists. Choose another code.',
      '-3': 'This admin cannot issue a voucher to that customer, or the customer is blacklisted.',
    }, 201);
  } catch (error) {
    console.error('Voucher issue failed:', error.message);
    response.status(503).json({ message: 'The voucher could not be issued right now.' });
  }
});

router.post('/customers/:customerId/blacklist', async (request, response) => {
  const customerId = validId(request.params.customerId);
  const reason = request.body?.reason;
  if (!customerId || typeof reason !== 'string' || !reason.trim() || reason.length > 255) return response.status(400).json({ message: 'Choose a customer and enter a reason up to 255 characters.' });
  try {
    const result = await executeProcedure('dbo.Blacklist_Customer', [
      id('customer_id', customerId), id('admin_id', request.auth.userId), text('reason', 255, reason.trim()),
    ]);
    return finishProcedure(response, result, 'Customer blacklisted. The database handled eligible cancellations, refunds, and vouchers.', {
      '-1': 'The customer or reason is invalid.', '-3': 'You cannot manage this customer in your admin role or zone.', '-4': 'This customer is already blacklisted.',
    });
  } catch (error) {
    console.error('Customer blacklist failed:', error.message);
    response.status(503).json({ message: 'The customer could not be blacklisted right now.' });
  }
});

router.post('/customers/:customerId/lift-blacklist', async (request, response) => {
  const customerId = validId(request.params.customerId);
  if (!customerId) return response.status(400).json({ message: 'Choose a valid customer.' });
  try {
    const result = await executeProcedure('dbo.Lift_Customer_Blacklist', [id('customer_id', customerId), id('admin_id', request.auth.userId)]);
    return finishProcedure(response, result, 'Customer blacklist lifted.', {
      '-3': 'Only the admin who set this blacklist can lift it.', '-4': 'This customer is not blacklisted.',
    });
  } catch (error) {
    console.error('Blacklist lift failed:', error.message);
    response.status(503).json({ message: 'The blacklist could not be lifted right now.' });
  }
});

router.get('/zones', async (_request, response) => {
  try {
    const result = await executeQuery('SELECT * FROM dbo.h_ZoneList ORDER BY zone_name;');
    response.json({ zones: result.recordset });
  } catch (error) {
    console.error('Admin zone list failed:', error.message);
    response.status(503).json({ message: 'Zones are temporarily unavailable.' });
  }
});

router.post('/zones', requireSuperAdmin, async (request, response) => {
  const { zoneName } = request.body || {};
  const fee = Number(request.body?.deliveryFee);
  if (typeof zoneName !== 'string' || !zoneName.trim() || zoneName.length > 50 || !Number.isFinite(fee) || fee < 0) return response.status(400).json({ message: 'Enter a zone name up to 50 characters and a non-negative delivery fee.' });
  try {
    const result = await executeProcedure('dbo.Create_Zone', [text('zone_name', 50, zoneName.trim()), { name: 'delivery_fee', type: sql.Decimal(10, 2), value: fee }, id('super_admin_id', request.auth.userId)]);
    return finishProcedure(response, result, `Zone ${zoneName.trim()} created.`, {
      '-1': 'Enter a zone name and a non-negative delivery fee.', '-2': 'That zone name already exists.', '-3': 'Super Admin permission is required.',
    }, 201);
  } catch (error) {
    console.error('Zone creation failed:', error.message);
    response.status(503).json({ message: 'The zone could not be created right now.' });
  }
});

router.put('/zones/:zoneId/fee', requireSuperAdmin, async (request, response) => {
  const zoneId = validId(request.params.zoneId);
  const fee = Number(request.body?.deliveryFee);
  if (!zoneId || !Number.isFinite(fee) || fee < 0) return response.status(400).json({ message: 'Choose a zone and enter a non-negative delivery fee.' });
  try {
    const result = await executeProcedure('dbo.Update_Zone_Fee', [id('zone_id', zoneId), { name: 'new_fee', type: sql.Decimal(10, 2), value: fee }, id('super_admin_id', request.auth.userId)]);
    return finishProcedure(response, result, 'Zone delivery fee updated.', { '-1': 'The zone or fee is invalid.', '-3': 'Super Admin permission is required.' });
  } catch (error) {
    console.error('Zone fee update failed:', error.message);
    response.status(503).json({ message: 'The delivery fee could not be updated right now.' });
  }
});

router.get('/admins', requireSuperAdmin, async (_request, response) => {
  try {
    const [admins, zones] = await Promise.all([
      executeQuery('SELECT * FROM dbo.h_AdminList ORDER BY admin_name;'),
      executeQuery('SELECT * FROM dbo.h_ZoneList ORDER BY zone_name;'),
    ]);
    response.json({ admins: admins.recordset, zones: zones.recordset });
  } catch (error) {
    console.error('Admin list lookup failed:', error.message);
    response.status(503).json({ message: 'Admin and zone lists are temporarily unavailable.' });
  }
});

router.post('/admins', requireSuperAdmin, async (request, response) => {
  const body = request.body || {};
  const role = body.role;
  const zoneId = body.zoneId ? validId(body.zoneId) : null;
  if (!body.firstName || typeof body.firstName !== 'string' || body.firstName.length > 30
      || typeof body.lastName !== 'string' || !body.lastName || body.lastName.length > 30
      || (body.middleName && (typeof body.middleName !== 'string' || body.middleName.length > 30))
      || typeof body.username !== 'string' || !body.username || body.username.length > 30
      || typeof body.password !== 'string' || !body.password || body.password.length > 30
      || typeof body.email !== 'string' || !body.email || body.email.length > 100
      || (body.phone && !/^\d{11}$/.test(body.phone))
      || !['Super Admin', 'Zone Admin'].includes(role)
      || (role === 'Zone Admin' && !zoneId)
      || (role === 'Super Admin' && zoneId)) {
    return response.status(400).json({ message: 'Complete the admin details. Zone Admins need a zone; Super Admins must not be assigned one.' });
  }
  const dob = body.dob ? new Date(`${body.dob}T00:00:00.000Z`) : null;
  if (body.dob && (Number.isNaN(dob.getTime()) || dob.toISOString().slice(0, 10) !== body.dob)) return response.status(400).json({ message: 'Enter a valid date of birth.' });
  try {
    const result = await executeProcedure('dbo.Create_Admin', [
      text('first_name', 30, body.firstName), { name: 'middle_name', type: sql.VarChar(30), value: body.middleName || null },
      text('last_name', 30, body.lastName), text('username', 30, body.username), text('password', 30, body.password),
      text('email', 100, body.email), { name: 'phone', type: sql.Char(11), value: body.phone || null },
      { name: 'dob', type: sql.Date, value: dob }, text('role', 20, role), { name: 'zone_id', type: sql.Int, value: zoneId },
      id('super_admin_id', request.auth.userId),
    ]);
    return finishProcedure(response, result, 'Admin account created.', {
      '-1': 'Check the admin details, role, and selected zone.', '-2': 'That username or email already exists.', '-3': 'Super Admin permission is required.',
    }, 201);
  } catch (error) {
    console.error('Admin creation failed:', error.message);
    response.status(503).json({ message: 'The admin account could not be created right now.' });
  }
});

router.put('/admins/:adminId/zone', requireSuperAdmin, async (request, response) => {
  const adminId = validId(request.params.adminId);
  const zoneId = validId(request.body?.zoneId);
  if (!adminId || !zoneId) return response.status(400).json({ message: 'Choose a Zone Admin and a zone.' });
  try {
    const result = await executeProcedure('dbo.Assign_Admin_Zone', [id('admin_id', adminId), id('zone_id', zoneId), id('super_admin_id', request.auth.userId)]);
    return finishProcedure(response, result, 'Zone Admin assignment updated.', {
      '-1': 'Choose a valid Zone Admin and zone.', '-3': 'Super Admin permission is required.',
    });
  } catch (error) {
    console.error('Admin zone assignment failed:', error.message);
    response.status(503).json({ message: 'The Zone Admin assignment could not be updated right now.' });
  }
});

router.get('/insights/zone-comparison', async (request, response) => {
  const { fromDate, toDate } = request.query;
  if (!validDate(fromDate) || !validDate(toDate) || fromDate > toDate) return response.status(400).json({ message: 'Choose a valid date range.' });
  try {
    const result = await executeQuery(
      'SELECT b.zone_id, b.zone_name, b.business_count, d.delivery_count, d.avg_tracking_time, z.number_of_orders, z.avg_order_total, z.platform_commission '
      + 'FROM dbo.BusinessesPerZone b LEFT JOIN dbo.Team_ZoneDeliveryPerformanceForPeriod(@fromDate, @toDate) d ON d.zone_id = b.zone_id '
      + 'OUTER APPLY dbo.ZoneOrderReport(b.zone_id, @fromDate, @toDate) z ORDER BY b.zone_name;',
      [{ name: 'fromDate', type: sql.Date, value: asSqlDate(fromDate) }, { name: 'toDate', type: sql.Date, value: asSqlDate(toDate) }],
    );
    response.json({ zones: result.recordset, deliverySpeedPeriod: { fromDate, toDate } });
  } catch (error) {
    console.error('Zone comparison failed:', error.message);
    response.status(503).json({ message: 'Zone comparison is temporarily unavailable.' });
  }
});

router.get('/insights/revenue', async (request, response) => {
  const reportDate = request.query.date;
  if (!validDate(reportDate)) return response.status(400).json({ message: 'Choose a valid report date.' });
  try {
    const result = await executeQuery('SELECT * FROM dbo.Daily_Revenue_Report(@reportDate) ORDER BY zone_name, business_type;', [
      { name: 'reportDate', type: sql.Date, value: asSqlDate(reportDate) },
    ]);
    response.json({ report: result.recordset, date: reportDate });
  } catch (error) {
    console.error('Daily revenue report failed:', error.message);
    response.status(503).json({ message: 'Daily revenue is temporarily unavailable.' });
  }
});

router.get('/insights/riders', async (request, response) => {
  const { fromDate, toDate } = request.query;
  if (!validDate(fromDate) || !validDate(toDate) || fromDate > toDate) return response.status(400).json({ message: 'Choose a valid date range.' });
  try {
    const [top, performance] = await Promise.all([
      executeQuery('SELECT * FROM dbo.TopRiders(@fromDate, @toDate) ORDER BY rider_rank;', [
        { name: 'fromDate', type: sql.Date, value: asSqlDate(fromDate) }, { name: 'toDate', type: sql.Date, value: asSqlDate(toDate) },
      ]),
      executeQuery('SELECT * FROM dbo.RiderPerformanceSummary ORDER BY rider_name;'),
    ]);
    response.json({ topRiders: top.recordset, performance: performance.recordset });
  } catch (error) {
    console.error('Rider insights failed:', error.message);
    response.status(503).json({ message: 'Rider insights are temporarily unavailable.' });
  }
});

router.get('/insights/market', async (_request, response) => {
  try {
    const [products, ratings] = await Promise.all([
      executeQuery('SELECT * FROM dbo.TopSellingProducts;'),
      executeQuery('SELECT * FROM dbo.BusinessRatingsSummary ORDER BY avg_rating DESC, business_name;'),
    ]);
    response.json({ topProducts: products.recordset, businessRatings: ratings.recordset });
  } catch (error) {
    console.error('Market insights failed:', error.message);
    response.status(503).json({ message: 'Market insights are temporarily unavailable.' });
  }
});

export default router;
