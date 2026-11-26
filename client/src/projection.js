function round2(v) {
  return Math.round((Number(v) + Number.EPSILON) * 100) / 100;
}

function addPeriod(dateStr, frequency) {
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
 * Generates an Excel-style amortization projection for a loan.
 */
export function buildLoanProjection(loan, customPaymentOverride = null) {
  const rows = [];
  const freq = loan.frequency || 'mensual';

  if (loan.type === 'directo') {
    const n = Math.max(1, Number(loan.term_installments || 1));
    const totalPayable = round2(loan.total_payable);
    const totalPrincipal = round2(loan.principal);
    const totalInterest = round2(loan.total_interest_expected);
    const installment = round2(loan.installment_amount || totalPayable / n);

    const paidSoFar = round2(Math.max(0, totalPayable - loan.remaining_balance));
    const principalRatio = totalPayable > 0 ? totalPrincipal / totalPayable : 1;

    let runningBalance = totalPayable;
    let currentDate = addPeriod(loan.start_date, freq);

    for (let i = 1; i <= n; i++) {
      const payment = i === n ? round2(runningBalance) : round2(Math.min(installment, runningBalance));
      const toPrincipal = i === n
        ? round2(Math.max(0, totalPrincipal - rows.reduce((s, r) => s + r.toPrincipal, 0)))
        : round2(payment * principalRatio);
      const toInterest = round2(Math.max(0, payment - toPrincipal));
      const startBal = runningBalance;
      runningBalance = round2(Math.max(0, runningBalance - payment));

      const cumulativeScheduled = round2(totalPayable - runningBalance);
      const isPaid = paidSoFar >= cumulativeScheduled - 0.01;

      rows.push({
        period: i,
        date: currentDate,
        startBalance: startBal,
        interestAdded: toInterest,
        payment,
        toInterest,
        toPrincipal,
        endBalance: runningBalance,
        isPaid,
      });

      currentDate = addPeriod(currentDate, freq);
    }

    return {
      rows,
      totalInterestProjected: totalInterest,
      totalPaidProjected: totalPayable,
      payoffDate: rows.length > 0 ? rows[rows.length - 1].date : loan.start_date,
      warning: '',
    };
  }

  // 'sobre_saldo' projection from current state forward
  const rate = Number(loan.interest_rate || 0) / 100;
  let cap = round2(loan.remaining_principal);
  let pendingInt = round2(loan.pending_interest);
  const simulatedPay = round2(
    customPaymentOverride !== null && customPaymentOverride !== ''
      ? Number(customPaymentOverride)
      : Number(loan.installment_amount || 0)
  );

  if (cap <= 0 && pendingInt <= 0) {
    return {
      rows: [],
      totalInterestProjected: 0,
      totalPaidProjected: 0,
      payoffDate: loan.start_date,
      warning: '',
    };
  }

  if (simulatedPay <= 0) {
    return {
      rows: [],
      totalInterestProjected: 0,
      totalPaidProjected: 0,
      payoffDate: null,
      warning: 'Ingresa un abono estimado mayor a C$ 0 para proyectar la tabla.',
    };
  }

  // Check if payment covers first period interest
  const firstPeriodInt = round2(pendingInt > 0 ? pendingInt : cap * rate);
  if (simulatedPay <= firstPeriodInt && rate > 0) {
    return {
      rows: [],
      totalInterestProjected: 0,
      totalPaidProjected: 0,
      payoffDate: null,
      warning: `El abono de C$ ${simulatedPay.toFixed(2)} no supera el interés del periodo (C$ ${firstPeriodInt.toFixed(2)}), por lo que el capital no bajaría.`,
    };
  }

  let currentDate = loan.next_interest_date || addPeriod(loan.start_date, freq);
  let totalInterestProjected = 0;
  let totalPaidProjected = 0;

  for (let i = 1; i <= 60; i++) {
    const startCap = cap;
    // On period 1, if pendingInt already exists (e.g., cut already happened), use it; otherwise accrue cut
    const interestGenerated = i === 1 && pendingInt > 0 ? pendingInt : round2(cap * rate);
    const totalDueBeforePay = round2(cap + interestGenerated);
    const actualPay = round2(Math.min(simulatedPay, totalDueBeforePay));
    const toInterest = round2(Math.min(actualPay, interestGenerated));
    const toPrincipal = round2(Math.max(0, actualPay - toInterest));

    cap = round2(Math.max(0, cap - toPrincipal));
    pendingInt = round2(Math.max(0, interestGenerated - toInterest));
    const endBalance = round2(cap + pendingInt);

    totalInterestProjected = round2(totalInterestProjected + toInterest);
    totalPaidProjected = round2(totalPaidProjected + actualPay);

    rows.push({
      period: i,
      date: i === 1 && pendingInt > 0 ? loan.start_date : currentDate,
      startBalance: startCap,
      interestAdded: interestGenerated,
      payment: actualPay,
      toInterest,
      toPrincipal,
      endBalance,
      isPaid: false,
    });

    if (endBalance <= 0.01) break;
    if (!(i === 1 && loan.pending_interest > 0)) {
      currentDate = addPeriod(currentDate, freq);
    }
  }

  return {
    rows,
    totalInterestProjected,
    totalPaidProjected,
    payoffDate: rows.length > 0 ? rows[rows.length - 1].date : null,
    warning:
      rows.length === 60 && rows[rows.length - 1].endBalance > 0
        ? 'Se muestran los primeros 60 periodos.'
        : '',
  };
}
