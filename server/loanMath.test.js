import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInitialLoanValues,
  applyPaymentToLoan,
  accruePeriodInterest,
  calculateAutoAccruals,
  getUpcomingInterestCuts,
  computePortfolioSummary,
} from './loanMath.js';

test('Sobre saldo estilo banco: 1,000 al 10%, corte 1 -> 1,100, abono 200 -> 900, corte 2 -> 990, abono 200 -> 790', () => {
  const initial = buildInitialLoanValues({
    type: 'sobre_saldo',
    principal: 1000,
    interest_rate: 10,
    frequency: 'mensual',
    installment_amount: 200,
    start_date: '2026-11-01',
    generate_first_interest: false,
  });

  assert.equal(initial.remaining_principal, 1000);
  assert.equal(initial.pending_interest, 0);
  assert.equal(initial.remaining_balance, 1000);
  assert.equal(initial.installment_amount, 200);
  assert.equal(initial.next_interest_date, '2026-12-01');

  // Corte 1 (2026-12-01): +10% de 1,000 = 100 -> 1,100
  const corte1 = calculateAutoAccruals({ ...initial, status: 'activo' }, '2026-12-01');
  assert.equal(corte1.added_interest, 100);
  assert.equal(corte1.next_remaining_balance, 1100);

  // Abono 1 de 200: 100 a interés, 100 a capital -> quedan 900
  const abono1 = applyPaymentToLoan(
    {
      type: 'sobre_saldo',
      status: 'activo',
      remaining_principal: initial.remaining_principal,
      pending_interest: corte1.next_pending_interest,
      remaining_balance: corte1.next_remaining_balance,
    },
    200
  );
  assert.equal(abono1.applied_interest, 100);
  assert.equal(abono1.applied_principal, 100);
  assert.equal(abono1.next_remaining_principal, 900);
  assert.equal(abono1.next_remaining_balance, 900);

  // Corte 2 (2027-01-01): +10% de 900 = 90 -> 990
  const corte2 = calculateAutoAccruals(
    {
      type: 'sobre_saldo',
      status: 'activo',
      interest_rate: 10,
      frequency: 'mensual',
      remaining_principal: abono1.next_remaining_principal,
      pending_interest: abono1.next_pending_interest,
      remaining_balance: abono1.next_remaining_balance,
      next_interest_date: corte1.next_interest_date,
    },
    '2027-01-01'
  );
  assert.equal(corte2.added_interest, 90);
  assert.equal(corte2.next_remaining_balance, 990);

  // Abono 2 de 200: 90 a interés, 110 a capital -> quedan 790
  const abono2 = applyPaymentToLoan(
    {
      type: 'sobre_saldo',
      status: 'activo',
      remaining_principal: abono1.next_remaining_principal,
      pending_interest: corte2.next_pending_interest,
      remaining_balance: corte2.next_remaining_balance,
    },
    200
  );
  assert.equal(abono2.applied_interest, 90);
  assert.equal(abono2.applied_principal, 110);
  assert.equal(abono2.next_remaining_principal, 790);
  assert.equal(abono2.next_remaining_balance, 790);
});

test('Generación automática de intereses cuando vence la fecha de corte', () => {
  const loan = {
    type: 'sobre_saldo',
    status: 'activo',
    interest_rate: 10,
    frequency: 'semanal',
    remaining_principal: 8000,
    pending_interest: 0,
    remaining_balance: 8000,
    next_interest_date: '2026-11-10',
  };

  const auto = calculateAutoAccruals(loan, '2026-11-17');
  assert.equal(auto.periods_accrued, 2);
  assert.equal(auto.added_interest, 1600);
  assert.equal(auto.next_pending_interest, 1600);
  assert.equal(auto.next_remaining_balance, 9600);
  assert.equal(auto.next_interest_date, '2026-11-24');
});

test('Ventana de próximos cortes a 7 días', () => {
  const loans = [
    { id: 1, type: 'sobre_saldo', status: 'activo', interest_rate: 10, remaining_principal: 5000, next_interest_date: '2026-11-18' },
    { id: 2, type: 'sobre_saldo', status: 'activo', interest_rate: 10, remaining_principal: 3000, next_interest_date: '2026-11-22' },
    { id: 3, type: 'sobre_saldo', status: 'activo', interest_rate: 10, remaining_principal: 4000, next_interest_date: '2026-11-25' },
  ];

  const cuts = getUpcomingInterestCuts(loans, '2026-11-15', 7);
  assert.equal(cuts.length, 2);
  assert.equal(cuts[0].id, 1);
  assert.equal(cuts[0].days_until_cut, 3);
  assert.equal(cuts[0].projected_interest, 500);
  assert.equal(cuts[1].id, 2);
  assert.equal(cuts[1].days_until_cut, 7);
});

test('Directo: 20,000 a 6 meses (12 quincenas de 2,667) resta directo del saldo', () => {
  const initial = buildInitialLoanValues({
    type: 'directo',
    principal: 20000,
    term_installments: 12,
    frequency: 'quincenal',
    installment_amount: 2667,
  });

  assert.equal(initial.total_payable, 32004);
  assert.equal(initial.total_interest_expected, 12004);
  assert.equal(initial.remaining_balance, 32004);

  const payment = applyPaymentToLoan({ ...initial, status: 'activo' }, 2667);
  assert.equal(payment.next_remaining_balance, 29337);
  assert.equal(payment.applied_principal + payment.applied_interest, 2667);
});

test('Saldo residual por recuperar: abonos sueltos descuentan deuda hasta liquidar', () => {
  const residualLoan = {
    type: 'directo',
    status: 'por_recuperar',
    remaining_principal: 5000,
    pending_interest: 0,
    remaining_balance: 5000,
  };

  const p1 = applyPaymentToLoan(residualLoan, 2000);
  assert.equal(p1.next_remaining_balance, 3000);
  assert.equal(p1.next_status, 'por_recuperar');

  const p2 = applyPaymentToLoan(
    {
      ...residualLoan,
      remaining_principal: p1.next_remaining_principal,
      pending_interest: p1.next_pending_interest,
      remaining_balance: p1.next_remaining_balance,
    },
    3000
  );
  assert.equal(p2.next_remaining_balance, 0);
  assert.equal(p2.next_status, 'liquidado');
});

test('Utilidad de capital respecto al cobro general', () => {
  const summary = computePortfolioSummary(
    [
      { principal: 10000, status: 'activo', remaining_balance: 8500 },
      { principal: 5000, status: 'por_recuperar', remaining_balance: 5000 },
    ],
    [{ amount: 2500, applied_principal: 1500, applied_interest: 1000 }]
  );

  assert.equal(summary.total_capital_lent, 15000);
  assert.equal(summary.total_collected, 2500);
  assert.equal(summary.total_principal_recovered, 1500);
  assert.equal(summary.total_interest_earned, 1000);
  assert.equal(summary.active_outstanding, 8500);
  assert.equal(summary.recovery_outstanding, 5000);
  assert.equal(summary.total_outstanding, 13500);
});
