import { formatMoney } from '../api.js';

export default function DashboardStats({ summary }) {
  if (!summary) return null;

  const recoveryPct = Math.min(100, Math.max(0, summary.capital_recovery_pct || 0));

  return (
    <div className="overflow-hidden rounded-xl border border-[#E5E5E0] bg-white">
      <div className="grid grid-cols-1 divide-y divide-[#E5E5E0] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {/* 1. Capital Prestado */}
        <div className="p-5 sm:border-b sm:border-r sm:border-[#E5E5E0] lg:border-b-0 lg:border-r-0">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
            Capital Prestado
          </div>
          <div className="num mt-2 text-2xl font-semibold tracking-tight text-[#111827]">
            {formatMoney(summary.total_capital_lent)}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFECE6]">
              <div
                className="h-full rounded-full bg-[#111827] transition-all duration-300"
                style={{ width: `${recoveryPct}%` }}
              />
            </div>
            <span className="num text-[11px] font-medium text-[#4B5563]">
              {recoveryPct}% rec.
            </span>
          </div>
        </div>

        {/* 2. Total Cobrado + Utilidad */}
        <div className="p-5 sm:border-b sm:border-[#E5E5E0] lg:border-b-0">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
            Total Cobrado
          </div>
          <div className="num mt-2 text-2xl font-semibold tracking-tight text-[#111827]">
            {formatMoney(summary.total_collected)}
          </div>
          <div className="num mt-2.5 flex items-center justify-between text-xs text-[#6B7280]">
            <span>Capital: {formatMoney(summary.total_principal_recovered)}</span>
            <span className="font-medium text-[#15803D]">
              +{formatMoney(summary.total_interest_earned)} int.
            </span>
          </div>
        </div>

        {/* 3. Saldo por Cobrar */}
        <div className="p-5 sm:border-r sm:border-[#E5E5E0] lg:border-r-0">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
            Saldo en Calle
          </div>
          <div className="num mt-2 text-2xl font-semibold tracking-tight text-[#111827]">
            {formatMoney(summary.total_outstanding)}
          </div>
          <div className="num mt-2.5 flex items-center justify-between text-xs text-[#6B7280]">
            <span>Activos: {formatMoney(summary.active_outstanding)}</span>
            {summary.recovery_outstanding > 0 && (
              <span className="font-medium text-[#B91C1C]">
                En cobranza: {formatMoney(summary.recovery_outstanding)}
              </span>
            )}
          </div>
        </div>

        {/* 4. Utilidad de Capital */}
        <div className="p-5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
            Rendimiento / Utilidad
          </div>
          <div className="num mt-2 text-2xl font-semibold tracking-tight text-[#15803D]">
            {summary.roi_pct}%
          </div>
          <div className="num mt-2.5 text-xs text-[#6B7280]">
            {summary.net_cash_profit >= 0 ? (
              <span className="font-medium text-[#15803D]">
                Flujo neto: +{formatMoney(summary.net_cash_profit)}
              </span>
            ) : (
              <span>
                Falta recuperar: {formatMoney(Math.abs(summary.net_cash_profit))}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
