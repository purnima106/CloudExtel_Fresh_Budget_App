# Quick Guide: Extract Calculation Logic for Reuse

## The Problem
You have a 2217-line `main.py` file and want to reuse just the calculation logic in another project.

## Solution: Extract Core Calculator

The **calculation engine** is the most valuable part to extract. Here's how:

### Step 1: Identify What to Extract

**Core Calculation Logic** (~1000 lines):
- `_revenue_calc_core()` function (line 1139)
- All the calculation algorithms inside it
- Formula evaluation logic
- Revenue, OPEX, CAPEX, cashflow calculations

**Data Models** (~300 lines):
- `RevenueCalcPayload` (line 429)
- `RevenueCalcResponse` (line 264)
- `RevenueRow` (line 244)
- Other Pydantic models

**LOB Handlers** (~100 lines):
- `_handler_small_cell`, `_handler_active`, etc.
- `LOB_HANDLERS` dictionary

**Constants**:
- `FISCAL_MONTHS` list
- Default OPEX/CAPEX items

### Step 2: Create Minimal Reusable Package

Create this structure in your new project:

```
budget_calculator/
├── __init__.py
├── calculator.py      # Core calculation logic
├── models.py          # Data models
├── handlers.py        # LOB handlers
└── constants.py       # Constants
```

### Step 3: What You DON'T Need to Extract

**Skip these (API-specific):**
- FastAPI routes (`@app.get`, `@app.post`)
- File upload handlers
- Database storage functions
- CORS middleware
- Static file serving

### Step 4: Minimal Extraction Example

#### `budget_calculator/constants.py`
```python
FISCAL_MONTHS = ["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"]
```

#### `budget_calculator/models.py`
```python
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional

class RevenueCalcPayload(BaseModel):
    fiscal_year: str
    months: List[str] = FISCAL_MONTHS
    volumes: List[Dict[str, Any]] = []
    rates: List[Dict[str, Any]] = []
    lob: Optional[str] = 'FTTH'
    # ... (copy from main.py lines 429-451)
```

#### `budget_calculator/calculator.py`
```python
from .models import RevenueCalcPayload, RevenueCalcResponse
from .constants import FISCAL_MONTHS
import math, ast
from typing import Dict, Any

def calculate_revenue(payload: RevenueCalcPayload) -> RevenueCalcResponse:
    """
    Main calculation function - pure Python, no dependencies on FastAPI or database.
    
    Usage:
        from budget_calculator import calculate_revenue, RevenueCalcPayload
        
        payload = RevenueCalcPayload(
            lob='FTTH',
            fiscal_year='FY25-26',
            volumes=[...],
            rates=[...]
        )
        
        result = calculate_revenue(payload)
        print(result.total_revenue)
    """
    # Copy the entire _revenue_calc_core function from main.py (line 1139)
    # Remove any HTTPException calls (replace with ValueError)
    # ... (copy calculation logic)
```

### Step 5: Usage in New Project

```python
# In your new project
from budget_calculator import calculate_revenue, RevenueCalcPayload

# Prepare your data
payload = RevenueCalcPayload(
    lob='FTTH',
    fiscal_year='FY25-26',
    volumes=[
        {
            'dimensions': {'customer': 'Airtel', 'circle': 'SOBO', 'type': 'RFAI'},
            'volumes': {'FY25-26': {'Apr': 1000, 'May': 2000, ...}},
            'recurring_offset_months': 0,
            'one_time_offset_months': 0,
            # ...
        }
    ],
    rates=[
        {
            'dimensions': {'customer': 'Airtel', 'circle': 'SOBO', 'type': 'RFAI'},
            'recurring_rate': 100.0,
            'one_time_rate': 5000.0,
            # ...
        }
    ]
)

# Calculate
result = calculate_revenue(payload)

# Use results
print(f"Total Revenue: {result.total_revenue}")
print(f"Monthly Totals: {result.monthly_totals}")
```

## Quick Copy-Paste Method

If you want the fastest solution:

1. **Create a new file**: `calculator_standalone.py`
2. **Copy these sections from main.py**:
   - Lines 232-451: Imports and models
   - Lines 1139-2191: `_revenue_calc_core()` function
   - Lines 1056-1136: Handler functions
   - Constants (FISCAL_MONTHS, default items)
3. **Make these changes**:
   - Remove `@app.` decorators
   - Replace `HTTPException` with `ValueError` or `Exception`
   - Remove database code
   - Remove file upload code
   - Keep only calculation logic
4. **Test it**:
   ```python
   from calculator_standalone import calculate_revenue
   # Use it!
   ```

## What Gets Extracted

### ✅ Extract (Reusable)
- `_revenue_calc_core()` - main calculation function
- All Pydantic models
- LOB handler functions
- Formula evaluation logic
- Constants

### ❌ Don't Extract (API-specific)
- FastAPI routes
- Database operations
- File upload handlers
- CORS middleware
- Static file serving

## File Size After Extraction

| Component | Lines | Reusable? |
|-----------|-------|-----------|
| Core Calculator | ~1000 | ✅ Yes |
| Models | ~300 | ✅ Yes |
| Handlers | ~100 | ✅ Yes |
| Constants | ~50 | ✅ Yes |
| **Total Reusable** | **~1450** | ✅ |
| API Routes | ~400 | ❌ No |
| Storage | ~100 | ❌ No |
| Other | ~267 | ❌ No |

**You can extract ~65% of the code as reusable calculation engine!**

## Next Steps

1. **Option A: Quick Extract** - Copy `_revenue_calc_core()` to a new file
2. **Option B: Full Refactor** - Follow the modular structure in `REFACTORING_PLAN.md`
3. **Option C: Package It** - Create a proper Python package with setup.py

Which approach do you prefer?

