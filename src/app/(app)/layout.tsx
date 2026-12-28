import { AppShell } from '@/components/layout/AppShell'
import { PuertaDeTerminos } from '@/components/legal/PuertaDeTerminos'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <PuertaDeTerminos>
      <AppShell>{children}</AppShell>
    </PuertaDeTerminos>
  )
}
