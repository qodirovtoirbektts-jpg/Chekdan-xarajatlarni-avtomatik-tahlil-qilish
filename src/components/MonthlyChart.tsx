import { useState } from 'react';
import type { MonthlyAggregate } from '../types/receipt.ts';
import { formatCurrency } from '../utils/receiptParser.ts';

interface MonthlyChartProps {
  data: MonthlyAggregate[];
  selectedMonth: string | 'Barchasi';
  onSelectMonth: (monthKey: string | 'Barchasi') => void;
  currency?: string;
}

export function MonthlyChart({
  data,
  selectedMonth,
  onSelectMonth,
  currency = 'UZS',
}: MonthlyChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50 p-6 text-center">
        <div>
          <p className="text-sm font-medium text-slate-700">Oylik grafik uchun ma’lumot yo‘q</p>
          <p className="mt-1 text-xs text-slate-500">Chek skanerlanganda oylik dinamika shu yerda paydo bo‘ladi.</p>
        </div>
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => d.totalAmount), 1);
  const chartHeight = 200;
  const chartWidth = Math.max(460, data.length * 92);
  const padTop = 24;
  const padBottom = 36;
  const padLeft = 16;
  const padRight = 16;
  const plotHeight = chartHeight - padTop - padBottom;
  const slotWidth = (chartWidth - padLeft - padRight) / data.length;
  const barWidth = Math.min(44, Math.max(22, slotWidth * 0.5));

  const gridLevels = [0.25, 0.5, 0.75, 1];
  const activePoint =
    hoveredIdx !== null
      ? data[hoveredIdx]
      : selectedMonth !== 'Barchasi'
        ? data.find((d) => d.monthKey === selectedMonth) ?? null
        : null;

  return (
    <div className="w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Oylik xarajatlar dinamikasi</h3>
          <p className="text-xs text-slate-500">Filtrlash uchun oy ustunini bosing</p>
        </div>
        <div className="flex items-center gap-3">
          {activePoint && (
            <div className="text-right">
              <p className="text-xs font-medium text-slate-500">{activePoint.label}</p>
              <p className="font-mono text-sm font-semibold text-teal-700 tabular-nums">
                {formatCurrency(activePoint.totalAmount, currency)} · {activePoint.receiptCount} chek
              </p>
            </div>
          )}
          {selectedMonth !== 'Barchasi' && (
            <button
              type="button"
              onClick={() => onSelectMonth('Barchasi')}
              className="text-xs font-medium text-teal-700 hover:text-teal-900 underline underline-offset-2 whitespace-nowrap"
            >
              Barcha oylar
            </button>
          )}
        </div>
      </div>

      <div className={data.length > 6 ? 'overflow-x-auto' : ''}>
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className={`h-52 sm:h-56 w-full ${data.length > 6 ? 'min-w-[480px]' : ''}`}
          role="img"
          aria-label="Oylik xarajatlar ustunli grafigi"
        >
          {gridLevels.map((lvl) => {
            const y = padTop + plotHeight * (1 - lvl);
            return (
              <line
                key={lvl}
                x1={padLeft}
                x2={chartWidth - padRight}
                y1={y}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            );
          })}

          <line
            x1={padLeft}
            x2={chartWidth - padRight}
            y1={padTop + plotHeight}
            y2={padTop + plotHeight}
            stroke="#cbd5e1"
            strokeWidth="1"
          />

          {data.map((point, idx) => {
            const barH = Math.max(4, (point.totalAmount / maxVal) * plotHeight);
            const x = padLeft + idx * slotWidth + (slotWidth - barWidth) / 2;
            const y = padTop + plotHeight - barH;
            const isHovered = hoveredIdx === idx;
            const isSelected = selectedMonth === point.monthKey;
            const hasSelection = selectedMonth !== 'Barchasi';

            const fill = isSelected || isHovered ? '#0f766e' : '#14b8a6';
            const fillOpacity = hasSelection ? (isSelected ? 1 : 0.35) : isHovered ? 1 : 0.85;

            const toggleMonth = () =>
              onSelectMonth(isSelected ? 'Barchasi' : point.monthKey);

            return (
              <g
                key={point.monthKey}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${point.label}: ${formatCurrency(point.totalAmount, currency)}`}
                onClick={toggleMonth}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleMonth();
                  }
                }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx="4"
                  fill={fill}
                  fillOpacity={fillOpacity}
                />
                <text
                  x={x + barWidth / 2}
                  y={y - 6}
                  textAnchor="middle"
                  className="fill-slate-600 font-mono text-[10px] font-medium"
                >
                  {Math.round(point.totalAmount / 1000)}k
                </text>
                <text
                  x={x + barWidth / 2}
                  y={padTop + plotHeight + 18}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${
                    isSelected ? 'fill-teal-800 font-semibold' : 'fill-slate-600'
                  }`}
                >
                  {point.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
