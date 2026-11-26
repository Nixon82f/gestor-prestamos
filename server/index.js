import express from 'express';
import cors from 'cors';
import { openDatabase } from './db.js';
import {
  buildInitialLoanValues,
  applyPaymentToLoan,
  accruePeriodInterest,
  calculateAutoAccruals,
  getUpcomingInterestCuts,
  computePortfolioSummary,
  round2,
} from './loanMath.js';

const app = express();
const PORT = process.env.PORT || 3001;
const db = openDatabase();

app.use(cors());
app.use(express.json());

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Automatically accrues due interest for all active 'sobre_saldo' loans.
 */
function syncAutomaticInterests() {
  const today = todayISO();
  const activeOverBalance = db
    .prepare("SELECT * FROM loans WHERE type = 'sobre_saldo' AND status = 'activo' AND next_interest_date IS NOT NULL")
    .all();

  const updateStmt = db.prepare(`
    UPDATE loans
    SET pending_interest = ?, remaining_balance = ?, next_interest_date = ?, total_interest_expected = total_interest_expected + ?
    WHERE id = ?
  `);

  for (const loan of activeOverBalance) {
    const auto = calculateAutoAccruals(loan, today);
    if (auto) {
      updateStmt.run(
        auto.next_pending_interest,
        auto.next_remaining_balance,
        auto.next_interest_date,
        auto.added_interest,
        loan.id
      );
    }
  }
}

// Dashboard summary
app.get('/api/summary', (_req, res) => {
  syncAutomaticInterests();
  const loans = db.prepare('SELECT * FROM loans').all();
  const payments = db.prepare('SELECT * FROM payments').all();
  const upcomingCuts = getUpcomingInterestCuts(loans, todayISO(), 7);
  res.json({
    ...computePortfolioSummary(loans, payments),
    upcoming_cuts_count: upcomingCuts.length,
  });
});

// Upcoming interest cuts in the next 7 days
app.get('/api/upcoming-cuts', (_req, res) => {
  syncAutomaticInterests();
  const loans = db
    .prepare(
      `SELECT l.*, c.name AS client_name, c.phone AS client_phone
       FROM loans l
       JOIN clients c ON c.id = l.client_id
       WHERE l.type = 'sobre_saldo' AND l.status = 'activo'`
    )
    .all();
  res.json(getUpcomingInterestCuts(loans, todayISO(), 7));
});

// Clients with aggregated portfolio metrics
app.get('/api/clients', (_req, res) => {
  syncAutomaticInterests();
  const clients = db
    .prepare(
      `SELECT c.*,
              COUNT(l.id) AS loans_count,
              COALESCE(SUM(CASE WHEN l.status != 'liquidado' THEN l.remaining_balance ELSE 0 END), 0) AS total_debt,
              COALESCE(SUM(l.principal), 0) AS total_lent,
              COALESCE(SUM(CASE WHEN l.status = 'activo' THEN 1 ELSE 0 END), 0) AS active_loans,
              COALESCE(SUM(CASE WHEN l.status = 'por_recuperar' THEN 1 ELSE 0 END), 0) AS recovery_loans
       FROM clients c
       LEFT JOIN loans l ON l.client_id = c.id
       GROUP BY c.id
       ORDER BY c.name ASC`
    )
    .all();
  res.json(clients);
});

// Client profile detail
app.get('/api/clients/:id', (req, res) => {
  syncAutomaticInterests();
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  if (!client) {
    return res.status(404).json({ error: 'Cliente no encontrado.' });
  }
  const loans = db
    .prepare('SELECT * FROM loans WHERE client_id = ? ORDER BY created_at DESC, id DESC')
    .all(req.params.id);
  const payments = db
    .prepare(
      `SELECT p.*, l.type AS loan_type
       FROM payments p
       JOIN loans l ON l.id = p.loan_id
       WHERE l.client_id = ?
       ORDER BY p.payment_date DESC, p.id DESC`
    )
    .all(req.params.id);

  res.json({
    ...client,
    summary: computePortfolioSummary(loans, payments),
    loans,
    payments,
  });
});

