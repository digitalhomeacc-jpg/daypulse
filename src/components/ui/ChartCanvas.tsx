import { useEffect, useRef } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  RadarController,
  RadialLinearScale,
  Tooltip,
  type ChartConfiguration,
  type ChartData,
  type ChartOptions,
  type ChartType,
} from 'chart.js';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  RadarController,
  RadialLinearScale,
  CategoryScale,
  LinearScale,
  Filler,
  Legend,
  Tooltip
);

interface ChartCanvasProps<TType extends ChartType> {
  type: TType;
  data: ChartData<TType>;
  options: ChartOptions<TType>;
  className?: string;
}

/**
 * Mounts Chart.js once per container and updates data/options IN PLACE via `chart.update('none')`
 * so state updates never destroy/recreate canvas instances or cause mobile flicker.
 */
export function ChartCanvas<TType extends ChartType>({
  type,
  data,
  options,
  className = 'w-full h-full',
}: ChartCanvasProps<TType>) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<TType> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cfg: ChartConfiguration<TType> = {
      type,
      data,
      options: {
        ...options,
        animation: { duration: 240 },
      },
    };
    const instance = new Chart(canvas, cfg);
    chartRef.current = instance;

    return () => {
      instance.destroy();
      chartRef.current = null;
    };
    // Mount once for the given chart type
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.data = data;
    chart.options = {
      ...options,
      animation: false,
    };
    chart.update('none');
  }, [data, options]);

  return (
    <div className={`relative ${className}`}>
      <canvas ref={canvasRef} />
    </div>
  );
}
