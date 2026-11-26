/**
 * Pure financial math helpers for loan creation, payment allocation,
 * automatic interest accrual, 7-day cutoff windows, and capital profitability.
 */

export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Adds one billing period ('semanal' | 'quincenal' | 'mensual') to a YYYY-MM-DD date string.
 */
export function addPeriodToDate(dateStr, frequency) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (frequency === 'semanal') {
    dt.setUTCDate(dt.getUTCDate() + 7);
  } else if (frequency === 'quincenal') {
    dt.setUTCDate(dt.getUTCDate() + 15);
  } else {
    dt.setUTCMonth(dt.getUTCMonth() + 1);
  }
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes days difference (target - base) in whole days using YYYY-MM-DD strings.
 */
export function diffDays(baseDateStr, targetDateStr) {
  const [by, bm, bd] = baseDateStr.split('-').map(Number);
  const [ty, tm, td] = targetDateStr.split('-').map(Number);
  const baseMs = Date.UTC(by, bm - 1, bd);
  const targetMs = Date.UTC(ty, tm - 1, td);
  return Math.round((targetMs - baseMs) / (1000 * 60 * 60 * 24));
}

export function buildInitialLoanValues(input) {
  const type = input.type;
  const principal = round2(input.principal);
  const interestRate = round2(input.interest_rate || 0);
  const termInstallments = Math.max(1, parseInt(input.term_installments || 1, 10));
  const frequency = input.frequency || 'mensual';
  const startDate = input.start_date || new Date().toISOString().slice(0, 10);

  if (principal <= 0) {
    throw new Error('El capital prestado debe ser mayor a 0.');
  }

  if (type === 'sobre_saldo') {
    const generateFirst = input.generate_first_interest === true;
    const firstInterest = generateFirst ? round2(principal * (interestRate / 100)) : 0;
    const nextInterestDate = addPeriodToDate(startDate, frequency);
    const agreedPayment = round2(Math.max(0, Number(input.installment_amount || 0)));
    return {
      type,
      principal,
      interest_rate: interestRate,
      term_installments: termInstallments,
      frequency,
      installment_amount: agreedPayment,
      total_interest_expected: firstInterest,
      total_payable: round2(principal + firstInterest),
      remaining_principal: principal,
      pending_interest: firstInterest,
      remaining_balance: round2(principal + firstInterest),
      next_interest_date: nextInterestDate,
    };
  }

  if (type === 'directo') {
    let totalPayable;
    let totalInterest;
    let installmentAmount;

    if (input.installment_amount && Number(input.installment_amount) > 0) {
      installmentAmount = round2(input.installment_amount);
      totalPayable = round2(installmentAmount * termInstallments);
      totalInterest = round2(Math.max(0, totalPayable - principal));
    } else if (
      input.total_interest_expected !== undefined &&
      input.total_interest_expected !== null &&
      input.total_interest_expected !== ''
    ) {
      totalInterest = round2(Math.max(0, Number(input.total_interest_expected)));
      totalPayable = round2(principal + totalInterest);
      installmentAmount = round2(totalPayable / termInstallments);
    } else {
      const periodsPerMonth = frequency === 'semanal' ? 4 : frequency === 'quincenal' ? 2 : 1;
      const months = termInstallments / periodsPerMonth;
      totalInterest = round2(principal * (interestRate / 100) * months);
      totalPayable = round2(principal + totalInterest);
      installmentAmount = round2(totalPayable / termInstallments);
    }

    return {
      type,
      principal,
      interest_rate: interestRate,
      term_installments: termInstallments,
      frequency,
      installment_amount: installmentAmount,
      total_interest_expected: totalInterest,
      total_payable: totalPayable,
      remaining_principal: principal,
      pending_interest: totalInterest,
      remaining_balance: totalPayable,
      next_interest_date: null,
    };
  }

  throw new Error(`Tipo de préstamo no soportado: ${type}`);
}

