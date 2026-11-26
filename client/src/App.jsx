import { useEffect, useState, useMemo } from 'react';
import { Plus, Search } from 'lucide-react';
import { api, formatMoney } from './api.js';
import DashboardStats from './components/DashboardStats.jsx';
import LoanFormModal from './components/LoanFormModal.jsx';
import PaymentModal from './components/PaymentModal.jsx';
import LoanDetailModal from './components/LoanDetailModal.jsx';
import ClientsView from './components/ClientsView.jsx';
import ClientProfileModal from './components/ClientProfileModal.jsx';
import UpcomingCutsView from './components/UpcomingCutsView.jsx';

const MAIN_SECTIONS = [
  { id: 'loans', label: 'Préstamos' },
  { id: 'cuts', label: 'Próximos cortes (7d)' },
  { id: 'clients', label: 'Clientes' },
];

const LOAN_TABS = [
  { id: 'todos', label: 'Todos' },
  { id: 'activo', label: 'Activos' },
  { id: 'por_recuperar', label: 'En cobranza' },
  { id: 'liquidado', label: 'Liquidados' },
];

const STATUS_STYLE = {
  activo: {
    dot: 'bg-[#15803D]',
    badge: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
    label: 'Activo',
  },
  por_recuperar: {
    dot: 'bg-[#DC2626]',
    badge: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    label: 'En cobranza',
  },
  liquidado: {
    dot: 'bg-[#6B7280]',
    badge: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]',
    label: 'Liquidado',
  },
};

