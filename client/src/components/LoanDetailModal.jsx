import { useEffect, useState, useMemo } from 'react';
import { X, RefreshCw, AlertCircle, Trash2, Pencil, RotateCcw, Copy, Check, Printer } from 'lucide-react';
import { api, formatMoney } from '../api.js';
import { buildLoanProjection } from '../projection.js';
import ReceiptView from './ReceiptView.jsx';

export default function LoanDetailModal({ loanId, onClose, onUpdated }) {
  const [detail, setDetail] = useState(null);
  const [viewTab, setViewTab] = useState('movements'); // 'movements' | 'projection'
  const [simPayment, setSimPayment] = useState('');
  const [copiedCsv, setCopiedCsv] = useState(false);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [residualInput, setResidualInput] = useState('');
  const [showResidualForm, setShowResidualForm] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const data = await api.getLoanDetail(loanId);
    setDetail(data);
    setResidualInput(String(data.remaining_balance));
    setSimPayment(
      data.installment_amount > 0
        ? String(data.installment_amount)
        : data.type === 'sobre_saldo'
        ? String(Math.max(100, Math.round(data.remaining_principal * 0.2)))
        : ''
    );
    setForm({
      principal: String(data.principal),
      interest_rate: String(data.interest_rate),
      frequency: data.frequency,
      term_installments: String(data.term_installments),
      installment_amount: String(data.installment_amount),
      remaining_principal: String(data.remaining_principal),
      pending_interest: String(data.pending_interest),
      remaining_balance: String(data.remaining_balance),
      status: data.status,
      start_date: data.start_date,
      next_interest_date: data.next_interest_date || '',
      notes: data.notes || '',
    });
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [loanId]);

  const projection = useMemo(() => {
    if (!detail) return null;
    return buildLoanProjection(detail, detail.type === 'sobre_saldo' ? simPayment : null);
  }, [detail, simPayment]);

  async function handleCopyCsv() {
    if (!projection || projection.rows.length === 0) return;
    const header = 'Periodo,Fecha,Saldo Inicial,Interes,Abono,A Capital,Saldo Final';
    const lines = projection.rows.map(
      (r) =>
        `${r.period},${r.date},${r.startBalance.toFixed(2)},${r.toInterest.toFixed(2)},${r.payment.toFixed(2)},${r.toPrincipal.toFixed(2)},${r.endBalance.toFixed(2)}`
    );
    await navigator.clipboard.writeText([header, ...lines].join('\n'));
    setCopiedCsv(true);
    setTimeout(() => setCopiedCsv(false), 2000);
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.updateLoan(loanId, {
        ...form,
        principal: Number(form.principal),
        interest_rate: Number(form.interest_rate),
        term_installments: Number(form.term_installments),
        installment_amount: Number(form.installment_amount),
        remaining_principal: Number(form.remaining_principal),
        pending_interest: Number(form.pending_interest),
        remaining_balance: Number(form.remaining_balance),
      });
      setEditing(false);
      await load();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAccrue() {
    setBusy(true);
    setError('');
    try {
      await api.accrueInterest(loanId);
      await load();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePassToResidual(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.updateStatus(loanId, {
        status: 'por_recuperar',
        residual_balance: Number(residualInput),
      });
      setShowResidualForm(false);
      await load();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRevertPayment(paymentId) {
    if (!window.confirm('¿Revertir este abono y restaurar el saldo del préstamo?')) return;
    setBusy(true);
    setError('');
    try {
      await api.deletePayment(paymentId);
      await load();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm('¿Eliminar este préstamo y su historial?')) return;
    setBusy(true);
    try {
      await api.deleteLoan(loanId);
      onUpdated();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (!detail || !form) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/35 p-4 backdrop-blur-[2px]">
        <div className="rounded-xl border border-[#E5E5E0] bg-white px-6 py-4 text-xs text-[#6B7280] shadow-lg">
          Cargando estado de cuenta...
        </div>
      </div>
    );
  }

  const inputCls =
    'w-full rounded-lg border border-[#D4D4CE] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#111827] focus:outline-none';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-[#111827]/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-4xl overflow-y-auto overflow-x-hidden rounded-t-2xl border border-[#E5E5E0] bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:rounded-xl sm:pb-0">
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#E5E5E0] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">{detail.client_name}</h2>
            <p className="text-xs text-[#6B7280]">
              {detail.type === 'sobre_saldo'
                ? `Sobre saldo · ${detail.interest_rate}% ${detail.frequency}`
                : `Directo · ${detail.term_installments} pagos ${detail.frequency}`}
              {detail.next_interest_date && detail.status === 'activo'
                ? ` · Próximo corte: ${detail.next_interest_date}`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setViewTab('movements');
                setEditing((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D4D4CE] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F7F7F5]"
            >
              <Pencil className="h-3 w-3" />
              {editing ? 'Cancelar edición' : 'Editar préstamo'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sub-tabs: Estado y Movimientos vs Proyección (Tabla) */}
        {!editing && (
          <div className="border-b border-[#E5E5E0] bg-[#FAF9F6] px-6 py-2">
            <div className="inline-flex gap-1 rounded-lg bg-[#EFECE6] p-1">
              <button
                type="button"
                onClick={() => setViewTab('movements')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  viewTab === 'movements'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Estado y movimientos
              </button>
              <button
                type="button"
                onClick={() => setViewTab('projection')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  viewTab === 'projection'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Proyección (Tabla)
              </button>
            </div>
          </div>
        )}

        <div className="p-6">
          {editing ? (
            <form
              onSubmit={handleSaveEdit}
              className="mb-6 space-y-4 rounded-xl border border-[#E5E5E0] bg-[#FAF9F6] p-4"
            >
              <div className="text-xs font-semibold text-[#111827]">
                Corregir datos del préstamo
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                    Estado
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className={inputCls}
                  >
                    <option value="activo">Activo</option>
                    <option value="por_recuperar">En cobranza</option>
                    <option value="liquidado">Liquidado</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                    Periodicidad
                  </label>
                  <select
                    value={form.frequency}
                    onChange={(e) => setForm({ ...form, frequency: e.target.value })}
                    className={inputCls}
                  >
                    <option value="semanal">Semanal</option>
                    <option value="quincenal">Quincenal</option>
                    <option value="mensual">Mensual</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                    Tasa (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={form.interest_rate}
                    onChange={(e) => setForm({ ...form, interest_rate: e.target.value })}
                    className={`${inputCls} num`}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                    Capital original (C$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.principal}
                    onChange={(e) => setForm({ ...form, principal: e.target.value })}
                    className={`${inputCls} num`}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                    Capital pendiente (C$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.remaining_principal}
                    onChange={(e) => setForm({ ...form, remaining_principal: e.target.value })}
                    className={`${inputCls} num`}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                    Interés pendiente (C$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.pending_interest}
                    onChange={(e) => setForm({ ...form, pending_interest: e.target.value })}
                    className={`${inputCls} num`}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                    Cuota acordada (C$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.installment_amount}
                    onChange={(e) => setForm({ ...form, installment_amount: e.target.value })}
                    className={`${inputCls} num`}
                  />
                </div>

                {detail.type === 'directo' && (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                      Saldo total pendiente (C$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.remaining_balance}
                      onChange={(e) => setForm({ ...form, remaining_balance: e.target.value })}
                      className={`${inputCls} num`}
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                    Fecha inicio
                  </label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className={`${inputCls} num`}
                  />
                </div>

                {detail.type === 'sobre_saldo' && (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                      Próximo corte de interés
                    </label>
                    <input
                      type="date"
                      value={form.next_interest_date}
                      onChange={(e) => setForm({ ...form, next_interest_date: e.target.value })}
                      className={`${inputCls} num`}
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                  Notas
                </label>
                <input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg border border-[#D4D4CE] bg-white px-3 py-1.5 text-xs font-medium text-[#374151]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#111827] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#1F2937]"
                >
                  {busy ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          ) : viewTab === 'movements' ? (
            <>
              <div className="grid grid-cols-2 divide-x divide-[#E5E5E0] rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] sm:grid-cols-4">
                <div className="p-3.5">
                  <div className="text-[11px] text-[#6B7280]">Capital original</div>
                  <div className="num mt-1 text-sm font-semibold text-[#111827]">
                    {formatMoney(detail.principal)}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-[#6B7280]">Capital pendiente</div>
                  <div className="num mt-1 text-sm font-semibold text-[#111827]">
                    {formatMoney(detail.remaining_principal)}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-[#6B7280]">Interés pendiente</div>
                  <div className="num mt-1 text-sm font-semibold text-[#B45309]">
                    {formatMoney(detail.pending_interest)}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-[#6B7280]">Saldo total</div>
                  <div className="num mt-1 text-sm font-semibold text-[#15803D]">
                    {formatMoney(detail.remaining_balance)}
                  </div>
                </div>
              </div>

              {detail.status === 'activo' && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {detail.type === 'sobre_saldo' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleAccrue}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4CE] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F7F7F5]"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#6B7280]" />
                      Adelantar corte de interés (+{detail.interest_rate}%)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowResidualForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEE2E2]"
                  >
                    <AlertCircle className="h-3.5 w-3.5" />
                    Enviar a cobranza (saldo pendiente)
                  </button>
                </div>
              )}

              {showResidualForm && (
                <form
                  onSubmit={handlePassToResidual}
                  className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4"
                >
                  <p className="text-xs text-[#B91C1C]">
                    Si cerraste el plan normal pero el cliente quedó debiendo un saldo (ej. C$ 5,000), define el monto final en cobranza:
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={residualInput}
                      onChange={(e) => setResidualInput(e.target.value)}
                      className="num w-40 rounded-lg border border-[#FCA5A5] bg-white px-3 py-1.5 text-sm text-[#111827] focus:border-[#B91C1C] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-[#B91C1C] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#991B1B]"
                    >
                      Enviar a cobranza
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-6">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                  Movimientos ({detail.payments.length})
                </h3>
                {detail.payments.length === 0 ? (
                  <p className="mt-2 text-xs text-[#9CA3AF]">
                    Aún no hay abonos registrados en este préstamo.
                  </p>
                ) : (
                  <div className="mt-2 overflow-hidden rounded-lg border border-[#E5E5E0]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E5E5E0] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6B7280]">
                        <tr>
                          <th className="px-3 py-2.5 font-medium">Fecha</th>
                          <th className="px-3 py-2.5 text-right font-medium">Abono</th>
                          <th className="px-3 py-2.5 text-right font-medium">A Interés</th>
                          <th className="px-3 py-2.5 text-right font-medium">A Capital</th>
                          <th className="px-3 py-2.5 text-right font-medium">Saldo</th>
                          <th className="px-2 py-2.5 text-right font-medium"></th>
                        </tr>
                      </thead>
                      <tbody className="num divide-y divide-[#E5E5E0] bg-white">
                        {detail.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-3 py-2.5 text-[#4B5563]">{p.payment_date}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-[#111827]">
                              {formatMoney(p.amount)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-[#15803D]">
                              {formatMoney(p.applied_interest)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-[#374151]">
                              {formatMoney(p.applied_principal)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-[#6B7280]">
                              {formatMoney(p.balance_after)}
                            </td>
                            <td className="px-2 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedReceipt({
                                      paymentId: p.id,
                                      paymentDate: p.payment_date,
                                      clientName: detail.client_name,
                                      clientPhone: detail.client_phone || '',
                                      amount: p.amount,
                                      appliedInterest: p.applied_interest,
                                      appliedPrincipal: p.applied_principal,
                                      balanceAfter: p.balance_after,
                                      notes: p.notes || '',
                                    })
                                  }
                                  title="Ver / imprimir / enviar recibo"
                                  className="rounded p-1 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleRevertPayment(p.id)}
                                  title="Revertir abono erróneo"
                                  className="rounded p-1 text-[#9CA3AF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Vista Proyección estilo Excel con diferenciación de color */
            <div className="space-y-4">
              <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] p-4 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <div className="text-[11px] text-[#6B7280]">Cuotas proyectadas</div>
                    <div className="num text-sm font-semibold text-[#111827]">
                      {projection?.rows.length || 0} ({detail.frequency})
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6B7280]">Interés proyectado</div>
                    <div className="num text-sm font-semibold text-[#B45309]">
                      {formatMoney(projection?.totalInterestProjected || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6B7280]">Liquidación estimada</div>
                    <div className="num text-sm font-semibold text-[#15803D]">
                      {projection?.payoffDate || '—'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {detail.type === 'sobre_saldo' && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-[#6B7280]">Simular abono:</span>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        value={simPayment}
                        onChange={(e) => setSimPayment(e.target.value)}
                        className="num w-24 rounded-md border border-[#D4D4CE] bg-white px-2 py-1 text-xs text-[#111827] focus:border-[#111827] focus:outline-none"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyCsv}
                    disabled={!projection?.rows.length}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D4D4CE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F7F7F5] disabled:opacity-40"
                  >
                    {copiedCsv ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedCsv ? 'Copiado' : 'Copiar CSV'}
                  </button>
                </div>
              </div>

              {/* Leyenda visual */}
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#6B7280]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#FDE68A] ring-1 ring-[#F59E0B]/40" />
                  Interés del periodo
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#BAE6FD] ring-1 ring-[#0284C7]/40" />
                  Abono a capital
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#BBF7D0] ring-1 ring-[#16A34A]/40" />
                  Saldo final / Liquidado
                </span>
              </div>

              {projection?.warning && (
                <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                  {projection.warning}
                </div>
              )}

              {projection && projection.rows.length > 0 && (
                <div className="max-h-[45vh] overflow-auto rounded-lg border border-[#E5E5E0]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-[#E5E5E0] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6B7280]">
                      <tr>
                        <th className="border-r border-[#E5E5E0] px-3 py-2 font-medium">#</th>
                        <th className="border-r border-[#E5E5E0] px-3 py-2 font-medium">Fecha</th>
                        <th className="border-r border-[#E5E5E0] px-3 py-2 text-right font-medium">Saldo Inicial</th>
                        <th className="border-r border-[#E5E5E0] bg-[#FFFBEB]/70 px-3 py-2 text-right font-medium text-[#B45309]">
                          Interés
                        </th>
                        <th className="border-r border-[#E5E5E0] px-3 py-2 text-right font-medium">Abono</th>
                        <th className="border-r border-[#E5E5E0] bg-[#F0F9FF]/70 px-3 py-2 text-right font-medium text-[#0369A1]">
                          A Capital
                        </th>
                        <th className="border-r border-[#E5E5E0] px-3 py-2 font-medium">Proporción</th>
                        <th className="bg-[#F0FDF4]/70 px-3 py-2 text-right font-medium text-[#15803D]">
                          Saldo Final
                        </th>
                      </tr>
                    </thead>
                    <tbody className="num divide-y divide-[#E5E5E0] bg-white">
                      {projection.rows.map((r) => {
                        const intPct = r.payment > 0 ? Math.round((r.toInterest / r.payment) * 100) : 0;
                        const capPct = Math.max(0, 100 - intPct);
                        return (
                          <tr
                            key={r.period}
                            className={r.isPaid ? 'bg-[#F7F7F5]/70 opacity-65' : 'hover:bg-[#FAF9F6]'}
                          >
                            <td className="border-r border-[#E5E5E0] px-3 py-2 font-medium text-[#6B7280]">
                              {r.period}
                            </td>
                            <td className="border-r border-[#E5E5E0] px-3 py-2 text-[#374151]">
                              {r.date}
                              {r.isPaid && (
                                <span className="ml-1.5 rounded bg-[#E5E7EB] px-1 py-0.5 text-[9px] font-semibold uppercase text-[#4B5563]">
                                  Pagado
                                </span>
                              )}
                            </td>
                            <td className="border-r border-[#E5E5E0] px-3 py-2 text-right text-[#4B5563]">
                              {formatMoney(r.startBalance)}
                            </td>
                            <td className="border-r border-[#E5E5E0] bg-[#FFFBEB]/40 px-3 py-2 text-right font-medium text-[#B45309]">
                              {formatMoney(r.toInterest)}
                            </td>
                            <td className="border-r border-[#E5E5E0] px-3 py-2 text-right font-semibold text-[#111827]">
                              {formatMoney(r.payment)}
                            </td>
                            <td className="border-r border-[#E5E5E0] bg-[#F0F9FF]/40 px-3 py-2 text-right font-medium text-[#0369A1]">
                              {formatMoney(r.toPrincipal)}
                            </td>
                            <td className="border-r border-[#E5E5E0] px-3 py-2">
                              <div className="flex h-2 w-20 overflow-hidden rounded-full bg-[#EFECE6]">
                                <div
                                  className="bg-[#F59E0B]"
                                  style={{ width: `${intPct}%` }}
                                  title={`Interés ${intPct}%`}
                                />
                                <div
                                  className="bg-[#0284C7]"
                                  style={{ width: `${capPct}%` }}
                                  title={`Capital ${capPct}%`}
                                />
                              </div>
                            </td>
                            <td className="bg-[#F0FDF4]/40 px-3 py-2 text-right font-semibold text-[#15803D]">
                              {r.endBalance <= 0.01 ? 'Liquidado' : formatMoney(r.endBalance)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="mt-6 flex justify-between border-t border-[#E5E5E0] pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar préstamo
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#D4D4CE] bg-white px-4 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F7F7F5]"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>

      {selectedReceipt && (
        <div className="fixed inset-0 z-60 flex items-end justify-center bg-[#111827]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-[#E5E5E0] bg-white p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-xl sm:p-6">
            <ReceiptView receipt={selectedReceipt} onDone={() => setSelectedReceipt(null)} />
          </div>
        </div>
      )}
    </div>
  );
}
