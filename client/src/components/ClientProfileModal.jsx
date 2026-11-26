import { useEffect, useState } from 'react';
import { X, Plus } from 'lucide-react';
import { api, formatMoney } from '../api.js';

export default function ClientProfileModal({ clientId, onClose, onUpdated, onNewLoanForClient, onOpenLoanDetail }) {
  const [profile, setProfile] = useState(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    const data = await api.getClientProfile(clientId);
    setProfile(data);
    setName(data.name);
    setPhone(data.phone || '');
    setNotes(data.notes || '');
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [clientId]);

  async function handleSaveInfo(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.updateClient(clientId, { name, phone, notes });
      setEditing(false);
      await load();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!profile) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/35 p-4 backdrop-blur-[2px]">
        <div className="rounded-xl border border-[#E5E5E0] bg-white px-6 py-4 text-xs text-[#6B7280] shadow-lg">
          Cargando perfil del cliente...
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-[#111827]/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto overflow-x-hidden rounded-t-2xl border border-[#E5E5E0] bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:rounded-xl sm:pb-0">
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#E5E5E0] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-[#111827]">{profile.name}</h2>
              <span className="rounded-md bg-[#F7F7F5] px-2 py-0.5 text-[11px] font-medium text-[#6B7280]">
                Perfil #{profile.id}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              {profile.phone || 'Sin teléfono'} {profile.notes ? `· ${profile.notes}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="rounded-lg border border-[#D4D4CE] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F7F7F5]"
            >
              {editing ? 'Cancelar edición' : 'Editar perfil'}
            </button>
            <button
              type="button"
              onClick={() => onNewLoanForClient(profile.id)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1F2937]"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo préstamo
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

        <div className="p-6">
          {editing && (
            <form
              onSubmit={handleSaveInfo}
              className="mb-6 space-y-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] p-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#374151]">Nombre *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D4CE] bg-white px-3 py-1.5 text-sm text-[#111827] focus:border-[#111827] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#374151]">Teléfono</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D4CE] bg-white px-3 py-1.5 text-sm text-[#111827] focus:border-[#111827] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#374151]">Notas del cliente</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Dirección, referencias, historial..."
                  className="w-full rounded-lg border border-[#D4D4CE] bg-white px-3 py-1.5 text-sm text-[#111827] focus:border-[#111827] focus:outline-none"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#111827] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#1F2937]"
                >
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          )}

          {error && (
            <div className="mb-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          {/* Resumen financiero del cliente */}
          <div className="grid grid-cols-2 divide-x divide-[#E5E5E0] rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] sm:grid-cols-4">
            <div className="p-3.5">
              <div className="text-[11px] text-[#6B7280]">Total prestado</div>
              <div className="num mt-1 text-sm font-semibold text-[#111827]">
                {formatMoney(profile.summary.total_capital_lent)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-[#6B7280]">Total cobrado</div>
              <div className="num mt-1 text-sm font-semibold text-[#111827]">
                {formatMoney(profile.summary.total_collected)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-[#6B7280]">Interés generado</div>
              <div className="num mt-1 text-sm font-semibold text-[#15803D]">
                {formatMoney(profile.summary.total_interest_earned)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-[#6B7280]">Deuda actual</div>
              <div className="num mt-1 text-sm font-semibold text-[#B45309]">
                {formatMoney(profile.summary.total_outstanding)}
              </div>
            </div>
          </div>

          {/* Préstamos del cliente */}
          <div className="mt-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Préstamos ({profile.loans.length})
            </h3>
            {profile.loans.length === 0 ? (
              <p className="mt-2 text-xs text-[#9CA3AF]">Este cliente aún no tiene préstamos.</p>
            ) : (
              <div className="mt-2 overflow-hidden rounded-lg border border-[#E5E5E0]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E5E0] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6B7280]">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Fecha</th>
                      <th className="px-3 py-2.5 font-medium">Esquema</th>
                      <th className="px-3 py-2.5 text-right font-medium">Capital</th>
                      <th className="px-3 py-2.5 text-right font-medium">Saldo</th>
                      <th className="px-3 py-2.5 font-medium">Estado</th>
                      <th className="px-3 py-2.5 text-right font-medium">Ver</th>
                    </tr>
                  </thead>
                  <tbody className="num divide-y divide-[#E5E5E0] bg-white">
                    {profile.loans.map((l) => (
                      <tr key={l.id} className="hover:bg-[#FAF9F6]">
                        <td className="px-3 py-2.5 text-[#4B5563]">{l.start_date}</td>
                        <td className="px-3 py-2.5 text-[#374151]">
                          {l.type === 'sobre_saldo'
                            ? `Sobre saldo (${l.interest_rate}% ${l.frequency})`
                            : `Directo (${l.term_installments} pagos)`}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#4B5563]">
                          {formatMoney(l.principal)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[#111827]">
                          {formatMoney(l.remaining_balance)}
                        </td>
                        <td className="px-3 py-2.5 capitalize text-[#374151]">
                          {l.status.replace('_', ' ')}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenLoanDetail(l.id)}
                            className="rounded border border-[#D4D4CE] px-2 py-0.5 text-[11px] font-medium text-[#111827] hover:bg-[#F7F7F5]"
                          >
                            Detalle
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Últimos abonos del cliente */}
          <div className="mt-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Historial de abonos ({profile.payments.length})
            </h3>
            {profile.payments.length === 0 ? (
              <p className="mt-2 text-xs text-[#9CA3AF]">Sin abonos registrados todavía.</p>
            ) : (
              <div className="mt-2 overflow-hidden rounded-lg border border-[#E5E5E0]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E5E0] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6B7280]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Fecha</th>
                      <th className="px-3 py-2 text-right font-medium">Abono</th>
                      <th className="px-3 py-2 text-right font-medium">Interés</th>
                      <th className="px-3 py-2 text-right font-medium">Capital</th>
                    </tr>
                  </thead>
                  <tbody className="num divide-y divide-[#E5E5E0] bg-white">
                    {profile.payments.slice(0, 10).map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 text-[#4B5563]">{p.payment_date}</td>
                        <td className="px-3 py-2 text-right font-medium text-[#111827]">
                          {formatMoney(p.amount)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#15803D]">
                          {formatMoney(p.applied_interest)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#374151]">
                          {formatMoney(p.applied_principal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
