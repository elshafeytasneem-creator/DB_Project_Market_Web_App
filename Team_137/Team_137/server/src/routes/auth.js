import { Router } from 'express';
import { executeProcedure, executeQuery } from '../db/execute.js';
import { requireAuth } from '../middleware/authorization.js';
import {
  findUserId,
  loadUserProfile,
  registrationParameters,
  registrationProcedure,
  validRole,
  validateLogin,
} from '../services/authentication.js';

const router = Router();

router.get('/zones', async (_request, response) => {
  try {
    const result = await executeQuery('SELECT zone_id, zone_name FROM dbo.h_ZoneList ORDER BY zone_name;');
    response.json({ zones: result.recordset });
  } catch (error) {
    console.error('Registration zone lookup failed:', error.message);
    response.status(503).json({ message: 'Zones are temporarily unavailable. Please try again later.' });
  }
});

function registrationMessage(role, code) {
  if (code === 0) return `${role} account created. You can now sign in.`;
  if (code === -2 && role === 'rider') return 'That vehicle plate or license number is already registered. Check the values and try again.';
  if (code === -2) return 'That username or email is already registered. Choose another one.';
  if (code === -1) return 'Some account details are invalid. Check required fields, phone number, birth date, and rider details.';
  return 'The account could not be created. Check the details and try again.';
}

router.post('/register/:role', async (request, response) => {
  const { role } = request.params;
  if (!['customer', 'partner', 'rider'].includes(role)) {
    return response.status(404).json({ message: 'Unknown account type.' });
  }

  const body = request.body || {};
  if (!body.firstName || !body.lastName || !body.username || !body.password || !body.email) {
    return response.status(400).json({ message: 'Enter your first name, last name, username, password, and email.' });
  }
  if (body.phone && !/^\d{11}$/.test(body.phone)) {
    return response.status(400).json({ message: 'Enter a phone number with exactly 11 digits.' });
  }
  if (role === 'rider' && (!body.vehicleType || !body.plateNo || !body.licenseNo || !Number.isInteger(Number(body.zoneId)))) {
    return response.status(400).json({ message: 'Enter your vehicle type, plate number, license number, and choose a zone.' });
  }

  try {
    const result = await executeProcedure(registrationProcedure(role), registrationParameters(role, body));
    const code = result.returnValue;
    response.status(code === 0 ? 201 : 400).json({ success: code === 0, message: registrationMessage(role, code) });
  } catch (error) {
    console.error('Account registration failed:', error.message);
    response.status(503).json({ message: 'Registration is temporarily unavailable. Please try again later.' });
  }
});

router.post('/login', async (request, response) => {
  const { role, username, password } = request.body || {};
  if (!validRole(role) || typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return response.status(400).json({ message: 'Choose an account type and enter your username and password.' });
  }

  try {
    if (!(await validateLogin(role, username, password))) {
      return response.status(401).json({ message: 'Wrong username or password, or this account is inactive.' });
    }

    const userId = await findUserId(username);
    if (!userId) return response.status(401).json({ message: 'Wrong username or password.' });
    const profile = await loadUserProfile(userId, role);
    if (!profile) return response.status(401).json({ message: 'This account is not available for this account type.' });

    await new Promise((resolve, reject) => request.session.regenerate((error) => error ? reject(error) : resolve()));
    request.session.user = { userId, role, adminRole: profile.adminRole || null };
    await new Promise((resolve, reject) => request.session.save((error) => error ? reject(error) : resolve()));
    response.json({ user: profile });
  } catch (error) {
    console.error('Login failed:', error.message);
    response.status(503).json({ message: 'Sign in is temporarily unavailable. Please try again later.' });
  }
});

router.get('/me', requireAuth, async (request, response) => {
  try {
    const profile = await loadUserProfile(request.auth.userId, request.auth.role);
    if (!profile) {
      request.session.destroy(() => {});
      return response.status(401).json({ message: 'Your account is no longer available. Please sign in again.' });
    }
    response.json({ user: profile });
  } catch (error) {
    console.error('Session profile lookup failed:', error.message);
    response.status(503).json({ message: 'Account information is temporarily unavailable.' });
  }
});

router.post('/logout', (request, response) => {
  if (!request.session) return response.status(204).end();
  request.session.destroy((error) => {
    if (error) return response.status(500).json({ message: 'Could not sign out. Please try again.' });
    response.clearCookie('marketplace.sid', { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' });
    response.status(204).end();
  });
});

export default router;