export function applyPaymentToLoan(loan, rawAmount) {
  const amount = round2(rawAmount);
  if (amount <= 0) {
    throw new Error('El monto del abono debe ser mayor a 0.');
  }

  if (loan.status === 'liquidado' || loan.remaining_balance <= 0) {
    throw new Error('Este préstamo ya está liquidado.');
  }

  let appliedInterest = 0;
  let appliedPrincipal = 0;
  let nextPendingInterest = round2(loan.pending_interest);
  let nextRemainingPrincipal = round2(loan.remaining_principal);
  let nextRemainingBalance = round2(loan.remaining_balance);

  if (loan.type === 'sobre_saldo' && loan.status === 'activo') {
    const effectivePayment = Math.min(amount, nextRemainingBalance);
    appliedInterest = round2(Math.min(effectivePayment, nextPendingInterest));
    nextPendingInterest = round2(nextPendingInterest - appliedInterest);

    const leftoverForPrincipal = round2(effectivePayment - appliedInterest);
    appliedPrincipal = round2(Math.min(leftoverForPrincipal, nextRemainingPrincipal));
    nextRemainingPrincipal = round2(nextRemainingPrincipal - appliedPrincipal);
    nextRemainingBalance = round2(nextRemainingPrincipal + nextPendingInterest);
  } else {
    const effectivePayment = Math.min(amount, nextRemainingBalance);
    if (nextRemainingBalance > 0) {
      const principalRatio = nextRemainingPrincipal / nextRemainingBalance;
      appliedPrincipal = round2(Math.min(nextRemainingPrincipal, effectivePayment * principalRatio));
      appliedInterest = round2(effectivePayment - appliedPrincipal);
    }
    nextRemainingPrincipal = round2(Math.max(0, nextRemainingPrincipal - appliedPrincipal));
    nextPendingInterest = round2(Math.max(0, nextPendingInterest - appliedInterest));
    nextRemainingBalance = round2(Math.max(0, nextRemainingBalance - effectivePayment));
  }

  const nextStatus = nextRemainingBalance <= 0.01 ? 'liquidado' : loan.status;
  if (nextStatus === 'liquidado') {
    nextRemainingBalance = 0;
    nextRemainingPrincipal = 0;
    nextPendingInterest = 0;
  }

  return {
    applied_interest: appliedInterest,
    applied_principal: appliedPrincipal,
    balance_after: nextRemainingBalance,
    next_pending_interest: nextPendingInterest,
    next_remaining_principal: nextRemainingPrincipal,
    next_remaining_balance: nextRemainingBalance,
    next_status: nextStatus,
  };
}

export function accruePeriodInterest(loan) {
  if (loan.type !== 'sobre_saldo') {
    throw new Error('Solo los préstamos sobre saldo generan cortes de interés por periodo.');
  }
  if (loan.status !== 'activo') {
    throw new Error('Solo los préstamos activos pueden generar nuevos intereses.');
  }
  const newInterest = round2(loan.remaining_principal * (loan.interest_rate / 100));
  const nextPendingInterest = round2(loan.pending_interest + newInterest);
  const nextRemainingBalance = round2(loan.remaining_principal + nextPendingInterest);
  const baseDate = loan.next_interest_date || loan.start_date;
  const nextInterestDate = addPeriodToDate(baseDate, loan.frequency);

  return {
    added_interest: newInterest,
    next_pending_interest: nextPendingInterest,
    next_remaining_balance: nextRemainingBalance,
    next_interest_date: nextInterestDate,
  };
}

/**
 * Automatically accrues all due interest periods for an active 'sobre_saldo' loan
 * up to `todayStr` (YYYY-MM-DD). Returns null if no accrual is due yet.
 */
