# Environment Setup Guide

## Quick Setup for PostgreSQL

To enable PostgreSQL database saving, you need to create a `.env` file in the project root directory.

### Steps:

1. **Create `.env` file** in the project root (`C:\Users\PurnimaNahata\Budget-Working\.env`)

2. **Add the following variables** (adjust values as needed):

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=budget_working
DB_USER=postgres
DB_PASSWORD=your_actual_postgres_password
```

3. **Find your PostgreSQL password:**
   - If you set it during PostgreSQL installation, use that password
   - If you forgot it, you can reset it or check your PostgreSQL configuration
   - Default password is often `postgres` but may have been changed

4. **Restart the backend server** after creating/updating the `.env` file

### Without PostgreSQL

The application will still work! All data is saved to SQLite (local storage) even if PostgreSQL is not configured. The "Save All to Database" button will:
- ✅ Always save to SQLite (local storage)
- ⚠️ Show a warning if PostgreSQL is not configured, but data is still saved locally

### Troubleshooting

**Error: "password authentication failed"**
- Check that `DB_PASSWORD` in `.env` matches your PostgreSQL password
- Verify PostgreSQL is running: `pg_isready` or check Windows Services

**Error: "connection failed"**
- Ensure PostgreSQL service is running
- Check that `DB_HOST` and `DB_PORT` are correct
- Verify PostgreSQL is listening on port 5432

**No errors but PostgreSQL not saving**
- Check that the database `budget_working` exists (run `setup_database.py`)
- Verify the `.env` file is in the project root (same folder as `backend/` and `frontend/`)
- Restart the backend server after creating `.env`

