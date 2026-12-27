import { Suspense } from 'react'
import { CalendarView } from '@/components/calendar/CalendarView'

// El `Suspense` no es decorativo: `CalendarView` lee `?dia=` con `useSearchParams`
// (el enlace del detalle de «Esta semana» en Inicio), y sin frontera Next no puede
// prerenderizar esta ruta. Es lo mismo que hace Ajustes con `?seccion=`.
export default function CalendarPage() {
  return (
    <Suspense>
      <CalendarView />
    </Suspense>
  )
}
