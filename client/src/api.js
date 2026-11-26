import { supabase } from './supabase.js';
import {
  buildInitialLoanValues,
  applyPaymentToLoan,
  accruePeriodInterest,
  calculateAutoAccruals,
  getUpcomingInterestCuts,
  computePortfolioSummary,
  round2,
} from './loanMath.js';

const T_CLIENTS = 'prestamos_clients';
const T_LOANS = 'prestamos_loans';
const T_PAYMENTS = 'prestamos_payments';

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function handleError(error, fallback = 'Error al conectar con Supabase.') {
  if (!error) return;
  const msg = String(error.message || '');
  if (error.code === '42P01' || error.code === 'PGRST205' || msg.includes('schema cache')) {
    throw new Error(
      'Faltan crear las tablas en Supabase. Ejecuta supabase_schema.sql en el SQL Editor de tu proyecto Bla Sol.'
    );
  }
  throw new Error(msg || fallback);
}

function normalizeLoan(row) {
  if (!row) return row;
  const { prestamos_clients: joinedClient, ...rest } = row;
  return {
    ...rest,
    id: Number(rest.id),
    client_id: Number(rest.client_id),
    principal: Number(rest.principal || 0),
    interest_rate: Number(rest.interest_rate || 0),
    term_installments: Number(rest.term_installments || 1),
    installment_amount: Number(rest.installment_amount || 0),
    total_interest_expected: Number(rest.total_interest_expected || 0),
    total_payable: Number(rest.total_payable || 0),
    remaining_principal: Number(rest.remaining_principal || 0),
    pending_interest: Number(rest.pending_interest || 0),
    remaining_balance: Number(rest.remaining_balance || 0),
    ...(joinedClient
      ? {
          client_name: joinedClient.name,
          client_phone: joinedClient.phone || '',
        }
      : {}),
  };
}

function normalizePayment(row) {
  if (!row) return row;
  const { prestamos_loans: joinedLoan, ...rest } = row;
  return {
    ...rest,
    id: Number(rest.id),
    loan_id: Number(rest.loan_id),
    amount: Number(rest.amount || 0),
    applied_interest: Number(rest.applied_interest || 0),
    applied_principal: Number(rest.applied_principal || 0),
    balance_after: Number(rest.balance_after || 0),
    ...(joinedLoan ? { loan_type: joinedLoan.type } : {}),
  };
}

let syncInFlight = null;
let lastSyncAt = 0;

async function syncAutomaticInterests(force = false) {
  const now = Date.now();
  if (!force && syncInFlight) return syncInFlight;
  if (!force && now - lastSyncAt < 3000) return;

  syncInFlight = (async () => {
    const today = todayISO();
    const { data, error } = await supabase
      .from(T_LOANS)
      .select('*')
      .eq('type', 'sobre_saldo')
      .eq('status', 'activo')
      .not('next_interest_date', 'is', null);

    handleError(error);

    for (const rawLoan of data || []) {
      const loan = normalizeLoan(rawLoan);
      const auto = calculateAutoAccruals(loan, today);
      if (auto) {
        const { error: updErr } = await supabase
          .from(T_LOANS)
          .update({
            pending_interest: auto.next_pending_interest,
            remaining_balance: auto.next_remaining_balance,
            next_interest_date: auto.next_interest_date,
            total_interest_expected: round2(loan.total_interest_expected + auto.added_interest),
          })
          .eq('id', loan.id);
        handleError(updErr);
      }
    }
    lastSyncAt = Date.now();
  })();

  try {
    await syncInFlight;
  } finally {
    syncInFlight = null;
  }
}

async function fetchLoanWithClient(id) {
  const { data, error } = await supabase
    .from(T_LOANS)
    .select(`*, ${T_CLIENTS}(name, phone)`)
    .eq('id', id)
    .maybeSingle();
  handleError(error);
  return normalizeLoan(data);
}

