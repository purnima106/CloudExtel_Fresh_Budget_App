"""
Provision PostgreSQL database and schema for Budget Working.

Usage:
    python setup_database.py

Requires:
    - psycopg2-binary
    - python-dotenv
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import psycopg2
from dotenv import load_dotenv

# Load .env from project root
root_env = Path(__file__).parent / '.env'
load_dotenv(dotenv_path=root_env)
# Also try loading from backend/.env if it exists
backend_env = Path(__file__).parent / 'backend' / '.env'
if backend_env.exists():
    load_dotenv(dotenv_path=backend_env, override=False)

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "5432")
DB_NAME = os.getenv("DB_NAME", "ce_fresh_budget")
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD")

if not DB_PASSWORD:
    print("DB_PASSWORD environment variable is required.")
    sys.exit(1)

ROOT = Path(__file__).parent
SCHEMA_FILE = ROOT / "create_tables.sql"


def ensure_database():
    conn = psycopg2.connect(
        host=DB_HOST,
        port=DB_PORT,
        database="postgres",
        user=DB_USER,
        password=DB_PASSWORD,
    )
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (DB_NAME,))
    if cur.fetchone():
        print(f"Database '{DB_NAME}' already exists.")
    else:
        cur.execute(f'CREATE DATABASE "{DB_NAME}"')
        print(f"Created database '{DB_NAME}'.")
    cur.close()
    conn.close()


def run_schema():
    if not SCHEMA_FILE.exists():
        raise FileNotFoundError(f"{SCHEMA_FILE} not found.")

    conn = psycopg2.connect(
        host=DB_HOST,
        port=DB_PORT,
        database=DB_NAME,
        user=DB_USER,
        password=DB_PASSWORD,
    )
    cur = conn.cursor()
    with SCHEMA_FILE.open("r", encoding="utf-8") as fh:
        cur.execute(fh.read())
    conn.commit()
    cur.close()
    conn.close()
    print("Schema applied successfully.")


def main():
    print("=" * 80)
    print("Budget Working PostgreSQL Setup")
    print("=" * 80)
    print(f"Host: {DB_HOST}")
    print(f"Port: {DB_PORT}")
    print(f"Database: {DB_NAME}")
    print(f"User: {DB_USER}")
    print("=" * 80)

    ensure_database()
    run_schema()
    print("=" * 80)
    print("Setup complete.")
    print("=" * 80)


if __name__ == "__main__":
    main()

