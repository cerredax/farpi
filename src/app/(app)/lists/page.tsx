import { Suspense } from 'react'
import { ListsView } from '@/components/lists/ListsView'

// El `Suspense` no es decorativo: `ListsView` lee `?vista=` con `useSearchParams`,
// y sin frontera Next no puede prerenderizar esta ruta.
export default function ListsPage() {
  return (
    <Suspense>
      <ListsView />
    </Suspense>
  )
}
