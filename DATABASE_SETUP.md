# PostgreSQL Setup for Budget Working

This document walks through provisioning the PostgreSQL database and wiring it into the backend.

## 1. Install Dependencies

```bash
pip install -r backend/requirements.txt
```

Ensure `psycopg2-binary` and `python-dotenv` are listed in `backend/requirements.txt` (they are).

## 2. Define Environment Variables

Copy `.env.example` at the project root to `.env` and edit the values:

```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=budget_working
DB_USER=postgres
DB_PASSWORD=your_password
```

The backend and setup scripts load these via `python-dotenv`.

## 3. Provision the Database

Run:

```bash
python setup_database.py
```

This script:

- Connects to the server (`postgres` database) and creates `budget_working` if needed
- Runs `create_tables.sql` to create:
  - `lob_snapshots`
  - `calculation_runs`
  - `FTTH`, `Small_Cell`, `SDU`, `Dark_Fiber`, `OHFC`, `Active`
  - Indexes on the LOB tables

It is safe to rerun multiple times.

## 4. Application Usage

The backend uses `backend/db_connection.py` to read the same environment variables. Use `get_db_connection()` from anywhere in the backend to get a `psycopg2` connection.

## 5. Verification

```bash
psql -h localhost -U postgres -d budget_working -c "\dt"
```

Or:

```python
from backend.db_connection import get_db_connection

conn = get_db_connection()
cur = conn.cursor()
cur.execute("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")
print(cur.fetchall())
conn.close()
```

## 6. Transition Notes

- All personalized payloads/results are stored in `calculation_runs` as JSONB for auditing.
- Snapshots (user modeling state) continue to use SQLite unless you migrate them to Postgres later.
- The new `db_connection.py` loads `.env` automatically; no extra setup is required.

