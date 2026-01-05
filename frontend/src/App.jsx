import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { fetchHealth, saveLob, loadLobData, calculateRevenue, downloadOpexRatesTemplate as downloadOpexRatesTemplateApi, uploadOpexRates as uploadOpexRatesApi } from './api';
import OpexItems from './OpexItems';

const FISCAL_MONTHS = ["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"];

// Defaults moved to module scope so they can be used safely before any hook/effect references.
const DEFAULT_OPEX_ITEMS = [
  'Rent',
  'Electricity',
  'People Cost',
  'Network O&M',
  'Warehouse Rental',
  'Operational Others',
  'Travelling & Sales Promotions',
  'Freight Internal & other direct',
  'Insurance',
  'Passthrough Expense',
  'Loss on Sale of Scrap',
  'Software & IT'
];

const CAPEX_GROUPS = ['First Time Inventory','First Time Capex','Capex People','Replacement Inventory','Replacement Capex','ROW Deposit','Deposit Refund'];

const DEFAULT_CAPEX_ITEMS = [
  // First Time Inventory
  { name: 'Battery, SMPS & Cabinet - First Time', group: 'First Time Inventory', type: 'first_time', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'Pole - First Time', group: 'First Time Inventory', type: 'first_time', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'Fiber - First Time', group: 'First Time Inventory', type: 'first_time', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'Antenna - First Time', group: 'First Time Inventory', type: 'first_time', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'Others - First Time', group: 'First Time Inventory', type: 'first_time', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  // First Time Capex
  { name: 'Acquisition - First Time', group: 'First Time Capex', type: 'first_time', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'IBD - First Time', group: 'First Time Capex', type: 'first_time', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'MC & EB Permission - First Time', group: 'First Time Capex', type: 'first_time', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'Other Services - First Time', group: 'First Time Capex', type: 'first_time', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  // Replacement Inventory
  { name: 'Battery, SMPS & Cabinet - Replacement', group: 'Replacement Inventory', type: 'replacement', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'Pole - Replacement', group: 'Replacement Inventory', type: 'replacement', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'Fiber - Replacement', group: 'Replacement Inventory', type: 'replacement', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'Antenna - Replacement', group: 'Replacement Inventory', type: 'replacement', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'Others - Replacement', group: 'Replacement Inventory', type: 'replacement', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  // Replacement Capex
  { name: 'Acquisition - Replacement', group: 'Replacement Capex', type: 'replacement', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'IBD - Replacement', group: 'Replacement Capex', type: 'replacement', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'MC & EB Permission - Replacement', group: 'Replacement Capex', type: 'replacement', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  { name: 'Other Services - Replacement', group: 'Replacement Capex', type: 'replacement', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  // Capex People
  { name: 'Capex People', group: 'Capex People', type: 'people', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  // ROW Deposit
  { name: 'ROW Deposit', group: 'ROW Deposit', type: 'deposit_refund', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: false },
  // Deposit Refund
  { name: 'Deposit Refund', group: 'Deposit Refund', type: 'deposit_refund', recognition_offset_months: 0, cashflow_offset_months: 0, is_refund: true }
];

function derivePriorYears(fy) {
  // Expect format FY24-25
  if(!/^FY\d{2}-\d{2}$/.test(fy)) return [];
  const start = parseInt(fy.substring(2,4),10); // 24
  const py1Start = start-1; const py2Start = start-2;
  const fmt = (s)=> `FY${String(s).padStart(2,'0')}-${String((s+1)%100).padStart(2,'0')}`;
  return [fmt(py1Start), fmt(py2Start)];
}

function VolumeDesignFlow({ scrollToFreshVolumes, registerFreshNav }) {
  const location = useLocation();
  const navigate = useNavigate();
const prevPathnameRef = useRef(location.pathname);
  const TOTAL_LOB = 'Total';
  // Step control (simplified: 1=select FY, 2=after combos generation proceed to exit, 3=exit vols, 4=monthly)
  const [step, setStep] = useState(1); // we will keep editing of dimensions always visible after FY locked
  const [fiscalYearInput, setFiscalYearInput] = useState(() => localStorage.getItem('currentFiscalYear') || 'FY25-26');
  const [fiscalYear, setFiscalYear] = useState(null);
  const [priorYears, setPriorYears] = useState([]);
  const freshVolumesRef = useRef(null);
  // LOB selection (Option A: only FTTH implemented; others Coming Soon)
  const LOBS = [TOTAL_LOB,'FTTH','Small Cell','SDU','Dark Fiber','OHFC','Active','Co Build'];
  // Load LOB from localStorage on mount, or use empty string
  const [lob, setLob] = useState(() => {
    const saved = localStorage.getItem('currentLob');
    return saved || '';
  });

  // Dimension data (editable anytime after FY set)
  const [customers, setCustomers] = useState(['Airtel']);
  const [newCustomer, setNewCustomer] = useState('');
  const [newCircle, setNewCircle] = useState('');
  const [circles, setCircles] = useState(['SOBO']);
  const SITE_TYPES = ['LPSC','HPSC','Lite Site'];
  const [siteTypes, setSiteTypes] = useState(SITE_TYPES);
  const [newSiteType, setNewSiteType] = useState('');
  const FIXED_TYPES = ['RFAI','Decom'];
  const [extraLevels, setExtraLevels] = useState([]); // [{name:'Tower', values:['PH1','TPF']}]
  const [newLevelName, setNewLevelName] = useState('');
  const [newLevelValue, setNewLevelValue] = useState('');

  // Generated combinations
  const [combos, setCombos] = useState([]); // {dimensions:{customer, circle, type, ...extra}, included, volumes, exit_volumes, recurring_offset_months, one_time_offset_months, cashflow_offset_months}
  const [dimensionDirty, setDimensionDirty] = useState(false); // indicates lists changed after combos generated
  const [lastDimSignature, setLastDimSignature] = useState('');
  const [combosCollapsed, setCombosCollapsed] = useState(false);

  const initMonths = Object.fromEntries(FISCAL_MONTHS.map(m=>[m,0]));

  // --- Modeling state ---
  // NOTE: These must be declared before any `useEffect/useMemo` that references them
  // to avoid "Cannot access <var> before initialization" (JS temporal dead zone).
  const [volumeResult,setVolumeResult]=useState(null); // result of volume aggregation
  const [revenueResult,setRevenueResult]=useState(null); // result of revenue calculation
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(null);
  const [success,setSuccess]=useState(null);

  // Rates state
  const [rates, setRates] = useState({}); // key -> {recurring_rate, one_time_rate}
  const [formulaRecurring, setFormulaRecurring] = useState('volume * recurring_rate');
  // Leave formulaOneTime empty by default so backend uses its built-in spread logic
  const [formulaOneTime, setFormulaOneTime] = useState('');
  const [baseExitYear, setBaseExitYear] = useState('');
  // Removed global freshOffsetMonths; now per-combination fresh_offset_months
  const [includeFresh, setIncludeFresh] = useState(true); // Option B: ON means include fresh volumes
  const [useUploadExisting, setUseUploadExisting] = useState(false);
  const [uploadInfo, setUploadInfo] = useState(null);

  // Opex
  const [opexItems, setOpexItems] = useState(DEFAULT_OPEX_ITEMS.map(name => ({ name })));
  const [newOpexName, setNewOpexName] = useState('');
  const [opexRates, setOpexRates] = useState({}); // key -> { itemName: {existing_rate, fresh_rate} }
  // Existing Opex overrides (global per item, replaces existing portion only)
  const [useUploadOpexExisting, setUseUploadOpexExisting] = useState(false);
  const [existingOpexOverrides, setExistingOpexOverrides] = useState({}); // item -> {month:value}
  const [opexUploadInfo, setOpexUploadInfo] = useState(null);

  // P&L percentage assumptions
  const [provisionPct, setProvisionPct] = useState(0); // % of Gross Revenue
  const [customerPenaltyPct, setCustomerPenaltyPct] = useState(0); // % of Net Revenue (cost)
  const [vendorPenaltyPct, setVendorPenaltyPct] = useState(0); // % of Net Revenue (refund / benefit)

  // CAPEX state
  const [capexItems, setCapexItems] = useState(DEFAULT_CAPEX_ITEMS);
  const [newCapexName, setNewCapexName] = useState('');
  const [newCapexGroup, setNewCapexGroup] = useState('First Time Capex');
  const [capexRates, setCapexRates] = useState({}); // key -> { itemName: {existing_rate, fresh_rate} }
  const [existingCapexOverrides, setExistingCapexOverrides] = useState({}); // placeholder for future upload

  // --- Total LOB aggregation state (P&L + Cashflow) ---
  const [totalAgg, setTotalAgg] = useState(null); // { pnl, cashflow, includedLobs, skippedLobs }
  const [totalAggLoading, setTotalAggLoading] = useState(false);
  const [totalAggError, setTotalAggError] = useState(null);

  // Keep the Combination column pinned while component columns scroll horizontally
  const stickyComboHeaderStyle = { position:'sticky', left:0, zIndex:3, background:'#f5f7fb', whiteSpace:'nowrap' };
  const stickyComboCellStyle = { position:'sticky', left:0, zIndex:2, background:'#fff', whiteSpace:'nowrap' };

  // Helpers
  const formatMillion = (val) => {
    const num = Number(val) / 1000000;
    return num.toFixed(2);
  };

  const isTotalLob = lob === TOTAL_LOB;

  // Navigate to Fresh Volumes with background save to preserve current state
  const openFreshVolumes = useCallback(() => {
    if (lob) {
      localStorage.setItem('currentLob', lob);
      
      // IMMEDIATELY save draft to localStorage before navigating (synchronous)
      try {
        const draftSnapshot = {
          fiscal_year: fiscalYear,
          prior_years: priorYears,
          lob,
          combos,
          rates,
          formula_recurring: formulaRecurring,
          formula_one_time: formulaOneTime,
          base_exit_year: baseExitYear,
          include_fresh: includeFresh,
          opex_items: opexItems,
          opex_rates: opexRates,
          capex_items: capexItems,
          capex_rates: capexRates,
          existing_opex_overrides: existingOpexOverrides,
          existing_capex_overrides: existingCapexOverrides,
          provision_pct: provisionPct,
          customer_penalty_pct: customerPenaltyPct,
          vendor_penalty_pct: vendorPenaltyPct
        };
        localStorage.setItem(`lobDraft:${lob}`, JSON.stringify(draftSnapshot));
        console.log('Saved draft snapshot before navigating to Fresh Volumes');
      } catch (e) {
        console.warn('Failed to save draft before navigation:', e);
      }
      
      // Set a flag in sessionStorage to track that we're navigating to Fresh Volumes
      // This is more reliable than ref tracking
      sessionStorage.setItem('navigatingToFreshVolumes', 'true');
    }
    
    navigate('/fresh-volumes');
    
    // Also save to backend in background (non-blocking)
    if (lob && (combos.length > 0 || fiscalYear)) {
      (async () => {
        try {
          let existingData = null;
          try {
            existingData = await loadLobData(lob);
          } catch (err) {
            console.warn('Could not load existing data before navigation:', err);
          }
          const snapshot = {
            ...(existingData || {}),
            fiscal_year: fiscalYear || undefined,
            lob,
            combos: combos.length > 0 ? combos : (existingData?.combos || []),
            rates: Object.keys(rates).length > 0 ? rates : (existingData?.rates || {}),
            formula_recurring: formulaRecurring || existingData?.formula_recurring,
            formula_one_time: formulaOneTime || existingData?.formula_one_time,
            include_fresh: includeFresh,
            opex_items: opexItems.length > 0 ? opexItems : (existingData?.opex_items || []),
            opex_rates: Object.keys(opexRates).length > 0 ? opexRates : (existingData?.opex_rates || {}),
            capex_items: capexItems.length > 0 ? capexItems : (existingData?.capex_items || []),
            capex_rates: Object.keys(capexRates).length > 0 ? capexRates : (existingData?.capex_rates || {}),
          };
          await saveLob(lob, snapshot);
          console.log('State saved before navigating to Fresh Volumes');
        } catch (err) {
          console.error('Failed to save state before navigation:', err);
        }
      })();
    }
  }, [lob, combos, fiscalYear, rates, formulaRecurring, formulaOneTime, includeFresh, opexItems, opexRates, capexItems, capexRates, navigate]);

  // Register navigation handler so header button can reuse it
  useEffect(() => {
    if (registerFreshNav) {
      registerFreshNav(openFreshVolumes);
    }
  }, [registerFreshNav, openFreshVolumes]);

  const sumMonthMaps = (months, acc, add) => {
    months.forEach(m => { acc[m] = (acc[m] || 0) + (add?.[m] || 0); });
    return acc;
  };

  const mergeNamedMonthlyItems = (months, items) => {
    // items: [{name, monthly:{Apr:..}, total:?}] -> merged by name
    const map = new Map();
    (items || []).forEach(it => {
      if (!it || !it.name) return;
      const cur = map.get(it.name) || { name: it.name, monthly: {}, total: 0 };
      months.forEach(m => { cur.monthly[m] = (cur.monthly[m] || 0) + (it.monthly?.[m] || 0); });
      cur.total = (cur.total || 0) + (it.total || 0);
      map.set(it.name, cur);
    });
    return Array.from(map.values());
  };

  const normalizeRevenueResponse = (rev) => {
    const months = FISCAL_MONTHS;
    const emptyMonthMap = months.reduce((acc,m)=> { acc[m] = 0; return acc; }, {});
    const getFirst = (aliases, fallback) => {
      for (const a of aliases) {
        if (rev && rev[a]) {
          // If the value is an object (like monthly totals), check if it's all zeros
          if (typeof rev[a] === 'object' && rev[a] !== null && !Array.isArray(rev[a])) {
            const values = Object.values(rev[a]);
            const allZeros = values.every(v => Number(v) === 0);
            // If all zeros and we have a fallback with data, prefer the fallback
            if (allZeros && fallback && typeof fallback === 'object' && !Array.isArray(fallback)) {
              const fallbackValues = Object.values(fallback);
              const fallbackHasData = fallbackValues.some(v => Number(v) !== 0);
              if (fallbackHasData) {
                console.log(`getFirst: Top-level ${a} is all zeros, using fallback with data`);
                return fallback;
              }
            }
          }
          return rev[a];
        }
      }
      return fallback;
    };
    const sumRows = (field) => {
      if (!rev?.rows || !Array.isArray(rev.rows)) {
        console.log(`sumRows(${field}): No rows available`);
        return null;
      }
      const result = {};
      let hasData = false;
      months.forEach(m => {
        const sum = rev.rows.reduce((acc, row) => {
          if (!row[field]) return acc;
          // Try different month name formats
          const value = row[field][m] || row[field][m.toUpperCase()] || row[field][m.toLowerCase()] || 
                       row[field][m.charAt(0).toUpperCase() + m.slice(1).toLowerCase()] || 0;
          const numValue = Number(value) || 0;
          if (numValue !== 0) hasData = true;
          return acc + numValue;
        }, 0);
        result[m] = sum;
      });
      if (hasData) {
        console.log(`sumRows(${field}): Aggregated data:`, result);
      }
      return hasData ? result : null;
    };

    const normalized = { ...(rev || {}) };
    // Revenue totals - try top-level first, then aggregate from rows
    normalized.monthly_totals = getFirst(
      ['monthly_totals','monthly_revenue_totals','monthly_total_revenue'],
      sumRows('monthly_revenue') || sumRows('revenue') || emptyMonthMap
    );
    // Try to get one-time and recurring revenue
    const oneTimeFromRows = sumRows('monthly_one_time_revenue') || sumRows('one_time_revenue');
    const recurringFromRows = sumRows('monthly_recurring_revenue') || sumRows('recurring_revenue');
    
    // Check if top-level values are all zeros
    const topLevelOneTime = rev?.monthly_one_time_totals;
    const topLevelRecurring = rev?.monthly_recurring_totals;
    const topLevelOneTimeAllZeros = topLevelOneTime && typeof topLevelOneTime === 'object' && !Array.isArray(topLevelOneTime) 
      ? Object.values(topLevelOneTime).every(v => Number(v) === 0)
      : false;
    const topLevelRecurringAllZeros = topLevelRecurring && typeof topLevelRecurring === 'object' && !Array.isArray(topLevelRecurring)
      ? Object.values(topLevelRecurring).every(v => Number(v) === 0)
      : false;
    
    console.log('Revenue aggregation check:', {
      oneTimeFromRows: oneTimeFromRows ? Object.values(oneTimeFromRows).slice(0, 3) : null,
      recurringFromRows: recurringFromRows ? Object.values(recurringFromRows).slice(0, 3) : null,
      topLevel_one_time: topLevelOneTime ? Object.entries(topLevelOneTime).slice(0, 5) : null,
      topLevel_recurring: topLevelRecurring ? Object.entries(topLevelRecurring).slice(0, 5) : null,
      topLevel_one_time_all_zeros: topLevelOneTimeAllZeros,
      topLevel_recurring_all_zeros: topLevelRecurringAllZeros
    });
    // If top-level is all zeros and we have no row data, check if we can use monthly_totals as a fallback
    // But first, try getFirst which should prefer non-zero values
    normalized.monthly_one_time_totals = getFirst(
      ['monthly_one_time_totals','monthly_one_time_revenue_totals','monthly_one_time_revenue'],
      oneTimeFromRows || (topLevelOneTimeAllZeros ? emptyMonthMap : emptyMonthMap)
    );
    normalized.monthly_recurring_totals = getFirst(
      ['monthly_recurring_totals','monthly_recurring_revenue_totals','monthly_recurring_revenue'],
      recurringFromRows || (topLevelRecurringAllZeros ? emptyMonthMap : emptyMonthMap)
    );
    
    // If both one-time and recurring are all zeros, but we have monthly_totals with data, 
    // we might need to split it (but that's a backend issue - for now, just log it)
    if (normalized.monthly_one_time_totals && normalized.monthly_recurring_totals) {
      const oneTimeAllZeros = Object.values(normalized.monthly_one_time_totals).every(v => Number(v) === 0);
      const recurringAllZeros = Object.values(normalized.monthly_recurring_totals).every(v => Number(v) === 0);
      const monthlyTotalsHasData = normalized.monthly_totals && Object.values(normalized.monthly_totals).some(v => Number(v) !== 0);
      if (oneTimeAllZeros && recurringAllZeros && monthlyTotalsHasData) {
        console.warn('WARNING: monthly_one_time_totals and monthly_recurring_totals are all zeros, but monthly_totals has data. Backend may not be calculating the breakdown correctly.');
      }
    }
    console.log('Final normalized revenue totals:', {
      oneTime: normalized.monthly_one_time_totals ? Object.entries(normalized.monthly_one_time_totals).slice(0, 5) : null,
      recurring: normalized.monthly_recurring_totals ? Object.entries(normalized.monthly_recurring_totals).slice(0, 5) : null,
      oneTime_all_zeros: normalized.monthly_one_time_totals && typeof normalized.monthly_one_time_totals === 'object' && !Array.isArray(normalized.monthly_one_time_totals)
        ? Object.values(normalized.monthly_one_time_totals).every(v => Number(v) === 0)
        : false,
      recurring_all_zeros: normalized.monthly_recurring_totals && typeof normalized.monthly_recurring_totals === 'object' && !Array.isArray(normalized.monthly_recurring_totals)
        ? Object.values(normalized.monthly_recurring_totals).every(v => Number(v) === 0)
        : false
    });
    // Opex
    normalized.opex_items = getFirst(['opex_items'], []);
    normalized.monthly_opex_totals = getFirst(['monthly_opex_totals'], emptyMonthMap);
    normalized.total_opex = normalized.total_opex || rev?.total_opex || 0;

    // Cashflow inflows - aggregate from rows if not at top level
    // Backend returns monthly_cashflow_recurring in rows, so aggregate that first
    const cashflowRecFromRows = sumRows('monthly_cashflow_recurring');
    console.log('Cashflow recurring from rows:', cashflowRecFromRows);
    normalized.monthly_cash_recurring_inflow = getFirst(
      ['monthly_cash_recurring_inflow','monthly_recurring_cash_inflow','monthly_cash_recurring'],
      cashflowRecFromRows || sumRows('monthly_cash_recurring') || emptyMonthMap
    );
    console.log('Final normalized.monthly_cash_recurring_inflow:', normalized.monthly_cash_recurring_inflow);
    normalized.monthly_cash_one_time_inflow = getFirst(
      ['monthly_cash_one_time_inflow','monthly_one_time_cash_inflow','monthly_cash_one_time','monthly_cashflow_one_time'],
      sumRows('monthly_cashflow_one_time') || sumRows('monthly_cash_one_time') || emptyMonthMap
    );
    normalized.monthly_cash_passthrough_inflow = getFirst(
      ['monthly_cash_passthrough_inflow','monthly_passthrough_cash_inflow','monthly_cash_passthrough','monthly_cashflow_passthrough'],
      sumRows('monthly_cashflow_passthrough') || sumRows('monthly_cash_passthrough') || emptyMonthMap
    );
    // Calculate gross inflow if not provided
    if (!normalized.monthly_cash_gross_inflow || Object.values(normalized.monthly_cash_gross_inflow).every(v => v === 0)) {
      const gross = {};
      months.forEach(m => {
        gross[m] = (normalized.monthly_cash_recurring_inflow?.[m] || 0) + 
                   (normalized.monthly_cash_one_time_inflow?.[m] || 0) + 
                   (normalized.monthly_cash_passthrough_inflow?.[m] || 0);
      });
      normalized.monthly_cash_gross_inflow = gross;
    } else {
      normalized.monthly_cash_gross_inflow = getFirst(
        ['monthly_cash_gross_inflow','monthly_cash_total_inflow','monthly_cash_inflow_totals'],
        emptyMonthMap
      );
    }
    // Cashflow outflows
    normalized.monthly_cash_outflow_items = getFirst(['monthly_cash_outflow_items'], []);
    normalized.monthly_cash_outflow_totals = getFirst(['monthly_cash_outflow_totals'], emptyMonthMap);

    return normalized;
  };

  const computePnLCashflowLineItems = (revRaw, pct) => {
    const rev = normalizeRevenueResponse(revRaw);
    const months = FISCAL_MONTHS;
    const provision = Number(pct?.provisionPct || 0);
    const custPen = Number(pct?.customerPenaltyPct || 0);
    const vendPen = Number(pct?.vendorPenaltyPct || 0);

    // ---- P&L computed (₹) ----
    const oneTime = rev?.monthly_one_time_totals || {};
    const recurring = rev?.monthly_recurring_totals || {};
    const passthrough = {}; // placeholder zeros unless backend returns it later
    const opexItemsRes = mergeNamedMonthlyItems(months, rev?.opex_items || []);
    const directOpexTotals = {};
    months.forEach(m=> { directOpexTotals[m] = opexItemsRes.reduce((a,it)=> a + (it.monthly?.[m] || 0), 0); });
    const gross = {}; const provDD = {}; const net = {}; const operMargin = {};
    const customerPenalty = {}; const vendorPenalty = {}; const totalPenalty = {}; const operMarginAfterPenalty = {};
    months.forEach(m => {
      gross[m] = (oneTime[m]||0) + (recurring[m]||0) + (passthrough[m]||0);
      const baseGross = Math.max(gross[m], 0);
      provDD[m] = baseGross * (provision / 100);
      net[m] = gross[m] - provDD[m];
      operMargin[m] = net[m] - (directOpexTotals[m] || 0);
      const baseNet = net[m] > 0 ? net[m] : 0;
      customerPenalty[m] = baseNet * (custPen / 100);
      vendorPenalty[m] = baseNet * (vendPen / 100);
      totalPenalty[m] = customerPenalty[m] + vendorPenalty[m];
      operMarginAfterPenalty[m] = operMargin[m] - totalPenalty[m];
    });

    // ---- Cashflow computed (Millions) ----
    const cashRec = rev?.monthly_cash_recurring_inflow || {};
    const cashOne = rev?.monthly_cash_one_time_inflow || {};
    const cashPass = rev?.monthly_cash_passthrough_inflow || {};
    const cashGross = rev?.monthly_cash_gross_inflow || {};

    const plGrossRaw = rev?.monthly_totals || {}; // ₹
    const plGrossMillions = {}; months.forEach(m => { plGrossMillions[m] = (plGrossRaw[m] || 0) / 1_000_000; });
    const cfProv = {}; const cfNetInflow = {};
    months.forEach(m => {
      const base = Math.max(plGrossMillions[m] || 0, 0);
      cfProv[m] = base * (provision / 100);
      cfNetInflow[m] = (cashGross[m] || 0) - cfProv[m];
    });

    const itemOutList = mergeNamedMonthlyItems(months, rev?.monthly_cash_outflow_items || []);
    const outflowTotals = rev?.monthly_cash_outflow_totals || {};
    const cfNetOperating = {}; const cfPenBase = {}; const cfCustPen = {}; const cfVendPen = {}; const cfTotPen = {}; const cfNetPost = {};
    months.forEach(m => {
      cfNetOperating[m] = (cfNetInflow[m] || 0) - (outflowTotals[m] || 0);
      cfPenBase[m] = Math.max((plGrossMillions[m] || 0) - (cfProv[m] || 0), 0);
      cfCustPen[m] = cfPenBase[m] * (custPen / 100);
      cfVendPen[m] = cfPenBase[m] * (vendPen / 100);
      cfTotPen[m] = cfCustPen[m] + cfVendPen[m];
      cfNetPost[m] = cfNetOperating[m] - cfTotPen[m];
    });

    return {
      pnl: {
        oneTime,
        recurring,
        gross,
        provDD,
        net,
        opexItems: opexItemsRes,
        directOpexTotals,
        operMargin,
        customerPenalty,
        vendorPenalty,
        totalPenalty,
        operMarginAfterPenalty
      },
      cashflow: {
        cashOne,
        cashRec,
        cashPass,
        cashGross,
        cfProv,
        cfNetInflow,
        outflowItems: itemOutList,
        outflowTotals,
        cfNetOperating,
        cfCustPen,
        cfVendPen,
        cfTotPen,
        cfNetPost
      }
    };
  };

  const getSnapshotForLob = async (lobName) => {
    try {
      const loaded = await loadLobData(lobName);
      if (loaded) return loaded;
    } catch (_) {}
    try {
      const raw = localStorage.getItem(`lobDraft:${lobName}`);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  };

  const buildRevenueRequestFromSnapshot = (lobName, snapshot) => {
    const months = FISCAL_MONTHS;
    const fy = fiscalYear;
    const combosSnap = snapshot?.combos || [];
    const included = combosSnap.filter(c => c?.included !== false);

    const volumePayload = included.map(c=> ({
      dimensions: c.dimensions,
      volumes: c.volumes || {},
      exit_volumes: c.exit_volumes || {},
      existing_revenue: c.existing_revenue || {},
      existing_cashflow: c.existing_cashflow || {},
      included: true,
      fresh_offset_months: Number(c.fresh_offset_months) || 0,
      recurring_offset_months: Number(c.recurring_offset_months) || 0,
      one_time_offset_months: Number(c.one_time_offset_months) || 0,
      cashflow_offset_months: Number(c.cashflow_offset_months) || 0,
      cashflow_recurring_offset_months: c.cashflow_recurring_offset_months === null || c.cashflow_recurring_offset_months === undefined ? null : Number(c.cashflow_recurring_offset_months) || 0,
      cashflow_one_time_offset_months: c.cashflow_one_time_offset_months === null || c.cashflow_one_time_offset_months === undefined ? null : Number(c.cashflow_one_time_offset_months) || 0,
      capex_cashflow_offset_months: Number(c.capex_cashflow_offset_months) || 0
    }));

    const ratesMap = snapshot?.rates || {};
    const ratePayload = included.map(c=> {
      const key = Object.values(c.dimensions || {}).join('|');
      const r = ratesMap[key] || {recurring_rate:0, one_time_rate:0, existing_recurring_rate:0, existing_one_time_rate:0};
      return { dimensions: c.dimensions, recurring_rate: r.recurring_rate||0, one_time_rate: r.one_time_rate||0, existing_recurring_rate: r.existing_recurring_rate||0, existing_one_time_rate: r.existing_one_time_rate||0, one_time_month: null };
    });

    const opexItemsToSend = snapshot?.opex_items || DEFAULT_OPEX_ITEMS.map(name => ({ name }));
    const opexRatesMap = snapshot?.opex_rates || {};
    const opexRatesPayload = [];
    included.forEach(c => {
      const key = Object.values(c.dimensions || {}).join('|');
      const itemMap = opexRatesMap[key] || {};
      (opexItemsToSend || []).forEach(it => {
        const rset = itemMap[it.name] || {existing_rate:0, fresh_rate:0};
        opexRatesPayload.push({ dimensions: c.dimensions, item: it.name, existing_rate: rset.existing_rate||0, fresh_rate: rset.fresh_rate||0 });
      });
    });

    const capexItemsToSend = snapshot?.capex_items || DEFAULT_CAPEX_ITEMS;
    const capexRatesMap = snapshot?.capex_rates || {};
    const capexRatesPayload = [];
    included.forEach(c => {
      const key = Object.values(c.dimensions || {}).join('|');
      const itemMap = capexRatesMap[key] || {};
      (capexItemsToSend || []).forEach(it => {
        const rset = itemMap[it.name] || {existing_rate:0, fresh_rate:0};
        capexRatesPayload.push({ dimensions: c.dimensions, item: it.name, existing_rate: rset.existing_rate||0, fresh_rate: rset.fresh_rate||0 });
      });
    });

    const existingOpexOverridesObj = snapshot?.existing_opex_overrides || {};
    const existingCapexOverridesObj = snapshot?.existing_capex_overrides || {};
    const existingOpexOverridesArr = Object.entries(existingOpexOverridesObj).map(([item, monthsObj])=> ({ item, fiscal_year: fy, months: monthsObj }));
    const existingCapexOverridesArr = Object.entries(existingCapexOverridesObj).map(([item, monthsObj])=> ({ item, fiscal_year: fy, months: monthsObj }));

    const body = {
      fiscal_year: fy,
      volumes: volumePayload,
      rates: ratePayload,
      formula_recurring: snapshot?.formula_recurring || null,
      formula_one_time: snapshot?.formula_one_time || null,
      base_exit_year: snapshot?.base_exit_year || null,
      include_fresh_volumes: typeof snapshot?.include_fresh !== 'undefined' ? snapshot.include_fresh : true,
      opex_items: opexItemsToSend,
      opex_rates: opexRatesPayload,
      capex_items: capexItemsToSend,
      capex_rates: capexRatesPayload
    };
    if (existingOpexOverridesArr.length) body.existing_opex_overrides = existingOpexOverridesArr;
    if (existingCapexOverridesArr.length) body.existing_capex_overrides = existingCapexOverridesArr;

    const pct = {
      provisionPct: snapshot?.provision_pct ?? snapshot?.provisionPct ?? 0,
      customerPenaltyPct: snapshot?.customer_penalty_pct ?? snapshot?.customerPenaltyPct ?? 0,
      vendorPenaltyPct: snapshot?.vendor_penalty_pct ?? snapshot?.vendorPenaltyPct ?? 0
    };

    return { lobName, body, pct, months };
  };

  const recalcTotalAgg = async () => {
    if (!fiscalYear) {
      setTotalAggError('Please select/lock a Fiscal Year first.');
      return;
    }
    setTotalAggLoading(true);
    setTotalAggError(null);
    setTotalAgg(null);
    try {
      const baseLobs = LOBS.filter(l => l !== TOTAL_LOB);
      const includedLobs = [];
      const skippedLobs = [];

      // Initialize accumulator
      const accPnl = {
        oneTime: {}, recurring: {}, gross: {}, provDD: {}, net: {},
        opexByName: new Map(), directOpexTotals: {}, operMargin: {},
        customerPenalty: {}, vendorPenalty: {}, totalPenalty: {}, operMarginAfterPenalty: {}
      };
      const accCf = {
        cashOne: {}, cashRec: {}, cashPass: {}, cashGross: {}, cfProv: {}, cfNetInflow: {},
        outflowByName: new Map(), outflowTotals: {}, cfNetOperating: {}, cfCustPen: {}, cfVendPen: {}, cfTotPen: {}, cfNetPost: {}
      };
      const months = FISCAL_MONTHS;

      for (const lobName of baseLobs) {
        const snap = await getSnapshotForLob(lobName);
        if (!snap || !(snap.combos && snap.combos.length > 0)) {
          skippedLobs.push({ lob: lobName, reason: 'No saved combinations for this LOB' });
          continue;
        }
        try {
          const req = buildRevenueRequestFromSnapshot(lobName, snap);
          const rev = await calculateRevenue(lobName, req.body);
          const computed = computePnLCashflowLineItems(rev, req.pct);
          includedLobs.push(lobName);

          // Sum P&L maps
          sumMonthMaps(months, accPnl.oneTime, computed.pnl.oneTime);
          sumMonthMaps(months, accPnl.recurring, computed.pnl.recurring);
          sumMonthMaps(months, accPnl.gross, computed.pnl.gross);
          sumMonthMaps(months, accPnl.provDD, computed.pnl.provDD);
          sumMonthMaps(months, accPnl.net, computed.pnl.net);
          sumMonthMaps(months, accPnl.directOpexTotals, computed.pnl.directOpexTotals);
          sumMonthMaps(months, accPnl.operMargin, computed.pnl.operMargin);
          sumMonthMaps(months, accPnl.customerPenalty, computed.pnl.customerPenalty);
          sumMonthMaps(months, accPnl.vendorPenalty, computed.pnl.vendorPenalty);
          sumMonthMaps(months, accPnl.totalPenalty, computed.pnl.totalPenalty);
          sumMonthMaps(months, accPnl.operMarginAfterPenalty, computed.pnl.operMarginAfterPenalty);

          // Merge Opex items by name
          (computed.pnl.opexItems || []).forEach(it => {
            const cur = accPnl.opexByName.get(it.name) || { name: it.name, monthly: {}, total: 0 };
            sumMonthMaps(months, cur.monthly, it.monthly || {});
            cur.total = (cur.total || 0) + (it.total || 0);
            accPnl.opexByName.set(it.name, cur);
          });

          // Sum cashflow maps (these are in Millions already)
          sumMonthMaps(months, accCf.cashOne, computed.cashflow.cashOne);
          sumMonthMaps(months, accCf.cashRec, computed.cashflow.cashRec);
          sumMonthMaps(months, accCf.cashPass, computed.cashflow.cashPass);
          sumMonthMaps(months, accCf.cashGross, computed.cashflow.cashGross);
          sumMonthMaps(months, accCf.cfProv, computed.cashflow.cfProv);
          sumMonthMaps(months, accCf.cfNetInflow, computed.cashflow.cfNetInflow);
          sumMonthMaps(months, accCf.outflowTotals, computed.cashflow.outflowTotals);
          sumMonthMaps(months, accCf.cfNetOperating, computed.cashflow.cfNetOperating);
          sumMonthMaps(months, accCf.cfCustPen, computed.cashflow.cfCustPen);
          sumMonthMaps(months, accCf.cfVendPen, computed.cashflow.cfVendPen);
          sumMonthMaps(months, accCf.cfTotPen, computed.cashflow.cfTotPen);
          sumMonthMaps(months, accCf.cfNetPost, computed.cashflow.cfNetPost);

          // Merge outflow items by name
          (computed.cashflow.outflowItems || []).forEach(it => {
            const cur = accCf.outflowByName.get(it.name) || { name: it.name, monthly: {}, total: 0 };
            sumMonthMaps(months, cur.monthly, it.monthly || {});
            cur.total = (cur.total || 0) + (it.total || 0);
            accCf.outflowByName.set(it.name, cur);
          });
        } catch (e) {
          skippedLobs.push({ lob: lobName, reason: e?.message || String(e) });
        }
      }

      const pnlOpexItems = Array.from(accPnl.opexByName.values());
      const cfOutflowItems = Array.from(accCf.outflowByName.values());

      setTotalAgg({
        fiscalYear,
        months,
        includedLobs,
        skippedLobs,
        pnl: {
          oneTime: accPnl.oneTime,
          recurring: accPnl.recurring,
          gross: accPnl.gross,
          provDD: accPnl.provDD,
          net: accPnl.net,
          opexItems: pnlOpexItems,
          directOpexTotals: accPnl.directOpexTotals,
          operMargin: accPnl.operMargin,
          customerPenalty: accPnl.customerPenalty,
          vendorPenalty: accPnl.vendorPenalty,
          totalPenalty: accPnl.totalPenalty,
          operMarginAfterPenalty: accPnl.operMarginAfterPenalty
        },
        cashflow: {
          cashOne: accCf.cashOne,
          cashRec: accCf.cashRec,
          cashPass: accCf.cashPass,
          cashGross: accCf.cashGross,
          cfProv: accCf.cfProv,
          cfNetInflow: accCf.cfNetInflow,
          outflowItems: cfOutflowItems,
          outflowTotals: accCf.outflowTotals,
          cfNetOperating: accCf.cfNetOperating,
          cfCustPen: accCf.cfCustPen,
          cfVendPen: accCf.cfVendPen,
          cfTotPen: accCf.cfTotPen,
          cfNetPost: accCf.cfNetPost
        }
      });
    } catch (e) {
      setTotalAggError(e?.message || String(e));
    } finally {
      setTotalAggLoading(false);
    }
  };
  
  const lockFiscalYear = () => {
    const fy = fiscalYearInput.trim();
    if(!/^FY\d{2}-\d{2}$/.test(fy)) return;
    setFiscalYear(fy);
    setPriorYears(derivePriorYears(fy));
    localStorage.setItem('currentFiscalYear', fy);
    setStep(2); // move to LOB selection
  };

  // Reset all modeling state (called when changing LOB or FY)
  const resetModelState = () => {
    setCustomers(['Airtel']);
    setNewCustomer('');
    setCircles(['SOBO']);
    setNewCircle('');
    setExtraLevels([]);
    setNewLevelName('');
    setNewLevelValue('');
    setCombos([]);
    setDimensionDirty(false);
    setLastDimSignature('');
    setCombosCollapsed(false);
    setVolumeResult(null);
    setRevenueResult(null);
    setRates({});
    setFormulaRecurring('volume * recurring_rate');
    setFormulaOneTime('total_volume_year * one_time_rate');
    setBaseExitYear('');
  // per-combination fresh offsets reset implicitly via combos regeneration
    setIncludeFresh(true);
    setUseUploadExisting(false);
    setUploadInfo(null);
    setOpexItems([]);
    setNewOpexName('');
    setOpexRates({});
    setProvisionPct(0);
    setCustomerPenaltyPct(0);
    setVendorPenaltyPct(0);
  };

  // Dynamic dimension for circle/siteType
  const [newDimension, setNewDimension] = useState('');
  const isSmallCell = lob === 'Small Cell';
  const dimensionList = isSmallCell ? siteTypes : circles;
  const setDimensionList = isSmallCell ? setSiteTypes : setCircles;
  const addDimension = () => {
    if(newDimension && !dimensionList.includes(newDimension)) {
      setDimensionList([...dimensionList, newDimension]);
      markDirty();
    }
    setNewDimension('');
  };
  const removeDimension = (d) => {
    setDimensionList(dimensionList.filter(x => x !== d));
    markDirty();
  };
  const hasModelData = () => {
    if(combos.length>0) return true;
    if(opexItems.length>0) return true;
    if(Object.keys(rates).length>0) return true;
    if(provisionPct || customerPenaltyPct || vendorPenaltyPct) return true;
    // Check if any non-default dimension edits
    if(customers.length>1 || dimensionList.length>1 || extraLevels.length>0) return true;
    return false;
  };

  const handleLobChange = async (newLob) => {
    // If selecting same LOB, just proceed
    if(newLob === lob){
      if(newLob) setStep(3);
      return;
    }
    // If we have unsaved FTTH data (or any current modeling data), save it to server before changing
    try{
      if(lob && hasModelData()){
        // Build snapshot of current modeling state
        const snapshot = {
          fiscal_year: fiscalYear,
          prior_years: priorYears,
          lob: lob,
          combos: combos,
          rates: rates,
          formula_recurring: formulaRecurring,
          formula_one_time: formulaOneTime,
          base_exit_year: baseExitYear,
          include_fresh: includeFresh,
          opex_items: opexItems,
          opex_rates: opexRates,
          capex_items: capexItems,
          capex_rates: capexRates,
          existing_opex_overrides: existingOpexOverrides,
          existing_capex_overrides: existingCapexOverrides,
          provision_pct: provisionPct,
          customer_penalty_pct: customerPenaltyPct,
          vendor_penalty_pct: vendorPenaltyPct
        };
        setLoading(true);
        await saveLob(lob, snapshot);
        setLoading(false);
      }
    } catch(err){ setLoading(false); alert('Failed to save current LOB snapshot: '+ (err.message||err)); }

  // Reset current modeling state and set new LOB
  resetModelState();
    setLob(newLob);
    if (newLob) localStorage.setItem('currentLob', newLob);
    else localStorage.removeItem('currentLob');

    // Special view: TOTAL (aggregated across all LOBs)
    if (newLob === TOTAL_LOB) {
      setStep(3);
      setRevenueResult(null);
      setVolumeResult(null);
      await recalcTotalAgg();
      return;
    }

    // If there's a saved snapshot for the newly selected LOB, load and restore it
    if(newLob){
      setLoading(true);
      try{
        const loaded = await loadLobData(newLob);
        if(loaded){
          // restore fields defensively
          if(loaded.fiscal_year) { setFiscalYear(loaded.fiscal_year); setPriorYears(derivePriorYears(loaded.fiscal_year)); }
          if(loaded.combos) setCombos(loaded.combos);
          if(loaded.rates) setRates(loaded.rates);
          if(loaded.formula_recurring) setFormulaRecurring(loaded.formula_recurring);
          if(loaded.formula_one_time) setFormulaOneTime(loaded.formula_one_time);
          if(typeof loaded.include_fresh !== 'undefined') setIncludeFresh(loaded.include_fresh);
          if(loaded.opex_items) setOpexItems(loaded.opex_items);
          if(loaded.opex_rates) setOpexRates(loaded.opex_rates);
          if(loaded.capex_items) setCapexItems(loaded.capex_items);
          if(loaded.capex_rates) setCapexRates(loaded.capex_rates);
          if(loaded.existing_opex_overrides) setExistingOpexOverrides(loaded.existing_opex_overrides);
          if(loaded.existing_capex_overrides) setExistingCapexOverrides(loaded.existing_capex_overrides);
          if(typeof loaded.provision_pct !== 'undefined') setProvisionPct(loaded.provision_pct);
          if(typeof loaded.customer_penalty_pct !== 'undefined') setCustomerPenaltyPct(loaded.customer_penalty_pct);
          if(typeof loaded.vendor_penalty_pct !== 'undefined') setVendorPenaltyPct(loaded.vendor_penalty_pct);
        }
      } catch(err){ alert('Failed to load saved LOB snapshot: '+(err.message||err)); }
      setLoading(false);
      setStep(3);
    } else {
      // If user cleared selection, show LOB chooser (step 2)
      setStep(2);
    }
  };

  // Persist draft snapshot to localStorage for the current LOB (so navigation/refresh doesn't lose edits)
  useEffect(() => {
    if (!lob || lob === TOTAL_LOB) return;
    const key = `lobDraft:${lob}`;
    const snapshot = {
      fiscal_year: fiscalYear,
      prior_years: priorYears,
      lob,
      combos,
      rates,
      formula_recurring: formulaRecurring,
      formula_one_time: formulaOneTime,
      base_exit_year: baseExitYear,
      include_fresh: includeFresh,
      opex_items: opexItems,
      opex_rates: opexRates,
      capex_items: capexItems,
      capex_rates: capexRates,
      existing_opex_overrides: existingOpexOverrides,
      existing_capex_overrides: existingCapexOverrides,
      provision_pct: provisionPct,
      customer_penalty_pct: customerPenaltyPct,
      vendor_penalty_pct: vendorPenaltyPct
    };
    const t = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(snapshot));
      } catch (_) {
        // ignore quota errors
      }
    }, 250);
    return () => clearTimeout(t);
  }, [
    lob,
    fiscalYear,
    JSON.stringify(priorYears),
    JSON.stringify(combos),
    JSON.stringify(rates),
    formulaRecurring,
    formulaOneTime,
    baseExitYear,
    includeFresh,
    JSON.stringify(opexItems),
    JSON.stringify(opexRates),
    JSON.stringify(capexItems),
    JSON.stringify(capexRates),
    JSON.stringify(existingOpexOverrides),
    JSON.stringify(existingCapexOverrides),
    provisionPct,
    customerPenaltyPct,
    vendorPenaltyPct
  ]);

  // On initial mount (or when `lob` is preset from localStorage), try to restore state:
  // backend snapshot first; if backend fails, fall back to localStorage draft.
  useEffect(() => {
    if (!lob || lob === TOTAL_LOB) return;
    // If we already have combos or FY set, assume we already restored.
    // BUT: Don't skip if we're on the main page and just returned from Fresh Volumes
    // (the restoration effect will handle that case)
    if (fiscalYear || combos.length > 0) {
      console.log('Skipping initial restore - already have data:', { fiscalYear, combosCount: combos.length });
      return;
    }

    const restoreFromDraft = () => {
      try {
        const raw = localStorage.getItem(`lobDraft:${lob}`);
        if (!raw) return false;
        const draft = JSON.parse(raw);
        if (draft?.fiscal_year) {
          setFiscalYear(draft.fiscal_year);
          setPriorYears(derivePriorYears(draft.fiscal_year));
          setStep(3);
        }
        if (draft?.combos) setCombos(draft.combos);
        if (draft?.rates) setRates(draft.rates);
        if (draft?.formula_recurring) setFormulaRecurring(draft.formula_recurring);
        if (draft?.formula_one_time) setFormulaOneTime(draft.formula_one_time);
        if (typeof draft?.include_fresh !== 'undefined') setIncludeFresh(draft.include_fresh);
        if (draft?.opex_items) setOpexItems(draft.opex_items);
        if (draft?.opex_rates) setOpexRates(draft.opex_rates);
        if (draft?.capex_items) setCapexItems(draft.capex_items);
        if (draft?.capex_rates) setCapexRates(draft.capex_rates);
        if (draft?.existing_opex_overrides) setExistingOpexOverrides(draft.existing_opex_overrides);
        if (draft?.existing_capex_overrides) setExistingCapexOverrides(draft.existing_capex_overrides);
        if (typeof draft?.provision_pct !== 'undefined') setProvisionPct(draft.provision_pct);
        if (typeof draft?.customer_penalty_pct !== 'undefined') setCustomerPenaltyPct(draft.customer_penalty_pct);
        if (typeof draft?.vendor_penalty_pct !== 'undefined') setVendorPenaltyPct(draft.vendor_penalty_pct);
        return true;
      } catch (_) {
        return false;
      }
    };

    (async () => {
      try {
        const loaded = await loadLobData(lob);
        if (loaded) {
          if (loaded.fiscal_year) {
            setFiscalYear(loaded.fiscal_year);
            setPriorYears(derivePriorYears(loaded.fiscal_year));
          }
          if (loaded.combos) setCombos(loaded.combos);
          if (loaded.rates) setRates(loaded.rates);
          if (loaded.formula_recurring) setFormulaRecurring(loaded.formula_recurring);
          if (loaded.formula_one_time) setFormulaOneTime(loaded.formula_one_time);
          if (typeof loaded.include_fresh !== 'undefined') setIncludeFresh(loaded.include_fresh);
          if (loaded.opex_items) setOpexItems(loaded.opex_items);
          if (loaded.opex_rates) setOpexRates(loaded.opex_rates);
          if (loaded.capex_items) setCapexItems(loaded.capex_items);
          if (loaded.capex_rates) setCapexRates(loaded.capex_rates);
          if (loaded.existing_opex_overrides) setExistingOpexOverrides(loaded.existing_opex_overrides);
          if (loaded.existing_capex_overrides) setExistingCapexOverrides(loaded.existing_capex_overrides);
          if (typeof loaded.provision_pct !== 'undefined') setProvisionPct(loaded.provision_pct);
          if (typeof loaded.customer_penalty_pct !== 'undefined') setCustomerPenaltyPct(loaded.customer_penalty_pct);
          if (typeof loaded.vendor_penalty_pct !== 'undefined') setVendorPenaltyPct(loaded.vendor_penalty_pct);
          setStep(3);
          return;
        }
      } catch (_) {
        // ignore; fallback to draft
      }
      restoreFromDraft();
    })();
  }, [lob]);

  // Reload LOB data when returning from Fresh Volumes page
  useEffect(() => {
    const currentPath = location.pathname;
    const prevPath = prevPathnameRef.current;
    
    // Check if we're returning from Fresh Volumes using sessionStorage flag
    // This is more reliable than ref tracking
    const wasNavigatingToFreshVolumes = sessionStorage.getItem('navigatingToFreshVolumes') === 'true';
    const isReturningFromFreshVolumes = sessionStorage.getItem('returningFromFreshVolumes') === 'true';
    const justReturnedFromFreshVolumes = currentPath === '/' && (wasNavigatingToFreshVolumes || isReturningFromFreshVolumes);
    
    console.log('Navigation check:', { prevPath, currentPath, wasNavigatingToFreshVolumes, justReturnedFromFreshVolumes, currentLob: localStorage.getItem('currentLob') });
    
    if (justReturnedFromFreshVolumes) {
      // Clear the flags since we've detected the return
      sessionStorage.removeItem('navigatingToFreshVolumes');
      sessionStorage.removeItem('returningFromFreshVolumes');
      // IMMEDIATELY restore from localStorage (synchronous, no delay)
      const savedLob = localStorage.getItem('currentLob');
      
      if (savedLob) {
        console.log('Restoring LOB after returning from Fresh Volumes:', savedLob);
        
        // IMMEDIATELY restore LOB and step - synchronous, no async delay
        setLob(savedLob);
        setStep(3);
        
        // Try to restore draft immediately (synchronous)
        try {
          const raw = localStorage.getItem(`lobDraft:${savedLob}`);
          if (raw) {
            const draft = JSON.parse(raw);
            if (draft) {
              if (draft.fiscal_year) {
                setFiscalYear(draft.fiscal_year);
                setPriorYears(derivePriorYears(draft.fiscal_year));
                setFiscalYearInput(draft.fiscal_year);
              }
              if (draft.combos && draft.combos.length > 0) {
                setCombos(draft.combos);
                console.log('Restored combos from draft:', draft.combos.length);
              }
              if (draft.rates && Object.keys(draft.rates).length > 0) {
                setRates(draft.rates);
                console.log('Restored rates from draft:', Object.keys(draft.rates).length);
              }
              if (draft.formula_recurring) setFormulaRecurring(draft.formula_recurring);
              if (draft.formula_one_time) setFormulaOneTime(draft.formula_one_time);
              if (typeof draft.include_fresh !== 'undefined') setIncludeFresh(draft.include_fresh);
              if (draft.opex_items && draft.opex_items.length > 0) setOpexItems(draft.opex_items);
              if (draft.opex_rates && Object.keys(draft.opex_rates).length > 0) setOpexRates(draft.opex_rates);
              if (draft.capex_items && draft.capex_items.length > 0) setCapexItems(draft.capex_items);
              if (draft.capex_rates && Object.keys(draft.capex_rates).length > 0) setCapexRates(draft.capex_rates);
              if (draft.existing_opex_overrides) setExistingOpexOverrides(draft.existing_opex_overrides);
              if (draft.existing_capex_overrides) setExistingCapexOverrides(draft.existing_capex_overrides);
              if (typeof draft.provision_pct !== 'undefined') setProvisionPct(draft.provision_pct);
              if (typeof draft.customer_penalty_pct !== 'undefined') setCustomerPenaltyPct(draft.customer_penalty_pct);
              if (typeof draft.vendor_penalty_pct !== 'undefined') setVendorPenaltyPct(draft.vendor_penalty_pct);
              console.log('Restored from draft for LOB:', savedLob);
            }
          }
        } catch (e) {
          console.warn('Failed to restore draft for LOB:', savedLob, e);
        }
        
        // Then try to load the latest data from backend (async, but draft is already restored)
        const reloadCurrentLob = async () => {
          try {
            const loaded = await loadLobData(savedLob);
            console.log('Loaded LOB data from backend:', loaded ? 'Success' : 'Empty', loaded);
            
            if (loaded) {
              console.log('Backend data structure:', {
                hasFiscalYear: !!loaded.fiscal_year,
                combosCount: loaded.combos?.length || 0,
                ratesCount: Object.keys(loaded.rates || {}).length,
                hasOpexItems: !!loaded.opex_items,
                hasCapexItems: !!loaded.capex_items
              });
              // restore fields defensively, preserving current state where appropriate
              if (loaded.fiscal_year) { 
                setFiscalYear(loaded.fiscal_year); 
                setPriorYears(derivePriorYears(loaded.fiscal_year)); 
                setFiscalYearInput(loaded.fiscal_year);
              }
              if (loaded.combos && loaded.combos.length > 0) {
                setCombos(loaded.combos);
                console.log('Restored combos from backend:', loaded.combos.length);
              }
              if (loaded.rates && Object.keys(loaded.rates).length > 0) {
                setRates(loaded.rates);
                console.log('Restored rates from backend:', Object.keys(loaded.rates).length);
              }
              if (loaded.formula_recurring) setFormulaRecurring(loaded.formula_recurring);
              if (loaded.formula_one_time) setFormulaOneTime(loaded.formula_one_time);
              if (typeof loaded.include_fresh !== 'undefined') setIncludeFresh(loaded.include_fresh);
              if (loaded.opex_items && loaded.opex_items.length > 0) setOpexItems(loaded.opex_items);
              if (loaded.opex_rates && Object.keys(loaded.opex_rates).length > 0) setOpexRates(loaded.opex_rates);
              if (loaded.capex_items && loaded.capex_items.length > 0) setCapexItems(loaded.capex_items);
              if (loaded.capex_rates && Object.keys(loaded.capex_rates).length > 0) setCapexRates(loaded.capex_rates);
              if (loaded.existing_opex_overrides) setExistingOpexOverrides(loaded.existing_opex_overrides);
              if (loaded.existing_capex_overrides) setExistingCapexOverrides(loaded.existing_capex_overrides);
              if (typeof loaded.provision_pct !== 'undefined') setProvisionPct(loaded.provision_pct);
              if (typeof loaded.customer_penalty_pct !== 'undefined') setCustomerPenaltyPct(loaded.customer_penalty_pct);
              if (typeof loaded.vendor_penalty_pct !== 'undefined') setVendorPenaltyPct(loaded.vendor_penalty_pct);
              // Ensure step is 3 to show the rates section (which contains Calculate Revenue button)
              setStep(3);
              // Clear revenueResult to force recalculation with new data
              setRevenueResult(null);
            }
          } catch (err) {
            console.error('Failed to reload LOB data from backend:', err);
            // Draft is already restored, so user can continue working
          }
        };
        
        // Small delay to ensure navigation is complete and save operations finish
        setTimeout(reloadCurrentLob, 100);
      } else {
        console.warn('No saved LOB found in localStorage');
      }
    }
    
    // ALWAYS update the ref AFTER processing (so next navigation has correct prevPath)
    // This must happen at the end, after we've checked for navigation
    prevPathnameRef.current = currentPath;
  }, [location.pathname]);
  
  // Load LOB from localStorage on mount if not already set
  // This only runs on initial mount, not when returning from other pages
  useEffect(() => {
    // Only load if we're on the main page and LOB is not set
    // AND we're not just returning from Fresh Volumes (that's handled by the navigation effect)
    const isReturningFromFreshVolumes = prevPathnameRef.current === '/fresh-volumes' && location.pathname === '/';
    if (location.pathname === '/' && !lob && !isReturningFromFreshVolumes) {
      const saved = localStorage.getItem('currentLob');
      if (saved) {
        const loadSavedLob = async () => {
          const tryDraft = () => {
            try {
              const raw = localStorage.getItem(`lobDraft:${saved}`);
              if (!raw) return false;
              const draft = JSON.parse(raw);
              if (!draft) return false;
              setLob(saved);
              if (draft.fiscal_year) { 
                setFiscalYear(draft.fiscal_year); 
                setPriorYears(derivePriorYears(draft.fiscal_year)); 
                setFiscalYearInput(draft.fiscal_year);
              }
              if (draft.combos) setCombos(draft.combos);
              if (draft.rates) setRates(draft.rates);
              if (draft.formula_recurring) setFormulaRecurring(draft.formula_recurring);
              if (draft.formula_one_time) setFormulaOneTime(draft.formula_one_time);
              if (typeof draft.include_fresh !== 'undefined') setIncludeFresh(draft.include_fresh);
              if (draft.opex_items) setOpexItems(draft.opex_items);
              if (draft.opex_rates) setOpexRates(draft.opex_rates);
              if (draft.capex_items) setCapexItems(draft.capex_items);
              if (draft.capex_rates) setCapexRates(draft.capex_rates);
              if (draft.existing_opex_overrides) setExistingOpexOverrides(draft.existing_opex_overrides);
              if (draft.existing_capex_overrides) setExistingCapexOverrides(draft.existing_capex_overrides);
              if (typeof draft.provision_pct !== 'undefined') setProvisionPct(draft.provision_pct);
              if (typeof draft.customer_penalty_pct !== 'undefined') setCustomerPenaltyPct(draft.customer_penalty_pct);
              if (typeof draft.vendor_penalty_pct !== 'undefined') setVendorPenaltyPct(draft.vendor_penalty_pct);
              // Set step to 3 to show the rates section (which contains Calculate Revenue button)
              setStep(3);
              console.log('Restored initial mount from draft for LOB:', saved);
              return true;
            } catch (_) {
              return false;
            }
          };

          try {
            const loaded = await loadLobData(saved);
            if (loaded) {
              setLob(saved);
              if (loaded.fiscal_year) { 
                setFiscalYear(loaded.fiscal_year); 
                setPriorYears(derivePriorYears(loaded.fiscal_year)); 
                setFiscalYearInput(loaded.fiscal_year);
              }
              if (loaded.combos) setCombos(loaded.combos);
              if (loaded.rates) setRates(loaded.rates);
              if (loaded.formula_recurring) setFormulaRecurring(loaded.formula_recurring);
              if (loaded.formula_one_time) setFormulaOneTime(loaded.formula_one_time);
              if (typeof loaded.include_fresh !== 'undefined') setIncludeFresh(loaded.include_fresh);
              if (loaded.opex_items) setOpexItems(loaded.opex_items);
              if (loaded.opex_rates) setOpexRates(loaded.opex_rates);
              if (loaded.capex_items) setCapexItems(loaded.capex_items);
              if (loaded.capex_rates) setCapexRates(loaded.capex_rates);
              if (loaded.existing_opex_overrides) setExistingOpexOverrides(loaded.existing_opex_overrides);
              if (loaded.existing_capex_overrides) setExistingCapexOverrides(loaded.existing_capex_overrides);
              if (typeof loaded.provision_pct !== 'undefined') setProvisionPct(loaded.provision_pct);
              if (typeof loaded.customer_penalty_pct !== 'undefined') setCustomerPenaltyPct(loaded.customer_penalty_pct);
              if (typeof loaded.vendor_penalty_pct !== 'undefined') setVendorPenaltyPct(loaded.vendor_penalty_pct);
              // Set step to 3 to show the rates section (which contains Calculate Revenue button)
              setStep(3);
            } else {
              // If no data, at least set the LOB
              if (!tryDraft()) {
                setLob(saved);
                setStep(2);
              }
            }
          } catch (err) {
            console.error('Failed to load saved LOB:', err, 'using draft if available');
            if (!tryDraft()) {
              // On error, at least set the LOB
              setLob(saved);
              setStep(2);
            }
          }
        };
        loadSavedLob();
      }
    }
  }, []);

  const markDirty = () => { if(combos.length>0) setDimensionDirty(true); };
  const addCustomer = () => { if(newCustomer && !customers.includes(newCustomer)) { setCustomers([...customers,newCustomer]); markDirty(); } setNewCustomer(''); };
  const removeCustomer = (c)=> { setCustomers(customers.filter(x=> x!==c)); markDirty(); };
  // (removed duplicate isSmallCell, dimensionList, setDimensionList, addDimension, removeDimension)

  // Extra levels CRUD
  const addExtraLevel = () => {
    const name = newLevelName.trim();
    if(!name) return; if(extraLevels.some(l=> l.name.toLowerCase()===name.toLowerCase())) return;
    setExtraLevels([...extraLevels, { name, values: [] }]);
    setNewLevelName('');
    markDirty();
  };
  const addValueToLevel = (levelIdx) => {
    const v = newLevelValue.trim();
    if(!v) return;
    setExtraLevels(levels => {
      const copy=[...levels];
      const lvl={...copy[levelIdx]};
  if(!lvl.values.includes(v)) { lvl.values=[...lvl.values,v]; markDirty(); }
      copy[levelIdx]=lvl; return copy;
    });
    setNewLevelValue('');
  };
  const removeValue = (levelIdx, val) => {
    setExtraLevels(levels=> {
      const copy=[...levels];
      const lvl={...copy[levelIdx], values: copy[levelIdx].values.filter(x=> x!==val)}; copy[levelIdx]=lvl; return copy;
    });
    markDirty();
  };
  const deleteLevel = (idx) => { setExtraLevels(extraLevels.filter((_,i)=> i!==idx)); markDirty(); };

  // Generate combinations (cartesian product)
  const comboKey = (dimMap) => Object.entries(dimMap).sort((a,b)=> a[0].localeCompare(b[0])).map(([k,v])=> `${k}=${v}`).join('|');
  const generateCombos = (preserve=true) => {
    const extras = extraLevels.filter(l=> l.values.length>0);
    let base = [];
    if(lob === 'Small Cell') {
      for(const cust of customers){
        for(const siteType of siteTypes){
          for(const type of ['RFAI','Decom','FDD upgrades','BB upgrades']){
            // Only allow upgrades for HPSC and Lite Site
            if((type === 'FDD upgrades' || type === 'BB upgrades') && siteType === 'LPSC') continue;
            base.push({customer:cust,siteType,type,pricepoint:'',upgradeType: (type === 'FDD upgrades' || type === 'BB upgrades') ? type : ''});
          }
        }
      }
    } else {
      for(const cust of customers){
        for(const circle of circles){
          for(const type of FIXED_TYPES){ base.push({customer:cust,circle,type}); }
        }
      }
    }
    let expanded = base.map(o=> ({...o}));
    for(const lvl of extras){
      const next=[]; for(const row of expanded){ for(const val of lvl.values){ next.push({...row, [lvl.name]: val}); } } expanded=next;
    }
    const oldMap = new Map();
    if(preserve){ combos.forEach(c=> oldMap.set(comboKey(c.dimensions), c)); }
    const comboObjs = expanded.map(dimMap => {
      const key = comboKey(dimMap);
      if(oldMap.has(key)) { return { ...oldMap.get(key) }; }
      return { dimensions: dimMap, included: true, volumes:{}, exit_volumes:{}, fresh_offset_months:0, recurring_offset_months:0, one_time_offset_months:0, cashflow_offset_months:0, cashflow_recurring_offset_months:null, cashflow_one_time_offset_months:null, capex_cashflow_offset_months:0 };
    });
    setCombos(comboObjs);
    setDimensionDirty(false);
    setLastDimSignature(JSON.stringify({customers:[...customers].sort(), siteTypes:[...siteTypes].sort(), circles:[...circles].sort(), extras: extras.map(e=> ({name:e.name, values:[...e.values].sort()}))}));
    if(step < 3) setStep(3);
  };

  const toggleInclude = (idx) => setCombos(list=> list.map((c,i)=> i===idx? {...c, included: !c.included}: c));

  const ensureFy = (combo) => { if(!combo.volumes[fiscalYear]) combo.volumes[fiscalYear] = {...initMonths}; };
  const updateMonth = (idx, month, value) => {
    setCombos(list=> list.map((c,i)=> {
      if(i!==idx) return c; const copy={...c, volumes:{...c.volumes}}; ensureFy(copy); copy.volumes[fiscalYear] = {...copy.volumes[fiscalYear], [month]: Number(value)}; return copy; }));
  };
  const updateExit = (idx, year, value) => {
    setCombos(list=> list.map((c,i)=> i===idx? {...c, exit_volumes:{...c.exit_volumes, [year]: Number(value)}}: c));
  };

  const dimensionOrder = ['customer','circle','type', ...extraLevels.filter(l=> l.values.length>0).map(l=> l.name)];
  const hasReplacementCapex = capexItems.some(it => it.type === 'replacement');

  const capexGroupSummary = useMemo(() => {
    if (!revenueResult || !revenueResult.capex_items || revenueResult.capex_items.length === 0) return null;
    const months = FISCAL_MONTHS;
    const groupHeaders = [
      'First Time Inventory',
      'First Time Capex',
      'Replacement Inventory',
      'Replacement Capex',
      'Capex People',
      'ROW Deposit',
      'Deposit Refund'
    ];

    const capexGroupMonthly = {};
    groupHeaders.forEach(group => {
      capexGroupMonthly[group] = { total: 0 };
      months.forEach(m => { capexGroupMonthly[group][m] = 0; });
    });

    (revenueResult.capex_items || []).forEach(item => {
      if (!item || !groupHeaders.includes(item.group)) return;
      months.forEach(m => { capexGroupMonthly[item.group][m] += item.monthly?.[m] || 0; });
      capexGroupMonthly[item.group].total += item.total || 0;
    });

    const sum = (obj)=> months.reduce((a,m)=> a + (obj?.[m] || 0), 0);

    return {
      months,
      groupHeaders,
      capexGroupMonthly,
      netOp: revenueResult.monthly_cash_net_operating || {},
      netCash: revenueResult.monthly_net_cashflow || {},
      cumNet: revenueResult.monthly_cum_net_cashflow || {},
      peakFunding: revenueResult.peak_funding || 0,
      sum
    };
  }, [revenueResult]);

  const downloadTemplate = async () => {
    const dims = dimensionOrder.join(',');
    const resp = await fetch(`/api/template/existing?dims=${encodeURIComponent(dims)}`);
    const data = await resp.json();
    const blob = new Blob([data.content], {type:'text/csv'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = data.filename || 'existing_revenue_template.csv';
    a.click();
  };
  const downloadOpexTemplate = async () => {
    const resp = await fetch('/api/template/opex_existing');
    const data = await resp.json();
    const blob = new Blob([data.content], {type:'text/csv'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = data.filename || 'existing_opex_template.csv';
    a.click();
  };

  const handleExistingUpload = async (e) => {
    const file = e.target.files[0];
    if(!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const resp = await fetch('/api/upload/existing', { method:'POST', body: fd });
      if(!resp.ok){
        let msg = 'Upload parse failed';
        try {
          const errJson = await resp.json();
          if(errJson && errJson.detail){
            if(typeof errJson.detail === 'string') msg = errJson.detail;
            else if(errJson.detail.errors){
              const errs = errJson.detail.errors;
              const shown = errs.slice(0,10).join('\n');
              msg = `Upload validation errors (showing ${Math.min(errs.length,10)} of ${errs.length}):\n${shown}`;
            }
          }
        } catch(_) { /* ignore parse failure */ }
        alert(msg);
        return;
      }
      const data = await resp.json();
      // Validate all uploaded combinations exist; otherwise hard error
      const comboKeys = new Set(combos.map(c => Object.entries(c.dimensions).sort((a,b)=> a[0].localeCompare(b[0])).map(([k,v])=> k+"="+v).join('|')));
      const missing = [];
      data.rows.forEach(r => {
        const dimMap = { customer: r.dimensions.Customer, circle: r.dimensions.Circle, type: r.dimensions.Type };
        const key = Object.entries(dimMap).sort((a,b)=> a[0].localeCompare(b[0])).map(([k,v])=> k+"="+v).join('|');
        if(!comboKeys.has(key)) missing.push(Object.values(dimMap).join(' / '));
      });
      if(missing.length){
        alert('Upload error: combinations not found in current design: '+missing.join('; '));
        return;
      }
      // Merge aggregated rows
      setCombos(list => list.map(c => {
        const matches = data.rows.filter(r => r.dimensions.Customer === c.dimensions.customer && r.dimensions.Circle === c.dimensions.circle && r.dimensions.Type === c.dimensions.type);
        if(!matches.length) return c;
        let updated = { ...c, exit_volumes: { ...c.exit_volumes }, existing_revenue: { ...(c.existing_revenue||{}) }, existing_cashflow: { ...(c.existing_cashflow||{}) } };
        matches.forEach(r => {
          const fy = r.fiscal_year;
            updated.exit_volumes[fy] = (updated.exit_volumes[fy]||0) + r.exit_volume; // sum in case of multiple uploads
            updated.existing_revenue[fy] = { recurring: r.recurring, one_time: r.one_time };
            updated.existing_cashflow[fy] = { recurring: r.cf_recurring, one_time: r.cf_one_time };
        });
        return updated;
      }));
      setUploadInfo({ rows: data.rows.length });
    } catch(err){
      alert(err.message);
    } finally {
      e.target.value='';
    }
  };
  const handleOpexExistingUpload = async (e) => {
    const file = e.target.files[0];
    if(!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const resp = await fetch('/api/upload/opex_existing', { method:'POST', body: fd });
      if(!resp.ok){
        let msg = 'Opex upload parse failed';
        try { const errJson = await resp.json(); if(errJson && errJson.detail){ if(typeof errJson.detail==='string') msg = errJson.detail; else if(errJson.detail.errors){ const errs = errJson.detail.errors; msg = `Opex upload errors (showing first 10):\n${errs.slice(0,10).join('\n')}`; } } } catch(_){}
        alert(msg); return;
      }
      const data = await resp.json();
      const rows = data.rows||[];
      const mismatches = rows.filter(r=> r.fiscal_year !== fiscalYear);
      if(mismatches.length && !window.confirm(`Some rows (${mismatches.length}) have Fiscal Year differing from ${fiscalYear}. Ignore those rows?`)){
        return;
      }
      const usable = rows.filter(r=> r.fiscal_year === fiscalYear);
      const map = {};
      usable.forEach(r=> { map[r.item] = r.months; });
      setExistingOpexOverrides(map);
      setOpexUploadInfo({ rows: usable.length });
    } catch(err){
      alert(err.message);
    } finally { e.target.value=''; }
  };

  const downloadOpexRatesTemplate = async () => {
    try {
      const included = combos.filter(c=> c.included!==false);
      const payload = {
        volumes: included.map(c=> ({ dimensions: c.dimensions })),
        opex_items: opexItems
      };
      await downloadOpexRatesTemplateApi(payload);
    } catch(err) {
      alert('Error downloading template: ' + err.message);
    }
  };

  const handleOpexRatesUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await uploadOpexRatesApi(file);
      const newRates = {};
      const ratesData = result.rates || {};
      
      // Build a map of combo display names to keys for lookup
      const comboNameMap = {};
      combos.forEach(c=> {
        // Use same order as backend: just iterate dimensions keys as-is
        const displayName = Object.values(c.dimensions).join(' / ');
        const key = Object.values(c.dimensions).join('|');
        comboNameMap[displayName] = key;
      });
      
      for (const itemName in ratesData) {
        for (const comboStr in ratesData[itemName]) {
          const key = comboNameMap[comboStr];
          if (key) {
            const existingRate = parseFloat(ratesData[itemName][comboStr].existing_rate) || 0;
            const freshRate = parseFloat(ratesData[itemName][comboStr].fresh_rate) || 0;
            newRates[key] = newRates[key] || {};
            newRates[key][itemName] = { existing_rate: existingRate, fresh_rate: freshRate };
          }
        }
      }
      
      setOpexRates(prev=> ({ ...prev, ...newRates }));
      alert(`Successfully imported ${result.rows_processed} rows of OPEX rates`);
    } catch(err) {
      console.error('Upload error:', err);
      alert('Error uploading rates: ' + err.message);
    } finally { e.target.value=''; }
  };

  const runRevenueCalc = async () => {
    // Don't run for Total LOB (it has its own calculation)
    if (lob === TOTAL_LOB) {
      setError('Use "Calculate Total" button for aggregated view');
      return;
    }
    
    // Validate required fields
    if (!fiscalYear) {
      setError('Please set a Fiscal Year first');
      return;
    }
    if (!lob) {
      setError('Please select a LOB first');
      return;
    }
    if (!combos || combos.length === 0) {
      setError('Please generate combinations first');
      return;
    }
    
    const included = combos.filter(c=> c.included!==false);
    if (included.length === 0) {
      setError('Please include at least one combination');
      return;
    }
    
  setLoading(true); setError(null); setRevenueResult(null);
        try {
          const dimensions = ['customer','circle','type', ...extraLevels.filter(l=> l.values.length>0).map(l=> l.name)];
          // Build volume combinations (only included)
          // Check if volumes exist for the fiscal year
          const hasVolumes = included.some(c => {
            const fyVolumes = c.volumes?.[fiscalYear];
            return fyVolumes && Object.values(fyVolumes).some(v => Number(v) > 0);
          });
          
          if (!hasVolumes) {
            setError(`No volumes entered for ${fiscalYear}. Please enter and save fresh volumes first.`);
            setLoading(false);
            return;
          }
          
          const volumePayload = included.map(c=> ({
            dimensions: c.dimensions,
            volumes: c.volumes || {},
            exit_volumes: c.exit_volumes || {},
            existing_revenue: c.existing_revenue || {},
            existing_cashflow: c.existing_cashflow || {},
            included:true,
            // Ensure offsets are numeric (coerce strings like '02' -> 2)
            fresh_offset_months: Number(c.fresh_offset_months) || 0,
            recurring_offset_months: Number(c.recurring_offset_months) || 0,
            one_time_offset_months: Number(c.one_time_offset_months) || 0,
            cashflow_offset_months: Number(c.cashflow_offset_months) || 0,
            cashflow_recurring_offset_months: c.cashflow_recurring_offset_months === null || c.cashflow_recurring_offset_months === undefined ? null : Number(c.cashflow_recurring_offset_months) || 0,
            cashflow_one_time_offset_months: c.cashflow_one_time_offset_months === null || c.cashflow_one_time_offset_months === undefined ? null : Number(c.cashflow_one_time_offset_months) || 0,
            capex_cashflow_offset_months: Number(c.capex_cashflow_offset_months) || 0
          }));
          
          console.log('Volume payload summary:', {
            count: volumePayload.length,
            hasVolumes: volumePayload.some(v => Object.keys(v.volumes || {}).length > 0),
            sampleVolumes: volumePayload[0]?.volumes
          });
          const ratePayload = included.map(c=> {
            const key = Object.values(c.dimensions).join('|');
            const r = rates[key] || {recurring_rate:0, one_time_rate:0, existing_recurring_rate:0, existing_one_time_rate:0};
            return { dimensions: c.dimensions, recurring_rate: r.recurring_rate||0, one_time_rate: r.one_time_rate||0, existing_recurring_rate: r.existing_recurring_rate||0, existing_one_time_rate: r.existing_one_time_rate||0, one_time_month: null };
          });
          
          const hasRates = ratePayload.some(r => (Number(r.recurring_rate) || 0) !== 0 || (Number(r.one_time_rate) || 0) !== 0 || (Number(r.existing_recurring_rate) || 0) !== 0 || (Number(r.existing_one_time_rate) || 0) !== 0);
          if (!hasRates) {
            setError('No rates entered. Please enter recurring/one-time rates before calculating.');
            setLoading(false);
            return;
          }
          // Always use default OPEX items for backend calculation
          const opexItemsToSend = DEFAULT_OPEX_ITEMS.map(name => ({ name }));
          const opexRatesPayload = [];
          included.forEach(c => {
            const key = Object.values(c.dimensions).join('|');
            const itemMap = opexRates[key] || {};
            opexItemsToSend.forEach(it => {
              const rset = itemMap[it.name] || {existing_rate:0, fresh_rate:0};
              opexRatesPayload.push({ dimensions: c.dimensions, item: it.name, existing_rate: rset.existing_rate||0, fresh_rate: rset.fresh_rate||0 });
            });
          });
          // CAPEX rates payload
          const capexRatesPayload = [];
          included.forEach(c => {
            const key = Object.values(c.dimensions).join('|');
            const itemMap = capexRates[key] || {};
            capexItems.forEach(it => {
              const rset = itemMap[it.name] || {existing_rate:0, fresh_rate:0};
              capexRatesPayload.push({ dimensions: c.dimensions, item: it.name, existing_rate: rset.existing_rate||0, fresh_rate: rset.fresh_rate||0 });
            });
          });
          const existingOpexOverridesArr = Object.entries(existingOpexOverrides).map(([item, months])=> ({ item, fiscal_year: fiscalYear, months }));
          const existingCapexOverridesArr = Object.entries(existingCapexOverrides).map(([item, months])=> ({ item, fiscal_year: fiscalYear, months }));
          const body = { fiscal_year: fiscalYear, volumes: volumePayload, rates: ratePayload, formula_recurring: formulaRecurring || null, formula_one_time: formulaOneTime || null, base_exit_year: baseExitYear || null, include_fresh_volumes: includeFresh, opex_items: opexItems, opex_rates: opexRatesPayload, capex_items: capexItems, capex_rates: capexRatesPayload };
          if(existingOpexOverridesArr.length) body.existing_opex_overrides = existingOpexOverridesArr;
          if(existingCapexOverridesArr.length) body.existing_capex_overrides = existingCapexOverridesArr;
          console.log('Revenue calculation payload:', { lob, ...body });
          console.log('Volume payload offsets:', volumePayload.map(v => ({ dims: v.dimensions, recurring_offset: v.recurring_offset_months, one_time_offset: v.one_time_offset_months })));
          // Use the API helper function for consistent base URL handling
          console.log('Calling calculateRevenue with:', { lob, bodyKeys: Object.keys(body), volumeCount: volumePayload.length, rateCount: ratePayload.length });
          const revRaw = await calculateRevenue(lob, body);
          console.log('Revenue calculation response received:', revRaw);
          if (!revRaw) {
            throw new Error('Empty response from server');
          }
          // Debug: Check top-level revenue fields in raw response
          console.log('Raw response top-level revenue fields:', {
            has_monthly_totals: !!revRaw.monthly_totals,
            has_monthly_one_time_totals: !!revRaw.monthly_one_time_totals,
            has_monthly_recurring_totals: !!revRaw.monthly_recurring_totals,
            monthly_totals_sample: revRaw.monthly_totals ? Object.entries(revRaw.monthly_totals).slice(0, 3) : null,
            monthly_one_time_totals_sample: revRaw.monthly_one_time_totals ? Object.entries(revRaw.monthly_one_time_totals).slice(0, 3) : null,
            monthly_recurring_totals_sample: revRaw.monthly_recurring_totals ? Object.entries(revRaw.monthly_recurring_totals).slice(0, 3) : null
          });
          // Validate response structure
          // Normalize only for cashflow (which needs aggregation from rows), but use raw response for revenue totals
          const rev = normalizeRevenueResponse(revRaw);
          // Override revenue totals with raw response if they exist (backend should provide them correctly)
          if (revRaw.monthly_one_time_totals) {
            rev.monthly_one_time_totals = revRaw.monthly_one_time_totals;
          }
          if (revRaw.monthly_recurring_totals) {
            rev.monthly_recurring_totals = revRaw.monthly_recurring_totals;
          }
          if (revRaw.monthly_totals) {
            rev.monthly_totals = revRaw.monthly_totals;
          }
          if (!rev.rows && !rev.monthly_totals) {
            console.warn('Unexpected response structure:', revRaw);
            throw new Error('Invalid response format from server. Expected rows or monthly_totals.');
          }
          console.log('Setting revenueResult, rows count:', rev.rows?.length || 0, 'has monthly_totals:', !!rev.monthly_totals);
          
          // Debug: Show what's in the first row to understand the structure
          if (rev.rows && rev.rows.length > 0) {
            const firstRow = rev.rows[0];
            console.log('Sample row structure:', {
              dimensions: firstRow.dimensions,
              has_monthly_revenue: !!firstRow.monthly_revenue,
              has_monthly_recurring_revenue: !!firstRow.monthly_recurring_revenue,
              has_monthly_one_time_revenue: !!firstRow.monthly_one_time_revenue,
              has_monthly_cashflow_recurring: !!firstRow.monthly_cashflow_recurring,
              revenue_keys: Object.keys(firstRow).filter(k => k.includes('revenue') || k.includes('cashflow'))
            });
            if (firstRow.monthly_revenue) {
              console.log('monthly_revenue sample:', Object.entries(firstRow.monthly_revenue).slice(0, 3));
            }
            if (firstRow.monthly_recurring_revenue) {
              console.log('monthly_recurring_revenue sample:', Object.entries(firstRow.monthly_recurring_revenue).slice(0, 3));
            }
            if (firstRow.monthly_one_time_revenue) {
              console.log('monthly_one_time_revenue sample:', Object.entries(firstRow.monthly_one_time_revenue).slice(0, 3));
            }
            if (firstRow.monthly_cashflow_recurring) {
              console.log('monthly_cashflow_recurring sample:', Object.entries(firstRow.monthly_cashflow_recurring).slice(0, 3));
            }
          }
          
          console.log('Normalized revenue data:', {
            monthly_one_time_totals: rev.monthly_one_time_totals,
            monthly_recurring_totals: rev.monthly_recurring_totals,
            monthly_totals: rev.monthly_totals,
            monthly_cash_recurring_inflow: rev.monthly_cash_recurring_inflow,
            monthly_cash_one_time_inflow: rev.monthly_cash_one_time_inflow,
            monthly_cash_gross_inflow: rev.monthly_cash_gross_inflow,
            opex_items_count: rev.opex_items?.length || 0,
            monthly_opex_totals: rev.monthly_opex_totals
          });
          setRevenueResult(rev);
          // Show success message
          const rowCount = rev.rows?.length || 0;
          setSuccess(`Revenue calculation completed successfully! ${rowCount} combination(s) calculated.`);
          setError(null);
          // Auto-dismiss success message after 5 seconds
          setTimeout(() => setSuccess(null), 5000);
        } catch(e){ 
          console.error('Revenue calculation error:', e);
          setError(e.message || 'Calculation failed. Check console for details.');
          setSuccess(null);
        } finally { 
          setLoading(false);
        }
  }
  const calculate = async () => {
  setError(null); setLoading(true); setVolumeResult(null);
    try {
      const dimensions = ['customer','circle','type', ...extraLevels.filter(l=> l.values.length>0).map(l=> l.name)];
  const payload = { lob, fiscal_year: fiscalYear, prior_years: priorYears, dimensions, combinations: combos };
      const r = await fetch('/api/volume/multiyear/dynamic', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
      if(!r.ok) throw new Error('API error');
  setVolumeResult(await r.json());
    } catch(e){ setError(e.message);} finally { setLoading(false);} };

  // Detect dimension changes (simple signature diff) to auto-mark dirty if user edits via direct state changes not captured above
  useEffect(()=> {
    if(!fiscalYear) return;
    const extras = extraLevels.filter(l=> l.values.length>0).map(l=> ({name:l.name, values:[...l.values].sort()}));
    const sig = JSON.stringify({customers:[...customers].sort(), circles:[...circles].sort(), extras});
    if(lastDimSignature && sig !== lastDimSignature) setDimensionDirty(true);
  },[customers,circles,extraLevels,fiscalYear]);

  // Scroll to fresh volumes section when triggered from header button
  useEffect(() => {
    if (scrollToFreshVolumes && freshVolumesRef.current) {
      setTimeout(() => {
        freshVolumesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  }, [scrollToFreshVolumes]);

  return (
    <>
      <div className="panel">
      <h2 className="section-title">Volume Design (Dynamic)</h2>
      {step===1 && (
        <div className="form-group">
          <label>Fiscal Year: <input value={fiscalYearInput} onChange={e=>setFiscalYearInput(e.target.value)} placeholder="FY25-26" /></label>
          <button onClick={lockFiscalYear}>Next</button>
          <div style={{marginTop:6, fontSize:12, color:'var(--color-muted)'}}>Format FYYY-YY (e.g. FY25-26)</div>
        </div>
      )}
          {step>1 && (
        <div className="fy-lob-info">
          <span><strong>FY:</strong> {fiscalYear} | Prior Years: {priorYears.join(', ')}</span>
          <button className="btn-secondary" onClick={()=> { 
            if(window.confirm('Changing Fiscal Year will clear LOB and all modeling data. Continue?')){ 
              // Preserve the current fiscalYearInput value, but unlock it
              // Reset locked fiscalYear and step
              setFiscalYear(null);
              setPriorYears([]);
              setLob('');
              localStorage.removeItem('currentLob');
              resetModelState();
              setStep(1);
              // Clear revenue/volume results
              setRevenueResult(null);
              setVolumeResult(null);
            } 
          }}>Change FY</button>
        </div>
      )}
      {fiscalYear && step===2 && (
        <div style={{marginBottom:16}}>
          <h3 className="panel-heading">Select LOB</h3>
          <select value={lob} onChange={e=> handleLobChange(e.target.value)} style={{padding:'8px 12px', borderRadius:'var(--radius-md)', border:'1px solid var(--color-border)', fontSize:'14px'}}>
            <option value=''>-- Choose LOB --</option>
            {LOBS.map(l=> <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
      )}
      {fiscalYear && step>=3 && lob && (
        <div style={{marginBottom:16}}>
          <div className="fy-lob-info">
            <span><strong>LOB:</strong> {lob}</span>
            <button className="btn-secondary" onClick={() => setStep(2)}>Change LOB</button>
            {fiscalYear && lob && lob !== TOTAL_LOB && (
              <button
                style={{marginLeft:12}}
                onClick={()=> runRevenueCalc()}
                disabled={loading || combos.length===0}
                title={combos.length===0 ? 'Generate combinations first' : 'Calculate revenue and show tables'}
              >
                {loading ? 'Calculating...' : 'Calculate Revenue'}
              </button>
            )}
            {fiscalYear && lob === TOTAL_LOB && (
              <button
                style={{marginLeft:12}}
                onClick={()=> recalcTotalAgg()}
                disabled={totalAggLoading}
                title="Recalculate Total across all LOBs"
              >
                {totalAggLoading ? 'Calculating...' : 'Calculate Total'}
              </button>
            )}
          </div>
        </div>
      )}
      {fiscalYear && lob === TOTAL_LOB && step>=3 && (
        <div className="panel" style={{marginTop:12}}>
          <h3 className="section-title">Total (All LOBs) — P&L + Cashflow Summary</h3>
          {totalAggError && <div style={{color:'red', marginTop:8}}>Error: {totalAggError}</div>}
          {!totalAgg && !totalAggLoading && (
            <div style={{fontSize:13, color:'var(--color-muted)'}}>
              Click <b>Calculate Total</b> to aggregate the Profit & Loss and Cashflow summaries across all LOBs.
            </div>
          )}
          {totalAgg && (
            (() => {
              const months = totalAgg.months || FISCAL_MONTHS;
              const sumObj = (obj) => months.reduce((a,m)=> a + (obj?.[m] || 0), 0);
              const fmt1 = (v) => Number(v || 0).toFixed(1);
              const fmtParens1 = (v) => {
                const n = Number(v || 0);
                return n < 0 ? `(${Math.abs(n).toFixed(1)})` : n.toFixed(1);
              };
              const { pnl, cashflow } = totalAgg;
              return (
                <>
                  <div style={{marginTop:8, fontSize:12, color:'var(--color-muted)'}}>
                    <div><b>Included:</b> {totalAgg.includedLobs?.length ? totalAgg.includedLobs.join(', ') : 'None'}</div>
                    {totalAgg.skippedLobs?.length > 0 && (
                      <div style={{marginTop:4}}>
                        <b>Skipped:</b> {totalAgg.skippedLobs.map(s=> `${s.lob} (${s.reason})`).join(', ')}
                      </div>
                    )}
                  </div>

                  {/* P&L Summary */}
                  <div className="section" style={{marginTop:24}}>
                    <h3 className="section-title">Profit & Loss Summary (₹ in Millions)</h3>
                    <div className="table-wrapper">
                      <table>
                        <thead>
                          <tr>
                            <th>Line Item</th>
                            {months.map(m=> <th key={m}>{m}</th>)}
                            <th>{fiscalYear || 'Year Total'}</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr><td>One-time Revenue</td>{months.map(m=> <td className="num-cell" key={m}>{formatMillion((pnl.oneTime||{})[m]||0)}</td>)}<td className="num-cell">{formatMillion(sumObj(pnl.oneTime))}</td></tr>
                          <tr><td>Recurring Revenue</td>{months.map(m=> <td className="num-cell" key={m}>{formatMillion((pnl.recurring||{})[m]||0)}</td>)}<td className="num-cell">{formatMillion(sumObj(pnl.recurring))}</td></tr>
                          <tr style={{background:'var(--color-surface)'}}><td><b>Gross Revenue</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion((pnl.gross||{})[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(pnl.gross))}</b></td></tr>
                          <tr><td>Provision for Doubtful Debts</td>{months.map(m=> <td className="num-cell" key={m}>{formatMillion((pnl.provDD||{})[m]||0)}</td>)}<td className="num-cell">{formatMillion(sumObj(pnl.provDD))}</td></tr>
                          <tr style={{background:'var(--color-surface)'}}><td><b>Net Revenue</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion((pnl.net||{})[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(pnl.net))}</b></td></tr>
                          <tr><td colSpan={months.length+2} style={{background:'var(--color-border)', fontWeight:'bold'}}>Direct Opex</td></tr>
                          {(pnl.opexItems || []).map((it,i)=> (
                            <tr key={`pl-opx-tot-${i}`}>
                              <td style={{paddingLeft:20}}>{it.name}</td>
                              {months.map(m=> <td className="num-cell" key={m}>{formatMillion(it.monthly?.[m]||0)}</td>)}
                              <td className="num-cell">{formatMillion(it.total||0)}</td>
                            </tr>
                          ))}
                          <tr style={{background:'var(--color-surface)'}}><td><b>Grand Total Direct Opex</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion((pnl.directOpexTotals||{})[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(pnl.directOpexTotals))}</b></td></tr>
                          <tr style={{background:'var(--color-success-bg)'}}><td><b>Operating Margin</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion((pnl.operMargin||{})[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(pnl.operMargin))}</b></td></tr>
                          <tr><td colSpan={months.length+2} style={{background:'var(--color-border)', fontWeight:'bold'}}>Penalty</td></tr>
                          <tr><td style={{paddingLeft:20}}>Customer Penalty</td>{months.map(m=> <td className="num-cell" key={m}>{formatMillion((pnl.customerPenalty||{})[m]||0)}</td>)}<td className="num-cell">{formatMillion(sumObj(pnl.customerPenalty))}</td></tr>
                          <tr><td style={{paddingLeft:20}}>Vendor Penalty</td>{months.map(m=> <td className="num-cell" key={m}>{formatMillion((pnl.vendorPenalty||{})[m]||0)}</td>)}<td className="num-cell">{formatMillion(sumObj(pnl.vendorPenalty))}</td></tr>
                          <tr style={{background:'var(--color-surface)'}}><td><b>Total Penalty</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion((pnl.totalPenalty||{})[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(pnl.totalPenalty))}</b></td></tr>
                          <tr style={{background:'var(--color-surface)'}}><td><b>Operating Margin (After Penalty)</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion((pnl.operMarginAfterPenalty||{})[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(pnl.operMarginAfterPenalty))}</b></td></tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Cashflow Summary */}
                  <div className="section" style={{marginTop:28}}>
                    <h3 className="section-title">Cashflow Summary (₹ in Millions)</h3>
                    <div className="table-wrapper">
                      <table>
                        <thead>
                          <tr>
                            <th>Line Item</th>
                            {months.map(m=> <th key={m}>{m}</th>)}
                            <th>{fiscalYear || 'Year Total'}</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr><td>One-time Inflow</td>{months.map(m=> <td key={m} className="num-cell">{fmt1((cashflow.cashOne||{})[m])}</td>)}<td className="num-cell">{fmt1(sumObj(cashflow.cashOne))}</td></tr>
                          <tr><td>Recurring Inflow</td>{months.map(m=> <td key={m} className="num-cell">{fmt1((cashflow.cashRec||{})[m])}</td>)}<td className="num-cell">{fmt1(sumObj(cashflow.cashRec))}</td></tr>
                          <tr><td>Passthrough Inflow</td>{months.map(m=> <td key={m} className="num-cell">{fmt1((cashflow.cashPass||{})[m])}</td>)}<td className="num-cell">{fmt1(sumObj(cashflow.cashPass))}</td></tr>
                          <tr style={{background:'var(--color-surface)'}}><td><b>Gross Inflow</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmt1((cashflow.cashGross||{})[m])}</b></td>)}<td className="num-cell"><b>{fmt1(sumObj(cashflow.cashGross))}</b></td></tr>
                          <tr><td>Provision for Doubtful Debts</td>{months.map(m=> <td key={m} className="num-cell">{fmt1((cashflow.cfProv||{})[m])}</td>)}<td className="num-cell">{fmt1(sumObj(cashflow.cfProv))}</td></tr>
                          <tr style={{background:'var(--color-surface)'}}><td><b>Net Inflow</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmt1((cashflow.cfNetInflow||{})[m])}</b></td>)}<td className="num-cell"><b>{fmt1(sumObj(cashflow.cfNetInflow))}</b></td></tr>
                          <tr><td colSpan={months.length+2} style={{background:'var(--color-border)', fontWeight:'bold'}}>Outflow</td></tr>
                          {(cashflow.outflowItems || []).map((it,i)=> (
                            <tr key={`cf-out-tot-${i}`}>
                              <td style={{paddingLeft:20}}>{it.name}</td>
                              {months.map(m=> <td key={m} className="num-cell">{fmtParens1(-(it.monthly?.[m]||0))}</td>)}
                              <td className="num-cell">{fmtParens1(-(it.total||0))}</td>
                            </tr>
                          ))}
                          <tr style={{background:'var(--color-surface)'}}><td><b>Grand Total Outflow</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmtParens1(-((cashflow.outflowTotals||{})[m]||0))}</b></td>)}<td className="num-cell"><b>{fmtParens1(-sumObj(cashflow.outflowTotals))}</b></td></tr>
                          <tr style={{background:'var(--color-success-bg)'}}><td><b>Net Operating Flow</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmt1((cashflow.cfNetOperating||{})[m])}</b></td>)}<td className="num-cell"><b>{fmt1(sumObj(cashflow.cfNetOperating))}</b></td></tr>
                          <tr><td colSpan={months.length+2} style={{background:'var(--color-border)', fontWeight:'bold'}}>Penalty</td></tr>
                          <tr><td style={{paddingLeft:20}}>Customer Penalty</td>{months.map(m=> <td key={m} className="num-cell">{fmtParens1(-((cashflow.cfCustPen||{})[m]||0))}</td>)}<td className="num-cell">{fmtParens1(-sumObj(cashflow.cfCustPen))}</td></tr>
                          <tr><td style={{paddingLeft:20}}>Vendor Penalty</td>{months.map(m=> <td key={m} className="num-cell">{fmtParens1(-((cashflow.cfVendPen||{})[m]||0))}</td>)}<td className="num-cell">{fmtParens1(-sumObj(cashflow.cfVendPen))}</td></tr>
                          <tr style={{background:'var(--color-surface)'}}><td><b>Total Penalty</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmtParens1(-((cashflow.cfTotPen||{})[m]||0))}</b></td>)}<td className="num-cell"><b>{fmtParens1(-sumObj(cashflow.cfTotPen))}</b></td></tr>
                          <tr style={{background:'var(--color-surface)'}}><td><b>Net Operating Flow (Post Penalty)</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmt1((cashflow.cfNetPost||{})[m])}</b></td>)}<td className="num-cell"><b>{fmt1(sumObj(cashflow.cfNetPost))}</b></td></tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              );
            })()
          )}
        </div>
      )}

      {fiscalYear && lob && step>=3 && lob !== TOTAL_LOB && (
        <div className="panel">
          <div className="dimension-definition-header">
            <h3 className="panel-heading">Dimension Definition</h3>
            </div>
          <div className="dimension-section">
            <h3>Customers</h3>
            <div className="chips-container">
              {customers.map(c=> (
                <span key={c} className="chip chip--customer">
                  {c}
                  <button onClick={()=>removeCustomer(c)}>×</button>
                </span>
              ))}
            </div>
            <div className="input-with-button">
              <input value={newCustomer} onChange={e=>setNewCustomer(e.target.value)} placeholder="Add customer" />
              <button onClick={addCustomer}>Add</button>
          </div>
            </div>
          <div className="dimension-section">
            <h3>{isSmallCell ? 'Site Types' : 'Circles'}</h3>
            <div className="chips-container">
              {dimensionList.map(d=> (
                <span key={d} className="chip chip--circle">
                  {d}
                  <button onClick={()=>removeDimension(d)}>×</button>
                </span>
              ))}
            </div>
            <div className="input-with-button">
              <input value={newDimension} onChange={e=>setNewDimension(e.target.value)} placeholder={isSmallCell ? 'Add site type' : 'Add circle'} />
              <button onClick={addDimension}>Add</button>
            </div>
          </div>
          <div style={{marginTop:18}}>
            <b>Optional Extra Levels</b>
            {extraLevels.length===0 && <div style={{fontSize:12,color:'var(--color-muted)', marginTop:4}}>No extra levels yet.</div>}
            {extraLevels.map((lvl, idx)=>(
              <div key={idx} className="extra-level-card">
                <b>{lvl.name}</b> <button onClick={()=>deleteLevel(idx)}>Delete Level</button>
                <div style={{display:'flex', gap:6, flexWrap:'wrap', marginTop:6}}>
                  {lvl.values.map(v=> <span key={v} className="chip chip--extra">{v} <button onClick={()=>removeValue(idx,v)}>×</button></span>)}
                </div>
                <div style={{marginTop:6}}>
                  <input value={newLevelValue} onChange={e=>setNewLevelValue(e.target.value)} placeholder={`Add value to ${lvl.name}`} /> <button onClick={()=>addValueToLevel(idx)}>Add Value</button>
                </div>
              </div>
            ))}
            <div style={{marginTop:10}}>
              <input value={newLevelName} onChange={e=>setNewLevelName(e.target.value)} placeholder="New level name" /> <button onClick={addExtraLevel}>Add Level</button>
            </div>
          </div>
          <div style={{marginTop:16}}>
            <button disabled={!(customers.length)} onClick={()=>generateCombos(true)}>{combos.length? 'Regenerate Combinations' : 'Generate Combinations'}</button>
            {dimensionDirty && <span style={{marginLeft:10, color:'var(--color-danger)', fontSize:12}}>Dimensions changed – regenerate to apply (existing data preserved where possible)</span>}
          </div>
        </div>
      )}
  {fiscalYear && lob && combos.length>0 && (
        <div>
          <div style={{display:'flex', alignItems:'center', gap:12}}>
            <h3 style={{marginBottom:0}}>Combinations ({combos.length})</h3>
            <button onClick={()=> setCombosCollapsed(c=> !c)}>{combosCollapsed? 'Expand' : 'Collapse'}</button>
          </div>
          {!combosCollapsed && (
            <table border={1} cellPadding={4} style={{borderCollapse:'collapse', width:'100%', marginTop:8}}>
              <thead>
                <tr>
                  <th>Include</th>
                  <th>Customer</th>
                  <th>{isSmallCell ? 'Site Type' : 'Circle'}</th>
                  <th>Type</th>
                  {extraLevels.filter(l=> l.values.length>0).map(l=> <th key={l.name}>{l.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {combos.map((c,i)=> (
                  <tr key={i} style={{opacity: c.included?1:0.4}}>
                    <td><input type="checkbox" checked={c.included!==false} onChange={()=>toggleInclude(i)} /></td>
                    <td>{c.dimensions.customer}</td>
                    <td>{isSmallCell ? c.dimensions.siteType : c.dimensions.circle}</td>
                    <td>{c.dimensions.type}</td>
                    {extraLevels.filter(l=> l.values.length>0).map(l=> <td key={l.name}>{c.dimensions[l.name]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
  {fiscalYear && lob && combos.length>0 && (
        <div style={{marginTop:20}}>
          <h3>Prior Year Exit Volumes</h3>
          <div style={{fontSize:12, marginBottom:8}}>Enter cumulative exit volumes (one number per prior year, per combination).</div>
          <div style={{marginBottom:10}}>
            <label>Upload Existing Volume & Revenue?&nbsp;
              <select value={useUploadExisting? 'yes':'no'} onChange={e=> setUseUploadExisting(e.target.value==='yes')}>
                <option value='no'>No</option>
                <option value='yes'>Yes</option>
              </select>
            </label>
            {useUploadExisting && (
              <span style={{marginLeft:16}}>
                <button onClick={downloadTemplate}>Download Template</button>
                <input type="file" accept=".csv,.xlsx,.xls" style={{marginLeft:10}} onChange={handleExistingUpload} />
              </span>
            )}
            {uploadInfo && <span style={{marginLeft:12, fontSize:12, color:'#2d6'}}>Uploaded rows: {uploadInfo.rows}</span>}
          </div>
          {priorYears.length===0 && <div style={{fontSize:12, color:'#666'}}>No prior years for selected fiscal year.</div>}
          {priorYears.length>0 && (
            <div style={{overflowX:'auto'}}>
              <table border={1} cellPadding={4} style={{borderCollapse:'collapse', minWidth:'60%'}}>
                <thead>
                  <tr>
                    <th>Combination</th>
                    {priorYears.map(py=> <th key={py}>{py} Exit</th>)}
                  </tr>
                </thead>
                <tbody>
                  {combos.map((c,i)=> {
                    if(c.included===false) return null;
                    return (
                      <tr key={i}>
                        <td style={{whiteSpace:'nowrap'}}>{Object.values(c.dimensions).join(' / ')}</td>
                        {priorYears.map(py=> (
                          <td key={py}><input type="number" style={{width:100}} value={c.exit_volumes[py]||0} onChange={e=>updateExit(i,py,e.target.value)} /></td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
  {fiscalYear && lob && combos.length>0 && (
        <div style={{marginTop:20, padding:16, background:'var(--color-surface)', borderRadius:'var(--radius-md)', border:'1px solid var(--color-border)'}}>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12}}>
            <div>
              <h3 className="section-title" style={{marginBottom:4, margin:0}}>Fresh Monthly Volumes</h3>
              <div style={{fontSize:13, color:'var(--color-muted)', marginTop:4}}>
                Manage monthly fresh volumes on a dedicated page for better focus.
          </div>
            </div>
            <button className="header-button" onClick={openFreshVolumes} style={{whiteSpace:'nowrap'}}>
              Open Fresh Volumes Page
            </button>
          </div>
        </div>
      )}
          {error && <div className="alert alert--error" style={{marginTop:8, marginBottom:8}}>Error: {error}</div>}
          {success && <div className="alert alert--success" style={{marginTop:8, marginBottom:8}}>Success: {success}</div>}
          {volumeResult && (
            <div style={{marginTop:18}}>
              <h3>Results</h3>
              <table border={1} cellPadding={4} style={{borderCollapse:'collapse'}}>
                <thead>
                  <tr>
                    <th>Combination</th>
                    {FISCAL_MONTHS.map(m=> <th key={m}>{m}</th>)}
                    <th>Total</th>
                    {priorYears.map(py=> <th key={py}>Exit {py}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {volumeResult.rows.map((r,i)=> (
                    <tr key={i}>
                      <td>{Object.values(r.dimensions).join(' / ')}</td>
                      {FISCAL_MONTHS.map(m=> <td key={m}>{r.months[m]}</td>)}
                      <td>{r.total}</td>
                      {priorYears.map(py=> <td key={py}>{(r.prior_exit_volumes||{})[py]||0}</td>)}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
          <tr><td><b>Grand Total</b></td>{FISCAL_MONTHS.map(m=> <td key={m}>{volumeResult.totals[m]}</td>)}<td>{volumeResult.grand_total}</td>{priorYears.map(py=> <td key={py}></td> )}</tr>
                </tfoot>
              </table>
        {volumeResult.dimension_totals && Object.keys(volumeResult.dimension_totals).length>0 && (
                <div style={{marginTop:20}}>
                  <h4>Dimension Subtotals</h4>
          {Object.entries(volumeResult.dimension_totals).map(([dim, entries])=> (
                    <div key={dim} style={{marginTop:12}}>
                      <b>{dim}</b>
                      <table border={1} cellPadding={4} style={{borderCollapse:'collapse', marginTop:4}}>
                        <thead><tr><th>Value</th>{FISCAL_MONTHS.map(m=> <th key={m}>{m}</th>)}<th>Total</th></tr></thead>
                        <tbody>
                          {entries.map((e,i)=> (
                            <tr key={i}>
                              <td>{e.value}</td>
                              {FISCAL_MONTHS.map(m=> <td key={m}>{e.months[m]}</td>)}
                              <td>{e.total}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
          {fiscalYear && lob && combos.length>0 && (
        <div style={{marginTop:24}}>
          <h3>Rates (Recurring & One-Time)</h3>
          <div style={{fontSize:12, marginBottom:8}}>Specify rates. If a Base Exit Year is selected, existing volume from that year's exit will use Existing rates and fresh revenue uses cumulative fresh volumes each month.</div>
          <div style={{marginBottom:12}}>
            <label>Base Exit Year:&nbsp;
              <select value={baseExitYear} onChange={e=> setBaseExitYear(e.target.value)}>
                <option value=''>None</option>
                {priorYears.map(py=> <option key={py} value={py}>{py}</option>)}
              </select>
            </label>
            <span style={{marginLeft:24}}>
              <label><input type="checkbox" checked={includeFresh} onChange={e=> setIncludeFresh(e.target.checked)} /> Include Fresh Volumes</label>
            </span>
          </div>
          <div style={{display:'flex', flexWrap:'wrap', gap:16, marginBottom:12}}>
            <div>
              <label style={{fontSize:12}}>Recurring Formula</label><br/>
              <input style={{width:320}} value={formulaRecurring} onChange={e=> setFormulaRecurring(e.target.value)} />
            </div>
            <div>
              <label style={{fontSize:12}}>One-Time Formula</label><br/>
              <input style={{width:320}} value={formulaOneTime} onChange={e=> setFormulaOneTime(e.target.value)} />
            </div>
          </div>
          <div style={{overflowX:'auto'}}>
            <table border={1} cellPadding={4} style={{borderCollapse:'collapse', minWidth:'80%'}}>
              <thead>
                <tr>
                  <th>Combination</th>
                  <th>Fresh Recurring Rate</th>
                  <th>Fresh One-Time Rate</th>
                  <th>Existing Recurring Rate</th>
                  <th>Existing One-Time Rate</th>
                </tr>
              </thead>
              <tbody>
                {combos.filter(c=> c.included!==false).map((c,i)=> {
                  const key = Object.values(c.dimensions).join('|');
                  const r = rates[key] || {recurring_rate:0, one_time_rate:0, existing_recurring_rate:0, existing_one_time_rate:0};
                  return (
                    <tr key={i}>
                      <td style={{whiteSpace:'nowrap'}}>{Object.values(c.dimensions).join(' / ')}</td>
                      <td><input type="number" style={{width:120}} value={r.recurring_rate} onChange={e=> setRates(rs=> ({...rs, [key]: {...r, recurring_rate: Number(e.target.value)}}))} /></td>
                      <td><input type="number" style={{width:120}} value={r.one_time_rate} onChange={e=> setRates(rs=> ({...rs, [key]: {...r, one_time_rate: Number(e.target.value)}}))} /></td>
                      <td><input type="number" style={{width:120}} value={r.existing_recurring_rate} onChange={e=> setRates(rs=> ({...rs, [key]: {...r, existing_recurring_rate: Number(e.target.value)}}))} /></td>
                      <td><input type="number" style={{width:120}} value={r.existing_one_time_rate} onChange={e=> setRates(rs=> ({...rs, [key]: {...r, existing_one_time_rate: Number(e.target.value)}}))} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="button-group" style={{marginTop:12}}>
            <button onClick={()=> runRevenueCalc()} disabled={loading}>{loading? 'Calculating...' : 'Calculate Revenue'}</button>
          </div>
          {/* Opex Configuration */}
          <div style={{marginTop:30, borderTop:'1px solid #ddd', paddingTop:20}}>
            <h3>Opex</h3>
            <div style={{marginTop:12, fontSize:13}}>
              <label>Upload Existing Opex?&nbsp;
                <select value={useUploadOpexExisting? 'yes':'no'} onChange={e=> { const on = e.target.value==='yes'; setUseUploadOpexExisting(on); if(!on){ setExistingOpexOverrides({}); setOpexUploadInfo(null);} }}>
                  <option value='no'>No</option>
                  <option value='yes'>Yes</option>
                </select>
              </label>
              {useUploadOpexExisting && (
                <span style={{marginLeft:16}}>
                  <button onClick={downloadOpexTemplate}>Download Template</button>
                  <input type='file' accept='.csv,.xlsx,.xls' style={{marginLeft:10}} onChange={handleOpexExistingUpload} />
                </span>
              )}
              {opexUploadInfo && <span style={{marginLeft:12, fontSize:12, color:'#2d6'}}>Uploaded Opex Items: {opexUploadInfo.rows}</span>}
            </div>
            {/* Ensure the OpexItems editor is mounted even when the list is empty so it can initialize defaults */}
            <OpexItems opexItems={opexItems} setOpexItems={setOpexItems} />
            {opexItems.length>0 && (
              <div style={{marginTop:32}}>
                <h4>Opex Rates (Transposed View)</h4>
                <div style={{marginBottom:16, display:'flex', gap:12}}>
                  <button onClick={()=> downloadOpexRatesTemplate()}>Download Rates Template</button>
                  <label style={{display:'flex', alignItems:'center', gap:8}}>
                    <span>Upload Rates:</span>
                    <input type='file' accept='.csv,.xlsx,.xls' onChange={e=> handleOpexRatesUpload(e)} />
                  </label>
                </div>
                {/* Existing Rates: rows = combinations, columns = items (no offsets here) */}
                <div style={{overflowX:'auto', marginBottom:28}}>
                  <table border={1} cellPadding={4} style={{borderCollapse:'collapse', minWidth:'70%'}}>
                    <thead>
                      <tr>
                        <th>Combination (Existing)</th>
                        {opexItems.map(it=> (
                          <th key={'ex-h-'+it.name} style={{whiteSpace:'nowrap'}}>{it.name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {combos.filter(c=> c.included!==false).map((c,ci)=> {
                        const comboKeyStr = Object.values(c.dimensions).join(' / ');
                        const key = Object.values(c.dimensions).join('|');
                        return (
                          <tr key={'ex-row-'+ci}>
                            <td style={{whiteSpace:'nowrap'}}>{comboKeyStr}</td>
                            {opexItems.map(it=> {
                              const itemRates = (opexRates[key] && opexRates[key][it.name]) || {existing_rate:0,fresh_rate:0};
                              return (
                                <td key={'ex-cell-'+key+'-'+it.name}>
                                  <input type='number' style={{width:80}} value={itemRates.existing_rate} onChange={e=> setOpexRates(rs=> ({...rs, [key]: {...(rs[key]||{}), [it.name]: {...itemRates, existing_rate: Number(e.target.value)}}}))} />
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {/* Fresh Rates: rows = combinations, columns = items (offset + remove per item) */}
                <div style={{overflowX:'auto'}}>
                  <table border={1} cellPadding={4} style={{borderCollapse:'collapse', minWidth:'70%'}}>
                    <thead>
                      <tr>
                        <th>Combination (Fresh)</th>
                        {opexItems.map((it,i)=> (
                          <th key={'fr-h-'+it.name} style={{whiteSpace:'nowrap'}}>
                            {it.name}
                            <div style={{marginTop:4, display:'flex', flexDirection:'column', alignItems:'flex-start', gap:4}}>
                              <div>
                                <input title='P&L Offset (months) for this Opex item (was Fresh Offset)' type='number' min={0} style={{width:60}} value={it.fresh_offset_months||0} onChange={e=> setOpexItems(list=> list.map((o,j)=> j===i? {...o, fresh_offset_months: Number(e.target.value)||0}: o))} />
                                <span style={{fontSize:10, marginLeft:4}}>P&L</span>
                              </div>
                              <div>
                                <input title='CF Offset (months) for this Opex item (added to combination CF offset)' type='number' min={0} style={{width:60}} value={it.cashflow_offset_months||0} onChange={e=> setOpexItems(list=> list.map((o,j)=> j===i? {...o, cashflow_offset_months: Number(e.target.value)||0}: o))} />
                                <span style={{fontSize:10, marginLeft:4}}>CF</span>
                              </div>
                              <button style={{marginTop:2}} onClick={()=> setOpexItems(list=> list.filter((_,j)=> j!==i))}>X</button>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {combos.filter(c=> c.included!==false).map((c,ci)=> {
                        const comboKeyStr = Object.values(c.dimensions).join(' / ');
                        const key = Object.values(c.dimensions).join('|');
                        return (
                          <tr key={'fr-row-'+ci}>
                            <td style={{whiteSpace:'nowrap'}}>{comboKeyStr}</td>
                            {opexItems.map(it=> {
                              const itemRates = (opexRates[key] && opexRates[key][it.name]) || {existing_rate:0,fresh_rate:0};
                              return (
                                <td key={'fr-cell-'+key+'-'+it.name}>
                                  <input type='number' style={{width:80}} value={itemRates.fresh_rate} onChange={e=> setOpexRates(rs=> ({...rs, [key]: {...(rs[key]||{}), [it.name]: {...itemRates, fresh_rate: Number(e.target.value)}}}))} />
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {/* Assumption Inputs for P&L */}
                <div style={{marginTop:20, padding:10, border:'1px solid #ccc', background:'#fafafa', display:'flex', gap:20, flexWrap:'wrap'}}>
                  <div>
                    <label style={{fontSize:12}}>Provision % (of Gross Revenue)</label><br/>
                    <input type='number' style={{width:120}} value={provisionPct} onChange={e=> setProvisionPct(Number(e.target.value)||0)} />
                  </div>
                  <div>
                    <label style={{fontSize:12}}>Customer Penalty % (of Net Revenue)</label><br/>
                    <input type='number' style={{width:120}} value={customerPenaltyPct} onChange={e=> setCustomerPenaltyPct(Number(e.target.value)||0)} />
                  </div>
                  <div>
                    <label style={{fontSize:12}}>Vendor Penalty % (of Net Revenue)</label><br/>
                    <input type='number' style={{width:120}} value={vendorPenaltyPct} onChange={e=> setVendorPenaltyPct(Number(e.target.value)||0)} />
                  </div>
                  <div style={{alignSelf:'flex-end'}}>
                    <button onClick={()=> runRevenueCalc()} disabled={loading}>{loading? 'Calculating...' : 'Recalculate (with %)'}</button>
                  </div>
                </div>
                {useUploadOpexExisting && existingOpexOverrides && Object.keys(existingOpexOverrides).length>0 && (
                  <div style={{marginTop:16, fontSize:12, background:'#f4f9ff', padding:10, border:'1px solid #bcd'}}>
                    <b>Existing Opex Overrides Applied:</b> {Object.keys(existingOpexOverrides).join(', ')}
                  </div>
                )}
              </div>
            )}
            {opexItems.length>0 && (
              <div style={{marginTop:16}}>
                <div className="button-group">
                <button onClick={()=> runRevenueCalc()} disabled={loading}>{loading? 'Calculating...' : 'Recalculate Opex'}</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
        {/* CAPEX configuration */}
        {fiscalYear && lob && combos.length>0 && (
        <div style={{marginTop:50, borderTop:'2px solid #555', paddingTop:24}}>
          <h3>CAPEX Items</h3>
          <div style={{display:'flex', gap:12, flexWrap:'wrap', alignItems:'flex-end'}}>
            <div>
              <label style={{fontSize:12}}>Name</label><br/>
              <input value={newCapexName} onChange={e=> setNewCapexName(e.target.value)} placeholder='New CAPEX Item' />
            </div>
            <div>
              <label style={{fontSize:12}}>Group</label><br/>
              <select value={newCapexGroup} onChange={e=> setNewCapexGroup(e.target.value)}>
                {CAPEX_GROUPS.map(g=> <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label style={{fontSize:12}}>Add</label><br/>
              <button onClick={()=> {
                const name = newCapexName.trim(); if(!name) return;
                if(capexItems.some(i=> i.name.toLowerCase()===name.toLowerCase())) return;
                const group = newCapexGroup;
                let type='first_time';
                if(group.startsWith('Replacement')) type='replacement';
                else if(group==='Capex People') type='people';
                else if(group==='Deposit Refund') type='deposit_refund';
                const is_refund = group==='Deposit Refund';
                setCapexItems(list=> [...list, {name, group, type, is_refund, cashflow_offset_months:0}]);
                setNewCapexName('');
              }}>Add CAPEX</button>
            </div>
          </div>
          {capexItems.length>0 && (
            <div style={{marginTop:18, overflowX:'auto'}}>
              <div style={{fontSize:11, marginBottom:8, color:'#666'}}>
                <b>CF Offset:</b> For Inventory items (Battery, Pole, Fiber, Antenna, Others), offset is <b>advance months</b> (procure BEFORE volume). 
                For other items (Services, People, Deposits), offset is <b>delay months</b> (pay AFTER transaction).
              </div>
              <table border={1} cellPadding={4} style={{borderCollapse:'collapse', minWidth:'70%'}}>
                <thead>
                  <tr>
                    <th>Item</th><th>Group</th><th>Type</th><th>CF Offset (m)</th><th>Refund?</th><th>Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {capexItems.map((it,i)=>(
                    <tr key={it.name}>
                      <td>{it.name}</td>
                      <td>{it.group}</td>
                      <td>{it.type}</td>
                      <td><input type='number' min={0} style={{width:70}} value={it.cashflow_offset_months||0} onChange={e=> setCapexItems(list=> list.map((o,j)=> j===i? {...o, cashflow_offset_months:Number(e.target.value)||0}: o))} /></td>
                      <td style={{textAlign:'center'}}>
                        <input type='checkbox' checked={!!it.is_refund} onChange={e=> setCapexItems(list=> list.map((o,j)=> j===i? {...o, is_refund: e.target.checked}: o))} />
                      </td>
                      <td><button onClick={()=> setCapexItems(list=> list.filter((_,j)=> j!==i))}>X</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {capexItems.length>0 && (
            <div style={{marginTop:28}}>
              {hasReplacementCapex && (
                <>
                  <h4>CAPEX Rates (Existing)</h4>
                  <div style={{fontSize:11, marginBottom:6}}>Shown only because at least one Replacement item exists. Non-replacement columns disabled.</div>
                  <div style={{overflowX:'auto', marginBottom:22, position:'relative'}}>
                    <table border={1} cellPadding={4} style={{borderCollapse:'collapse', minWidth:'70%'}}>
                      <thead>
                        <tr>
                          <th style={stickyComboHeaderStyle}>Combination</th>
                          {capexItems.map(it=> (
                            <th key={'cex-h-'+it.name} style={{whiteSpace:'nowrap'}}>{it.name}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {combos.filter(c=> c.included!==false).map((c,ci)=> {
                          const key = Object.values(c.dimensions).join('|');
                          const label = Object.values(c.dimensions).join(' / ');
                          return (
                            <tr key={'cex-row-'+ci}>
                              <td style={stickyComboCellStyle}>{label}</td>
                              {capexItems.map(it=> {
                                const itemRates = (capexRates[key] && capexRates[key][it.name]) || {existing_rate:0,fresh_rate:0};
                                // Only disable for non-replacement items except ROW Deposit and Deposit Refund
                                const isDepositOrRefund = it.group === 'ROW Deposit' || it.group === 'Deposit Refund';
                                const disabled = it.type !== 'replacement' && !isDepositOrRefund;
                                return (
                                  <td key={'cex-cell-'+key+'-'+it.name}>
                                    <input type='number' disabled={disabled} style={{width:80}} value={itemRates.existing_rate} onChange={e=> setCapexRates(rs=> ({...rs, [key]: {...(rs[key]||{}), [it.name]: {...itemRates, existing_rate:Number(e.target.value)}}}))} />
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              <h4>CAPEX Rates (Fresh)</h4>
              <div style={{overflowX:'auto', position:'relative'}}>
                <table border={1} cellPadding={4} style={{borderCollapse:'collapse', minWidth:'70%'}}>
                  <thead>
                    <tr>
                      <th style={stickyComboHeaderStyle}>Combination</th>
                      {capexItems.map(it=> (
                        <th key={'cfr-h-'+it.name} style={{whiteSpace:'nowrap'}}>{it.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {combos.filter(c=> c.included!==false).map((c,ci)=> {
                      const key = Object.values(c.dimensions).join('|');
                      const label = Object.values(c.dimensions).join(' / ');
                      return (
                        <tr key={'cfr-row-'+ci}>
                          <td style={stickyComboCellStyle}>{label}</td>
                          {capexItems.map(it=> {
                            const itemRates = (capexRates[key] && capexRates[key][it.name]) || {existing_rate:0,fresh_rate:0};
                            // Make ROW Deposit and Deposit Refund editable
                            const isDepositOrRefund = it.group === 'ROW Deposit' || it.group === 'Deposit Refund';
                            const disabledFresh = false;
                            return (
                              <td key={'cfr-cell-'+key+'-'+it.name}>
                                <input type='number' disabled={disabledFresh} style={{width:80}} value={itemRates.fresh_rate} onChange={e=> setCapexRates(rs=> ({...rs, [key]: {...(rs[key]||{}), [it.name]: {...itemRates, fresh_rate:Number(e.target.value)}}}))} />
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="button-group" style={{marginTop:18}}>
                <button onClick={()=> runRevenueCalc()} disabled={loading}>{loading? 'Calculating...' : 'Recalculate CAPEX'}</button>
              </div>
            </div>
          )}
        </div>
      )}
  {revenueResult && (() => {
    const months = FISCAL_MONTHS;
    const sumObj = (obj) => months.reduce((a,m)=> a + (obj?.[m] || 0), 0);
    const fmt1 = (v) => Number(v || 0).toFixed(1);
    const fmtParens1 = (v) => {
      const n = Number(v || 0);
      return n < 0 ? `(${Math.abs(n).toFixed(1)})` : n.toFixed(1);
    };

    // Normalize the revenue result to ensure consistent field names
    const normalized = normalizeRevenueResponse(revenueResult);

    // ---- P&L computed (₹) ----
    const oneTime = normalized.monthly_one_time_totals || {};
    const recurring = normalized.monthly_recurring_totals || {};
    const passthrough = {}; // placeholder zeros unless backend returns it later
    const opexItemsRes = mergeNamedMonthlyItems(months, normalized.opex_items || []);
    const directOpexTotals = {};
    months.forEach(m=> { directOpexTotals[m] = opexItemsRes.reduce((a,it)=> a + (it.monthly?.[m] || 0), 0); });
    const gross = {}; const provDD = {}; const net = {}; const operMargin = {};
    const customerPenalty = {}; const vendorPenalty = {}; const totalPenalty = {}; const operMarginAfterPenalty = {};
    months.forEach(m => {
      gross[m] = (oneTime[m]||0) + (recurring[m]||0) + (passthrough[m]||0);
      const baseGross = Math.max(gross[m], 0);
      provDD[m] = baseGross * (provisionPct / 100);
      net[m] = gross[m] - provDD[m];
      operMargin[m] = net[m] - (directOpexTotals[m] || 0);
      const baseNet = net[m] > 0 ? net[m] : 0;
      customerPenalty[m] = baseNet * (customerPenaltyPct / 100);
      vendorPenalty[m] = baseNet * (vendorPenaltyPct / 100);
      totalPenalty[m] = customerPenalty[m] + vendorPenalty[m];
      operMarginAfterPenalty[m] = operMargin[m] - totalPenalty[m];
    });

    // ---- Cashflow computed (Millions) ----
    // Ensure we're using normalized data
    const cashRec = normalized.monthly_cash_recurring_inflow || {};
    const cashOne = normalized.monthly_cash_one_time_inflow || {};
    const cashPass = normalized.monthly_cash_passthrough_inflow || {};
    const cashGross = normalized.monthly_cash_gross_inflow || {};
    const plGrossRaw = normalized.monthly_totals || {}; // ₹
    const plGrossMillions = {}; months.forEach(m => { plGrossMillions[m] = (plGrossRaw[m] || 0) / 1_000_000; });
    const cfProv = {}; const cfNetInflow = {};
    months.forEach(m => {
      const base = Math.max(plGrossMillions[m] || 0, 0);
      cfProv[m] = base * (provisionPct / 100);
      cfNetInflow[m] = (cashGross[m] || 0) - cfProv[m];
    });
    const itemOutList = normalized.monthly_cash_outflow_items || [];
    const outflowTotals = normalized.monthly_cash_outflow_totals || {};
    const cfNetOperating = {}; const cfPenBase = {}; const cfCustPen = {}; const cfVendPen = {}; const cfTotPen = {}; const cfNetPost = {};
    months.forEach(m => {
      cfNetOperating[m] = (cfNetInflow[m] || 0) - (outflowTotals[m] || 0);
      cfPenBase[m] = Math.max((plGrossMillions[m] || 0) - (cfProv[m] || 0), 0);
      cfCustPen[m] = cfPenBase[m] * (customerPenaltyPct / 100);
      cfVendPen[m] = cfPenBase[m] * (vendorPenaltyPct / 100);
      cfTotPen[m] = cfCustPen[m] + cfVendPen[m];
      cfNetPost[m] = cfNetOperating[m] - cfTotPen[m];
    });

    return (
      <div className="panel" style={{marginTop:20}}>
        {error && (
          <div className="alert alert--error" style={{marginBottom:16}}>
            <b>Error:</b> {error}
          </div>
        )}
        {success && (
          <div className="alert alert--success" style={{marginBottom:16}}>
            <b>Success:</b> {success}
          </div>
        )}

        <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, flexWrap:'wrap'}}>
          <h3 className="section-title" style={{margin:0}}>Revenue Result</h3>
          <button onClick={()=> runRevenueCalc()} disabled={loading}>
            {loading ? 'Calculating...' : 'Recalculate'}
          </button>
        </div>

        {/* Revenue by Combination */}
        <div className="table-wrapper" style={{marginTop:16}}>
          <h4 className="section-sub">Revenue by Combination (₹ in Millions)</h4>
          <table>
            <thead>
              <tr>
                <th>Combination</th>
                {months.map(m=> <th key={m}>{m}</th>)}
                <th>{fiscalYear || 'Year Total'}</th>
              </tr>
            </thead>
            <tbody>
              {(revenueResult.rows || []).map((r,i)=> (
                <tr key={i}>
                  <td>{Object.values(r.dimensions || {}).join(' / ')}</td>
                  {months.map(m=> <td className="num-cell" key={m}>{formatMillion((r.monthly_revenue||{})[m]||0)}</td>)}
                  <td className="num-cell">{formatMillion(r.total_revenue||0)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td><b>Totals</b></td>
                {months.map(m=> <td className="num-cell" key={m}>{formatMillion((revenueResult.monthly_totals||{})[m]||0)}</td>)}
                <td className="num-cell"><b>{formatMillion(revenueResult.total_revenue||0)}</b></td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Monthly Summary */}
        <div className="table-wrapper" style={{marginTop:24}}>
          <h4 className="section-sub">Monthly Summary (₹ in Millions)</h4>
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>One-Time Revenue</th>
                <th>Recurring Revenue</th>
                <th>Total Revenue</th>
              </tr>
            </thead>
            <tbody>
              {months.map(m=> (
                <tr key={m}>
                  <td>{m}</td>
                  <td className="num-cell">{formatMillion((normalized.monthly_one_time_totals||{})[m]||0)}</td>
                  <td className="num-cell">{formatMillion((normalized.monthly_recurring_totals||{})[m]||0)}</td>
                  <td className="num-cell">{formatMillion((revenueResult.monthly_totals||{})[m]||0)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td><b>{fiscalYear || 'Year Total'}</b></td>
                <td className="num-cell">{formatMillion(sumObj(normalized.monthly_one_time_totals||{}))}</td>
                <td className="num-cell">{formatMillion(sumObj(normalized.monthly_recurring_totals||{}))}</td>
                <td className="num-cell">{formatMillion(revenueResult.total_revenue||0)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Opex Summary */}
        <div className="section" style={{marginTop:40}}>
          <h3 className="section-title">Opex Summary (₹ in Millions)</h3>
          {(revenueResult.opex_items && revenueResult.opex_items.length>0) ? (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Opex Item</th>
                    {months.map(m=> <th key={m}>{m}</th>)}
                    <th>{fiscalYear || 'Year Total'}</th>
                  </tr>
                </thead>
                <tbody>
                  {revenueResult.opex_items.map((it,i)=>(
                    <tr key={i}>
                      <td>{it.name}</td>
                      {months.map(m=> <td className="num-cell" key={m}>{formatMillion(it.monthly?.[m]||0)}</td>)}
                      <td className="num-cell">{formatMillion(it.total||0)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td><b>Total Opex</b></td>
                    {months.map(m=> <td className="num-cell" key={m}>{formatMillion((revenueResult.monthly_opex_totals||{})[m]||0)}</td>)}
                    <td className="num-cell"><b>{formatMillion(revenueResult.total_opex||0)}</b></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div style={{fontSize:12, color:'var(--color-muted)'}}>No opex items defined.</div>
          )}
        </div>

        {/* P&L Summary */}
        <div className="section" style={{marginTop:50}}>
          <h3 className="section-title">Profit & Loss Summary (₹ in Millions)</h3>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Line Item</th>
                  {months.map(m=> <th key={m}>{m}</th>)}
                  <th>{fiscalYear || 'Year Total'}</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>One-time Revenue</td>{months.map(m=> <td className="num-cell" key={m}>{formatMillion(oneTime[m]||0)}</td>)}<td className="num-cell">{formatMillion(sumObj(oneTime))}</td></tr>
                <tr><td>Recurring Revenue</td>{months.map(m=> <td className="num-cell" key={m}>{formatMillion(recurring[m]||0)}</td>)}<td className="num-cell">{formatMillion(sumObj(recurring))}</td></tr>
                <tr style={{background:'var(--color-surface)'}}><td><b>Gross Revenue</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion(gross[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(gross))}</b></td></tr>
                <tr><td>Provision for Doubtful Debts</td>{months.map(m=> <td className="num-cell" key={m}>{formatMillion(provDD[m]||0)}</td>)}<td className="num-cell">{formatMillion(sumObj(provDD))}</td></tr>
                <tr style={{background:'var(--color-surface)'}}><td><b>Net Revenue</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion(net[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(net))}</b></td></tr>
                <tr><td colSpan={months.length+2} style={{background:'var(--color-border)', fontWeight:'bold'}}>Direct Opex</td></tr>
                {opexItemsRes.map((it,i)=> (
                  <tr key={`pl-opx-${i}`}>
                    <td style={{paddingLeft:20}}>{it.name}</td>
                    {months.map(m=> <td className="num-cell" key={m}>{formatMillion(it.monthly?.[m]||0)}</td>)}
                    <td className="num-cell">{formatMillion(it.total||0)}</td>
                  </tr>
                ))}
                <tr style={{background:'var(--color-surface)'}}><td><b>Grand Total Direct Opex</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion(directOpexTotals[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(directOpexTotals))}</b></td></tr>
                <tr style={{background:'var(--color-success-bg)'}}><td><b>Operating Margin</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion(operMargin[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(operMargin))}</b></td></tr>
                <tr><td colSpan={months.length+2} style={{background:'var(--color-border)', fontWeight:'bold'}}>Penalty</td></tr>
                <tr><td style={{paddingLeft:20}}>Customer Penalty</td>{months.map(m=> <td className="num-cell" key={m}>{formatMillion(customerPenalty[m]||0)}</td>)}<td className="num-cell">{formatMillion(sumObj(customerPenalty))}</td></tr>
                <tr><td style={{paddingLeft:20}}>Vendor Penalty</td>{months.map(m=> <td className="num-cell" key={m}>{formatMillion(vendorPenalty[m]||0)}</td>)}<td className="num-cell">{formatMillion(sumObj(vendorPenalty))}</td></tr>
                <tr style={{background:'var(--color-surface)'}}><td><b>Total Penalty</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion(totalPenalty[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(totalPenalty))}</b></td></tr>
                <tr style={{background:'var(--color-surface)'}}><td><b>Operating Margin (After Penalty)</b></td>{months.map(m=> <td className="num-cell" key={m}><b>{formatMillion(operMarginAfterPenalty[m]||0)}</b></td>)}<td className="num-cell"><b>{formatMillion(sumObj(operMarginAfterPenalty))}</b></td></tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Cashflow Summary */}
        <div className="section" style={{marginTop:50}}>
          <h3 className="section-title">Cashflow Summary (₹ in Millions)</h3>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Line Item</th>
                  {months.map(m=> <th key={m}>{m}</th>)}
                  <th>{fiscalYear || 'Year Total'}</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>One-time Inflow</td>{months.map(m=> <td key={m} className="num-cell">{fmt1(cashOne[m])}</td>)}<td className="num-cell">{fmt1(sumObj(cashOne))}</td></tr>
                <tr><td>Recurring Inflow</td>{months.map(m=> <td key={m} className="num-cell">{fmt1(cashRec[m])}</td>)}<td className="num-cell">{fmt1(sumObj(cashRec))}</td></tr>
                <tr><td>Passthrough Inflow</td>{months.map(m=> <td key={m} className="num-cell">{fmt1(cashPass[m])}</td>)}<td className="num-cell">{fmt1(sumObj(cashPass))}</td></tr>
                <tr style={{background:'var(--color-surface)'}}><td><b>Gross Inflow</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmt1(cashGross[m])}</b></td>)}<td className="num-cell"><b>{fmt1(sumObj(cashGross))}</b></td></tr>
                <tr><td>Provision for Doubtful Debts</td>{months.map(m=> <td key={m} className="num-cell">{fmt1(cfProv[m])}</td>)}<td className="num-cell">{fmt1(sumObj(cfProv))}</td></tr>
                <tr style={{background:'var(--color-surface)'}}><td><b>Net Inflow</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmt1(cfNetInflow[m])}</b></td>)}<td className="num-cell"><b>{fmt1(sumObj(cfNetInflow))}</b></td></tr>
                <tr><td colSpan={months.length+2} style={{background:'var(--color-border)', fontWeight:'bold'}}>Outflow</td></tr>
                {itemOutList.map((it,i)=> (
                  <tr key={i}>
                    <td style={{paddingLeft:20}}>{it.name}</td>
                    {months.map(m=> <td key={m} className="num-cell">{fmtParens1(-(it.monthly?.[m]||0))}</td>)}
                    <td className="num-cell">{fmtParens1(-(it.total||0))}</td>
                  </tr>
                ))}
                <tr style={{background:'var(--color-surface)'}}><td><b>Grand Total Outflow</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmtParens1(-(outflowTotals[m]||0))}</b></td>)}<td className="num-cell"><b>{fmtParens1(-sumObj(outflowTotals))}</b></td></tr>
                <tr style={{background:'var(--color-success-bg)'}}><td><b>Net Operating Flow</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmt1(cfNetOperating[m])}</b></td>)}<td className="num-cell"><b>{fmt1(sumObj(cfNetOperating))}</b></td></tr>
                <tr><td colSpan={months.length+2} style={{background:'var(--color-border)', fontWeight:'bold'}}>Penalty</td></tr>
                <tr><td style={{paddingLeft:20}}>Customer Penalty</td>{months.map(m=> <td key={m} className="num-cell">{fmtParens1(-(cfCustPen[m]||0))}</td>)}<td className="num-cell">{fmtParens1(-sumObj(cfCustPen))}</td></tr>
                <tr><td style={{paddingLeft:20}}>Vendor Penalty</td>{months.map(m=> <td key={m} className="num-cell">{fmtParens1(-(cfVendPen[m]||0))}</td>)}<td className="num-cell">{fmtParens1(-sumObj(cfVendPen))}</td></tr>
                <tr style={{background:'var(--color-surface)'}}><td><b>Total Penalty</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmtParens1(-(cfTotPen[m]||0))}</b></td>)}<td className="num-cell"><b>{fmtParens1(-sumObj(cfTotPen))}</b></td></tr>
                <tr style={{background:'var(--color-surface)'}}><td><b>Net Operating Flow (Post Penalty)</b></td>{months.map(m=> <td key={m} className="num-cell"><b>{fmt1(cfNetPost[m])}</b></td>)}<td className="num-cell"><b>{fmt1(sumObj(cfNetPost))}</b></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  })()}
      {revenueResult && revenueResult.capex_items && revenueResult.capex_items.length>0 && (
        <div className="panel" style={{marginTop:50}}>
          <h3 className="section-title">CAPEX Summary (Recognition) (₹ in Millions)</h3>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>CAPEX Item</th>
                  {FISCAL_MONTHS.map(m=> <th key={m}>{m}</th>)}
                  <th>{fiscalYear || 'Year Total'}</th>
                </tr>
              </thead>
              <tbody>
                {revenueResult.capex_items.map((it,i)=>(
                  <tr key={'cx-'+i}>
                    <td>{it.name}</td>
                    {FISCAL_MONTHS.map(m=> <td key={m} className="num-cell">{formatMillion(it.monthly?.[m]||0)}</td>)}
                    <td className="num-cell">{formatMillion(it.total||0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {capexGroupSummary && (
            <>
              <h4 style={{marginTop:30}}>CAPEX Cash (After Offsets) & Net Funding (₹ in Millions)</h4>
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Line Item</th>
                      {capexGroupSummary.months.map(m=> <th key={m}>{m}</th>)}
                      <th>{fiscalYear || 'Year Total'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Net Operating Flow</td>
                      {capexGroupSummary.months.map(m=> <td key={m} className="num-cell">{formatMillion(capexGroupSummary.netOp[m]||0)}</td>)}
                      <td className="num-cell">{formatMillion(capexGroupSummary.sum(capexGroupSummary.netOp))}</td>
                    </tr>
                    {capexGroupSummary.groupHeaders.map(group => (
                      <tr key={group}>
                        <td>{group}</td>
                        {capexGroupSummary.months.map(m=> <td key={m} className="num-cell">{formatMillion(capexGroupSummary.capexGroupMonthly[group][m]||0)}</td>)}
                        <td className="num-cell">{formatMillion(capexGroupSummary.capexGroupMonthly[group].total||0)}</td>
                      </tr>
                    ))}
                    <tr style={{background:'var(--color-success-bg)'}}>
                      <td><b>Net Cashflow</b></td>
                      {capexGroupSummary.months.map(m=> <td key={m} className="num-cell">{formatMillion(capexGroupSummary.netCash[m]||0)}</td>)}
                      <td className="num-cell"><b>{formatMillion(capexGroupSummary.sum(capexGroupSummary.netCash))}</b></td>
                    </tr>
                    <tr>
                      <td>Cumulative Net Cashflow</td>
                      {capexGroupSummary.months.map(m=> <td key={m} className="num-cell">{formatMillion(capexGroupSummary.cumNet[m]||0)}</td>)}
                      <td className="num-cell">{formatMillion(capexGroupSummary.cumNet[capexGroupSummary.months[capexGroupSummary.months.length-1]]||0)}</td>
                    </tr>
                    <tr style={{background:'var(--color-surface)'}}>
                      <td><b>Peak Funding (Most Negative Cum)</b></td>
                      <td colSpan={capexGroupSummary.months.length} style={{textAlign:'center'}}>{formatMillion(capexGroupSummary.peakFunding||0)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

export default function App() {
  const navigate = useNavigate();
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);
  const [theme, setTheme] = useState('light');
  const [scrollToFreshVolumes, setScrollToFreshVolumes] = useState(false);
  
  useEffect(()=>{ 
    (async()=>{ 
      try { 
        const h= await fetchHealth(); 
        setHealth(h.status);
      } catch(e){ 
        setError(e.message);
      } 
    })();
    
    // Load saved theme
    const saved = localStorage.getItem('theme') || 'light';
    setTheme(saved);
    document.documentElement.setAttribute('data-theme', saved);
    document.body.setAttribute('data-theme', saved);
  },[]);
  
  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
    document.body.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
  };

  const handleFreshVolumesClick = () => {
    // This function is just a wrapper - the actual implementation is in VolumeDesignFlow
    // Navigate to fresh volumes page
    navigate('/fresh-volumes');
  };

  const handleSaveAllToDatabase = async () => {
    try {
      const LOBS = ['FTTH','Small Cell','SDU','Dark Fiber','OHFC','Active','Co Build'];
      const lobsToSave = [];
      
      for(const lob of LOBS){
        try {
          const saved = await loadLobData(lob);
          if(saved && (saved.combos || saved.volumes) && (saved.combos?.length > 0 || saved.volumes?.length > 0)){
            lobsToSave.push({
              lob: lob,
              fiscal_year: saved.fiscal_year || saved.year || saved.fy || 'FY25-26',
              data: saved
            });
          }
        } catch(err) {
          console.warn(`Failed to load ${lob}:`, err);
        }
      }
      
      if(lobsToSave.length === 0){
        alert('No LOB data found to save. Please create and save data for at least one LOB first.');
        return;
      }
      
      const response = await fetch('/api/lob/save-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lobs: lobsToSave })
      });
      
      if(!response.ok){
        const error = await response.json();
        throw new Error(error.detail || 'Failed to save all LOBs');
      }
      
      const result = await response.json();
      let message = result.message || `Successfully saved ${result.saved_count || result.saved.length} LOB(s)!`;
      
      // Show detailed status
      if(result.saved_pg_count !== undefined){
        if(result.saved_pg_count === result.saved_count){
          // All saved to PostgreSQL
          message = `✅ Successfully saved ${result.saved_pg_count} LOB(s) to PostgreSQL database!`;
        } else if(result.saved_pg_count > 0){
          // Partial success
          message = `⚠️ Partially saved: ${result.saved_pg_count} of ${result.saved_count} LOB(s) saved to PostgreSQL database.\n\n${result.saved_count - result.saved_pg_count} LOB(s) saved to local cache only due to database errors.`;
        } else {
          // None saved to PostgreSQL
          message = `❌ Failed to save to PostgreSQL database. ${result.saved_count} LOB(s) saved to local cache (SQLite) only.`;
        }
      }
      
      if(result.pg_errors && result.pg_errors.length > 0){
        message += '\n\n' + (result.pg_errors.length === 1 ? result.pg_errors[0] : 'PostgreSQL errors occurred.');
        message += '\n\nTo fix PostgreSQL connection:';
        message += '\n1. Create a .env file in the backend directory';
        message += '\n2. Add: DB_PASSWORD=your_postgres_password';
        message += '\n3. Ensure PostgreSQL is running';
        message += '\n4. Restart the backend server';
      }
      alert(message);
    } catch(err) {
      alert('Failed to save all LOBs: ' + (err.message || err));
      console.error(err);
    }
  };
  
  return (
    <div className="app-root">
      <header className="app-header">
        <div className="app-header__titles">
          <p className="eyebrow">CLOUDEXTEL</p>
          <h1 className="app-title">CloudExtel Fresh Budget App</h1>
          <p className="app-subtitle">Multi-year LOB modeling workspace</p>
        </div>
        <div className="header-actions">
          {health === 'ok' && (
            <span className="status-chip status-chip--ok">Backend ok</span>
          )}
          <button className="header-button" onClick={handleSaveAllToDatabase}>Save All to Database</button>
          <button className="header-button" onClick={async () => {
            try {
              const response = await fetch('/api/lob/list');
              if (!response.ok) throw new Error('Failed to fetch LOB list');
              const result = await response.json();
              let message = `📊 Database Verification:\n\n`;
              message += `Found ${result.count} LOB snapshot(s) in PostgreSQL:\n\n`;
              result.lobs.forEach(lob => {
                message += `• ${lob.lob} (${lob.fiscal_year || 'N/A'})\n`;
                message += `  Updated: ${lob.updated_at || 'N/A'}\n`;
                message += `  Size: ${(lob.data_size / 1024).toFixed(2)} KB\n\n`;
              });
              if (result.count === 0) {
                message += '⚠️ No data found in PostgreSQL. Data may only be in SQLite (local cache).';
              } else {
                message += '✅ Data is successfully saved in PostgreSQL database!';
              }
              alert(message);
            } catch (err) {
              alert('Failed to verify database: ' + (err.message || err));
              console.error(err);
            }
          }}>Verify Database</button>
          <button className="header-button" onClick={handleFreshVolumesClick}>Fresh Monthly Volumes</button>
          <button className="header-button" onClick={async()=>{
          try{
            // Consolidated export for all known LOBs
            const LOBS = ['FTTH','Small Cell','SDU','Dark Fiber','OHFC','Active','Co Build'];
            // Build workbook
            if(!window.XLSX) { alert('XLSX library not loaded. Please ensure you have internet access to the CDN.'); return; }
            const wb = window.XLSX.utils.book_new();
            for(const lob of LOBS){
              try{
                // Try to load saved snapshot first
                const saved = await loadLobData(lob);
                // Skip if no saved data or insufficient data for calculation
                if(!saved || (!saved.combos && !saved.volumes) || (saved.combos && saved.combos.length === 0) || (saved.volumes && saved.volumes.length === 0)){
                  // Create empty sheet with message
                  const ws = window.XLSX.utils.aoa_to_sheet([['No data available for', lob, '- Please create and save data for this LOB first.']]);
                  window.XLSX.utils.book_append_sheet(wb, ws, lob.substring(0,31));
                  continue;
                }
                // Build payload with sensible defaults so backend doesn't reject missing required fields
                const defaultFiscal = (saved && (saved.fiscal_year||saved.year||saved.fy)) || 'FY25-26';
                const volumes = (saved && (saved.combos || saved.volumes)) || [];
                const rates = (saved && saved.rates) || [];
                // Skip if no volumes or rates
                if(volumes.length === 0 || rates.length === 0){
                  const ws = window.XLSX.utils.aoa_to_sheet([['Incomplete data for', lob, '- Missing volumes or rates.']]);
                  window.XLSX.utils.book_append_sheet(wb, ws, lob.substring(0,31));
                  continue;
                }
                
                // Use saved revenue result if available (from previous calculation)
                let rev = null;
                if(saved && saved.revenue_result){
                  rev = saved.revenue_result;
                  console.log(`Using saved revenue result for ${lob}`);
                } else {
                  // Build full payload matching the structure used in runRevenueCalc
                  const opexItems = (saved && saved.opex_items) || [];
                  const capexItems = (saved && saved.capex_items) || [];
                  const opexRates = (saved && saved.opex_rates) || {};
                  const capexRates = (saved && saved.capex_rates) || {};
                  
                  // Convert rates object to array format if needed
                  let ratesArray = rates;
                  if(!Array.isArray(rates) && typeof rates === 'object'){
                    ratesArray = Object.entries(rates).map(([key, rateObj]) => {
                      const dims = key.split('|').reduce((acc, part) => {
                        const [k, v] = part.split('=');
                        if(k && v) acc[k] = v;
                        return acc;
                      }, {});
                      return {
                        dimensions: dims,
                        recurring_rate: rateObj.recurring_rate || 0,
                        one_time_rate: rateObj.one_time_rate || 0,
                        existing_recurring_rate: rateObj.existing_recurring_rate || 0,
                        existing_one_time_rate: rateObj.existing_one_time_rate || 0
                      };
                    });
                  }
                  
                  // Convert volumes/combos to proper format
                  let volumesArray = volumes.map(v => ({
                    dimensions: v.dimensions || {},
                    volumes: v.volumes || {},
                    exit_volumes: v.exit_volumes || {},
                    included: v.included !== false,
                    recurring_offset_months: v.recurring_offset_months || 0,
                    one_time_offset_months: v.one_time_offset_months || 0,
                    cashflow_recurring_offset_months: v.cashflow_recurring_offset_months || 0,
                    cashflow_one_time_offset_months: v.cashflow_one_time_offset_months || 0
                  }));
                  
                  // Build opex and capex rates arrays
                  const opexRatesArray = [];
                  const capexRatesArray = [];
                  
                  if(Array.isArray(volumesArray) && volumesArray.length > 0){
                    volumesArray.forEach(v => {
                      const key = Object.values(v.dimensions || {}).join('|');
                      const opexRateMap = opexRates[key] || {};
                      const capexRateMap = capexRates[key] || {};
                      
                      opexItems.forEach(item => {
                        const itemRates = opexRateMap[item.name || item] || {existing_rate: 0, fresh_rate: 0};
                        opexRatesArray.push({
                          dimensions: v.dimensions,
                          item: item.name || item,
                          existing_rate: itemRates.existing_rate || 0,
                          fresh_rate: itemRates.fresh_rate || 0
                        });
                      });
                      
                      capexItems.forEach(item => {
                        const itemRates = capexRateMap[item.name || item] || {existing_rate: 0, fresh_rate: 0};
                        capexRatesArray.push({
                          dimensions: v.dimensions,
                          item: item.name || item,
                          existing_rate: itemRates.existing_rate || 0,
                          fresh_rate: itemRates.fresh_rate || 0
                        });
                      });
                    });
                  }
                  
                  const payload = {
                    lob,
                    fiscal_year: defaultFiscal,
                    volumes: volumesArray,
                    rates: ratesArray,
                    formula_recurring: saved.formula_recurring || null,
                    formula_one_time: saved.formula_one_time || null,
                    base_exit_year: saved.base_exit_year || null,
                    include_fresh_volumes: saved.include_fresh !== false,
                    opex_items: opexItems,
                    opex_rates: opexRatesArray,
                    capex_items: capexItems,
                    capex_rates: capexRatesArray
                  };
                  
                  // Request revenue calculation from backend (returns full P&L structure)
                  try {
                    rev = await calculateRevenue(lob, payload);
                  } catch(calcErr) {
                    console.error(`Failed to calculate revenue for ${lob}:`, calcErr);
                    const ws = window.XLSX.utils.aoa_to_sheet([['Error calculating revenue for', lob, calcErr.message || String(calcErr)]]);
                    window.XLSX.utils.book_append_sheet(wb, ws, lob.substring(0,31));
                    continue;
                  }
                }
                // Build a simple 2D array for P&L summary similar to UI table
                const months = rev.months || ['Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar'];
                const header = ['Line Item (₹ in Millions)', ...months, rev.fiscal_year || 'Year Total'];
                const rows = [];
                const sumValues = (obj)=> months.reduce((a,m)=> a + (obj?.[m] ?? 0),0);
                // One-time, Recurring, Passthrough, Gross (all in millions)
                rows.push(['One-time Revenue', ...months.map(m=> ((rev.monthly_one_time_totals?.[m] ?? 0) / 1000000).toFixed(2)), (Object.values(rev.monthly_one_time_totals||{}).reduce((a,b)=>a+b,0) / 1000000).toFixed(2)]);
                rows.push(['Recurring Revenue', ...months.map(m=> ((rev.monthly_recurring_totals?.[m] ?? 0) / 1000000).toFixed(2)), (Object.values(rev.monthly_recurring_totals||{}).reduce((a,b)=>a+b,0) / 1000000).toFixed(2)]);
                rows.push(['Passthrough Revenue', ...months.map(m=> (rev.monthly_cash_passthrough_inflow?.[m] ?? 0).toFixed(2)), sumValues(rev.monthly_cash_passthrough_inflow).toFixed(2)]);
                rows.push(['Gross Revenue', ...months.map(m=> ((rev.monthly_totals?.[m] ?? 0) / 1000000).toFixed(2)), ((rev.total_revenue ?? 0) / 1000000).toFixed(2)]);
                // Opex items
                rows.push([]);
                rows.push(['Direct Opex']);
                if(rev.opex_items && rev.opex_items.length){
                  for(const it of rev.opex_items){
                    rows.push([it.name, ...months.map(m=> ((it.monthly?.[m] ?? 0) / 1000000).toFixed(2)), ((it.total ?? 0) / 1000000).toFixed(2)]);
                  }
                }
                // Totals and margins
                rows.push([]);
                rows.push(['Total Opex', ...months.map(m=> ((rev.monthly_opex_totals?.[m] ?? 0) / 1000000).toFixed(2)), ((rev.total_opex ?? 0) / 1000000).toFixed(2)]);
                rows.push(['Operating Margin', ...months.map(m=> (rev.monthly_cash_net_operating?.[m] ?? 0).toFixed(2)), (rev.total_cash_net_operating ?? sumValues(rev.monthly_cash_net_operating)).toFixed(2)]);

                const ws = window.XLSX.utils.aoa_to_sheet([header, ...rows]);
                window.XLSX.utils.book_append_sheet(wb, ws, lob.substring(0,31));
              }catch(errL){
                console.error('Failed to build sheet for', lob, errL);
                const errorMsg = errL?.message || errL?.toString() || String(errL);
                const ws = window.XLSX.utils.aoa_to_sheet([['Error building sheet for', lob, errorMsg]]);
                window.XLSX.utils.book_append_sheet(wb, ws, lob.substring(0,31));
              }
            }
            const wbout = window.XLSX.write(wb, {bookType:'xlsx', type:'array'});
            const blob = new Blob([wbout], {type: 'application/octet-stream'});
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a'); a.href = url; a.download = 'Consolidated_PnL_All_LOBs.xlsx'; a.click();
            URL.revokeObjectURL(url);
          }catch(e){ console.error(e); alert('Export failed: '+ (e.message||e)); }
        }}>Download Consolidated P&L</button>
          <button className="theme-toggle" onClick={toggleTheme}>
            {theme === 'dark' ? '☀️' : '🌙'} {theme === 'dark' ? 'Light' : 'Dark'} theme
          </button>
      </div>
      </header>
      {error && <div className="alert alert--error">Error: {error}</div>}
      <main className="app-main">
        <VolumeDesignFlow scrollToFreshVolumes={scrollToFreshVolumes} onFreshVolumesClick={handleFreshVolumesClick} />
      </main>
    </div>
  );
}
