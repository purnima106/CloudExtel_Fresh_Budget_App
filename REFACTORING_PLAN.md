# Refactoring Plan: Modularize main.py for Reusability

## Current Problem
- `main.py` is 2217 lines - too large to reuse
- Mixes API endpoints, calculation logic, database, and models
- Hard to extract just the calculation engine

## Proposed Modular Structure

```
backend/
├── main.py                    # FastAPI app (thin, ~200 lines)
├── core/                      # Reusable calculation engine
│   ├── __init__.py
│   ├── models.py             # Pydantic models (data structures)
│   ├── calculator.py          # Core calculation logic (~1000 lines)
│   ├── handlers.py           # LOB-specific handlers
│   ├── constants.py          # Constants (FISCAL_MONTHS, etc.)
│   └── utils.py              # Utility functions
├── api/                       # API layer (FastAPI specific)
│   ├── __init__.py
│   ├── routes.py             # API endpoints
│   └── upload.py             # File upload handlers
└── storage/                   # Storage layer (optional)
    ├── __init__.py
    └── lob_storage.py        # Database functions
```

## Module Breakdown

### 1. `core/models.py` (~300 lines)
**Reusable across projects**
- All Pydantic models:
  - `RevenueRow`
  - `RevenueCalcResponse`
  - `RevenueCalcPayload`
  - `DynamicVolumeCombination`
  - `RateEntry`
  - `OpexItem`
  - Volume models
- No FastAPI dependencies

### 2. `core/calculator.py` (~1000 lines)
**Pure calculation logic - fully reusable**
- `_revenue_calc_core()` function
- All calculation algorithms
- Formula evaluation
- Revenue, OPEX, CAPEX, cashflow calculations
- No API dependencies, no database dependencies
- Pure functions - input → output

### 3. `core/handlers.py` (~100 lines)
**LOB-specific logic**
- All `_handler_*` functions
- `LOB_HANDLERS` dictionary
- LOB-specific behavior configuration

### 4. `core/constants.py` (~50 lines)
**Constants and configuration**
- `FISCAL_MONTHS`
- Default OPEX items
- Default CAPEX items
- LOB configurations

### 5. `core/utils.py` (~50 lines)
**Utility functions**
- `_dim_key()`
- `_get_site_type()`
- Helper functions

### 6. `storage/lob_storage.py` (~100 lines)
**Database operations (optional)**
- `save_lob_snapshot()`
- `load_lob_snapshot()`
- `_ensure_db()`
- Can be replaced with other storage backends

### 7. `api/routes.py` (~400 lines)
**FastAPI endpoints only**
- All `@app.get()`, `@app.post()` decorators
- Request/response handling
- Calls core functions
- File upload endpoints

### 8. `main.py` (~100 lines)
**Thin FastAPI app**
- App initialization
- CORS setup
- Route registration
- Static file serving

## Benefits of This Structure

### ✅ Reusability
- **Core calculation engine** (`core/calculator.py`) can be used in:
  - CLI tools
  - Batch processing scripts
  - Other web frameworks (Flask, Django)
  - Jupyter notebooks
  - Standalone Python scripts

### ✅ Testability
- Each module can be tested independently
- Core logic has no external dependencies
- Easy to mock storage layer

### ✅ Maintainability
- Clear separation of concerns
- Easy to find and modify specific functionality
- Smaller files are easier to understand

### ✅ Flexibility
- Can swap storage backend (SQLite → PostgreSQL → MongoDB)
- Can swap API framework (FastAPI → Flask)
- Core logic remains unchanged

## Migration Strategy

### Phase 1: Extract Core (No Breaking Changes)
1. Create `core/` directory
2. Move calculation logic to `core/calculator.py`
3. Move models to `core/models.py`
4. Update imports in `main.py`
5. Test - should work exactly the same

### Phase 2: Extract API Layer
1. Create `api/` directory
2. Move endpoints to `api/routes.py`
3. Register routes in `main.py`
4. Test again

### Phase 3: Extract Storage
1. Create `storage/` directory
2. Move database functions
3. Make it pluggable (interface/abstract class)

## Usage in Other Projects

### Option 1: Use Core Only (No API)
```python
from core.calculator import _revenue_calc_core
from core.models import RevenueCalcPayload

# Create payload
payload = RevenueCalcPayload(
    lob='FTTH',
    fiscal_year='FY25-26',
    volumes=[...],
    rates=[...]
)

# Calculate
result = _revenue_calc_core(payload)
print(result.total_revenue)
```

### Option 2: Use with Different API Framework
```python
from flask import Flask
from core.calculator import _revenue_calc_core
from core.models import RevenueCalcPayload

app = Flask(__name__)

@app.route('/calculate', methods=['POST'])
def calculate():
    payload = RevenueCalcPayload(**request.json)
    result = _revenue_calc_core(payload)
    return result.dict()
```

### Option 3: Use in Batch Script
```python
import pandas as pd
from core.calculator import _revenue_calc_core
from core.models import RevenueCalcPayload

# Read from Excel
df = pd.read_excel('budget_data.xlsx')

# Process each row
for row in df.itertuples():
    payload = RevenueCalcPayload(...)
    result = _revenue_calc_core(payload)
    # Save results
```

## File Size Comparison

| Current | After Refactoring |
|---------|-------------------|
| `main.py`: 2217 lines | `main.py`: ~100 lines |
| | `core/calculator.py`: ~1000 lines |
| | `core/models.py`: ~300 lines |
| | `api/routes.py`: ~400 lines |
| | `core/handlers.py`: ~100 lines |
| | `storage/lob_storage.py`: ~100 lines |
| | Others: ~200 lines |

**Total: Same, but organized and reusable!**

## Next Steps

1. **Create the directory structure**
2. **Start with `core/calculator.py`** - extract the calculation logic
3. **Extract models** - move Pydantic models
4. **Update imports** - fix all imports
5. **Test thoroughly** - ensure nothing breaks
6. **Document the core API** - so others can use it

Would you like me to start the refactoring?

