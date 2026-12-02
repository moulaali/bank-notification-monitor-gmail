import { SeriesPoint } from '../lib/spending';
import { formatCents } from '../lib/money';

interface Props {
  data: SeriesPoint[];
  labelFor: (key: string) => string;
  height?: number;
}

export function BarChart({ data, labelFor, height = 160 }: Props) {
  const max = Math.max(1, ...data.map((d) => d.cents));
  return (
    <div className="flex items-end gap-1.5" style={{ height }}>
      {data.map((d) => {
        const h = Math.round((d.cents / max) * (height - 28));
        return (
          <div key={d.key} className="group flex flex-1 flex-col items-center justify-end gap-1">
            <div className="relative w-full">
              <div
                className="mx-auto w-full max-w-[26px] rounded-t-md bg-gradient-to-b from-brand-400 to-brand-600 transition-all"
                style={{ height: Math.max(2, h) }}
              />
              <div className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink-900 px-2 py-1 text-[10px] text-white group-hover:block">
                {formatCents(d.cents)}
              </div>
            </div>
            <span className="truncate text-[10px] text-ink-400">{labelFor(d.key)}</span>
          </div>
        );
      })}
    </div>
  );
}
