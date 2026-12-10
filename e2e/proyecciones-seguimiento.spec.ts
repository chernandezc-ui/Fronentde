import { expect, test, type Page } from '@playwright/test'

const ADMIN_USER = {
  nombre_usuario: 'admin.acp',
  nombre_display: 'Carlos Hernández',
  rol: 'admin',
  email: 'carlos@acp.pe',
}

async function seedSession(page: Page) {
  await page.addInitScript((u) => {
    window.localStorage.setItem(
      'acp-control-auth',
      JSON.stringify({
        state: {
          token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.seguimiento-token',
          usuario: u,
        },
        version: 0,
      }),
    )
    window.localStorage.setItem('acp-control-theme', 'dark')
  }, ADMIN_USER)
}

async function mockSeguimientoBackend(
  page: Page,
  options?: { precisionStatus?: number; incidenciasStatus?: number },
) {
  await page.route(/^https?:\/\/(localhost|127\.0\.0\.1):8810\//, async (route) => {
    const url = new URL(route.request().url())
    const pathname = url.pathname
    const cors = {
      'Access-Control-Allow-Origin': 'http://localhost:4173',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    }

    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: cors })
    }

    if (pathname.includes('stream')) {
      return route.fulfill({
        status: 200,
        headers: { ...cors, 'Content-Type': 'text/event-stream' },
        body: 'event: telemetria\ndata: {"conectado":true,"latencia_ms":10,"corridas_activas":0,"comandos_pendientes":0,"comandos_procesando":0,"timestamp":"2026-12-01T12:00:00Z"}\n\n',
      })
    }

    const json = (data: unknown, status = 200) =>
      route.fulfill({
        status,
        headers: { ...cors, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

    if (pathname === '/auth/me') return json(ADMIN_USER)
    if (pathname === '/health') {
      return json({
        servicio: 'ACP Platform API',
        version: '1.1.0',
        entorno: 'dev',
        estado: 'activo',
        base_datos: { conectado: true, base_datos: 'ACP_DWH', latencia_ms: 10 },
        timestamp: '2026-12-01T12:00:00Z',
      })
    }
    if (pathname === '/health/ready/runner') return json({ estado: 'libre' })
    if (pathname === '/api/v1/proyecciones/fechas') return json({ fechas: [20261123, 20261116] })
    if (pathname.startsWith('/api/v1/proyecciones/combinaciones/')) {
      return json([
        { Fundo: 'ACP NORTE', Modulo: '1', Variedad: 'Biloxi', Condicion: 'Suelo - Orgánico' },
        { Fundo: 'SAN CARLOS', Modulo: '2', Variedad: 'Sekoya', Condicion: 'Maceta - Convencional' },
      ])
    }
    if (pathname.startsWith('/api/v1/proyecciones/integridad/')) {
      return json({ conteo: true, peladas: true, pesos: false })
    }
    if (pathname === '/api/v1/proyecciones/matriz') return json({})
    if (pathname === '/api/v1/proyecciones/constantes') {
      return json({ plantas_por_punto: 5, decay_factor: 0.9, delta_productivas: 0.1 })
    }

    if (pathname === '/api/v1/cuarentena') {
      return json({
        total: 3,
        pagina: 1,
        tamano: 100,
        datos: [
          {
            tabla_origen: 'Fact_Conteo_Fenologico',
            id_registro: 'Q-101',
            columna_origen: 'Variedad',
            valor_raw: 'BILOXI-OLD',
            nombre_archivo: 'conteo_s47.xlsx',
            fecha_ingreso: '2026-11-23T08:00:00Z',
            estado: 'PENDIENTE',
            motivo: 'Variedad sin homologación MDM',
            valor_corregido: null,
            id_registro_origen: 101,
          },
          {
            tabla_origen: 'Fact_Evaluacion_Pesos',
            id_registro: 'Q-102',
            columna_origen: 'Valvula',
            valor_raw: 'V-999',
            nombre_archivo: 'pesos_s47.xlsx',
            fecha_ingreso: '2026-11-23T08:10:00Z',
            estado: 'PENDIENTE',
            motivo: 'Geografía no registrada',
            valor_corregido: null,
            id_registro_origen: 102,
          },
          {
            tabla_origen: 'Fact_Clima',
            id_registro: 'Q-999',
            columna_origen: 'Estacion',
            valor_raw: 'CLIMA-X',
            nombre_archivo: 'clima.xlsx',
            fecha_ingreso: '2026-11-23T08:20:00Z',
            estado: 'PENDIENTE',
            motivo: 'No afecta Six-Week',
            valor_corregido: null,
            id_registro_origen: 999,
          },
        ],
      })
    }

    if (pathname === '/api/v1/proyecciones/precision') {
      if (options?.precisionStatus && options.precisionStatus !== 200) {
        return json({ detail: 'Not Found' }, options.precisionStatus)
      }
      return json({
        id_tiempo: 20261123,
        fecha_cutoff: '2026-11-23',
        version_modelo: 'sixweek-manual-ui-v1',
        semanas: [
          {
            semana: 1,
            semana_label: 'W1 (30/11)',
            fecha_semana: '2026-11-30',
            id_tiempo_proy: 20261130,
            kg_proyectados: 10000,
            kg_pesimista: 9500,
            kg_optimista: 10500,
            kg_real: 9700,
          },
          {
            semana: 2,
            semana_label: 'W2 (07/12)',
            fecha_semana: '2026-12-07',
            id_tiempo_proy: 20261207,
            kg_proyectados: 12000,
            kg_pesimista: 11400,
            kg_optimista: 12600,
            kg_real: 9600,
          },
        ],
        unidades: [
          {
            id_geografia: 101,
            id_variedad: 5,
            fundo: 'ACP NORTE',
            modulo: '1',
            turno: '1',
            valvula: '01',
            variedad: 'Biloxi',
            condicion: 'Suelo - Orgánico',
            semana: 2,
            semana_label: 'W2 (07/12)',
            kg_proyectados: 7000,
            kg_pesimista: 6650,
            kg_optimista: 7350,
            kg_real: 5000,
          },
          {
            id_geografia: 202,
            id_variedad: 8,
            fundo: 'SAN CARLOS',
            modulo: '2',
            turno: '1',
            valvula: '04',
            variedad: 'Sekoya',
            condicion: 'Maceta - Convencional',
            semana: 1,
            semana_label: 'W1 (30/11)',
            kg_proyectados: 5000,
            kg_pesimista: 4750,
            kg_optimista: 5250,
            kg_real: 4900,
          },
        ],
      })
    }

    if (pathname === '/api/v1/proyecciones/incidencias-datos') {
      if (options?.incidenciasStatus && options.incidenciasStatus !== 200) {
        return json({ detail: 'Not Found' }, options.incidenciasStatus)
      }
      return json({
        id_tiempo: 20261123,
        unidades_totales: 12,
        unidades_cubiertas: 10,
        unidades_sin_cobertura: [
          {
            id_geografia: 303,
            fundo: 'ACP NORTE',
            modulo: '1',
            turno: '2',
            valvula: '07',
            variedad: 'Biloxi',
            tipo: 'sin_censo',
            detalle: 'Sin plantas en Fact_Censo_Plantas; usa fallback',
            impacto: 'alto',
          },
        ],
        errores_ejecucion: [
          {
            id: 'exec-1',
            fecha_hora: '2026-11-23T19:15:00Z',
            id_tiempo: 20261123,
            usuario: 'admin.acp',
            estado: 'REVERTIDO',
            insertados: 0,
            saltados: 6,
            mensaje: 'Dim_Tiempo sin registro para fecha 2027-01-04',
            detalle: 'Transacción atómica revertida en guardar_proyeccion',
          },
        ],
      })
    }

    return json({})
  })
}

