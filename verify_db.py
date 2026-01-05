#!/usr/bin/env python3
"""
Script to verify LOB data in PostgreSQL database.
Run this script to check if data was actually saved to the database.
"""

import sys
import os
from pathlib import Path

# Add backend to path
backend_dir = Path(__file__).parent / 'backend'
sys.path.insert(0, str(backend_dir.parent))

from backend.db_connection import get_db_connection
import json

def verify_lobs():
    """Verify all LOBs in PostgreSQL database."""
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        
        # Get all LOBs
        cur.execute('''
            SELECT lob, fiscal_year, updated_at, LENGTH(data) as data_size
            FROM lob_snapshots
            ORDER BY lob, fiscal_year, updated_at DESC
        ''')
        
        rows = cur.fetchall()
        conn.close()
        
        if not rows:
            print("❌ No LOB data found in PostgreSQL database.")
            print("\nThis could mean:")
            print("1. Data was only saved to SQLite (local cache)")
            print("2. PostgreSQL connection failed during save")
            print("3. Database table doesn't exist")
            return False
        
        print(f"✅ Found {len(rows)} LOB snapshot(s) in PostgreSQL database:\n")
        print("-" * 80)
        print(f"{'LOB':<15} {'Fiscal Year':<15} {'Updated At':<25} {'Data Size':<10}")
        print("-" * 80)
        
        for row in rows:
            lob = row[0] or 'N/A'
            fy = row[1] or 'N/A'
            updated = row[2].strftime('%Y-%m-%d %H:%M:%S') if row[2] else 'N/A'
            size = f"{row[3]:,} bytes" if row[3] else 'N/A'
            print(f"{lob:<15} {fy:<15} {updated:<25} {size:<10}")
        
        print("-" * 80)
        
        # Get summary for each unique LOB
        print("\n📊 Summary by LOB:")
        print("-" * 80)
        
        lobs_seen = set()
        for row in rows:
            lob = row[0]
            if lob and lob not in lobs_seen:
                lobs_seen.add(lob)
                try:
                    conn2 = get_db_connection()
                    cur2 = conn2.cursor()
                    cur2.execute(
                        'SELECT data FROM lob_snapshots WHERE lob=%s ORDER BY updated_at DESC LIMIT 1',
                        (lob,)
                    )
                    data_row = cur2.fetchone()
                    conn2.close()
                    
                    if data_row:
                        data_obj = json.loads(data_row[0])
                        combos = data_obj.get('combos', [])
                        rates = data_obj.get('rates', {})
                        opex_items = data_obj.get('opex_items', [])
                        capex_items = data_obj.get('capex_items', [])
                        
                        print(f"\n{lob}:")
                        print(f"  - Combinations: {len(combos)}")
                        print(f"  - Rates defined: {len(rates)}")
                        print(f"  - OPEX items: {len(opex_items)}")
                        print(f"  - CAPEX items: {len(capex_items)}")
                        print(f"  - Fiscal Year: {data_obj.get('fiscal_year', 'N/A')}")
                except Exception as e:
                    print(f"\n{lob}: Error reading data - {e}")
        
        print("\n" + "=" * 80)
        print("✅ Verification complete! Data is saved in PostgreSQL database.")
        return True
        
    except Exception as e:
        print(f"❌ Error connecting to PostgreSQL database: {e}")
        print("\nPlease check:")
        print("1. PostgreSQL is running")
        print("2. .env file exists with correct DB_PASSWORD")
        print("3. Database 'budget_working' exists")
        print("4. Table 'lob_snapshots' exists (run create_tables.sql if needed)")
        return False

if __name__ == '__main__':
    print("=" * 80)
    print("PostgreSQL Database Verification")
    print("=" * 80)
    print()
    
    success = verify_lobs()
    
    sys.exit(0 if success else 1)

