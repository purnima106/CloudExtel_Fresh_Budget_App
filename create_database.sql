-- Create the database if it doesn't exist
-- Run this from psql connected to 'postgres' database

-- First, check if database exists
SELECT datname FROM pg_database WHERE datname = 'ce_fresh_budget';

-- If it doesn't exist, create it:
CREATE DATABASE ce_fresh_budget;

-- Then connect to the new database:
\c ce_fresh_budget

-- Then run the create_tables.sql file:
\i create_tables.sql