export const api = {
  async getSummary() {
    await syncAutomaticInterests();
    const [loansRes, paymentsRes] = await Promise.all([
      supabase.from(T_LOANS).select('*'),
      supabase.from(T_PAYMENTS).select('*'),
    ]);
    handleError(loansRes.error);
    handleError(paymentsRes.error);

    const loans = (loansRes.data || []).map(normalizeLoan);
    const payments = (paymentsRes.data || []).map(normalizePayment);
    const upcomingCuts = getUpcomingInterestCuts(loans, todayISO(), 7);
    return {
      ...computePortfolioSummary(loans, payments),
      upcoming_cuts_count: upcomingCuts.length,
    };
  },

  async getUpcomingCuts() {
    await syncAutomaticInterests();
    const { data, error } = await supabase
      .from(T_LOANS)
      .select(`*, ${T_CLIENTS}(name, phone)`)
      .eq('type', 'sobre_saldo')
      .eq('status', 'activo');
    handleError(error);

    const loans = (data || []).map(normalizeLoan);
    return getUpcomingInterestCuts(loans, todayISO(), 7);
  },

  async getClients() {
    await syncAutomaticInterests();
    const [clientsRes, loansRes] = await Promise.all([
      supabase.from(T_CLIENTS).select('*').order('name', { ascending: true }),
      supabase.from(T_LOANS).select('client_id, principal, remaining_balance, status'),
    ]);
    handleError(clientsRes.error);
    handleError(loansRes.error);

    const loansByClient = new Map();
    for (const l of loansRes.data || []) {
      const cid = Number(l.client_id);
      if (!loansByClient.has(cid)) loansByClient.set(cid, []);
      loansByClient.get(cid).push(l);
    }

    return (clientsRes.data || []).map((c) => {
      const cid = Number(c.id);
      const cls = loansByClient.get(cid) || [];
      let total_debt = 0;
      let total_lent = 0;
      let active_loans = 0;
      let recovery_loans = 0;
      for (const l of cls) {
        total_lent += Number(l.principal || 0);
        if (l.status !== 'liquidado') total_debt += Number(l.remaining_balance || 0);
        if (l.status === 'activo') active_loans += 1;
        if (l.status === 'por_recuperar') recovery_loans += 1;
      }
      return {
        ...c,
        id: cid,
        loans_count: cls.length,
        total_debt: round2(total_debt),
        total_lent: round2(total_lent),
        active_loans,
        recovery_loans,
      };
    });
  },

  async getClientProfile(id) {
    await syncAutomaticInterests();
    const [clientRes, loansRes] = await Promise.all([
      supabase.from(T_CLIENTS).select('*').eq('id', id).maybeSingle(),
      supabase
        .from(T_LOANS)
        .select('*')
        .eq('client_id', id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false }),
    ]);
    handleError(clientRes.error);
    handleError(loansRes.error);

    if (!clientRes.data) {
      throw new Error('Cliente no encontrado.');
    }

    const loans = (loansRes.data || []).map(normalizeLoan);
    const loanIds = loans.map((l) => l.id);
    const loanTypeById = new Map(loans.map((l) => [l.id, l.type]));

    let payments = [];
    if (loanIds.length > 0) {
      const { data: payData, error: payErr } = await supabase
        .from(T_PAYMENTS)
        .select('*')
        .in('loan_id', loanIds)
        .order('payment_date', { ascending: false })
        .order('id', { ascending: false });
      handleError(payErr);
      payments = (payData || []).map((p) => ({
        ...normalizePayment(p),
        loan_type: loanTypeById.get(Number(p.loan_id)),
      }));
    }

    return {
      ...clientRes.data,
      id: Number(clientRes.data.id),
      summary: computePortfolioSummary(loans, payments),
      loans,
      payments,
    };
  },

  async createClient({ name, phone = '', notes = '' }) {
    if (!name || !name.trim()) {
      throw new Error('El nombre del cliente es obligatorio.');
    }
    const { data, error } = await supabase
      .from(T_CLIENTS)
      .insert({ name: name.trim(), phone: String(phone || '').trim(), notes: String(notes || '').trim() })
      .select('*')
      .single();
    handleError(error);
    return { ...data, id: Number(data.id) };
  },

  async updateClient(id, { name, phone = '', notes = '' }) {
    if (!name || !name.trim()) {
      throw new Error('El nombre del cliente es obligatorio.');
    }
    const { data, error } = await supabase
      .from(T_CLIENTS)
      .update({ name: name.trim(), phone: String(phone || '').trim(), notes: String(notes || '').trim() })
      .eq('id', id)
      .select('*')
      .maybeSingle();
    handleError(error);
    if (!data) throw new Error('Cliente no encontrado.');
    return { ...data, id: Number(data.id) };
  },

  async deleteClient(id) {
    const { count, error: countErr } = await supabase
      .from(T_LOANS)
      .select('id', { count: 'exact', head: true })
      .eq('client_id', id);
    handleError(countErr);

    if ((count || 0) > 0) {
      throw new Error('No puedes eliminar un cliente que tiene préstamos registrados.');
    }

    const { error } = await supabase.from(T_CLIENTS).delete().eq('id', id);
    handleError(error);
    return { ok: true };
  },

  async getLoans(status = 'todos') {
    await syncAutomaticInterests();
    let query = supabase
      .from(T_LOANS)
      .select(`*, ${T_CLIENTS}(name, phone)`)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (status && status !== 'todos') {
      query = query.eq('status', status);
    }

    const { data, error } = await query;
    handleError(error);
    return (data || []).map(normalizeLoan);
  },

  async getLoanDetail(id) {
    await syncAutomaticInterests();
    const [loan, payRes] = await Promise.all([
      fetchLoanWithClient(id),
      supabase
        .from(T_PAYMENTS)
        .select('*')
        .eq('loan_id', id)
        .order('payment_date', { ascending: false })
        .order('id', { ascending: false }),
    ]);

    if (!loan) {
      throw new Error('Préstamo no encontrado.');
    }
    handleError(payRes.error);

    return {
      ...loan,
      payments: (payRes.data || []).map(normalizePayment),
    };
  },

  async createLoan(payload) {
    const {
      client_id,
      client_name,
      client_phone = '',
      start_date = todayISO(),
      notes = '',
      ...loanInput
    } = payload;

    let resolvedClientId = client_id ? Number(client_id) : null;
    if (!resolvedClientId) {
      if (!client_name || !client_name.trim()) {
        throw new Error('Debes seleccionar un cliente.');
      }
      const trimmedName = client_name.trim();
      const { data: existingClients, error: findErr } = await supabase
        .from(T_CLIENTS)
        .select('id, name')
        .ilike('name', trimmedName);
      handleError(findErr);

      const exact = (existingClients || []).find(
        (c) => c.name.trim().toLowerCase() === trimmedName.toLowerCase()
      );
      if (exact) {
        resolvedClientId = Number(exact.id);
      } else {
        const created = await api.createClient({ name: trimmedName, phone: client_phone });
        resolvedClientId = created.id;
      }
    }

    const calc = buildInitialLoanValues({ ...loanInput, start_date });
    const { data, error } = await supabase
      .from(T_LOANS)
      .insert({
        client_id: resolvedClientId,
        type: calc.type,
        principal: calc.principal,
        interest_rate: calc.interest_rate,
        term_installments: calc.term_installments,
        frequency: calc.frequency,
        installment_amount: calc.installment_amount,
        total_interest_expected: calc.total_interest_expected,
        total_payable: calc.total_payable,
        remaining_principal: calc.remaining_principal,
        pending_interest: calc.pending_interest,
        remaining_balance: calc.remaining_balance,
        status: 'activo',
        start_date,
        next_interest_date: calc.next_interest_date,
        notes: String(notes || '').trim(),
      })
      .select(`*, ${T_CLIENTS}(name, phone)`)
      .single();
    handleError(error);

    return normalizeLoan(data);
  },

  async registerPayment(loanId, { amount, payment_date = todayISO(), notes = '' }) {
    await syncAutomaticInterests(true);
    const { data: rawLoan, error: fetchErr } = await supabase
      .from(T_LOANS)
      .select('*')
      .eq('id', loanId)
      .maybeSingle();
    handleError(fetchErr);
    if (!rawLoan) throw new Error('Préstamo no encontrado.');

    const loan = normalizeLoan(rawLoan);
    const calc = applyPaymentToLoan(loan, amount);

    const { error: insErr } = await supabase.from(T_PAYMENTS).insert({
      loan_id: loan.id,
      amount: round2(amount),
      applied_interest: calc.applied_interest,
      applied_principal: calc.applied_principal,
      balance_after: calc.balance_after,
      payment_date,
      notes: String(notes || '').trim(),
    });
    handleError(insErr);

    const { error: updErr } = await supabase
      .from(T_LOANS)
      .update({
        remaining_principal: calc.next_remaining_principal,
        pending_interest: calc.next_pending_interest,
        remaining_balance: calc.next_remaining_balance,
        status: calc.next_status,
      })
      .eq('id', loan.id);
    handleError(updErr);

    const [updatedLoan, payRes] = await Promise.all([
      fetchLoanWithClient(loan.id),
      supabase
        .from(T_PAYMENTS)
        .select('*')
        .eq('loan_id', loan.id)
        .order('payment_date', { ascending: false })
        .order('id', { ascending: false }),
    ]);
    handleError(payRes.error);

    return {
      loan: updatedLoan,
      payments: (payRes.data || []).map(normalizePayment),
    };
  },

  async accrueInterest(loanId) {
    const { data: rawLoan, error: fetchErr } = await supabase
      .from(T_LOANS)
      .select('*')
      .eq('id', loanId)
      .maybeSingle();
    handleError(fetchErr);
    if (!rawLoan) throw new Error('Préstamo no encontrado.');

    const loan = normalizeLoan(rawLoan);
    const accrued = accruePeriodInterest(loan);

    const { error: updErr } = await supabase
      .from(T_LOANS)
      .update({
        pending_interest: accrued.next_pending_interest,
        remaining_balance: accrued.next_remaining_balance,
        next_interest_date: accrued.next_interest_date,
        total_interest_expected: round2(loan.total_interest_expected + accrued.added_interest),
      })
      .eq('id', loan.id);
    handleError(updErr);

    return fetchLoanWithClient(loan.id);
  },

  async updateStatus(loanId, { status, residual_balance, notes }) {
    const { data: rawLoan, error: fetchErr } = await supabase
      .from(T_LOANS)
      .select('*')
      .eq('id', loanId)
      .maybeSingle();
    handleError(fetchErr);
    if (!rawLoan) throw new Error('Préstamo no encontrado.');

    const loan = normalizeLoan(rawLoan);
    if (!['activo', 'por_recuperar', 'liquidado'].includes(status)) {
      throw new Error('Estado inválido.');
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

    const { error: updErr } = await supabase
      .from(T_LOANS)
      .update({
        status,
        remaining_balance: nextBalance,
        remaining_principal: nextPrincipal,
        pending_interest: nextPendingInterest,
        notes: nextNotes,
      })
      .eq('id', loan.id);
    handleError(updErr);

    return fetchLoanWithClient(loan.id);
  },

  async updateLoan(loanId, payload) {
    const { data: rawLoan, error: fetchErr } = await supabase
      .from(T_LOANS)
      .select('*')
      .eq('id', loanId)
      .maybeSingle();
    handleError(fetchErr);
    if (!rawLoan) throw new Error('Préstamo no encontrado.');

    const loan = normalizeLoan(rawLoan);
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
    } = payload;

    if (!['activo', 'por_recuperar', 'liquidado'].includes(status)) {
      throw new Error('Estado inválido.');
    }
    if (!['semanal', 'quincenal', 'mensual'].includes(frequency)) {
      throw new Error('Frecuencia inválida.');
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

    const cleanNextInterestDate = loan.type === 'sobre_saldo' ? next_interest_date || null : null;

    const { error: updErr } = await supabase
      .from(T_LOANS)
      .update({
        principal: round2(Math.max(0, Number(principal))),
        interest_rate: round2(Math.max(0, Number(interest_rate))),
        frequency,
        term_installments: Math.max(1, parseInt(term_installments, 10)),
        installment_amount: round2(Math.max(0, Number(installment_amount))),
        remaining_principal: nextPrincipal,
        pending_interest: nextInterest,
        remaining_balance: nextBalance,
        status,
        start_date,
        next_interest_date: cleanNextInterestDate,
        notes: String(notes || '').trim(),
      })
      .eq('id', loan.id);
    handleError(updErr);

    return fetchLoanWithClient(loan.id);
  },

  async deleteLoan(loanId) {
    const { error } = await supabase.from(T_LOANS).delete().eq('id', loanId);
    handleError(error);
    return { ok: true };
  },

  async deletePayment(paymentId) {
    const { data: rawPayment, error: payErr } = await supabase
      .from(T_PAYMENTS)
      .select('*')
      .eq('id', paymentId)
      .maybeSingle();
    handleError(payErr);
    if (!rawPayment) throw new Error('Abono no encontrado.');

    const payment = normalizePayment(rawPayment);
    const { data: rawLoan, error: loanErr } = await supabase
      .from(T_LOANS)
      .select('*')
      .eq('id', payment.loan_id)
      .maybeSingle();
    handleError(loanErr);
    if (!rawLoan) throw new Error('Préstamo asociado no encontrado.');

    const loan = normalizeLoan(rawLoan);
    const restoredPrincipal = round2(loan.remaining_principal + payment.applied_principal);
    const restoredInterest = round2(loan.pending_interest + payment.applied_interest);
    const restoredBalance = round2(loan.remaining_balance + payment.amount);
    const restoredStatus = loan.status === 'liquidado' ? 'activo' : loan.status;

    const { error: delErr } = await supabase.from(T_PAYMENTS).delete().eq('id', payment.id);
    handleError(delErr);

    const { error: updErr } = await supabase
      .from(T_LOANS)
      .update({
        remaining_principal: restoredPrincipal,
        pending_interest: restoredInterest,
        remaining_balance: restoredBalance,
        status: restoredStatus,
      })
      .eq('id', loan.id);
    handleError(updErr);

    return { ok: true };
  },
};

export function formatMoney(value) {
  const num = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
  return `C$ ${num}`;
}
