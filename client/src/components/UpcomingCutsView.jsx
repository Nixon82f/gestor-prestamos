import { formatMoney } from '../api.js';

export default function UpcomingCutsView({ cuts, onOpenLoanDetail, onOpenClient }) {
  const totalProjected = cuts.reduce((s, c) => s + Number(c.projected_interest || 0), 0);

  return (
    <section className="overflow-hidden rounded-xl border border-[#E5E5E0] bg-white">
      <div className="flex flex-col justify-between gap-2 border-b border-[#E5E5E0] px-5 py-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-sm font-semibold text-[#111827]">
            Próximos cortes de interés (próximos 7 días)
          </h2>
          <p className="text-xs text-[#6B7280]">
            Préstamos sobre saldo cuyo interés se generará automáticamente al llegar la fecha de corte.
          </p>
        </div>
        <div className="num text-right">
          <div className="text-[11px] uppercase tracking-wider text-[#6B7280]">
            Interés proyectado (7d)
          </div>
          <div className="text-base font-semibold text-[#15803D]">
            +{formatMoney(totalProjected)}
          </div>
        </div>
      </div>

      <div>
        {cuts.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-[#6B7280]">
            No hay préstamos sobre saldo con corte de interés en los próximos 7 días.
          </div>
        ) : (
          <>
            {/* Vista móvil en tarjetas */}
            <div className="num divide-y divide-[#E5E5E0] md:hidden">
              {cuts.map((c) => {
                const daysLabel =
                  c.days_until_cut === 0
                    ? 'Hoy'
                    : c.days_until_cut === 1
                    ? 'Mañana'
                    : `En ${c.days_until_cut} días`;

                return (
                  <div key={c.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenClient(c.client_id)}
                          className="block truncate text-left text-[15px] font-semibold text-[#111827] active:underline"
                        >
                          {c.client_name}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                              c.days_until_cut <= 1
                                ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                                : 'border-[#E5E5E0] bg-[#F7F7F5] text-[#4B5563]'
                            }`}
                          >
                            {daysLabel}
                          </span>
                          <span className="text-[11px] text-[#6B7280]">
                            Corte {c.next_interest_date}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-[11px] text-[#6B7280]">Interés</div>
                        <div className="text-base font-bold text-[#15803D]">
                          +{formatMoney(c.projected_interest)}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[#FAF9F6] px-3 py-2 text-xs text-[#4B5563]">
                      <span>{c.interest_rate}% {c.frequency}</span>
                      <span>Capital: {formatMoney(c.remaining_principal)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenLoanDetail(c.id)}
                      className="mt-3 w-full rounded-lg border border-[#D4D4CE] bg-white py-2.5 text-xs font-semibold text-[#374151] active:bg-[#F7F7F5]"
                    >
                      Ver préstamo
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Vista escritorio en tabla */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E5E0] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#6B7280]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Cliente</th>
                    <th className="px-4 py-3 font-medium">Fecha de corte</th>
                    <th className="px-4 py-3 font-medium">Faltan</th>
                    <th className="px-4 py-3 text-right font-medium">Capital pendiente</th>
                    <th className="px-4 py-3 text-right font-medium">Interés a generar</th>
                    <th className="px-5 py-3 text-right font-medium">Detalle</th>
                  </tr>
                </thead>
                <tbody className="num divide-y divide-[#E5E5E0]">
                  {cuts.map((c) => {
                    const daysLabel =
                      c.days_until_cut === 0
                        ? 'Hoy'
                        : c.days_until_cut === 1
                        ? 'Mañana'
                        : `En ${c.days_until_cut} días`;

                    return (
                      <tr key={c.id} className="transition hover:bg-[#FAF9F6]">
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => onOpenClient(c.client_id)}
                            className="font-medium text-[#111827] hover:underline"
                          >
                            {c.client_name}
                          </button>
                          <div className="text-[11px] text-[#6B7280]">
                            {c.interest_rate}% {c.frequency}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#374151]">
                          {c.next_interest_date}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                              c.days_until_cut <= 1
                                ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                                : 'border-[#E5E5E0] bg-[#F7F7F5] text-[#4B5563]'
                            }`}
                          >
                            {daysLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs text-[#4B5563]">
                          {formatMoney(c.remaining_principal)}
                        </td>
                        <td className="px-4 py-3.5 text-right text-sm font-semibold text-[#15803D]">
                          +{formatMoney(c.projected_interest)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenLoanDetail(c.id)}
                            className="rounded-md border border-[#D4D4CE] bg-white px-2.5 py-1 text-xs font-medium text-[#374151] hover:bg-[#F7F7F5]"
                          >
                            Ver préstamo
                          </button>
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
  );
}