test.describe('Proyecciones Six-Week — Seguimiento de errores (Precisión + Salud de datos)', () => {
  test('muestra precisión Proyectado vs Real y salud de datos/cuarentena conectados', async ({
    page,
  }) => {
    await seedSession(page)
    await mockSeguimientoBackend(page)

    await page.goto('/proyecciones')
    await expect(page.getByRole('heading', { name: 'Proyecciones Six-Week' })).toBeVisible()

    // Cambiar a Seguimiento de errores
    await page.getByRole('button', { name: 'Seguimiento de errores' }).click()
    await expect(page).toHaveURL(/modo=seguimiento/)

    // Pilar 1: Precisión Proyectado vs Real
    await expect(page.getByText('Error ponderado (WAPE)')).toBeVisible()
    await expect(page.getByText('Comparativa semanal: Proyectado vs. Cosecha Real')).toBeVisible()
    await expect(page.getByText('Ranking de desvíos por unidad operativa')).toBeVisible()
    await expect(page.getByText(/ACP NORTE · M1 · T1 · V01/)).toBeVisible()

    // Filtrar solo críticos (>20%)
    await page.getByRole('button', { name: /Críticos >20%/ }).click()
    await expect(page.getByText(/ACP NORTE · M1 · T1 · V01/)).toBeVisible()
    await expect(page.getByText(/SAN CARLOS · M2 · T1 · V04/)).toHaveCount(0)

    // Pilar 2: Salud de datos y ejecución
    await page.getByRole('tab', { name: /Salud de datos y ejecución/ }).click()
    await expect(page).toHaveURL(/subvista=datos/)

    // Integridad en vivo (pesos = Faltante)
    await expect(page.getByText('Integridad de fuentes del corte (en vivo)')).toBeVisible()
    await expect(page.getByText('Faltante', { exact: true })).toBeVisible()

    // Cuarentena filtrada solo a tablas Six-Week (2 registros, excluye Fact_Clima)
    await expect(page.getByText('BILOXI-OLD')).toBeVisible()
    await expect(page.getByText('V-999')).toBeVisible()
    await expect(page.getByText('CLIMA-X')).toHaveCount(0)

    // Cobertura faltante y log de errores de ejecución
    await expect(page.getByText(/ACP NORTE · M1 · T2 · V07/)).toBeVisible()
    await expect(page.getByText(/Dim_Tiempo sin registro para fecha 2027-01-04/)).toBeVisible()
  })

  test('degrada elegantemente cuando los endpoints Etapa 2 devuelven 404 manteniendo Cuarentena en vivo', async ({
    page,
  }) => {
    await seedSession(page)
    await mockSeguimientoBackend(page, { precisionStatus: 404, incidenciasStatus: 404 })

    await page.goto('/proyecciones?modo=seguimiento')

    // Enfoque A muestra aviso de ruta pendiente sin romperse
    await expect(
      page.getByText('Comparativo Proyectado vs. Cosecha Real pendiente en backend'),
    ).toBeVisible()

    // Enfoque B sigue mostrando Integridad y Cuarentena MDM en vivo
    await page.getByRole('tab', { name: /Salud de datos y ejecución/ }).click()
    await expect(page.getByText('BILOXI-OLD')).toBeVisible()
    await expect(
      page.getByText(
        'Detalle granular de válvulas sin cobertura y log de ejecución pendiente en backend',
      ),
    ).toBeVisible()
  })
})