export function calculateAutoAccruals(loan, todayStr) {
  if (loan.type !== 'sobre_saldo' || loan.status !== 'activo' || !loan.next_interest_date) {
    return null;
  }
  if (loan.remaining_principal <= 0 || loan.next_interest_date > todayStr) {
    return null;
  }

  let currentPendingInterest = round2(loan.pending_interest);
  let currentBalance = round2(loan.remaining_balance);
  let currentNextDate = loan.next_interest_date;
  let totalAdded = 0;
  let periodsAccrued = 0;

  // Catch up up to 36 periods safely
  while (currentNextDate <= todayStr && periodsAccrued < 36) {
    const added = round2(loan.remaining_principal * (loan.interest_rate / 100));
    currentPendingInterest = round2(currentPendingInterest + added);
    currentBalance = round2(loan.remaining_principal + currentPendingInterest);
    totalAdded = round2(totalAdded + added);
    currentNextDate = addPeriodToDate(currentNextDate, loan.frequency);
    periodsAccrued += 1;
  }

  return {
    periods_accrued: periodsAccrued,
    added_interest: totalAdded,
    next_pending_interest: currentPendingInterest,
    next_remaining_balance: currentBalance,
    next_interest_date: currentNextDate,
  };
}

/**
 * Filters active 'sobre_saldo' loans whose next_interest_date falls within the next `daysWindow` days (default 7).
 */
export function getUpcomingInterestCuts(loans, todayStr, daysWindow = 7) {
  return loans
    .filter((l) => l.type === 'sobre_saldo' && l.status === 'activo' && l.next_interest_date && l.remaining_principal > 0)
    .map((l) => {
      const daysUntil = diffDays(todayStr, l.next_interest_date);
      const projectedInterest = round2(l.remaining_principal * (l.interest_rate / 100));
      return {
        ...l,
        days_until_cut: daysUntil,
        projected_interest: projectedInterest,
      };
    })
    .filter((l) => l.days_until_cut >= 0 && l.days_until_cut <= daysWindow)
    .sort((a, b) => a.days_until_cut - b.days_until_cut);
}

export function computePortfolioSummary(loans, payments) {
  const totalCapitalLent = round2(loans.reduce((sum, l) => sum + Number(l.principal || 0), 0));
  const totalCollected = round2(payments.reduce((sum, p) => sum + Number(p.amount || 0), 0));
  const totalPrincipalRecovered = round2(payments.reduce((sum, p) => sum + Number(p.applied_principal || 0), 0));
  const totalInterestEarned = round2(payments.reduce((sum, p) => sum + Number(p.applied_interest || 0), 0));

  const activeOutstanding = round2(
    loans
      .filter((l) => l.status === 'activo')
      .reduce((sum, l) => sum + Number(l.remaining_balance || 0), 0)
  );

  const recoveryOutstanding = round2(
    loans
      .filter((l) => l.status === 'por_recuperar')
      .reduce((sum, l) => sum + Number(l.remaining_balance || 0), 0)
  );

  const totalOutstanding = round2(activeOutstanding + recoveryOutstanding);
  const netCashProfit = round2(totalCollected - totalCapitalLent);
  const capitalRecoveryPct = totalCapitalLent > 0
    ? round2(Math.min(100, (totalPrincipalRecovered / totalCapitalLent) * 100))
    : 0;
  const roiPct = totalCapitalLent > 0
    ? round2((totalInterestEarned / totalCapitalLent) * 100)
    : 0;

  return {
    total_capital_lent: totalCapitalLent,
    total_collected: totalCollected,
    total_principal_recovered: totalPrincipalRecovered,
    total_interest_earned: totalInterestEarned,
    active_outstanding: activeOutstanding,
    recovery_outstanding: recoveryOutstanding,
    total_outstanding: totalOutstanding,
    net_cash_profit: netCashProfit,
    capital_recovery_pct: capitalRecoveryPct,
    roi_pct: roiPct,
    counts: {
      total: loans.length,
      activo: loans.filter((l) => l.status === 'activo').length,
      por_recuperar: loans.filter((l) => l.status === 'por_recuperar').length,
      liquidado: loans.filter((l) => l.status === 'liquidado').length,
    },
  };
}
