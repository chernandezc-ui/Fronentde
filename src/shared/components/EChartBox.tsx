import { useEffect, useRef, useState } from 'react'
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
  const [domDark, setDomDark] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false,
  )
  const isDark = typeof document !== 'undefined' ? domDark : theme === 'dark'

  useEffect(() => {
    clickRef.current = onChartClick
  }, [onChartClick])

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
      return
    }

    const syncThemeFromDom = () => {
      const nextDark = document.documentElement.classList.contains('dark')
      setDomDark((prev) => (prev === nextDark ? prev : nextDark))
    }

    const observer = new MutationObserver(syncThemeFromDom)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })

    return () => {
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const instance = echarts.init(el, isDark ? 'dark' : undefined, {
      renderer: 'canvas',
    })
    chartRef.current = instance

    const handleClick = (params: ECElementEvent) => {
      clickRef.current?.(params)
    }
    instance.on('click', handleClick)

    let rafId: number | null = null
    const observer = new ResizeObserver(() => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId)
      }
      rafId = requestAnimationFrame(() => {
        rafId = null
        if (!instance.isDisposed() && el.clientWidth > 0 && el.clientHeight > 0) {
          instance.resize()
        }
      })
    })
    observer.observe(el)

    return () => {
      observer.disconnect()
      if (rafId !== null) {
        cancelAnimationFrame(rafId)
        rafId = null
      }
      instance.off('click', handleClick)
      instance.dispose()
      if (chartRef.current === instance) {
        chartRef.current = null
      }
    }
  }, [isDark])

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
  }, [option, isDark])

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
