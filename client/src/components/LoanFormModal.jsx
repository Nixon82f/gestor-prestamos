import { useState, useMemo } from 'react';
import { X } from 'lucide-react';
import { api, formatMoney } from '../api.js';

export default function LoanFormModal({ clients, preselectedClientId = '', onClose, onCreated }) {
  const hasClients = clients.length > 0;
  const [clientMode, setClientMode] = useState(
    preselectedClientId || hasClients ? 'existing' : 'new'
  );
  const [selectedClientId, setSelectedClientId] = useState(
    preselectedClientId ? String(preselectedClientId) : hasClients ? String(clients[0].id) : ''
  );
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [type, setType] = useState('sobre_saldo');
  const [principal, setPrincipal] = useState('1000');
  const [interestRate, setInterestRate] = useState('10');
  const [frequency, setFrequency] = useState('mensual');
  const [termInstallments, setTermInstallments] = useState('12');
  const [directMode, setDirectMode] = useState('installment');
  const [installmentAmount, setInstallmentAmount] = useState('2667');
  const [agreedPayment, setAgreedPayment] = useState('200');
  const [generateFirstInterest, setGenerateFirstInterest] = useState(false);
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const preview = useMemo(() => {
    const p = Number(principal) || 0;
    const rate = Number(interestRate) || 0;
    const term = Math.max(1, parseInt(termInstallments || '1', 10));

    if (type === 'sobre_saldo') {
      const firstInt = generateFirstInterest ? p * (rate / 100) : 0;
      const c1Int = p * (rate / 100);
      const pay = Number(agreedPayment) || 0;
      const c1CapPaid = pay > 0 ? Math.max(0, Math.min(p, pay - c1Int)) : 0;
      const pAfter1 = Math.max(0, p - c1CapPaid);
      const c2Int = pAfter1 * (rate / 100);
      return {
        firstInterest: firstInt,
        totalPayable: p + firstInt,
        c1Int,
        c1CapPaid,
        pAfter1,
        c2Int,
        pay,
      };
    }

    if (directMode === 'installment') {
      const inst = Number(installmentAmount) || 0;
      const total = inst * term;
      return {
        installment: inst,
        totalPayable: total,
        totalInterest: Math.max(0, total - p),
      };
    }

    const periodsPerMonth = frequency === 'semanal' ? 4 : frequency === 'quincenal' ? 2 : 1;
    const months = term / periodsPerMonth;
    const totalInt = p * (rate / 100) * months;
    const total = p + totalInt;
    return {
      installment: total / term,
      totalPayable: total,
      totalInterest: totalInt,
    };
  }, [type, principal, interestRate, frequency, termInstallments, directMode, installmentAmount, generateFirstInterest]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        type,
        principal: Number(principal),
        interest_rate: Number(interestRate),
        frequency,
        term_installments: Number(termInstallments),
        start_date: startDate,
        notes,
        generate_first_interest: generateFirstInterest,
      };

      if (clientMode === 'existing' && selectedClientId) {
        payload.client_id = Number(selectedClientId);
      } else {
        payload.client_name = clientName;
        payload.client_phone = clientPhone;
      }

      if (type === 'directo' && directMode === 'installment') {
        payload.installment_amount = Number(installmentAmount);
      } else if (type === 'sobre_saldo' && Number(agreedPayment) > 0) {
        payload.installment_amount = Number(agreedPayment);
      }

      await api.createLoan(payload);
      onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    'block w-full min-w-0 max-w-full rounded-lg border border-[#D4D4CE] bg-white px-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:outline-none transition';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-[#111827]/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto overflow-x-hidden rounded-t-2xl border border-[#E5E5E0] bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:rounded-xl sm:pb-0">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#E5E5E0] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#111827]">Registrar préstamo</h2>
            <p className="text-xs text-[#6B7280]">Define las condiciones iniciales y revisa el cálculo.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-md p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:space-y-5 sm:p-6">
          {/* Selección de cliente sin datalist */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-[#374151]">Cliente *</label>
              {hasClients && (
                <button
                  type="button"
                  onClick={() => setClientMode(clientMode === 'existing' ? 'new' : 'existing')}
                  className="text-[11px] font-medium text-[#111827] underline underline-offset-2 hover:text-[#4B5563]"
                >
                  {clientMode === 'existing' ? '+ Crear cliente nuevo' : 'Elegir cliente registrado'}
                </button>
              )}
            </div>

            {clientMode === 'existing' && hasClients ? (
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className={inputCls}
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Nombre completo del cliente"
                  className={inputCls}
                />
                <input
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="Teléfono (opcional)"
                  className={inputCls}
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#374151]">
              Esquema de cobro
            </label>
            <div className="grid grid-cols-2 rounded-lg border border-[#E5E5E0] bg-[#F7F7F5] p-1">
              <button
                type="button"
                onClick={() => setType('sobre_saldo')}
                className={`rounded-md px-3 py-2 text-left transition ${
                  type === 'sobre_saldo'
                    ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#E5E5E0]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <div className="text-xs font-semibold">Sobre saldo</div>
                <div className="mt-0.5 text-[11px] text-[#6B7280]">
                  Cortes automáticos; primero interés
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('directo');
                  if (principal === '10000') setPrincipal('20000');
                  setFrequency('quincenal');
                }}
                className={`rounded-md px-3 py-2 text-left transition ${
                  type === 'directo'
                    ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#E5E5E0]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <div className="text-xs font-semibold">Directo (cuotas fijas)</div>
                <div className="mt-0.5 text-[11px] text-[#6B7280]">
                  Monto fijo en N abonos; resta al saldo
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#374151]">
                Capital prestado
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                className={`${inputCls} num`}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#374151]">
                Periodicidad
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className={inputCls}
              >
                <option value="semanal">Semanal</option>
                <option value="quincenal">Quincenal</option>
                <option value="mensual">Mensual</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#374151]">
                Fecha de entrega
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={`${inputCls} num`}
              />
            </div>
          </div>

          {type === 'sobre_saldo' ? (
            <div className="rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] p-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#374151]">
                    Tasa por periodo (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={interestRate}
                    onChange={(e) => setInterestRate(e.target.value)}
                    className={`${inputCls} num`}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#374151]">
                    Abono acordado por periodo (C$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={agreedPayment}
                    onChange={(e) => setAgreedPayment(e.target.value)}
                    placeholder="Ej. 200"
                    className={`${inputCls} num`}
                  />
                </div>
              </div>
              <div className="mt-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#374151]">
                  <input
                    type="checkbox"
                    checked={generateFirstInterest}
                    onChange={(e) => setGenerateFirstInterest(e.target.checked)}
                    className="h-4 w-4 rounded border-[#D4D4CE] accent-[#111827]"
                  />
                  Cargar interés del 1er periodo hoy (si no, se cargará automático en la fecha de corte)
                </label>
              </div>
              <div className="num mt-3 space-y-1 border-t border-[#E5E5E0] pt-3 text-[11px] text-[#4B5563]">
                <div>
                  Corte 1 ({frequency}): +{formatMoney(preview.c1Int)} int.
                  {preview.pay > 0 && (
                    <>
                      {' '}→ Abono {formatMoney(preview.pay)} ({formatMoney(Math.min(preview.pay, preview.c1Int))} int. /{' '}
                      {formatMoney(preview.c1CapPaid)} cap.) → Restan{' '}
                      <strong className="text-[#111827]">{formatMoney(preview.pAfter1)}</strong>
                    </>
                  )}
                </div>
                {preview.pay > 0 && preview.pAfter1 > 0 && (
                  <div className="text-[#6B7280]">
                    Corte 2: +{formatMoney(preview.c2Int)} int. sobre {formatMoney(preview.pAfter1)} (total {formatMoney(preview.pAfter1 + preview.c2Int)})
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] p-3.5 sm:p-4">
              <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-xs">
                <label className="flex cursor-pointer items-center gap-1.5 text-[#374151]">
                  <input
                    type="radio"
                    checked={directMode === 'installment'}
                    onChange={() => setDirectMode('installment')}
                    className="accent-[#111827]"
                  />
                  Definir cuota por abono
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 text-[#374151]">
                  <input
                    type="radio"
                    checked={directMode === 'rate'}
                    onChange={() => setDirectMode('rate')}
                    className="accent-[#111827]"
                  />
                  Calcular por % mensual
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#374151]">
                    Número de abonos
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={termInstallments}
                    onChange={(e) => setTermInstallments(e.target.value)}
                    className={`${inputCls} num`}
                  />
                </div>

                {directMode === 'installment' ? (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#374151]">
                      Monto por abono (C$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      value={installmentAmount}
                      onChange={(e) => setInstallmentAmount(e.target.value)}
                      className={`${inputCls} num`}
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#374151]">
                      Tasa mensual (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={interestRate}
                      onChange={(e) => setInterestRate(e.target.value)}
                      className={`${inputCls} num`}
                    />
                  </div>
                )}
              </div>

              <div className="num mt-3 flex flex-wrap justify-between gap-2 border-t border-[#E5E5E0] pt-3 text-xs text-[#6B7280]">
                <span>
                  Cuota ({frequency}):{' '}
                  <strong className="font-semibold text-[#111827]">
                    {formatMoney(preview.installment)}
                  </strong>
                </span>
                <span>
                  Interés total:{' '}
                  <strong className="font-semibold text-[#15803D]">
                    {formatMoney(preview.totalInterest)}
                  </strong>
                </span>
                <span>
                  Total a cobrar:{' '}
                  <strong className="font-semibold text-[#111827]">
                    {formatMoney(preview.totalPayable)}
                  </strong>
                </span>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#374151]">
              Notas <span className="font-normal text-[#9CA3AF]">(opcional)</span>
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Día de cobro, referencia o garantía"
              className={inputCls}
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
              {saving ? 'Guardando...' : 'Guardar préstamo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
