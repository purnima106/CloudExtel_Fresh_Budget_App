# LOB Calculation Status in main.py

## Summary

**YES, all LOB calculations exist in `main.py`**, but there's a **duplicate function** that needs to be fixed.

## Current Status

### ✅ All LOBs Have Handlers

| LOB | Handler Function | Status | Notes |
|-----|------------------|--------|-------|
| **FTTH** | `_revenue_calc_core` | ✅ Implemented | Default handler (no special wrapper) |
| **Small Cell** | `_handler_small_cell` | ✅ Implemented | Wrapper that calls core |
| **Active** | `_handler_active` | ✅ Implemented | Wrapper that calls core |
| **SDU** | `_handler_sdu` | ✅ Implemented | Wrapper that calls core |
| **OHFC** | `_handler_ohfc` | ✅ Implemented | Wrapper that calls core |
| **Dark Fiber** | `_handler_dark_fiber` | ⚠️ **DUPLICATE** | Defined twice (lines 1095 & 1123) |
| **Co Build** | `_handler_co_build` | ✅ Implemented | Wrapper that calls core |

### Registration in LOB_HANDLERS Dictionary

All LOBs are registered in `LOB_HANDLERS` (lines 2209-2217):

```python
LOB_HANDLERS = {
    'FTTH': _revenue_calc_core,
    'Small Cell': _handler_small_cell,
    'Active': _handler_active,
    'SDU': _handler_sdu,
    'OHFC': _handler_ohfc,
    'Dark Fiber': _handler_dark_fiber,  # Uses second definition (line 1123)
    'Co Build': _handler_co_build,
}
```

## Architecture

### How It Works

1. **Main Entry Point**: `revenue_calculate()` (line 1043)
   - Receives the calculation request
   - Looks up handler in `LOB_HANDLERS` dictionary
   - Falls back to `_revenue_calc_core` if LOB not found

2. **Handler Functions**: Each LOB has a handler that:
   - Sets `payload.lob` to the correct LOB name
   - Calls `_revenue_calc_core()` with the payload
   - The core function contains all the actual calculation logic

3. **Core Calculation**: `_revenue_calc_core()` (line 1153)
   - Contains ~1000+ lines of calculation logic
   - Handles revenue, OPEX, CAPEX, cashflow calculations
   - Adapts behavior based on `payload.lob` value

### LOB-Specific Behaviors

Each LOB handler documents its specific calculation rules:

- **FTTH**: Standard core logic (default)
- **Small Cell**: No one-time revenue, cumulative fresh volume for recurring
- **Active**: Same as Small Cell
- **SDU**: Standard logic with custom dimensions
- **OHFC**: One-time divided by 12, no existing one-time
- **Dark Fiber**: One-time divided by 180
- **Co Build**: Same as Dark Fiber (one-time divided by 180)

## ⚠️ Issue Found: Duplicate Function

**Problem**: `_handler_dark_fiber` is defined **twice**:
- First definition: Lines 1095-1106
- Second definition: Lines 1123-1135

**Impact**: The second definition overrides the first. Currently, the second one is used (which is correct based on the docstring), but this is confusing and should be cleaned up.

**Recommendation**: Remove the first definition (lines 1095-1106) to avoid confusion.

## Verification

All 7 LOBs from the frontend are covered:
- ✅ FTTH
- ✅ Small Cell  
- ✅ SDU
- ✅ Dark Fiber
- ✅ OHFC
- ✅ Active
- ✅ Co Build

## Conclusion

**All LOB calculations exist in `main.py`** and are properly registered. The calculation logic is centralized in `_revenue_calc_core()`, with LOB-specific handlers that set the appropriate LOB identifier before calling the core function.

The only issue is the duplicate `_handler_dark_fiber` function, which should be removed to avoid confusion.

