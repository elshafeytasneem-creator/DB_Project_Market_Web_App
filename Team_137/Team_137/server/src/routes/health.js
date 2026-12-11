import { Router } from 'express';
import { executeProcedure, executeQuery } from '../db/execute.js';
import { sql } from '../db/connection.js';

const router = Router();

router.get('/', (_request, response) => {
  response.json({ status: 'ok', service: 'marketplace-api' });
});

router.get('/db', async (_request, response) => {
  try {
    const result = await executeQuery('SELECT 1 AS connected;');
    response.json({ status: 'ok', database: 'connected', result: result.recordset[0] });
  } catch (error) {
    console.error('Database connection check failed:', error.message);
    response.status(503).json({ status: 'error', message: 'Could not connect to SQL Server. Check the server settings and credentials.' });
  }
});

// h_ValidateAccount returns -1 for the intentionally invalid blank test input.
// It performs no writes, so this verifies the stored procedure without changing data.
router.get('/procedure', async (_request, response) => {
  try {
    const result = await executeProcedure('dbo.h_ValidateAccount', [
      { name: 'first_name', type: sql.VarChar(30), value: '' },
      { name: 'last_name', type: sql.VarChar(30), value: '' },
      { name: 'username', type: sql.VarChar(30), value: '' },
      { name: 'password', type: sql.VarChar(30), value: '' },
      { name: 'email', type: sql.VarChar(100), value: '' },
      { name: 'phone', type: sql.Char(11), value: null },
      { name: 'dob', type: sql.Date, value: null },
    ]);
    response.json({
      status: 'ok',
      procedure: 'dbo.h_ValidateAccount',
      returnCode: result.returnValue,
      expectedReturnCode: -1,
      checkPassed: result.returnValue === -1,
    });
  } catch (error) {
    console.error('Stored procedure check failed:', error.message);
    response.status(503).json({ status: 'error', message: 'Could not execute the Milestone 2 stored procedure. Check the database setup.' });
  }
});

export default router;
