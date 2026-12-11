# Plan de Mejoras — Módulo de Analíticas BI y Experiencia Power BI

**Repositorio:** `Fronentde` (`main`)  
**Alcance analizado:** `/analytics`, `/` (Centro de Control), `/evaluaciones`, `/proyecciones`, `EChartBox`, `vite.config.ts`  
**Fecha:** 2026-12-11  
**Metodología:** Auditoría paralela en dos frentes (**BI UX & Dominio Agrícola** + **Performance & Contratos de Datos**).

---

## Resumen Ejecutivo

El portal ya cuenta con el módulo **Analytics BI (`/analytics`)** sobre **Apache ECharts** con slicers globales, cross-filtering y exportación PNG, además de los nuevos KPIs/gráficos en **Centro de Control (`/`)**. La revisión identificó **10 mejoras concretas** clasificadas en **P0 (exactitud y bugs)**, **P1 (experiencia Power BI y rendimiento)** y **P2 (accesibilidad y productividad)** para llevar las analíticas a nivel producción.

---

## P0 — Exactitud de datos y bugs detectados

### 1. Sincronización real de tema claro/oscuro en `EChartBox`
- **Archivos:** `src/shared/components/EChartBox.tsx`, `src/shared/lib/theme.ts`, `src/app/layouts/AppShell.tsx`
- **Problema:** `useTheme()` usa `useState` local por componente. Cuando el usuario alterna el tema en la topbar (`AppShell`), `EChartBox` no recibe el cambio y los gráficos quedan con el tema anterior hasta desmontarse.
- **Mejora:** Observar `document.documentElement.classList.contains('dark')` con `MutationObserver` (o centralizar tema en Zustand/Context) y envolver `instance.resize()` en `requestAnimationFrame` con guardia `clientWidth > 0`.

### 2. Alinear definición de "Listos Six-Week" (3/3 vs 4/4) y ponderar peso de baya
- **Archivos:** `src/features/analytics/analyticsUtils.ts`, `src/features/analytics/AnalyticsPage.tsx`, `src/features/evaluaciones/components/PreparacionSixWeekView.tsx`
- **Problema:** `analyticsUtils.ts` considera listo un módulo con **3/3** insumos (`conteo`, `peladas`, `pesos`), mientras `PreparacionSixWeekView.tsx` exige **4/4** (incluyendo `plantas_censo > 0`). Además, `pesoPromedioG` promedia sin ponderar por `plantas_censo` o `cosecha_toneladas`.
- **Mejora:** Unificar la regla a **4/4** en `countSixWeekInputs` + gráfico de cobertura, y ponderar `pesoPromedioG` por volumen productivo.

### 3. Límite de 200 filas en `/api/v1/auditoria/bitacora` para series de 14–30 días
- **Archivos:** `src/features/analytics/AnalyticsPage.tsx`, `src/features/dashboard/components/DashboardAnalyticsSection.tsx`, `src/features/auditoria/auditoriaUtils.ts`
- **Problema:** Con ~23 tablas corriendo diariamente, una ventana de 14–30 días supera `tamano=200`. La página 1 trunca silenciosamente los días más antiguos y subestima KPIs sin avisar.
- **Mejora:**
  - *Corto plazo (frontend):* mostrar aviso visible cuando `bitacoraQuery.data.total > items.length`.
  - *Definitivo (backend):* crear endpoint agregado `GET /api/v1/auditoria/bitacora/serie-diaria?dias=30&tabla_destino=...` en SQL Server.

### 4. Desfase horario UTC vs. local y errores silenciosos en consultas BI
- **Archivos:** `src/features/dashboard/dashboardAnalytics.ts`, `src/features/analytics/AnalyticsPage.tsx`, `src/features/dashboard/components/DashboardAnalyticsSection.tsx`
- **Problema:** `extractDateKey` toma el prefijo literal `YYYY-MM-DD` (si llega UTC `...Z`, corridas nocturnas después de las 19:00 Lima caen al día siguiente). Además, `AnalyticsPage` solo muestra `<ApiErrorBanner>` para `evaluacionesQuery.isError` y oculta fallos de `bitacoraQuery` / `cuarentenaQuery` mostrando `0` o gráficos vacíos.
- **Mejora:** Parsear `fecha_inicio` a fecha local al agrupar por día; agregar banners de error y `<Skeleton />` en KPIs cuando fallen o carguen `bitacoraQuery` y `cuarentenaQuery`.

---

## P1 — Experiencia Power BI y rendimiento

