import { executeQuery } from '../db/execute.js';
import { sql } from '../db/connection.js';

const loginFunctions = {
  customer: 'CustomerLoginValidation',
  partner: 'PartnerLoginValidation',
  rider: 'RiderLoginValidation',
  admin: 'AdminLoginValidation',
};

const roleNames = {
  customer: 'Customer',
  partner: 'Partner',
  rider: 'Rider',
  admin: 'Admin',
};

function toSqlDate(value) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? value : date;
}

export async function validateLogin(role, username, password) {
  const functionName = loginFunctions[role];
  if (!functionName) return null;
  const result = await executeQuery(
    `SELECT dbo.${functionName}(@username, @password) AS isValid;`,
    [
      { name: 'username', type: sql.VarChar(30), value: username },
      { name: 'password', type: sql.VarChar(30), value: password },
    ],
  );
  return Boolean(result.recordset[0]?.isValid);
}

export async function findUserId(username) {
  const result = await executeQuery(
    'SELECT dbo.h_GetUserId(@username) AS userId;',
    [{ name: 'username', type: sql.VarChar(30), value: username }],
  );
  return result.recordset[0]?.userId ?? null;
}

export async function loadUserProfile(userId, role) {
  const idParameter = { name: 'userId', type: sql.Int, value: userId };
  let record;

  if (role === 'admin') {
    const result = await executeQuery('SELECT * FROM dbo.h_AdminProfile(@userId);', [idParameter]);
    record = result.recordset[0];
    if (!record) return null;
    return {
      displayName: record.admin_name,
      role,
      adminRole: record.role,
      zoneName: record.zone_name,
    };
  }

  if (role === 'customer') {
    const result = await executeQuery('SELECT * FROM dbo.h_CustomerProfile(@userId);', [idParameter]);
    record = result.recordset[0];
    if (!record) return null;
    return {
      displayName: record.customer_name,
      role,
      walletBalance: record.wallet_balance,
      activeAddress: record.active_address,
      activeZone: record.active_zone,
    };
  }

  if (role === 'rider') {
    const result = await executeQuery('SELECT * FROM dbo.h_RiderProfile(@userId);', [idParameter]);
    record = result.recordset[0];
    if (!record) return null;
    return {
      displayName: record.rider_name,
      role,
      zoneName: record.zone_name,
      vehicleType: record.vehicle_type,
      isAvailable: record.is_available,
    };
  }

  if (role === 'partner') {
    const result = await executeQuery(
      'SELECT u.first_name + \' \' + u.last_name AS display_name, b.status AS business_status, b.business_name '
        + 'FROM dbo.Users u LEFT JOIN dbo.h_MyBusiness(@userId) b ON 1 = 1 WHERE u.user_id = @userId;',
      [idParameter],
    );
    record = result.recordset[0];
    if (!record) return null;
    return {
      displayName: record.display_name,
      role,
      businessStatus: record.business_status ?? null,
      businessName: record.business_name ?? null,
    };
  }

  return null;
}

export function registrationParameters(role, body) {
  const common = [
    { name: 'first_name', type: sql.VarChar(30), value: body.firstName },
    { name: 'middle_name', type: sql.VarChar(30), value: body.middleName || null },
    { name: 'last_name', type: sql.VarChar(30), value: body.lastName },
    { name: 'username', type: sql.VarChar(30), value: body.username },
    { name: 'password', type: sql.VarChar(30), value: body.password },
    { name: 'email', type: sql.VarChar(100), value: body.email },
    { name: 'phone', type: sql.Char(11), value: body.phone || null },
    { name: 'dob', type: sql.Date, value: toSqlDate(body.dob) },
  ];

  if (role !== 'rider') return common;
  return [
    ...common,
    { name: 'vehicle_type', type: sql.VarChar(30), value: body.vehicleType },
    { name: 'plate_no', type: sql.VarChar(15), value: body.plateNo },
    { name: 'license_no', type: sql.VarChar(20), value: body.licenseNo },
    { name: 'zone_id', type: sql.Int, value: Number(body.zoneId) },
  ];
}

export function registrationProcedure(role) {
  return { customer: 'dbo.Customer_Register', partner: 'dbo.Partner_Register', rider: 'dbo.Rider_Register' }[role];
}

export function validRole(role) {
  return Object.hasOwn(roleNames, role);
}
