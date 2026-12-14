import React, { useId } from 'react';

interface MetricSparklineProps {
  data: number[];
  color?: string;
  height?: number;
  width?: number;
}

export const MetricSparkline: React.FC<MetricSparklineProps> = ({
  data,
  color = '#10b981',
  height = 36,
  width = 120
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `spark-fill-${uid}`;

  if (!data || data.length === 0) {
    return (
      <svg width={width} height={height} className="overflow-visible" aria-hidden="true">
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
      </svg>
    );
  }

  const samples = data.length === 1 ? [data[0]!, data[0]!] : data;
  const min = Math.min(...samples);
  const max = Math.max(...samples, min + 1);
  const range = max - min;

  const coords = samples.map((val, idx) => {
    const x = (idx / Math.max(samples.length - 1, 1)) * width;
    const y = height - ((val - min) / range) * (height - 8) - 4;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const points = coords.map((c) => `${c.x},${c.y}`);
  const pathD = `M ${points.join(' L ')}`;
  const areaPoints = `0,${height} ${points.join(' ')} ${width},${height}`;

  return (
    <svg width={width} height={height} className="overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradId})`} />
      <path
        d={pathD}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
