# Setup Checklist - Fix All Errors

Follow these steps in order to ensure all calculations work properly:

## Step 1: Install/Update Dependencies

### Backend Dependencies
```bash
# Navigate to project root
cd Budget-Working

# Activate virtual environment (if not already active)
.venv\Scripts\activate  # Windows
# OR
source .venv/bin/activate  # Linux/Mac

# Install/update all Python dependencies
pip install -r backend/requirements.txt

# Verify key packages are installed
pip list | findstr "fastapi uvicorn pandas openpyxl"  # Windows
# OR
pip list | grep -E "fastapi|uvicorn|pandas|openpyxl"  # Linux/Mac
```

### Frontend Dependencies
```bash
# Navigate to frontend directory
cd frontend

# Install/update Node.js dependencies
npm install

# Verify installation
npm list --depth=0
```

## Step 2: Restart Backend Server

**IMPORTANT:** The backend code has been updated with error handling fixes. You MUST restart the server.

```bash
# Stop the current server (Ctrl+C if running)

# Navigate to project root
cd Budget-Working

# Activate virtual environment
.venv\Scripts\activate  # Windows

# Start the backend server
uvicorn backend.main:app --reload --port 8001
```

**Verify backend is running:**
- Open browser: http://localhost:8001/api/health
- Should see: `{"status":"ok"}`

## Step 3: Restart Frontend Server

```bash
# In a NEW terminal window
cd Budget-Working/frontend

# Start the frontend dev server
npm run dev
```

**Verify frontend is running:**
- Should open automatically or check terminal for URL (usually http://localhost:5174)

## Step 4: Test Basic Functionality

### Test 1: Health Check
1. Open browser console (F12)
2. Navigate to the app
3. Check for any immediate errors
4. Backend health should show "ok"

### Test 2: LOB Data Loading
1. Try to export "Download Consolidated P&L"
2. **Expected:** Should work even if some LOBs don't have data
3. **Before fix:** Got 500 errors for LOBs without data
4. **After fix:** Should get 404 (handled gracefully) or work if data exists

### Test 3: Create a Simple Calculation
1. Select Fiscal Year: `FY25-26`
2. Select LOB: `FTTH` (or any LOB)
3. Add at least one Customer (e.g., "Airtel")
4. Add at least one Circle (e.g., "SOBO")
5. Click "Generate Combinations"
6. Enter some volumes in the monthly table
7. Enter rates (Recurring Rate, One-Time Rate)
8. Click "Calculate Revenue"
9. **Expected:** Should see revenue results without errors

## Step 5: Common Issues & Solutions

### Issue 1: "Module not found" errors
**Solution:**
```bash
# Reinstall dependencies
pip install -r backend/requirements.txt
npm install  # in frontend directory
```

### Issue 2: Database errors (500 Internal Server Error)
**Solution:**
- The database file (`lob_store.db`) will be created automatically
- If you see persistent errors, delete `backend/lob_store.db` and restart server
- The new error handling should prevent 500 errors for missing data

### Issue 3: Port already in use
**Solution:**
```bash
# Find process using port 8001 (Windows)
netstat -ano | findstr :8001

# Kill the process (replace PID with actual process ID)
taskkill /PID <PID> /F

# OR change port in the uvicorn command
uvicorn backend.main:app --reload --port 8002
```

### Issue 4: CORS errors
**Solution:**
- Check that backend is running on port 8001
- Check that frontend proxy is configured correctly in `vite.config.js`
- Verify `frontend/src/config.js` has correct API base URL

### Issue 5: Excel file upload fails
**Solution:**
- Ensure `pandas` and `openpyxl` are installed: `pip install pandas openpyxl`
- Try uploading CSV format instead of Excel as a workaround

### Issue 6: "Failed to load LOB data" errors
**Solution:**
- This is now handled gracefully (returns null for missing data)
- These errors in console are expected for LOBs without saved data
- The export function will continue even if some LOBs don't have data

## Step 6: Verify Calculations Work

### Test Revenue Calculation
1. **Setup:**
   - Fiscal Year: `FY25-26`
   - LOB: `FTTH`
   - Customer: `Airtel`
   - Circle: `SOBO`
   - Type: `RFAI`

2. **Enter Data:**
   - Monthly volumes: Enter some numbers (e.g., 1000 in Apr, 2000 in May)
   - Recurring Rate: 100
   - One-Time Rate: 5000

3. **Calculate:**
   - Click "Calculate Revenue"
   - Should see:
     - Revenue by Combination table
     - Monthly Summary
     - Opex Summary (if OPEX items defined)
     - P&L Summary
     - Cashflow Summary

### Test Volume Calculation
1. Click "Calculate" button in Volume section
2. Should see aggregated volumes by combination

### Test Export
1. Click "Download Consolidated P&L"
2. Should download Excel file with all LOBs (even if some are empty)

## Step 7: Check for Remaining Errors

### Backend Logs
Watch the backend terminal for:
- ✅ No unhandled exceptions
- ✅ Proper error messages (not stack traces)
- ✅ 404 responses for missing data (not 500)

### Frontend Console
Check browser console (F12) for:
- ✅ No red errors (warnings are OK)
- ✅ API calls returning proper status codes
- ✅ Calculations completing successfully

## Step 8: If Issues Persist

### Clear Everything and Start Fresh
```bash
# 1. Stop both servers (Ctrl+C)

# 2. Delete database (if corrupted)
rm backend/lob_store.db  # Linux/Mac
del backend\lob_store.db  # Windows

# 3. Reinstall backend dependencies
cd Budget-Working
.venv\Scripts\activate
pip uninstall -y fastapi uvicorn pandas openpyxl requests
pip install -r backend/requirements.txt

# 4. Reinstall frontend dependencies
cd frontend
rm -rf node_modules package-lock.json  # Linux/Mac
rmdir /s node_modules  # Windows (if needed)
del package-lock.json  # Windows
npm install

# 5. Restart both servers
```

### Check Backend Logs
When you see an error:
1. Check the backend terminal output
2. Look for Python tracebacks
3. Note the exact error message
4. Check which endpoint failed

### Verify File Structure
```
Budget-Working/
├── backend/
│   ├── main.py          ✅ Should exist
│   ├── requirements.txt ✅ Should exist (updated)
│   └── lob_store.db     ✅ Created automatically
└── frontend/
    ├── src/
    │   ├── App.jsx      ✅ Should exist
    │   └── api.js       ✅ Should exist
    └── package.json     ✅ Should exist
```

## Success Criteria

✅ Backend starts without errors  
✅ Frontend connects to backend  
✅ Health check returns "ok"  
✅ Can create combinations  
✅ Can enter volumes and rates  
✅ Revenue calculation completes  
✅ Export function works  
✅ No 500 errors in console (404 is OK for missing data)  

## Quick Reference Commands

```bash
# Backend
cd Budget-Working
.venv\Scripts\activate
uvicorn backend.main:app --reload --port 8001

# Frontend (new terminal)
cd Budget-Working/frontend
npm run dev

# Check backend health
curl http://localhost:8001/api/health
```

---

**Last Updated:** After error handling fixes in `backend/main.py`