app.post('/api/clients', (req, res) => {
  const { name, phone = '', notes = '' } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'El nombre del cliente es obligatorio.' });
  }
  const stmt = db.prepare('INSERT INTO clients (name, phone, notes) VALUES (?, ?, ?)');
  const result = stmt.run(name.trim(), phone.trim(), notes.trim());
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(client);
});

app.put('/api/clients/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Cliente no encontrado.' });
  }
  const { name, phone = '', notes = '' } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'El nombre del cliente es obligatorio.' });
  }
  db.prepare('UPDATE clients SET name = ?, phone = ?, notes = ? WHERE id = ?').run(
    name.trim(),
    phone.trim(),
    notes.trim(),
    req.params.id
  );
  const updated = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
  res.json(updated);
});

app.delete('/api/clients/:id', (req, res) => {
  const loansCount = db.prepare('SELECT COUNT(*) AS cnt FROM loans WHERE client_id = ?').get(req.params.id);
  if (loansCount.cnt > 0) {
    return res.status(400).json({ error: 'No puedes eliminar un cliente que tiene préstamos registrados.' });
  }
  const result = db.prepare('DELETE FROM clients WHERE id = ?').run(req.params.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Cliente no encontrado.' });
  }
  res.json({ ok: true });
});

// Loans
app.get('/api/loans', (req, res) => {
  syncAutomaticInterests();
  const { status } = req.query;
  let query = `
    SELECT l.*, c.name AS client_name, c.phone AS client_phone
    FROM loans l
    JOIN clients c ON c.id = l.client_id
  `;
  const params = [];
  if (status && status !== 'todos') {
    query += ' WHERE l.status = ?';
    params.push(status);
  }
  query += ' ORDER BY l.created_at DESC, l.id DESC';

  const loans = db.prepare(query).all(...params);
  res.json(loans);
});

app.get('/api/loans/:id', (req, res) => {
  syncAutomaticInterests();
  const loan = db
    .prepare(
      `SELECT l.*, c.name AS client_name, c.phone AS client_phone
       FROM loans l
       JOIN clients c ON c.id = l.client_id
       WHERE l.id = ?`
    )
    .get(req.params.id);

  if (!loan) {
    return res.status(404).json({ error: 'Préstamo no encontrado.' });
  }

  const payments = db
    .prepare('SELECT * FROM payments WHERE loan_id = ? ORDER BY payment_date DESC, id DESC')
    .all(req.params.id);

  res.json({ ...loan, payments });
});

