import { formatMoney } from '../api.js';

export default function DashboardStats({ summary }) {
  if (!summary) return null;

  const recoveryPct = Math.min(100, Math.max(0, summary.capital_recovery_pct || 0));

  return (
    <div className="overflow-hidden rounded-xl border border-[#E5E5E0] bg-white">
      <div className="grid grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-[#E5E5E0]">
        {/* 1. Capital Prestado */}
        <div className="border-b border-r border-[#E5E5E0] p-3.5 sm:p-5 lg:border-b-0 lg:border-r-0">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#6B7280] sm:text-[11px]">
            Capital Prestado
          </div>
          <div className="num mt-1.5 text-lg font-semibold tracking-tight text-[#111827] sm:mt-2 sm:text-2xl">
            {formatMoney(summary.total_capital_lent)}
          </div>
          <div className="mt-2.5 flex items-center gap-2 sm:mt-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFECE6]">
              <div
                className="h-full rounded-full bg-[#111827] transition-all duration-300"
                style={{ width: `${recoveryPct}%` }}
              />
            </div>
            <span className="num text-[11px] font-medium text-[#4B5563]">
              {recoveryPct}%
            </span>
          </div>
        </div>

        {/* 2. Total Cobrado + Utilidad */}
        <div className="border-b border-[#E5E5E0] p-3.5 sm:p-5 lg:border-b-0">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#6B7280] sm:text-[11px]">
            Total Cobrado
          </div>
          <div className="num mt-1.5 text-lg font-semibold tracking-tight text-[#111827] sm:mt-2 sm:text-2xl">
            {formatMoney(summary.total_collected)}
          </div>
          <div className="num mt-2 flex flex-col gap-0.5 text-[11px] text-[#6B7280] sm:mt-2.5 sm:flex-row sm:items-center sm:justify-between sm:text-xs">
            <span className="truncate">Cap: {formatMoney(summary.total_principal_recovered)}</span>
            <span className="font-medium text-[#15803D]">
              +{formatMoney(summary.total_interest_earned)} int.
            </span>
          </div>
        </div>

        {/* 3. Saldo por Cobrar */}
        <div className="border-r border-[#E5E5E0] p-3.5 sm:p-5 lg:border-r-0">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#6B7280] sm:text-[11px]">
            Saldo en Calle
          </div>
          <div className="num mt-1.5 text-lg font-semibold tracking-tight text-[#111827] sm:mt-2 sm:text-2xl">
            {formatMoney(summary.total_outstanding)}
          </div>
          <div className="num mt-2 flex flex-col gap-0.5 text-[11px] text-[#6B7280] sm:mt-2.5 sm:flex-row sm:items-center sm:justify-between sm:text-xs">
            <span className="truncate">Activos: {formatMoney(summary.active_outstanding)}</span>
            {summary.recovery_outstanding > 0 && (
              <span className="font-medium text-[#B91C1C]">
                Cobranza: {formatMoney(summary.recovery_outstanding)}
              </span>
            )}
          </div>
        </div>

        {/* 4. Utilidad de Capital */}
        <div className="p-3.5 sm:p-5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#6B7280] sm:text-[11px]">
            Rendimiento
          </div>
          <div className="num mt-1.5 text-lg font-semibold tracking-tight text-[#15803D] sm:mt-2 sm:text-2xl">
            {summary.roi_pct}%
          </div>
          <div className="num mt-2 text-[11px] text-[#6B7280] sm:mt-2.5 sm:text-xs">
            {summary.net_cash_profit >= 0 ? (
              <span className="font-medium text-[#15803D]">
                Flujo: +{formatMoney(summary.net_cash_profit)}
              </span>
            ) : (
              <span>
                Falta: {formatMoney(Math.abs(summary.net_cash_profit))}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
