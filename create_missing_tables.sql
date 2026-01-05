-- Create missing LOB tables (specifically Co_Build)
-- Run this in your PostgreSQL database: \c ce_fresh_budget then \i create_missing_tables.sql

CREATE TABLE IF NOT EXISTS "Co_Build" (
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
);

CREATE INDEX IF NOT EXISTS idx_co_build_line_item ON "Co_Build"(Line_Item);

