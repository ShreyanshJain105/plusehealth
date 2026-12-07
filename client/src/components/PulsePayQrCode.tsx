import * as React from 'react';
import { generateQrMatrix } from '@/lib/qrEncoder';

interface PulsePayQrCodeProps {
  payload: string;
  sizePx?: number;
  label?: string;
}

export function PulsePayQrCode({
  payload,
  sizePx = 192,
  label = 'PulsePay UPI QR Code',
}: PulsePayQrCodeProps) {
  const matrix = React.useMemo(() => generateQrMatrix(payload), [payload]);
  const count = matrix.length;
  const quiet = 3;
  const viewSize = count + quiet * 2;

  return (
    <div className="inline-flex flex-col items-center rounded-2xl border bg-white p-3 shadow-xs">
      <svg
        role="img"
        aria-label={label}
        width={sizePx}
        height={sizePx}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        shapeRendering="crispEdges"
      >
        <rect x={0} y={0} width={viewSize} height={viewSize} fill="#ffffff" />
        {matrix.map((row, r) =>
          row.map((dark, c) =>
            dark ? (
              <rect
                key={`${r}-${c}`}
                x={c + quiet}
                y={r + quiet}
                width={1}
                height={1}
                fill="#0c1726"
              />
            ) : null
          )
        )}
      </svg>
    </div>
  );
}