app.post('/api/loans', (req, res) => {
  try {
    const {
      client_id,
      client_name,
      client_phone = '',
      start_date = todayISO(),
      notes = '',
      ...loanInput
    } = req.body;

    let resolvedClientId = client_id;
    if (!resolvedClientId) {
      if (!client_name || !client_name.trim()) {
        return res.status(400).json({ error: 'Debes seleccionar un cliente.' });
      }
      const existing = db
        .prepare('SELECT id FROM clients WHERE LOWER(name) = LOWER(?)')
        .get(client_name.trim());
      if (existing) {
        resolvedClientId = existing.id;
      } else {
        const created = db
          .prepare('INSERT INTO clients (name, phone) VALUES (?, ?)')
          .run(client_name.trim(), client_phone.trim());
        resolvedClientId = created.lastInsertRowid;
      }
    }

    const calc = buildInitialLoanValues({ ...loanInput, start_date });
    const stmt = db.prepare(`
      INSERT INTO loans (
        client_id, type, principal, interest_rate, term_installments, frequency,
        installment_amount, total_interest_expected, total_payable,
        remaining_principal, pending_interest, remaining_balance,
        status, start_date, next_interest_date, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'activo', ?, ?, ?)
    `);

    const info = stmt.run(
      resolvedClientId,
      calc.type,
      calc.principal,
      calc.interest_rate,
      calc.term_installments,
      calc.frequency,
      calc.installment_amount,
      calc.total_interest_expected,
      calc.total_payable,
      calc.remaining_principal,
      calc.pending_interest,
      calc.remaining_balance,
      start_date,
      calc.next_interest_date,
      notes.trim()
    );

    const createdLoan = db
      .prepare(
        `SELECT l.*, c.name AS client_name, c.phone AS client_phone
         FROM loans l JOIN clients c ON c.id = l.client_id WHERE l.id = ?`
      )
      .get(info.lastInsertRowid);

    res.status(201).json(createdLoan);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Register a payment
app.post('/api/loans/:id/payments', (req, res) => {
  try {
    syncAutomaticInterests();
    const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
    if (!loan) {
      return res.status(404).json({ error: 'Préstamo no encontrado.' });
    }

    const { amount, payment_date = todayISO(), notes = '' } = req.body;
    const calc = applyPaymentToLoan(loan, amount);

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO payments (loan_id, amount, applied_interest, applied_principal, balance_after, payment_date, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        loan.id,
        round2(amount),
        calc.applied_interest,
        calc.applied_principal,
        calc.balance_after,
        payment_date,
        notes.trim()
      );

      db.prepare(`
        UPDATE loans
        SET remaining_principal = ?, pending_interest = ?, remaining_balance = ?, status = ?
        WHERE id = ?
      `).run(
        calc.next_remaining_principal,
        calc.next_pending_interest,
        calc.next_remaining_balance,
        calc.next_status,
        loan.id
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const updated = db
      .prepare(
        `SELECT l.*, c.name AS client_name, c.phone AS client_phone
         FROM loans l JOIN clients c ON c.id = l.client_id WHERE l.id = ?`
      )
      .get(loan.id);
    const payments = db
      .prepare('SELECT * FROM payments WHERE loan_id = ? ORDER BY payment_date DESC, id DESC')
      .all(loan.id);

    res.status(201).json({ loan: updated, payments });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Optional early accrue for 'sobre_saldo'
app.post('/api/loans/:id/accrue', (req, res) => {
  try {
    const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
    if (!loan) {
      return res.status(404).json({ error: 'Préstamo no encontrado.' });
    }

    const accrued = accruePeriodInterest(loan);
    db.prepare(`
      UPDATE loans
      SET pending_interest = ?, remaining_balance = ?, next_interest_date = ?, total_interest_expected = total_interest_expected + ?
      WHERE id = ?
    `).run(
      accrued.next_pending_interest,
      accrued.next_remaining_balance,
      accrued.next_interest_date,
      accrued.added_interest,
      loan.id
    );

    const updated = db
      .prepare(
        `SELECT l.*, c.name AS client_name, c.phone AS client_phone
         FROM loans l JOIN clients c ON c.id = l.client_id WHERE l.id = ?`
      )
      .get(loan.id);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Update loan status
app.patch('/api/loans/:id/status', (req, res) => {
  try {
    const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
    if (!loan) {
      return res.status(404).json({ error: 'Préstamo no encontrado.' });
    }

    const { status, residual_balance, notes } = req.body;
    if (!['activo', 'por_recuperar', 'liquidado'].includes(status)) {
      return res.status(400).json({ error: 'Estado inválido.' });
    }

    let nextBalance = loan.remaining_balance;
    let nextPrincipal = loan.remaining_principal;
    let nextPendingInterest = loan.pending_interest;

    if (status === 'por_recuperar' && residual_balance !== undefined && residual_balance !== '') {
      const agreed = round2(Math.max(0, Number(residual_balance)));
      nextBalance = agreed;
      nextPrincipal = agreed;
      nextPendingInterest = 0;
    } else if (status === 'liquidado') {
      nextBalance = 0;
      nextPrincipal = 0;
      nextPendingInterest = 0;
    }

    const nextNotes = notes !== undefined ? String(notes).trim() : loan.notes;

    db.prepare(`
      UPDATE loans
      SET status = ?, remaining_balance = ?, remaining_principal = ?, pending_interest = ?, notes = ?
      WHERE id = ?
    `).run(status, nextBalance, nextPrincipal, nextPendingInterest, nextNotes, loan.id);

    const updated = db
      .prepare(
        `SELECT l.*, c.name AS client_name, c.phone AS client_phone
         FROM loans l JOIN clients c ON c.id = l.client_id WHERE l.id = ?`
      )
      .get(loan.id);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/loans/:id', (req, res) => {
  const result = db.prepare('DELETE FROM loans WHERE id = ?').run(req.params.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Préstamo no encontrado.' });
  }
  res.json({ ok: true });
});

// Edit loan fields (amounts, rate, frequency, next_interest_date, status, notes)
app.put('/api/loans/:id', (req, res) => {
  try {
    const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
    if (!loan) {
      return res.status(404).json({ error: 'Préstamo no encontrado.' });
    }

    const {
      principal = loan.principal,
      interest_rate = loan.interest_rate,
      frequency = loan.frequency,
      term_installments = loan.term_installments,
      installment_amount = loan.installment_amount,
      remaining_principal = loan.remaining_principal,
      pending_interest = loan.pending_interest,
      remaining_balance,
      status = loan.status,
      start_date = loan.start_date,
      next_interest_date = loan.next_interest_date,
      notes = loan.notes,
    } = req.body;

    if (!['activo', 'por_recuperar', 'liquidado'].includes(status)) {
      return res.status(400).json({ error: 'Estado inválido.' });
    }
    if (!['semanal', 'quincenal', 'mensual'].includes(frequency)) {
      return res.status(400).json({ error: 'Frecuencia inválida.' });
    }

    const nextPrincipal = round2(Math.max(0, Number(remaining_principal)));
    const nextInterest = round2(Math.max(0, Number(pending_interest)));
    let nextBalance;
    if (loan.type === 'sobre_saldo' && status === 'activo') {
      nextBalance = round2(nextPrincipal + nextInterest);
    } else if (remaining_balance !== undefined && remaining_balance !== '') {
      nextBalance = round2(Math.max(0, Number(remaining_balance)));
    } else {
      nextBalance = round2(nextPrincipal + nextInterest);
    }

    const cleanNextInterestDate =
      loan.type === 'sobre_saldo' ? (next_interest_date || null) : null;

    db.prepare(`
      UPDATE loans
      SET principal = ?, interest_rate = ?, frequency = ?, term_installments = ?,
          installment_amount = ?, remaining_principal = ?, pending_interest = ?,
          remaining_balance = ?, status = ?, start_date = ?, next_interest_date = ?, notes = ?
      WHERE id = ?
    `).run(
      round2(Math.max(0, Number(principal))),
      round2(Math.max(0, Number(interest_rate))),
      frequency,
      Math.max(1, parseInt(term_installments, 10)),
      round2(Math.max(0, Number(installment_amount))),
      nextPrincipal,
      nextInterest,
      nextBalance,
      status,
      start_date,
      cleanNextInterestDate,
      String(notes || '').trim(),
      loan.id
    );

    const updated = db
      .prepare(
        `SELECT l.*, c.name AS client_name, c.phone AS client_phone
         FROM loans l JOIN clients c ON c.id = l.client_id WHERE l.id = ?`
      )
      .get(loan.id);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Revert / delete an erroneous payment and restore loan balance
app.delete('/api/payments/:paymentId', (req, res) => {
  try {
    const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(req.params.paymentId);
    if (!payment) {
      return res.status(404).json({ error: 'Abono no encontrado.' });
    }
    const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(payment.loan_id);
    if (!loan) {
      return res.status(404).json({ error: 'Préstamo asociado no encontrado.' });
    }

    const restoredPrincipal = round2(loan.remaining_principal + payment.applied_principal);
    const restoredInterest = round2(loan.pending_interest + payment.applied_interest);
    const restoredBalance = round2(loan.remaining_balance + payment.amount);
    const restoredStatus = loan.status === 'liquidado' ? 'activo' : loan.status;

    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM payments WHERE id = ?').run(payment.id);
      db.prepare(`
        UPDATE loans
        SET remaining_principal = ?, pending_interest = ?, remaining_balance = ?, status = ?
        WHERE id = ?
      `).run(restoredPrincipal, restoredInterest, restoredBalance, restoredStatus, loan.id);
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`API de Gestión de Préstamos escuchando en http://localhost:${PORT}`);
});
