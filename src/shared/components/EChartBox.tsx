import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { ECElementEvent, EChartsCoreOption } from 'echarts/core'
import { useTheme } from '@/shared/lib/theme'

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  ToolboxComponent,
  CanvasRenderer,
])

interface EChartBoxProps {
  option: EChartsCoreOption
  height?: number
  className?: string
  ariaLabel?: string
  onChartClick?: (params: ECElementEvent) => void
}

/**
 * Contenedor ligero para Apache ECharts con tree-shaking, sincronización de tema
 * claro/oscuro, redimensionado automático y soporte de cross-filtering por clic.
 */
export function EChartBox({
  option,
  height = 290,
  className,
  ariaLabel,
  onChartClick,
}: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<echarts.ECharts | null>(null)
  const clickRef = useRef(onChartClick)
  const { theme } = useTheme()

  useEffect(() => {
    clickRef.current = onChartClick
  }, [onChartClick])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const instance = echarts.init(el, theme === 'dark' ? 'dark' : undefined, {
      renderer: 'canvas',
    })
    chartRef.current = instance

    const handleClick = (params: ECElementEvent) => {
      clickRef.current?.(params)
    }
    instance.on('click', handleClick)

    const observer = new ResizeObserver(() => {
      instance.resize()
    })
    observer.observe(el)

    return () => {
      observer.disconnect()
      instance.off('click', handleClick)
      instance.dispose()
      if (chartRef.current === instance) {
        chartRef.current = null
      }
    }
  }, [theme])

  useEffect(() => {
    const instance = chartRef.current
    if (!instance) return
    instance.setOption(
      {
        backgroundColor: 'transparent',
        ...option,
      },
      { notMerge: true },
    )
  }, [option, theme])

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className={className ? `w-full ${className}` : 'w-full'}
      role="img"
      aria-label={ariaLabel}
    />
  )
}
