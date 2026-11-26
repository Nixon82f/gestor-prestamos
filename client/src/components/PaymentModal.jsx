import { useState, useMemo } from 'react';
import { X } from 'lucide-react';
import { api, formatMoney } from '../api.js';
import ReceiptView from './ReceiptView.jsx';

export default function PaymentModal({ loan, onClose, onSaved }) {
  const defaultAmount =
    loan.installment_amount > 0 && loan.status === 'activo'
      ? String(Math.min(loan.installment_amount, loan.remaining_balance))
      : '';

  const [amount, setAmount] = useState(defaultAmount);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState(null);

  const breakdown = useMemo(() => {
    const val = Math.max(0, Number(amount) || 0);
    const effective = Math.min(val, loan.remaining_balance);

    if (loan.type === 'sobre_saldo' && loan.status === 'activo') {
      const toInterest = Math.min(effective, loan.pending_interest);
      const toPrincipal = Math.min(effective - toInterest, loan.remaining_principal);
      return {
        toInterest,
        toPrincipal,
        balanceAfter: Math.max(0, loan.remaining_balance - effective),
      };
    }

    const ratio = loan.remaining_balance > 0 ? loan.remaining_principal / loan.remaining_balance : 1;
    const toPrincipal = Math.min(loan.remaining_principal, effective * ratio);
    const toInterest = Math.max(0, effective - toPrincipal);
    return {
      toInterest,
      toPrincipal,
      balanceAfter: Math.max(0, loan.remaining_balance - effective),
    };
  }, [amount, loan]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const result = await api.registerPayment(loan.id, {
        amount: Number(amount),
        payment_date: paymentDate,
        notes,
      });
      const latestPayment = result.payments?.[0];
      setReceipt({
        paymentId: latestPayment?.id || '',
        paymentDate: latestPayment?.payment_date || paymentDate,
        clientName: loan.client_name,
        clientPhone: loan.client_phone || '',
        amount: latestPayment?.amount ?? Number(amount),
        appliedInterest: latestPayment?.applied_interest ?? breakdown.toInterest,
        appliedPrincipal: latestPayment?.applied_principal ?? breakdown.toPrincipal,
        balanceAfter: latestPayment?.balance_after ?? breakdown.balanceAfter,
        notes: latestPayment?.notes ?? notes,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-[#111827]/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto overflow-x-hidden rounded-t-2xl border border-[#E5E5E0] bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:rounded-xl sm:pb-0">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#E5E5E0] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#111827]">
              {receipt ? 'Recibo generado' : 'Registrar abono'}
            </h2>
            <p className="truncate text-xs text-[#6B7280]">{loan.client_name}</p>
          </div>
          <button
            type="button"
            onClick={receipt ? onSaved : onClose}
            className="shrink-0 rounded-md p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6">
          {receipt ? (
            <ReceiptView receipt={receipt} onDone={onSaved} />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] p-3.5 text-xs">
                <div className="flex items-center justify-between text-[#374151]">
                  <span>Saldo actual pendiente</span>
                  <strong className="num text-sm font-semibold text-[#111827]">
                    {formatMoney(loan.remaining_balance)}
                  </strong>
                </div>
                {loan.type === 'sobre_saldo' && loan.status === 'activo' && (
                  <div className="num mt-1.5 flex justify-between text-[#6B7280]">
                    <span>Capital: {formatMoney(loan.remaining_principal)}</span>
                    <span>Interés pendiente: {formatMoney(loan.pending_interest)}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-[#374151]">
                      Monto (C$)
                    </label>
                    <button
                      type="button"
                      onClick={() => setAmount(String(loan.remaining_balance))}
                      className="text-[11px] font-medium text-[#6B7280] underline underline-offset-2 hover:text-[#111827]"
                    >
                      Liquidar todo
                    </button>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="Ej. 2000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="num w-full rounded-lg border border-[#D4D4CE] bg-white px-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#374151]">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="num w-full rounded-lg border border-[#D4D4CE] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#111827] focus:outline-none"
                  />
                </div>
              </div>

              <div className="num space-y-2 rounded-lg border border-dashed border-[#D4D4CE] bg-white p-3.5 text-xs">
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                  Aplicación del pago
                </div>
                <div className="flex justify-between text-[#374151]">
                  <span>A interés (utilidad)</span>
                  <span className="font-medium text-[#15803D]">{formatMoney(breakdown.toInterest)}</span>
                </div>
                <div className="flex justify-between text-[#374151]">
                  <span>A capital</span>
                  <span className="font-medium text-[#111827]">{formatMoney(breakdown.toPrincipal)}</span>
                </div>
                <div className="flex justify-between border-t border-[#E5E5E0] pt-2 text-[#111827]">
                  <span className="font-medium">Saldo posterior</span>
                  <strong className="font-semibold">{formatMoney(breakdown.balanceAfter)}</strong>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#374151]">
                  Referencia <span className="font-normal text-[#9CA3AF]">(opcional)</span>
                </label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Efectivo, transferencia..."
                  className="w-full rounded-lg border border-[#D4D4CE] bg-white px-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2.5 border-t border-[#E5E5E0] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-[#D4D4CE] bg-white px-4 py-2 text-xs font-medium text-[#374151] hover:bg-[#F7F7F5]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#111827] px-4 py-2 text-xs font-medium text-white hover:bg-[#1F2937] disabled:opacity-50"
                >
                  {saving ? 'Aplicando...' : 'Confirmar abono'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
