import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loadLobData, saveLob } from './api';

const FISCAL_MONTHS = ["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"];

export default function FreshVolumesPage() {
  const navigate = useNavigate();
  const [lob, setLob] = useState('');
  const [fiscalYear, setFiscalYear] = useState('');
  const [combos, setCombos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const LOBS = ['FTTH','Small Cell','SDU','Dark Fiber','OHFC','Active','Co Build'];

  useEffect(() => {
    // First, try to load the LOB from localStorage (set by main page)
    const loadCurrentLob = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const currentLob = localStorage.getItem('currentLob');
        if (currentLob && LOBS.includes(currentLob)) {
          try {
            const saved = await loadLobData(currentLob);
            if(saved && saved.combos && saved.combos.length > 0) {
              setLob(currentLob);
              setFiscalYear(saved.fiscal_year || saved.year || saved.fy || 'FY25-26');
              setCombos(saved.combos || []);
              setLoading(false);
              return;
            } else {
              console.warn(`No combos found for ${currentLob}`);
            }
          } catch(err) {
            console.warn(`Failed to load current LOB ${currentLob}:`, err);
            setError(`Failed to load ${currentLob}: ${err.message || err}`);
          }
        }
        
        // Fallback: Try to load the first LOB with saved data
        for(const lobName of LOBS) {
          try {
            const saved = await loadLobData(lobName);
            if(saved && saved.combos && saved.combos.length > 0) {
              setLob(lobName);
              setFiscalYear(saved.fiscal_year || saved.year || saved.fy || 'FY25-26');
              setCombos(saved.combos || []);
              // Also update localStorage to keep them in sync
              localStorage.setItem('currentLob', lobName);
              setLoading(false);
              return;
            }
          } catch(err) {
            // Continue to next LOB
            console.warn(`Failed to load ${lobName}:`, err);
          }
        }
        
        // If we get here, no LOB with data was found
        setError('No saved data found. Please create and save data for a LOB in the main page first.');
      } catch(err) {
        console.error('Error loading LOB data:', err);
        setError(`Error loading data: ${err.message || err}`);
      } finally {
        setLoading(false);
      }
    };
    loadCurrentLob();
  }, []);

  const handleLobChange = async (newLob) => {
    if(!newLob) {
      setLob('');
      setCombos([]);
      setFiscalYear('');
      localStorage.removeItem('currentLob');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const saved = await loadLobData(newLob);
      if(saved && saved.combos && saved.combos.length > 0) {
        setLob(newLob);
        setFiscalYear(saved.fiscal_year || saved.year || saved.fy || 'FY25-26');
        setCombos(saved.combos || []);
        // Update localStorage to keep main page in sync
        localStorage.setItem('currentLob', newLob);
      } else {
        setError(`No saved data found for ${newLob}. Please create and save data for this LOB first.`);
        setLob('');
        setCombos([]);
        setFiscalYear('');
        localStorage.removeItem('currentLob');
      }
    } catch(err) {
      setError(`Failed to load ${newLob}: ${err.message || err}`);
      setLob('');
      setCombos([]);
      setFiscalYear('');
      localStorage.removeItem('currentLob');
    } finally {
      setLoading(false);
    }
  };

  const updateMonth = (comboIndex, month, value) => {
    setCombos(list => list.map((c, i) => {
      if(i !== comboIndex) return c;
      const newVolumes = { ...(c.volumes || {}), [fiscalYear]: { ...(c.volumes?.[fiscalYear] || {}), [month]: Number(value) || 0 } };
      return { ...c, volumes: newVolumes };
    }));
  };

  const updateOffset = (comboIndex, field, value) => {
    setCombos(list => list.map((c, i) => {
      if(i !== comboIndex) return c;
      return { ...c, [field]: value === '' ? null : Number(value) || 0 };
    }));
  };

  const handleSave = async () => {
    if(!lob || combos.length === 0) {
      setError('No data to save. Please select a LOB first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // Load existing snapshot first to preserve all other fields (rates, opex, capex, etc.)
      let existingData = null;
      try {
        existingData = await loadLobData(lob);
      } catch(err) {
        // If load fails, we'll create a new snapshot
        console.warn('Could not load existing data, creating new snapshot:', err);
      }
      
      // Merge: preserve existing data, but update combos and fiscal_year
      const snapshot = {
        ...(existingData || {}), // Preserve all existing fields
        fiscal_year: fiscalYear,
        lob: lob,
        combos: combos // Update combos with fresh volumes
      };
      
      await saveLob(lob, snapshot);
      // Persist locally for quick restore on main page
      try {
        localStorage.setItem('currentLob', lob);
        localStorage.setItem(`lobDraft:${lob}`, JSON.stringify(snapshot));
      } catch (_) {
        // ignore quota errors
      }
      alert(`Successfully saved ${lob} fresh volumes!`);
    } catch(err) {
      setError(`Failed to save: ${err.message || err}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-root">
      <header className="app-header">
        <div className="app-header__titles">
          <p className="eyebrow">CLOUDEXTEL</p>
          <h1 className="app-title">Fresh Monthly Volumes</h1>
          <p className="app-subtitle">Enter monthly fresh volumes for each combination</p>
        </div>
        <div className="header-actions">
          <button className="header-button" onClick={handleSave} disabled={!lob || loading}>
            {loading ? 'Saving...' : 'Save Changes'}
          </button>
          <button className="header-button" onClick={async () => {
            // Auto-save before navigating back
            if (lob && combos.length > 0) {
              try {
                // Load existing snapshot first to preserve all other fields
                let existingData = null;
                try {
                  existingData = await loadLobData(lob);
                } catch(err) {
                  console.warn('Could not load existing data for auto-save:', err);
                }
                
                // Merge: preserve existing data, but update combos and fiscal_year
                const snapshot = {
                  ...(existingData || {}), // Preserve all existing fields
                  fiscal_year: fiscalYear,
                  lob: lob,
                  combos: combos // Update combos with fresh volumes
                };
                
                await saveLob(lob, snapshot);
                // Persist locally for quick restore
                try {
                  localStorage.setItem('currentLob', lob);
                  localStorage.setItem(`lobDraft:${lob}`, JSON.stringify(snapshot));
                } catch (_) {
                  // ignore
                }
              } catch (err) {
                console.error('Auto-save failed:', err);
                // Still navigate even if save fails
              }
            }
            // Ensure LOB is remembered even if no data to save
            try {
              if (lob) localStorage.setItem('currentLob', lob);
            } catch (_) {}
            // Set flag to indicate we're returning from Fresh Volumes
            sessionStorage.setItem('returningFromFreshVolumes', 'true');
            navigate('/');
          }}>Back to Main</button>
        </div>
      </header>

      <main className="app-main">
        <div className="panel">
          <div className="form-group" style={{marginBottom: 20}}>
            <label>Select Line of Business (LOB)</label>
            <select 
              value={lob} 
              onChange={(e) => handleLobChange(e.target.value)}
              style={{maxWidth: 300}}
            >
              <option value="">-- Select LOB --</option>
              {LOBS.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>

          {loading && <div style={{padding: 12, color: 'var(--color-muted)'}}>Loading...</div>}
          
          {error && (
            <div className="alert alert--error" style={{marginBottom: 20}}>
              {error}
            </div>
          )}

          {fiscalYear && lob && combos.length > 0 && (
            <div style={{marginTop: 20}}>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12, gap: 16}}>
                <div>
                  <h3 className="section-title" style={{marginBottom: 4}}>Fresh Monthly Volumes ({fiscalYear})</h3>
                  <div style={{fontSize: 13, color: 'var(--color-muted)'}}>
                    Enter monthly fresh volumes for each included combination.
                  </div>
                </div>
              </div>
              
              <div className="table-wrapper" style={{overflowX: 'auto'}}>
                <table style={{borderCollapse: 'collapse', width: '100%', border: '1px solid var(--color-border)'}}>
                  <thead>
                    <tr style={{background: 'var(--color-surface)'}}>
                      <th style={{padding: '10px 12px', textAlign: 'left', fontWeight: 600, fontSize: 12, textTransform: 'uppercase', borderBottom: '2px solid var(--color-border)'}}>Combination</th>
                      <th style={{padding: '10px 12px', textAlign: 'left', fontWeight: 600, fontSize: 12, textTransform: 'uppercase', borderBottom: '2px solid var(--color-border)'}}>Recurring Offset (m)</th>
                      <th style={{padding: '10px 12px', textAlign: 'left', fontWeight: 600, fontSize: 12, textTransform: 'uppercase', borderBottom: '2px solid var(--color-border)'}}>One-Time Offset (m)</th>
                      <th style={{padding: '10px 12px', textAlign: 'left', fontWeight: 600, fontSize: 12, textTransform: 'uppercase', borderBottom: '2px solid var(--color-border)'}}>CF Rec Offset (m)</th>
                      <th style={{padding: '10px 12px', textAlign: 'left', fontWeight: 600, fontSize: 12, textTransform: 'uppercase', borderBottom: '2px solid var(--color-border)'}}>CF OT Offset (m)</th>
                      <th style={{padding: '10px 12px', textAlign: 'left', fontWeight: 600, fontSize: 12, textTransform: 'uppercase', borderBottom: '2px solid var(--color-border)'}}>Capex CF Offset (m)</th>
                      {FISCAL_MONTHS.map(m => (
                        <th key={m} style={{padding: '10px 12px', textAlign: 'left', fontWeight: 600, fontSize: 12, textTransform: 'uppercase', borderBottom: '2px solid var(--color-border)'}}>{m}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {combos.map((c, i) => {
                      if(c.included === false) return null;
                      return (
                        <tr key={i} style={{borderBottom: '1px solid var(--color-border)'}}>
                          <td style={{whiteSpace: 'nowrap', padding: '10px 12px', fontWeight: 500}}>
                            {Object.values(c.dimensions || {}).join(' / ')}
                          </td>
                          <td style={{padding: '8px'}}>
                            <input 
                              title="P&L recognition offset for recurring revenue (months)" 
                              type="number" 
                              min={0} 
                              style={{width: '100%', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: '4px', fontSize: 13}} 
                              value={c.recurring_offset_months || 0} 
                              onChange={e => updateOffset(i, 'recurring_offset_months', e.target.value)} 
                            />
                          </td>
                          <td style={{padding: '8px'}}>
                            <input 
                              title="P&L recognition offset for one-time revenue (months)" 
                              type="number" 
                              min={0} 
                              style={{width: '100%', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: '4px', fontSize: 13}} 
                              value={c.one_time_offset_months || 0} 
                              onChange={e => updateOffset(i, 'one_time_offset_months', e.target.value)} 
                            />
                          </td>
                          <td style={{padding: '8px'}}>
                            <input 
                              title="Cashflow offset for recurring inflow (months)" 
                              type="number" 
                              min={0} 
                              style={{width: '100%', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: '4px', fontSize: 13}} 
                              value={c.cashflow_recurring_offset_months ?? ''} 
                              onChange={e => updateOffset(i, 'cashflow_recurring_offset_months', e.target.value)} 
                            />
                          </td>
                          <td style={{padding: '8px'}}>
                            <input 
                              title="Cashflow offset for one-time inflow (months)" 
                              type="number" 
                              min={0} 
                              style={{width: '100%', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: '4px', fontSize: 13}} 
                              value={c.cashflow_one_time_offset_months ?? ''} 
                              onChange={e => updateOffset(i, 'cashflow_one_time_offset_months', e.target.value)} 
                            />
                          </td>
                          <td style={{padding: '8px'}}>
                            <input 
                              title="CAPEX cashflow offset added to per-item CAPEX CF offsets" 
                              type="number" 
                              min={0} 
                              style={{width: '100%', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: '4px', fontSize: 13}} 
                              value={c.capex_cashflow_offset_months || 0} 
                              onChange={e => updateOffset(i, 'capex_cashflow_offset_months', e.target.value)} 
                            />
                          </td>
                          {FISCAL_MONTHS.map(m => {
                            const v = (c.volumes?.[fiscalYear] || {})[m] || 0;
                            return (
                              <td key={m} style={{padding: '8px'}}>
                                <input 
                                  type="number" 
                                  style={{width: '100%', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: '4px', fontSize: 13}} 
                                  value={v} 
                                  onChange={e => updateMonth(i, m, e.target.value)} 
                                />
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {lob && combos.length === 0 && !loading && (
            <div className="alert alert--error" style={{marginTop: 20}}>
              No combinations found for {lob}. Please create combinations in the main page first.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

