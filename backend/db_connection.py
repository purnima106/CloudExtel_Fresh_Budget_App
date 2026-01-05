"""
Database Connection Module
Reusable template for connecting to PostgreSQL database

Usage in your application:
    from db_connection import get_db_connection

    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute('SELECT * FROM "table_name"')
    rows = cur.fetchall()
    conn.close()
"""

from __future__ import annotations

import os
from pathlib import Path

import psycopg2
from dotenv import load_dotenv
from psycopg2.extras import RealDictCursor

# Load .env from project root (parent of backend directory)
backend_dir = Path(__file__).parent
project_root = backend_dir.parent
env_path = project_root / '.env'
load_dotenv(dotenv_path=env_path)

# Environment configuration
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "5432")
DB_NAME = os.getenv("DB_NAME", "ce_fresh_budget")
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD", "postgres")


def get_db_connection() -> psycopg2.extensions.connection:
    """
    Get a PostgreSQL database connection.

    Returns:
        psycopg2.connection: Database connection object.

    Raises:
        psycopg2.OperationalError: If connection fails.
    """
    return psycopg2.connect(
        host=DB_HOST,
        port=DB_PORT,
        database=DB_NAME,
        user=DB_USER,
        password=DB_PASSWORD,
    )


def get_db_cursor(
    connection: psycopg2.extensions.connection | None = None, dict_cursor: bool = False
) -> tuple[psycopg2.extensions.connection, psycopg2.extensions.cursor]:
    """
    Get database cursor.

    Args:
        connection: Optional existing connection.
        dict_cursor: If True, returns RealDictCursor (rows as dicts).

    Returns:
        tuple: (connection, cursor)
    """
    if connection is None:
        connection = get_db_connection()

    if dict_cursor:
        cursor = connection.cursor(cursor_factory=RealDictCursor)
    else:
        cursor = connection.cursor()

    return connection, cursor


if __name__ == "__main__":  # pragma: no cover
    try:
        conn = get_db_connection()
        print("✓ Successfully connected to database")

        cur = conn.cursor()
        cur.execute("SELECT version();")
        version = cur.fetchone()
        print(f"PostgreSQL version: {version[0]}")

        cur_dict = conn.cursor(cursor_factory=RealDictCursor)
        cur_dict.execute(
            "SELECT current_database() as db_name, current_user as user_name;"
        )
        info = cur_dict.fetchone()
        print(f"Database: {info['db_name']}, User: {info['user_name']}")

        conn.close()
        print("✓ Connection closed")

    except psycopg2.OperationalError as exc:  # pragma: no cover
        print(f"✗ Connection failed: {exc}")
        print("\nPlease check:")
        print("1. PostgreSQL is running")
        print("2. Environment variables are set correctly")
        print("3. Credentials are valid")

