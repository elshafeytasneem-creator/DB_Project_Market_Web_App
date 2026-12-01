import { getPool } from './connection.js';

function bindParameters(request, parameters) {
  for (const parameter of parameters) {
    if (!parameter || typeof parameter.name !== 'string' || !parameter.type) {
      throw new TypeError('Each SQL parameter must include a name, type, and value.');
    }
    request.input(parameter.name, parameter.type, parameter.value);
  }
  return request;
}

// SQL Server does not allow procedure identifiers to be bound as values.
// Restrict them to a simple optional-schema identifier; values stay parameterized.
function validateProcedureName(name) {
  if (typeof name !== 'string' || !/^(?:[A-Za-z_][A-Za-z0-9_]*\.)?[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new TypeError('Invalid stored procedure name.');
  }
  return name;
}

export async function executeProcedure(procedureName, parameters = []) {
  const pool = await getPool();
  const request = bindParameters(pool.request(), parameters);
  return request.execute(validateProcedureName(procedureName));
}

export async function executeQuery(queryText, parameters = []) {
  if (typeof queryText !== 'string' || queryText.trim() === '') {
    throw new TypeError('A SQL query is required.');
  }
  const pool = await getPool();
  const request = bindParameters(pool.request(), parameters);
  return request.query(queryText);
}
