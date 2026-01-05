-- PostgreSQL schema for Budget Working
-- Run this script via `psql` or through setup_database.py

CREATE TABLE IF NOT EXISTS lob_snapshots (
    id SERIAL PRIMARY KEY,
    lob VARCHAR(255) NOT NULL,
    fiscal_year VARCHAR(50),
    data TEXT NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(lob, fiscal_year)
);

CREATE INDEX IF NOT EXISTS idx_lob_snapshots_lob_fiscal_year
    ON lob_snapshots(lob, fiscal_year);

CREATE TABLE IF NOT EXISTS calculation_runs (
    id SERIAL PRIMARY KEY,
    lob VARCHAR(255) NOT NULL,
    fiscal_year VARCHAR(50),
    input_payload JSONB NOT NULL,
    result_data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_calculation_runs_lob_fy
    ON calculation_runs(lob, fiscal_year);

-- LOB tables (Line Item + monthly columns)
DO $$
DECLARE
    lob TEXT;
    table_name TEXT;
    lobs TEXT[] := ARRAY['FTTH', 'Small_Cell', 'SDU', 'Dark_Fiber', 'OHFC', 'Active', 'Co_Build'];
BEGIN
    FOREACH lob IN ARRAY lobs LOOP
        table_name := format('"%s"', lob);
        EXECUTE format($sql$
            CREATE TABLE IF NOT EXISTS %s (
                Line_Item VARCHAR(255) PRIMARY KEY,
                Apr NUMERIC(15,2) DEFAULT 0,
                May NUMERIC(15,2) DEFAULT 0,
                Jun NUMERIC(15,2) DEFAULT 0,
                Jul NUMERIC(15,2) DEFAULT 0,
                Aug NUMERIC(15,2) DEFAULT 0,
                Sep NUMERIC(15,2) DEFAULT 0,
                Oct NUMERIC(15,2) DEFAULT 0,
                Nov NUMERIC(15,2) DEFAULT 0,
                Dec NUMERIC(15,2) DEFAULT 0,
                Jan NUMERIC(15,2) DEFAULT 0,
                Feb NUMERIC(15,2) DEFAULT 0,
                Mar NUMERIC(15,2) DEFAULT 0,
                Year_Total NUMERIC(15,2) DEFAULT 0
            )
        $sql$, table_name);
    END LOOP;
END $$;

