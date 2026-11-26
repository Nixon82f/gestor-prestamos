import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addPeriodToDate } from './loanMath.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, '..', 'prestamos.db');

export function openDatabase(dbPath = DB_PATH) {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS loans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('sobre_saldo', 'directo')),
      principal REAL NOT NULL,
      interest_rate REAL NOT NULL DEFAULT 0,
      term_installments INTEGER NOT NULL DEFAULT 1,
      frequency TEXT NOT NULL DEFAULT 'mensual' CHECK (frequency IN ('semanal', 'quincenal', 'mensual')),
      installment_amount REAL NOT NULL DEFAULT 0,
      total_interest_expected REAL NOT NULL DEFAULT 0,
      total_payable REAL NOT NULL,
      remaining_principal REAL NOT NULL,
      pending_interest REAL NOT NULL DEFAULT 0,
      remaining_balance REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'activo' CHECK (status IN ('activo', 'por_recuperar', 'liquidado')),
      start_date TEXT NOT NULL,
      next_interest_date TEXT DEFAULT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      applied_interest REAL NOT NULL DEFAULT 0,
      applied_principal REAL NOT NULL DEFAULT 0,
      balance_after REAL NOT NULL,
      payment_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe migration for existing databases without next_interest_date
  const cols = db.prepare('PRAGMA table_info(loans)').all();
  const hasNextInterestDate = cols.some((c) => c.name === 'next_interest_date');
  if (!hasNextInterestDate) {
    db.exec('ALTER TABLE loans ADD COLUMN next_interest_date TEXT DEFAULT NULL;');
    const existing = db.prepare("SELECT id, start_date, frequency FROM loans WHERE type = 'sobre_saldo'").all();
    const upd = db.prepare('UPDATE loans SET next_interest_date = ? WHERE id = ?');
    for (const row of existing) {
      upd.run(addPeriodToDate(row.start_date, row.frequency), row.id);
    }
  }

  return db;
}