### 5. Cross-highlighting (atenuar sin borrar contexto) + Deltas vs. periodo anterior
- **Archivos:** `src/features/analytics/AnalyticsPage.tsx`, `src/features/dashboard/components/DashboardAnalyticsSection.tsx`
- **Problema:** Al hacer clic en una barra de módulo, se eliminan las demás barras del gráfico en lugar de atenuarlas (`opacity: 0.35`, como ya hace la dona), perdiendo la comparación visual entre módulos. Los KPIs tampoco muestran variación `Δ` frente al periodo anterior.
- **Mejora:** Mantener todos los módulos visibles con opacidad reducida en los no seleccionados mientras los KPIs se acotan al módulo elegido, y calcular variación `Δ` comparando ventana actual vs. anterior.

### 6. Slicers persistentes en URL y Drill-Through entre módulos
- **Archivos:** `src/features/analytics/AnalyticsPage.tsx`, `src/features/evaluaciones/EvaluacionesPage.tsx`, `src/features/dashboard/components/DashboardAnalyticsSection.tsx`
- **Problema:** Los slicers de `/analytics` y `/evaluaciones` viven en `useState` y se pierden al recargar o compartir un enlace (a diferencia de `/proyecciones`, que sí usa `useSearchParams`).
- **Mejora:** Persistir `ventana`, `modulo`, `variedad` y `tabla` en la URL, y habilitar navegación directa (drill-through): clic contextual de módulo → `/proyecciones?modulo=X` o `/evaluaciones?modulo=X`, y de tabla con rechazo → `/cuarentena?tabla_filtro=X`.

### 7. Integrar curva Six-Week (Proyectado vs. Cosecha Real) en `/analytics`
- **Archivos:** `src/features/analytics/AnalyticsPage.tsx`, `src/features/proyecciones/useSeguimientoQueries.ts`
- **Problema:** `/analytics` combina Evaluaciones y Calidad ETL, pero aún no incluye la curva ejecutiva de **Proyectado vs. Real (WAPE y Sesgo)** que ya existe en `/api/v1/proyecciones/precision`.
- **Mejora:** Agregar un bloque compacto de precisión semanal Six-Week en `/analytics` con enlace directo a `/proyecciones?modo=seguimiento&subvista=precision`.

### 8. Chunk dedicado `vendor-echarts` y deduping de caché React Query
- **Archivos:** `vite.config.ts`, `src/features/analytics/AnalyticsPage.tsx`, `src/features/dashboard/components/DashboardAnalyticsSection.tsx`
- **Problema:** `echarts`/`zrender` (~638 kB) quedó embebido dentro del chunk de `AnalyticsPage` en vez de un chunk de vendor cacheable independiente. Además, `/` y `/analytics` usan query keys distintas (`['dashboard', 'analytics-bitacora', ...]` vs `['analytics', 'bitacora', ...]`), duplicando llamadas HTTP.
- **Mejora:** Añadir grupo `vendor-echarts` en `vite.config.ts`, unificar la consulta en un hook compartido `useBitacoraWindowQuery(windowDays)` y esperar `await Promise.all([...refetch()])` antes de mostrar `toast.success` en `handleRefresh`.

---

## P2 — Productividad y accesibilidad

### 9. Exportación CSV de datos BI filtrados (compatible con Excel en español)
- **Archivos:** `src/features/analytics/AnalyticsPage.tsx`, `src/features/auditoria/auditoriaApi.ts`
- **Mejora:** Extraer `triggerBrowserBlobDownload` a `src/shared/lib/download.ts`, añadir serializador CSV con BOM UTF-8 (`\uFEFF`) y escape anti-inyección de fórmulas (`=`, `+`, `-`, `@`), y colocar un botón **Exportar CSV** junto a los slicers de `/analytics`.

### 10. Slicer de Variedad en `/evaluaciones` y accesibilidad de teclado en gráficos
- **Archivos:** `src/features/evaluaciones/EvaluacionesPage.tsx`, `src/features/dashboard/components/DashboardAnalyticsSection.tsx`, `src/features/analytics/AnalyticsPage.tsx`
- **Mejora:** Reutilizar `extractUniqueVarieties` en `/evaluaciones` (+ filtro *"Solo pendientes"*); añadir `role="group"` y `aria-pressed` a botones de ventana temporal, `aria-live="polite"` para anunciar cambios de slicers, y soporte `tabIndex={0}` / `onFocus` / `onClick` en las barras SVG de `DailyEtlTrendChart`.

---

## Orden sugerido de ejecución

1. **Sprint corto 1 (P0 — ~2 h):** puntos **1, 2, 4** + aviso de truncado del punto **3**.
2. **Sprint corto 2 (P1 — ~3 h):** puntos **5, 6, 8** (`vendor-echarts` + caché unificada + URL slicers + cross-highlighting) y punto **7** (curva Six-Week).
3. **Sprint corto 3 (P2 + Backend — ~2 h):** endpoint agregado `serie-diaria` en FastAPI (punto **3** definitivo) + exportación CSV (**9**) y accesibilidad (**10**).