export default function App() {
  const [section, setSection] = useState('loans');
  const [summary, setSummary] = useState(null);
  const [loans, setLoans] = useState([]);
  const [clients, setClients] = useState([]);
  const [upcomingCuts, setUpcomingCuts] = useState([]);
  const [activeTab, setActiveTab] = useState('todos');
  const [search, setSearch] = useState('');

  const [showNewModal, setShowNewModal] = useState(false);
  const [preselectedClientId, setPreselectedClientId] = useState('');
  const [payingLoan, setPayingLoan] = useState(null);
  const [detailLoanId, setDetailLoanId] = useState(null);
  const [profileClientId, setProfileClientId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  async function refreshAll() {
    setLoading(true);
    setLoadError('');
    try {
      const [sumData, loansData, clientsData, cutsData] = await Promise.all([
        api.getSummary(),
        api.getLoans(activeTab),
        api.getClients(),
        api.getUpcomingCuts(),
      ]);
      setSummary(sumData);
      setLoans(loansData);
      setClients(clientsData);
      setUpcomingCuts(cutsData);
    } catch (err) {
      setLoadError(err?.message || 'Error al cargar datos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshAll();
  }, [activeTab]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshAll();
    };
    window.addEventListener('focus', refreshAll);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', refreshAll);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [activeTab]);

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return loans;
    return loans.filter((l) => l.client_name.toLowerCase().includes(q));
  }, [loans, search]);

  function openNewLoan(clientId = '') {
    setPreselectedClientId(clientId);
    setShowNewModal(true);
  }

  return (
    <div className="min-h-dvh bg-[#F7F7F5] text-[#111827] pb-[calc(32px+env(safe-area-inset-bottom))]">
      {/* Top Bar */}
      <nav className="sticky top-0 z-30 border-b border-[#E5E5E0] bg-white/95 backdrop-blur pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#111827] text-xs font-bold tracking-tight text-white">
                LP
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold tracking-tight text-[#111827]">
                  Libro de Préstamos
                </h1>
                <p className="truncate text-[11px] text-[#6B7280]">
                  Cartera personal · Cortes automáticos
                </p>
              </div>
            </div>

            <div className="hidden items-center gap-1 rounded-lg bg-[#F7F7F5] p-1 sm:flex">
              {MAIN_SECTIONS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSection(s.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    section === s.id
                      ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#E5E5E0]'
                      : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {s.label}
                  {s.id === 'cuts' && upcomingCuts.length > 0 && (
                    <span className="num ml-1.5 rounded-full bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309]">
                      {upcomingCuts.length}
                    </span>
                  )}
                  {s.id === 'clients' && (
                    <span className="num ml-1.5 text-[11px] text-[#9CA3AF]">
                      {clients.length}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => openNewLoan('')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#111827] px-3 py-2 text-xs font-medium text-white transition hover:bg-[#1F2937] active:bg-[#030712] sm:px-3.5"
          >
            <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span>Nuevo</span>
            <span className="hidden sm:inline">préstamo</span>
          </button>
        </div>

        {/* Mobile section switcher */}
        <div className="flex gap-1 border-t border-[#E5E5E0] bg-[#FAF9F6] px-3 py-2 sm:hidden">
          {MAIN_SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`flex-1 rounded-lg px-2 py-2 text-xs font-medium ${
                section === s.id
                  ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#E5E5E0]'
                  : 'text-[#6B7280]'
              }`}
            >
              {s.id === 'cuts' ? 'Cortes (7d)' : s.label}
              {s.id === 'cuts' && upcomingCuts.length > 0 && (
                <span className="num ml-1 rounded-full bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309]">
                  {upcomingCuts.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-6xl px-3.5 py-4 sm:px-6 sm:py-7 lg:px-8">
        {loadError && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={refreshAll}
              className="rounded-md bg-[#991B1B] px-3 py-1.5 font-medium text-white hover:bg-[#7F1D1D]"
            >
              Reintentar
            </button>
          </div>
        )}
        <DashboardStats summary={summary} />

        <div className="mt-6">
          {section === 'loans' && (
            <section className="overflow-hidden rounded-xl border border-[#E5E5E0] bg-white">
              <div className="flex flex-col justify-between gap-2.5 border-b border-[#E5E5E0] px-3.5 py-3 sm:px-5 sm:py-3.5 md:flex-row md:items-center">
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#F7F7F5] p-1 sm:inline-flex sm:flex-wrap">
                  {LOAN_TABS.map((tab) => {
                    const count =
                      summary?.counts &&
                      (tab.id === 'todos' ? summary.counts.total : summary.counts[tab.id]);
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`rounded-md px-1.5 py-1.5 text-[11px] font-medium transition sm:px-3 sm:text-xs ${
                          active
                            ? 'bg-white text-[#111827] shadow-xs ring-1 ring-[#E5E5E0]'
                            : 'text-[#6B7280] hover:text-[#111827]'
                        }`}
                      >
                        {tab.id === 'por_recuperar' ? 'Cobranza' : tab.label}
                        {count !== undefined && (
                          <span className="num ml-1 text-[10px] text-[#9CA3AF] sm:ml-1.5 sm:text-[11px]">{count}</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full md:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF] sm:h-3.5 sm:w-3.5" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar deudor..."
                    className="w-full rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] py-2 pl-9 pr-3 text-sm text-[#111827] placeholder-[#9CA3AF] focus:border-[#111827] focus:bg-white focus:outline-none sm:py-1.5 sm:pl-8 sm:text-xs"
                  />
                </div>
              </div>

              <div>
                {loading ? (
                  <div className="py-12 text-center text-xs text-[#6B7280]">
                    Cargando movimientos...
                  </div>
                ) : filteredLoans.length === 0 ? (
                  <div className="px-4 py-14 text-center">
                    <p className="text-sm font-medium text-[#374151]">
                      Sin préstamos en esta vista
                    </p>
                    <p className="mt-1 text-xs text-[#6B7280]">
                      Registra un préstamo sobre saldo o directo para comenzar tu libro.
                    </p>
                    <button
                      type="button"
                      onClick={() => openNewLoan('')}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4CE] bg-white px-4 py-2 text-xs font-medium text-[#111827] hover:bg-[#F7F7F5]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Nuevo préstamo
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Vista móvil en tarjetas */}
                    <div className="divide-y divide-[#E5E5E0] md:hidden">
                      {filteredLoans.map((loan) => {
                        const st = STATUS_STYLE[loan.status];
                        return (
                          <div key={loan.id} className="p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => setProfileClientId(loan.client_id)}
                                  className="block truncate text-left text-[15px] font-semibold text-[#111827] active:underline"
                                >
                                  {loan.client_name}
                                </button>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${st.badge}`}
                                  >
                                    <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                                    {st.label}
                                  </span>
                                  <span className="num text-[11px] text-[#6B7280]">
                                    {loan.start_date}
                                  </span>
                                </div>
                              </div>
                              <div className="num shrink-0 text-right">
                                <div className="text-[11px] text-[#6B7280]">Pendiente</div>
                                <div className="text-base font-bold text-[#111827]">
                                  {formatMoney(loan.remaining_balance)}
                                </div>
                              </div>
                            </div>

                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-[#FAF9F6] px-3 py-2 text-xs text-[#4B5563]">
                              {loan.type === 'sobre_saldo' ? (
                                <span>
                                  Sobre saldo · <span className="num font-medium">{loan.interest_rate}%</span> {loan.frequency}
                                  {loan.status === 'activo' && loan.next_interest_date && (
                                    <span className="num text-[#6B7280]"> · Corte {loan.next_interest_date}</span>
                                  )}
                                </span>
                              ) : (
                                <span>
                                  Directo · <span className="num">{loan.term_installments}</span> de{' '}
                                  <span className="num font-medium text-[#111827]">
                                    {formatMoney(loan.installment_amount)}
                                  </span>
                                </span>
                              )}
                              {loan.type === 'sobre_saldo' && loan.status === 'activo' ? (
                                <span className="num text-[11px] text-[#6B7280]">
                                  Cap {formatMoney(loan.remaining_principal)} · Int {formatMoney(loan.pending_interest)}
                                </span>
                              ) : (
                                <span className="num text-[11px] text-[#6B7280]">
                                  Capital {formatMoney(loan.principal)}
                                </span>
                              )}
                            </div>

                            <div className="mt-3 flex items-center gap-2">
                              {loan.status !== 'liquidado' && (
                                <button
                                  type="button"
                                  onClick={() => setPayingLoan(loan)}
                                  className="flex-1 rounded-lg bg-[#111827] py-2.5 text-xs font-semibold text-white active:bg-[#030712]"
                                >
                                  Registrar abono
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setDetailLoanId(loan.id)}
                                className="flex-1 rounded-lg border border-[#D4D4CE] bg-white py-2.5 text-xs font-semibold text-[#374151] active:bg-[#F7F7F5]"
                              >
                                Ver detalle
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Vista escritorio en tabla */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-[#E5E5E0] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6B7280]">
                          <tr>
                            <th className="px-5 py-3 font-medium">Deudor</th>
                            <th className="px-4 py-3 font-medium">Esquema</th>
                            <th className="px-4 py-3 text-right font-medium">Capital</th>
                            <th className="px-4 py-3 text-right font-medium">Saldo Pendiente</th>
                            <th className="px-4 py-3 font-medium">Estado</th>
                            <th className="px-5 py-3 text-right font-medium">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E5E0]">
                          {filteredLoans.map((loan) => {
                            const st = STATUS_STYLE[loan.status];
                            return (
                              <tr key={loan.id} className="transition hover:bg-[#FAF9F6]">
                                <td className="px-5 py-3.5">
                                  <button
                                    type="button"
                                    onClick={() => setProfileClientId(loan.client_id)}
                                    className="text-left text-sm font-medium text-[#111827] hover:underline"
                                  >
                                    {loan.client_name}
                                  </button>
                                  <div className="num text-[11px] text-[#6B7280]">
                                    {loan.start_date}
                                    {loan.type === 'sobre_saldo' && loan.status === 'activo' && loan.next_interest_date
                                      ? ` · Corte: ${loan.next_interest_date}`
                                      : ''}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-xs text-[#4B5563]">
                                  {loan.type === 'sobre_saldo' ? (
                                    <span>
                                      Sobre saldo · <span className="num">{loan.interest_rate}%</span> {loan.frequency}
                                      {loan.installment_amount > 0 && (
                                        <span className="num text-[#6B7280]">
                                          {' '}· Cuota {formatMoney(loan.installment_amount)}
                                        </span>
                                      )}
                                    </span>
                                  ) : (
                                    <span>
                                      Directo · <span className="num">{loan.term_installments}</span> de{' '}
                                      <span className="num font-medium text-[#111827]">
                                        {formatMoney(loan.installment_amount)}
                                      </span>
                                    </span>
                                  )}
                                </td>
                                <td className="num px-4 py-3.5 text-right text-xs text-[#4B5563]">
                                  {formatMoney(loan.principal)}
                                </td>
                                <td className="num px-4 py-3.5 text-right">
                                  <div className="text-sm font-semibold text-[#111827]">
                                    {formatMoney(loan.remaining_balance)}
                                  </div>
                                  {loan.type === 'sobre_saldo' && loan.status === 'activo' && (
                                    <div className="text-[11px] text-[#6B7280]">
                                      Cap {formatMoney(loan.remaining_principal)} · Int{' '}
                                      {formatMoney(loan.pending_interest)}
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${st.badge}`}
                                  >
                                    <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                                    {st.label}
                                  </span>
                                </td>
                                <td className="px-5 py-3.5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    {loan.status !== 'liquidado' && (
                                      <button
                                        type="button"
                                        onClick={() => setPayingLoan(loan)}
                                        className="rounded-md bg-[#111827] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1F2937]"
                                      >
                                        Abonar
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setDetailLoanId(loan.id)}
                                      className="rounded-md border border-[#D4D4CE] bg-white px-2.5 py-1 text-xs font-medium text-[#374151] hover:bg-[#F7F7F5]"
                                    >
                                      Detalle
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          {section === 'cuts' && (
            <UpcomingCutsView
              cuts={upcomingCuts}
              onOpenLoanDetail={(id) => setDetailLoanId(id)}
              onOpenClient={(id) => setProfileClientId(id)}
            />
          )}

          {section === 'clients' && (
            <ClientsView
              clients={clients}
              onSelectClient={(id) => setProfileClientId(id)}
              onRefresh={refreshAll}
              onNewLoanForClient={(id) => openNewLoan(id)}
            />
          )}
        </div>
      </main>

      {showNewModal && (
        <LoanFormModal
          clients={clients}
          preselectedClientId={preselectedClientId}
          onClose={() => setShowNewModal(false)}
          onCreated={() => {
            setShowNewModal(false);
            refreshAll();
          }}
        />
      )}

      {payingLoan && (
        <PaymentModal
          loan={payingLoan}
          onClose={() => setPayingLoan(null)}
          onSaved={() => {
            setPayingLoan(null);
            refreshAll();
          }}
        />
      )}

      {detailLoanId && (
        <LoanDetailModal
          loanId={detailLoanId}
          onClose={() => setDetailLoanId(null)}
          onUpdated={() => refreshAll()}
        />
      )}

      {profileClientId && (
        <ClientProfileModal
          clientId={profileClientId}
          onClose={() => setProfileClientId(null)}
          onUpdated={() => refreshAll()}
          onNewLoanForClient={(id) => {
            setProfileClientId(null);
            openNewLoan(id);
          }}
          onOpenLoanDetail={(id) => {
            setProfileClientId(null);
            setDetailLoanId(id);
          }}
        />
      )}
    </div>
  );
}
