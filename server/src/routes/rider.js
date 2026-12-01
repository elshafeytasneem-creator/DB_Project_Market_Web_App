import { Router } from 'express';
import { executeProcedure, executeQuery } from '../db/execute.js';
import { sql } from '../db/connection.js';
import { allowRoles, requireAuth } from '../middleware/authorization.js';

const router = Router();
router.use(requireAuth, allowRoles('rider'));

const riderIdParam = (riderId) => ({ name: 'riderId', type: sql.Int, value: riderId });
const deliveryIdParam = (deliveryId) => ({ name: 'delivery_id', type: sql.Int, value: deliveryId });

function validId(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number <= 2147483647 ? number : null;
}

function validDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function toSqlDate(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

router.get('/profile', async (request, response) => {
  try {
    const result = await executeQuery('SELECT * FROM dbo.h_RiderProfile(@riderId);', [riderIdParam(request.auth.userId)]);
    const row = result.recordset[0];
    if (!row) return response.status(404).json({ message: 'Rider profile could not be found.' });
    response.json({ profile: {
      riderName: row.rider_name,
      zoneName: row.zone_name,
      vehicleType: row.vehicle_type,
      plateNumber: row.plate_no,
      isAvailable: row.is_available,
      accountStatus: row.account_status,
    } });
  } catch (error) {
    console.error('Rider profile lookup failed:', error.message);
    response.status(503).json({ message: 'Your rider profile is temporarily unavailable.' });
  }
});

router.put('/availability', async (request, response) => {
  const isAvailable = request.body?.isAvailable;
  if (typeof isAvailable !== 'boolean') return response.status(400).json({ message: 'Choose whether you are available for deliveries.' });
  try {
    const result = await executeProcedure('dbo.Set_Rider_Availability', [
      { name: 'rider_id', type: sql.Int, value: request.auth.userId }, { name: 'is_available', type: sql.Bit, value: isAvailable },
    ]);
    if (result.returnValue === 0) return response.json({ success: true, message: isAvailable ? 'You are now available for deliveries.' : 'You are now unavailable for deliveries.' });
    const message = result.returnValue === -3 ? 'Your rider account could not be found. Sign in again.' : 'Choose a valid availability setting.';
    return response.status(400).json({ success: false, message });
  } catch (error) {
    console.error('Rider availability update failed:', error.message);
    response.status(503).json({ message: 'Availability could not be updated right now.' });
  }
});

async function getActiveDeliveries(riderId) {
  const result = await executeQuery('SELECT * FROM dbo.My_Active_Deliveries(@riderId) ORDER BY assigned_at;', [riderIdParam(riderId)]);
  return result.recordset;
}

router.get('/deliveries', async (request, response) => {
  try {
    response.json({ deliveries: await getActiveDeliveries(request.auth.userId) });
  } catch (error) {
    console.error('Active delivery lookup failed:', error.message);
    response.status(503).json({ message: 'Your active deliveries are temporarily unavailable.' });
  }
});

async function progressDelivery(request, response, procedureName, expectedStatus, successMessage) {
  const deliveryId = validId(request.params.deliveryId);
  if (!deliveryId) return response.status(400).json({ message: 'Choose a valid delivery.' });
  try {
    const deliveries = await getActiveDeliveries(request.auth.userId);
    const delivery = deliveries.find((item) => Number(item.delivery_id) === deliveryId);
    if (!delivery) return response.status(404).json({ message: 'This delivery is not assigned to your rider account.' });
    if (delivery.status !== expectedStatus) {
      return response.status(400).json({ message: expectedStatus === 'Assigned' ? 'Only an assigned delivery can be marked as picked up.' : 'Pick up the delivery before marking it delivered.' });
    }
    const result = await executeProcedure(procedureName, [deliveryIdParam(deliveryId)]);
    if (result.returnValue === 0) return response.json({ success: true, message: successMessage });
    const message = result.returnValue === -4 ? 'The delivery status changed. Refresh your active deliveries and try again.' : 'The delivery could not be found.';
    return response.status(400).json({ success: false, message });
  } catch (error) {
    console.error(`${procedureName} failed:`, error.message);
    response.status(503).json({ message: 'Delivery progress could not be updated right now.' });
  }
}

router.post('/deliveries/:deliveryId/pickup', (request, response) => progressDelivery(request, response, 'dbo.Mark_Picked_Up', 'Assigned', 'Delivery marked as Picked Up.'));
router.post('/deliveries/:deliveryId/delivered', (request, response) => progressDelivery(request, response, 'dbo.Mark_Delivered', 'Picked Up', 'Delivery marked as Delivered.'));

router.get('/performance', async (request, response) => {
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const fromDate = request.query.fromDate || monthAgo;
  const toDate = request.query.toDate || today;
  if (!validDateOnly(fromDate) || !validDateOnly(toDate) || fromDate > toDate) return response.status(400).json({ message: 'Choose a valid date range where the start date is not after the end date.' });
  try {
    const id = request.auth.userId;
    const dateParams = [
      { name: 'fromDate', type: sql.Date, value: toSqlDate(fromDate) },
      { name: 'toDate', type: sql.Date, value: toSqlDate(toDate) },
    ];
    const [earnings, ratings, history] = await Promise.all([
      executeQuery('SELECT * FROM dbo.My_Earnings(@riderId, @fromDate, @toDate);', [riderIdParam(id), ...dateParams]),
      executeQuery('SELECT * FROM dbo.My_Rating_Summary(@riderId);', [riderIdParam(id)]),
      executeQuery('SELECT * FROM dbo.My_Delivery_History(@riderId, @fromDate, @toDate) ORDER BY assigned_at DESC;', [riderIdParam(id), ...dateParams]),
    ]);
    response.json({ earnings: earnings.recordset[0] || null, ratings: ratings.recordset[0] || null, history: history.recordset, fromDate, toDate });
  } catch (error) {
    console.error('Rider performance lookup failed:', error.message);
    response.status(503).json({ message: 'Rider performance is temporarily unavailable.' });
  }
});

export default router;
