import { Printer, MessageCircle, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { formatMoney } from '../api.js';

export function buildWhatsAppText(receipt) {
  const lines = [
    `*COMPROBANTE DE ABONO*`,
    `Recibo: #${String(receipt.paymentId || '').padStart(4, '0')}`,
    `Fecha: ${receipt.paymentDate}`,
    `Cliente: ${receipt.clientName}`,
    `------------------------`,
    `Monto abonado: *${formatMoney(receipt.amount)}*`,
    `• A interés: ${formatMoney(receipt.appliedInterest)}`,
    `• A capital: ${formatMoney(receipt.appliedPrincipal)}`,
    `------------------------`,
    receipt.balanceAfter <= 0.01
      ? `Estado: *PRÉSTAMO LIQUIDADO (C$ 0.00)*`
      : `Saldo restante: *${formatMoney(receipt.balanceAfter)}*`,
  ];
  if (receipt.notes) {
    lines.push(`Nota: ${receipt.notes}`);
  }
  lines.push('', '¡Gracias por su pago!');
  return lines.join('\n');
}

export function openPrintReceipt(receipt) {
  const win = window.open('', '_blank', 'width=420,height=640');
  if (!win) return;

  const statusLine =
    receipt.balanceAfter <= 0.01
      ? `<div class="row total"><span>Saldo restante</span><span>LIQUIDADO (C$ 0.00)</span></div>`
      : `<div class="row total"><span>Saldo restante</span><span>${formatMoney(receipt.balanceAfter)}</span></div>`;

  win.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Recibo #${String(receipt.paymentId || '').padStart(4, '0')}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111827; margin: 24px; }
    .card { max-width: 340px; margin: 0 auto; border: 1px solid #d4d4ce; border-radius: 8px; padding: 20px; }
    .header { text-align: center; border-bottom: 1px dashed #d4d4ce; padding-bottom: 12px; margin-bottom: 14px; }
    .title { font-size: 15px; font-weight: 700; margin: 0; }
    .sub { font-size: 11px; color: #6b7280; margin-top: 4px; }
    .row { display: flex; justify-content: space-between; font-size: 12px; margin: 7px 0; font-variant-numeric: tabular-nums; }
    .divider { border-top: 1px dashed #d4d4ce; margin: 12px 0; }
    .total { font-size: 14px; font-weight: 700; }
    .footer { text-align: center; font-size: 11px; color: #6b7280; margin-top: 16px; }
    @media print { body { margin: 0; } .card { border: none; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <p class="title">COMPROBANTE DE ABONO</p>
      <div class="sub">Recibo #${String(receipt.paymentId || '').padStart(4, '0')} · ${receipt.paymentDate}</div>
    </div>
    <div class="row"><span>Cliente</span><strong>${receipt.clientName}</strong></div>
    <div class="divider"></div>
    <div class="row total"><span>Monto abonado</span><span>${formatMoney(receipt.amount)}</span></div>
    <div class="row"><span>Aplicado a interés</span><span>${formatMoney(receipt.appliedInterest)}</span></div>
    <div class="row"><span>Aplicado a capital</span><span>${formatMoney(receipt.appliedPrincipal)}</span></div>
    <div class="divider"></div>
    ${statusLine}
    ${receipt.notes ? `<div class="row"><span>Referencia</span><span>${receipt.notes}</span></div>` : ''}
    <div class="footer">Gracias por su pago</div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

export default function ReceiptView({ receipt, onDone }) {
  const [copied, setCopied] = useState(false);

  const cleanPhone = (receipt.clientPhone || '').replace(/\D/g, '');
  const waText = encodeURIComponent(buildWhatsAppText(receipt));
  const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${waText}` : `https://wa.me/?text=${waText}`;

  async function handleCopy() {
    await navigator.clipboard.writeText(buildWhatsAppText(receipt));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-dashed border-[#D4D4CE] bg-[#FAF9F6] p-4 text-xs">
        <div className="border-b border-dashed border-[#D4D4CE] pb-3 text-center">
          <div className="text-xs font-bold tracking-wider text-[#111827]">
            COMPROBANTE DE ABONO
          </div>
          <div className="num mt-0.5 text-[11px] text-[#6B7280]">
            Recibo #{String(receipt.paymentId || '').padStart(4, '0')} · {receipt.paymentDate}
          </div>
        </div>

        <div className="num mt-3 space-y-1.5">
          <div className="flex justify-between">
            <span className="text-[#6B7280]">Cliente</span>
            <strong className="text-[#111827]">{receipt.clientName}</strong>
          </div>
          <div className="flex justify-between border-t border-dashed border-[#E5E5E0] pt-2 text-sm">
            <span className="font-medium text-[#111827]">Abono recibido</span>
            <strong className="font-bold text-[#111827]">{formatMoney(receipt.amount)}</strong>
          </div>
          <div className="flex justify-between text-[#4B5563]">
            <span>A interés</span>
            <span className="text-[#15803D]">{formatMoney(receipt.appliedInterest)}</span>
          </div>
          <div className="flex justify-between text-[#4B5563]">
            <span>A capital</span>
            <span>{formatMoney(receipt.appliedPrincipal)}</span>
          </div>
          <div className="flex justify-between border-t border-dashed border-[#E5E5E0] pt-2">
            <span className="font-medium text-[#111827]">Saldo restante</span>
            <strong className={receipt.balanceAfter <= 0.01 ? 'text-[#15803D]' : 'text-[#111827]'}>
              {receipt.balanceAfter <= 0.01 ? 'LIQUIDADO (C$ 0.00)' : formatMoney(receipt.balanceAfter)}
            </strong>
          </div>
          {receipt.notes && (
            <div className="flex justify-between text-[#6B7280]">
              <span>Referencia</span>
              <span>{receipt.notes}</span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <a
          href={waUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-2 text-xs font-medium text-white hover:bg-[#166534]"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          WhatsApp
        </a>
        <button
          type="button"
          onClick={() => openPrintReceipt(receipt)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111827] px-3 py-2 text-xs font-medium text-white hover:bg-[#1F2937]"
        >
          <Printer className="h-3.5 w-3.5" />
          Imprimir / PDF
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D4D4CE] bg-white px-3 py-2 text-xs font-medium text-[#374151] hover:bg-[#F7F7F5]"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>

      <div className="flex justify-end border-t border-[#E5E5E0] pt-3">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-[#D4D4CE] bg-white px-4 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F7F7F5]"
        >
          Listo
        </button>
      </div>
    </div>
  );
}
