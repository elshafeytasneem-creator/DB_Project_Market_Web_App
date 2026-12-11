# Local Delivery Marketplace — Milestone 3

Local Delivery Marketplace connects customers with local restaurants and pharmacies. Customers can browse products, manage their cart and orders, and save delivery details. Partners manage their businesses and products, riders handle deliveries, and admins oversee the marketplace and review reports.

The application uses **React, Vite, React Router, and Bootstrap** for the client; **Node.js and Express** for the API and session-based authentication; and **Microsoft SQL Server** for data storage and business rules. The API calls the supplied Milestone 2 stored procedures, functions, and views.

## Requirements

- Node.js 20.19+ or 22.12+ (required by the installed Vite version)
- SQL Server with permission to create a database and execute the supplied scripts
- npm

## Set up SQL Server

The official `MS3_Database_Solution.sql` and `seed_data.sql` are provided on CMS and are not included in this submission. Obtain both files from CMS before setup. Execute the scripts using Visual Studio's SQL Server Object Explorer or SQL Server Management Studio (SSMS). For LocalDB, connect to `(localdb)\MSSQLLocalDB`.

1. Run the CMS `MS3_Database_Solution.sql` first. It creates `LocalDeliveryMarketplace_Team_00` and the database objects.
2. Run the CMS `seed_data.sql` next, once the tables have been created. The seed script requires empty tables.
3. Run this project's `Team_137.sql` last. It adds the date-filtered zone delivery performance helper.
4. Ensure the SQL Server instance accepts connections from the Node.js server and that the selected login has access to the database.

The seeded Super Admin login is username `mona.hassan` and password `Pass@001`.

## Configure and run

From the project root, copy `server/.env.example` to `server/.env` and set the connection values. For a regular SQL Server instance using SQL authentication:

```dotenv
PORT=3000
SESSION_SECRET=replace_with_a_long_random_secret
CLIENT_ORIGIN=http://localhost:5173
SQL_AUTH=sql
SQL_SERVER=localhost
SQL_PORT=1433
SQL_DATABASE=LocalDeliveryMarketplace_Team_00
SQL_USER=your_sql_login
SQL_PASSWORD=your_sql_password
SQL_ENCRYPT=false
SQL_TRUST_SERVER_CERTIFICATE=true
```

For LocalDB, use Windows Authentication instead; no SQL username or password is needed:

```dotenv
SQL_AUTH=windows
SQL_SERVER=(localdb)\MSSQLLocalDB
SQL_DATABASE=LocalDeliveryMarketplace_Team_00
SQL_ENCRYPT=false
SQL_TRUST_SERVER_CERTIFICATE=true
```

Windows authentication uses the Windows account running the API and requires ODBC Driver 17 for SQL Server. Set `SQL_DATABASE` to the exact database name you created; the supplied SQL scripts target `LocalDeliveryMarketplace_Team_00`. Keep `server/.env` private; it is excluded from Git. Set a stable, long random `SESSION_SECRET` before deployment. Production mode requires this value and uses secure session cookies.

Install dependencies and start the API and client in separate terminals:

```powershell
npm install
npm run dev:server
```

```powershell
npm run dev:client
```

Open <http://localhost:5173>. Vite forwards `/api` requests to `http://localhost:3000` and sends session cookies. For a different client origin, set `CLIENT_ORIGIN` in `server/.env` to match it.

## Verify the connection

With the API running, visit:

- `http://localhost:3000/api/health` — confirms the API is running.
- `http://localhost:3000/api/health/db` — performs a read-only SQL connection check (`SELECT 1`).
- `http://localhost:3000/api/health/procedure` — calls `h_ValidateAccount` with intentionally invalid blank values and checks its expected `-1` return code. This makes no database changes.

The application also has automated backend checks and a client production build:

```powershell
npm test
npm run build
```

Those checks do not substitute for running the workflows against a configured, seeded SQL Server database.

## Project layout

- `client/` — React pages, routing, authentication context, Bootstrap styling, and Vite configuration.
- `server/` — Express routes, session authorization, SQL Server connection/configuration, and parameterized database execution helpers.
- CMS `MS3_Database_Solution.sql`, `seed_data.sql` (not included) — supplied Milestone 2 schema and seed data; application setup does not alter these files.
- `Team_137.sql` — date-filtered zone delivery performance helper for the platform report.

## For any databases error on 3000

LocalDB can be stopped when idle and starts on demand. If the error happens again, start LocalDB first, then restart the API:

sqllocaldb start MSSQLLocalDB
npm run dev:server

Wait for “Marketplace API listening…” before opening the site. If it still fails, check the API terminal for the underlying SQL connection error; the browser message is generic.
