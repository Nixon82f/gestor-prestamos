import { useState, useMemo } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { api, formatMoney } from '../api.js';

export default function ClientsView({ clients, onSelectClient, onRefresh, onNewLoanForClient }) {
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.toLowerCase().includes(q))
    );
  }, [clients, search]);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createClient({ name, phone, notes });
      setName('');
      setPhone('');
      setNotes('');
      setShowCreate(false);
      onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(client) {
    if (!window.confirm(`¿Eliminar al cliente ${client.name}?`)) return;
    setError('');
    try {
      await api.deleteClient(client.id);
      onRefresh();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-[#E5E5E0] bg-white">
      <div className="flex flex-col justify-between gap-2.5 border-b border-[#E5E5E0] px-3.5 py-3 sm:px-5 sm:py-3.5 md:flex-row md:items-center">
        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF] sm:h-3.5 sm:w-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente o teléfono..."
            className="w-full rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] py-2 pl-9 pr-3 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:bg-white focus:outline-none sm:py-1.5 sm:pl-8 sm:text-xs"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2.5 text-xs font-medium text-white hover:bg-[#1F2937] sm:py-2"
        >
          <Plus className="h-3.5 w-3.5" />
          Registrar cliente
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="border-b border-[#E5E5E0] bg-[#FAF9F6] px-5 py-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre completo *"
              className="rounded-lg border border-[#D4D4CE] bg-white px-3 py-2 text-xs text-[#111827] focus:border-[#111827] focus:outline-none"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Teléfono"
              className="rounded-lg border border-[#D4D4CE] bg-white px-3 py-2 text-xs text-[#111827] focus:border-[#111827] focus:outline-none"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas / referencia"
              className="rounded-lg border border-[#D4D4CE] bg-white px-3 py-2 text-xs text-[#111827] focus:border-[#111827] focus:outline-none"
            />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-[#D4D4CE] bg-white px-3 py-1.5 text-xs font-medium text-[#374151]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#111827] px-3.5 py-1.5 text-xs font-medium text-white"
            >
              {saving ? 'Guardando...' : 'Guardar cliente'}
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="border-b border-[#FECACA] bg-[#FEF2F2] px-5 py-2.5 text-xs text-[#B91C1C]">
          {error}
        </div>
      )}

      <div>
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#6B7280]">
            No hay clientes registrados todavía.
          </div>
        ) : (
          <>
            {/* Vista móvil en tarjetas */}
            <div className="divide-y divide-[#E5E5E0] md:hidden">
              {filtered.map((c) => (
                <div key={c.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectClient(c.id)}
                        className="block truncate text-left text-[15px] font-semibold text-[#111827] active:underline"
                      >
                        {c.name}
                      </button>
                      <div className="num mt-0.5 text-xs text-[#6B7280]">
                        {c.phone || 'Sin teléfono'} · {c.loans_count} prést. ({c.active_loans} act.)
                      </div>
                      {c.notes && <div className="mt-0.5 text-[11px] text-[#6B7280]">{c.notes}</div>}
                    </div>
                    <div className="num shrink-0 text-right">
                      <div className="text-[11px] text-[#6B7280]">Deuda actual</div>
                      <div className="text-base font-bold text-[#111827]">
                        {formatMoney(c.total_debt)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNewLoanForClient(c.id)}
                      className="flex-1 rounded-lg bg-[#111827] py-2.5 text-xs font-semibold text-white active:bg-[#030712]"
                    >
                      Prestar
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectClient(c.id)}
                      className="flex-1 rounded-lg border border-[#D4D4CE] bg-white py-2.5 text-xs font-semibold text-[#374151] active:bg-[#F7F7F5]"
                    >
                      Perfil
                    </button>
                    {c.loans_count === 0 && (
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        title="Eliminar cliente"
                        className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Vista escritorio en tabla */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E5E0] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6B7280]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Cliente</th>
                    <th className="px-4 py-3 font-medium">Teléfono</th>
                    <th className="px-4 py-3 text-right font-medium">Préstamos</th>
                    <th className="px-4 py-3 text-right font-medium">Total Prestado</th>
                    <th className="px-4 py-3 text-right font-medium">Deuda Actual</th>
                    <th className="px-5 py-3 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E0]">
                  {filtered.map((c) => (
                    <tr key={c.id} className="transition hover:bg-[#FAF9F6]">
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => onSelectClient(c.id)}
                          className="text-left font-medium text-[#111827] hover:underline"
                        >
                          {c.name}
                        </button>
                        {c.notes && <div className="text-[11px] text-[#6B7280]">{c.notes}</div>}
                      </td>
                      <td className="num px-4 py-3.5 text-xs text-[#4B5563]">
                        {c.phone || '—'}
                      </td>
                      <td className="num px-4 py-3.5 text-right text-xs text-[#4B5563]">
                        {c.loans_count} ({c.active_loans} act.)
                      </td>
                      <td className="num px-4 py-3.5 text-right text-xs text-[#4B5563]">
                        {formatMoney(c.total_lent)}
                      </td>
                      <td className="num px-4 py-3.5 text-right text-sm font-semibold text-[#111827]">
                        {formatMoney(c.total_debt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onNewLoanForClient(c.id)}
                            className="rounded-md bg-[#111827] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1F2937]"
                          >
                            Prestar
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectClient(c.id)}
                            className="rounded-md border border-[#D4D4CE] bg-white px-2.5 py-1 text-xs font-medium text-[#374151] hover:bg-[#F7F7F5]"
                          >
                            Perfil
                          </button>
                          {c.loans_count === 0 && (
                            <button
                              type="button"
                              onClick={() => handleDelete(c)}
                              title="Eliminar cliente"
                              className="rounded-md p-1 text-[#9CA3AF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
