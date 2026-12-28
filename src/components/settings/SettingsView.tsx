'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { CardSection } from '@/components/ui/Card'
import { useStore } from '@/lib/store-context'
import { memberColor, splitPeople } from '@/lib/assignees'
import { resetDemoData } from '@/lib/family-config'
import { selectFamilySummary } from '@/lib/selectors'
import { IS_DEMO_MODE } from '@/lib/supabase/client'
import { ROUTES } from '@/lib/constants'
import { lugarDeLaFamilia } from '@/lib/tiempo'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { idiomasParaElegir } from '@/lib/i18n'
import { PESTAÑAS_VISIBLES, esSeccionConocida, pestañaDesdeUrl, type PestañaKey } from './pestanas'
import { FamilyCard } from './FamilyCard'
import { MealSlotsCard } from './MealSlotsCard'
import { TiempoCard } from './TiempoCard'
import { NotificationsCard } from './NotificationsCard'
import { StorageCard } from './StorageCard'
import { BackupCard } from './BackupCard'
import { BackupSheet } from './BackupSheet'
import { AccountActions } from './AccountActions'
import { DeleteAccountCard } from './DeleteAccountCard'
import { InstallPWA } from './InstallPWA'
import { LanguageCard } from './LanguageCard'
import { MembersList } from './MembersList'
import { ChildrenList } from './ChildrenList'
import { FamilySheet } from './FamilySheet'
import { MemberSheet } from './MemberSheet'
import { ChildSheet } from './ChildSheet'
import type { FamilyMember, Child, ChildDraft, Family, PersonKind } from '@/types'

/**
 * Ajustes, agrupado por para qué entras y no por componentes.
 *
 * Antes eran once secciones al mismo nivel —familia, familias, adultos, otros
 * adultos, hijos, comidas, demo, notificaciones, cuenta y legal— en una columna
 * que en móvil no se acababa nunca. Se resolvió con cinco bloques en una sola
 * columna, **sin plegables**: esconder contenido ya había salido mal dos veces
 * en este repositorio (el catálogo de las listas, las tareas del día), así que
 * la solución fue nombrar bien los bloques, no ocultarlos.
 *
 * Esa razón se mantiene para el resto de la app, pero Ajustes ha vuelto a
 * crecer —ahora también hay conexión de Google Drive— y en escritorio una
 * columna larga y estrecha se ve desproporcionada en una pantalla ancha. Aquí
 * se hace una excepción consciente: pestañas. La diferencia con un plegable es
 * que aquí no hay "lo que se viene a buscar" escondido por sorpresa dentro de
 * un bloque que ya se está mirando — son secciones distintas de la pantalla,
 * cada una con su propio propósito (familia, casa, cuenta, sincronización,
 * legal), así que cambiar de pestaña es una decisión de navegación, no un
 * contenido que se pierde de vista sin querer.
 *
 * Con qué pestaña se entra lo dice la URL (`?seccion=casa`), y solo la URL. La
 * última visitada no se recuerda.
 *
 * **En móvil ya no son pestañas** (09-09-2026). Eran cinco pastillas de texto
 * que a 390 px se partían en dos filas y dejaban el borde derecho a jirones, y
 * encima obligaban a elegir sección antes de saber qué hay dentro de cada una.
 * Ahora `/settings` a secas es un **índice**: cinco filas con su icono y su
 * chevrón, que es lo que hace la pantalla de ajustes de cualquier teléfono. Cada
 * fila es un enlace de verdad a `?seccion=…`, así que entra en el historial y el
 * botón de atrás vuelve al índice; dentro de una sección hay además un
 * "‹ Ajustes" para volver sin usarlo.
 *
 * De ahí `esSeccionConocida` y no `pestañaDesdeUrl` a secas: en escritorio, sin
 * `seccion`, se abre "Familia" —una columna de secciones al lado de un panel
 * vacío no diría nada—, y en móvil se abre el índice.
 *
 * En escritorio (02-09-2026) esas pestañas se ponen de pie: columna de secciones
 * a la izquierda y contenido a la derecha, que es como se ordenan los ajustes de
 * cualquier herramienta seria y lo que la pantalla pedía desde que se hizo. Las
 * pestañas arreglaron la columna interminable, pero Ajustes seguía siendo la
 * única pantalla de contenido atada a `max-w-lg`: 512 px de contenido en medio
 * de 1440, con una fila de pastillas encima. Es **el mismo `role="tablist"`**,
 * no dos: duplicarlo para móvil y escritorio repetiría los `id` de cada pestaña
 * y dejaría los `aria-controls` apuntando a dos sitios. Solo cambia cómo se
 * coloca, de fila que envuelve a columna pegada (`lg:sticky`), para que las
 * secciones sigan a la vista mientras se baja por una pestaña larga.
 */

/**
 * Un bloque de Ajustes: el nivel de "¿a qué he entrado?".
 *
 * **Es `CardSection`, el rótulo de sección de toda la app** (27-12-2026): 12 px en
 * versalitas grises, como «PENDIENTES» en Tareas, el mes en Cumpleaños o las
 * secciones de Finanzas. Fue un `<h2>` de 16 px en tinta con una rayita verde
 * encima, y Ajustes era la única pantalla con un rótulo propio: el verde de la
 * rayita no se podía tocar y competía con el de lo que sí se toca, y el tamaño
 * hacía que cada bloque pareciera una pantalla nueva.
 */
function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <CardSection label={titulo}>{children}</CardSection>
}

/**
 * Un grupo dentro de un bloque, para cuando sus partes necesitan nombre.
 *
 * En gris y a media voz, que es todo lo que tiene que hacer: nombrar la tabla
 * de abajo. **Un escalón por debajo del bloque**, que ahora lleva las versalitas:
 * la misma letra de 12 px en negrita, sin mayúsculas ni espaciado.
 */
function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="px-1 text-xs font-bold text-muted">{titulo}</h3>
      {children}
    </div>
  )
}

/**
 * Por qué no está el botón que debería estar ahí.
 *
 * Se dice y no se calla: un hueco donde antes había un lápiz se lee como que la
 * app está rota, y quien no es administrador no tiene forma de saber que hay un
 * reparto de papeles hasta que se topa con él. Una línea gris, al pie de lo que
 * no se puede tocar, y ya.
 */
function SoloAdmin({ children }: { children: React.ReactNode }) {
  return <p className="px-1 text-xs leading-relaxed text-muted">{children}</p>
}

export function SettingsView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const t = useT()
  const idiomas = idiomasParaElegir(useIdioma())
  const {
    family, families, activeFamilyId, switchFamily, createFamily, deleteFamily,
    members, currentMember, invites, kids, mealSlots, documents, allEvents, tasks, lists, meals,
    updateFamilyName, updateMealSlots, updateWeatherPlace, inviteMember, updateMember, updateMemberRole, removeMember, cancelInvite,
    createKid, updateKid, deleteKid,
  } = useStore()

  const adminCount = members.filter(m => m.role === 'admin').length

  /**
   * Si quien mira puede tocar los ajustes de la familia.
   *
   * Hasta ahora esta pantalla se los ofrecía a todo el mundo: el lápiz de la
   * familia, "Invitar persona", cancelar una invitación, cambiar un rol, quitar
   * a alguien y las franjas de comida. Pero la base solo deja hacer eso a un
   * administrador —las policies de `families` y `family_invites`, y las RPC de
   * miembros—, así que un miembro normal rellenaba el formulario, pulsaba
   * Guardar y recibía un error. Un callejón sin salida con premio.
   *
   * Las franjas de comida entran aquí aunque no lo parezca: viven en la columna
   * `meal_slots` de `families`, así que cambiarlas es actualizar la familia.
   *
   * **En duda, se enseña.** `currentMember` es `null` mientras no se sabe quién
   * eres —una lectura de sesión que falla, alguien que aún no figura en esta
   * familia—, y esconder los ajustes a un administrador porque no hemos podido
   * leer su fila sería peor que el problema que esto arregla. Solo se cierra
   * cuando consta que eres `member`.
   */
  const esAdmin = currentMember?.role !== 'member'
  // La misma tabla, dos bloques: los adultos sin cuenta no son hijos.
  const { adultos: otrosAdultos, hijos } = splitPeople(kids)

  // El resumen de la casa, al principio de "Personas" y solo ahí. Los adultos
  // sin cuenta cuentan como adultos: una abuela es de la familia aunque no entre
  // en la app. Las invitaciones solo se nombran si hay alguna pendiente, que es
  // lo único que este resumen dice y la tarjeta de la familia no.
  const numAdultos = members.length + otrosAdultos.length
  const resumenPersonas = [
    t.ajustes.adultos(numAdultos),
    t.ajustes.hijos(hijos.length),
    ...(invites.length > 0 ? [t.ajustes.invitaciones(invites.length)] : []),
  ].join(' · ')

  // Lo que hay dentro de la familia, para el aviso de borrarla. Las personas van
  // juntas —con cuenta y sin ella— porque al cerrarla se van todas igual.
  const contenidoFamilia = selectFamilySummary({
    personas: members.length + kids.length,
    eventos: allEvents.length,
    tareas: tasks.length,
    listas: lists.length,
    comidas: meals.length,
    documentos: documents.length,
  }, t.ajustes.familia.resumen)

  const [newFamilyName, setNewFamilyName] = useState('')
  const [creatingFamily, setCreatingFamily] = useState(false)

  async function handleCreateFamily(e: React.FormEvent) {
    e.preventDefault()
    const name = newFamilyName.trim()
    if (!name) return
    if (!await createFamily(name)) return
    setNewFamilyName('')
    setCreatingFamily(false)
  }

  const [familySheetOpen, setFamilySheetOpen] = useState(false)
  const [backupSheetOpen, setBackupSheetOpen] = useState(false)
  const [memberSheetOpen, setMemberSheetOpen] = useState(false)
  const [childSheetOpen, setChildSheetOpen]   = useState(false)
  const [memberMode, setMemberMode] = useState<'invite' | 'edit'>('invite')
  const [childMode, setChildMode]             = useState<'create' | 'edit'>('create')
  const [editingMember, setEditingMember]     = useState<FamilyMember | null>(null)
  const [editingChild, setEditingChild]       = useState<Child | null>(null)
  const [childKind, setChildKind]             = useState<PersonKind>('hijo')

  function openInvite() { setEditingMember(null); setMemberMode('invite'); setMemberSheetOpen(true) }
  function openEditMember(m: FamilyMember) { setEditingMember(m); setMemberMode('edit'); setMemberSheetOpen(true) }
  function openAddChild(kind: PersonKind) { setEditingChild(null); setChildKind(kind); setChildMode('create'); setChildSheetOpen(true) }
  function openEditChild(c: Child) { setEditingChild(c); setChildKind(c.kind); setChildMode('edit'); setChildSheetOpen(true) }

  const childSheetKey  = editingChild  ? `edit-${editingChild.id}`  : `create-${childKind}`
  const memberSheetKey = editingMember ? `edit-${editingMember.id}` : 'invite'

  const [confirmReset, setConfirmReset] = useState(false)

  function handleReset() {
    if (!confirmReset) { setConfirmReset(true); return }
    resetDemoData()
  }

  // Qué pestaña se ve lo dice la URL y solo la URL. Sin estado propio: el menú
  // de la cuenta entra por `/settings?seccion=casa` sin desmontar la pantalla, y
  // con dos fuentes de verdad había que sincronizarlas en un efecto. Las
  // pestañas escriben la suya con `replace` para no llenar el historial de pasos
  // atrás dentro de la misma pantalla.
  const seccionPedida = searchParams.get('seccion')
  const pestañaActiva = pestañaDesdeUrl(seccionPedida)
  /** En móvil, `/settings` sin sección es el índice y no una sección abierta. */
  const enElIndice = !esSeccionConocida(seccionPedida)
  const irAPestaña = (key: PestañaKey) =>
    router.replace(`${ROUTES.settings}?seccion=${key}`, { scroll: false })

  return (
    <>
      <div className="max-w-lg mx-auto px-4 pt-5 pb-10 lg:max-w-5xl lg:px-6 lg:py-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 lg:items-start">
        {/* ── Móvil: el índice, o el camino de vuelta a él ──────────────
            Ocupa el mismo sitio de la rejilla que la columna de escritorio, así
            que por debajo de `lg` no hay nada más encima del contenido. Filas de
            56 px con icono y chevrón: la fila de `MoreMenu`, que es de donde se
            llega, para que entrar en Ajustes no cambie de forma a mitad de
            camino. */}
        <div className="mb-6 lg:hidden">
          {enElIndice ? (
            <nav
              aria-label={t.ajustes.seccionesDeAjustes}
              className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm"
            >
              {PESTAÑAS_VISIBLES.map((p, i) => (
                <Link
                  key={p.key}
                  href={`${ROUTES.settings}?seccion=${p.key}`}
                  className={`flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas ${
                    i > 0 ? 'border-t border-hairline' : ''
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <p.icon size={18} strokeWidth={2} className="flex-shrink-0 text-muted" aria-hidden />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{t.ajustes.pestanas[p.key]}</span>
                      <span className="text-xs font-medium text-muted" data-detalle-de-seccion>
                        {t.ajustes.pestanasDetalle[p.key]}
                      </span>
                    </span>
                  </span>
                  <ChevronRight size={16} strokeWidth={2.4} className="flex-shrink-0 text-muted" aria-hidden />
                </Link>
              ))}
            </nav>
          ) : (
            <Link
              href={ROUTES.settings}
              className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl pl-2 pr-3 text-sm font-bold text-primary-strong transition-colors hover:bg-surface"
            >
              <ChevronLeft size={18} strokeWidth={2.4} aria-hidden />
              {t.secciones.ajustes}
            </Link>
          )}
        </div>

        {/* ── Escritorio: la columna de secciones ────────────────────────
            El verde macizo se fue el 02-09-2026. La pestaña activa se marca como
            se marca la sección activa en `SideNav` —fondo verde muy claro y
            letra verde oscura, que da 4,5:1 sobre el tinte—, y las demás son
            texto y nada más: cinco pastillas blancas con borde eran cinco
            botones pidiendo que los pulsaras, y solo uno era el sitio donde ya
            estabas.

            El `lg:top-6` del pegado es 24 px y no 80: quien hace scroll aquí no
            es la ventana sino el `<main>` de `AppShell`, que ya lleva el `pt-14`
            que deja sitio a `TopBar`. Un `sticky` se mide contra su contenedor
            de scroll, así que 80 px habría bajado la columna otros 56 px de
            entrada, desalineada con el contenido antes incluso de mover nada. */}
        <div
          role="tablist"
          aria-label={t.ajustes.seccionesDeAjustes}
          className="hidden lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-1"
        >
          {PESTAÑAS_VISIBLES.map(p => (
            <button
              key={p.key}
              type="button"
              role="tab"
              id={`tab-${p.key}`}
              aria-selected={pestañaActiva === p.key}
              aria-controls={`panel-${p.key}`}
              onClick={() => irAPestaña(p.key)}
              className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-bold transition-colors ${
                pestañaActiva === p.key
                  ? 'bg-primary-tint text-primary-strong'
                  : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              <p.icon
                size={19}
                strokeWidth={pestañaActiva === p.key ? 2.4 : 1.8}
                aria-hidden
                className="flex-shrink-0"
              />
              {t.ajustes.pestanas[p.key]}
            </button>
          ))}
        </div>

        {/* La segunda columna. `min-w-0` porque una rejilla no deja encoger a
            sus columnas por debajo de su contenido, y basta una tabla ancha
            dentro de un panel para empujar la página a lo ancho.

            Los paneles van envueltos porque en móvil, en el índice, no se enseña
            ninguno: es el envoltorio el que se apaga, y no cada panel, para que
            el aviso de modo demo —que es sobre la pantalla entera y no sobre una
            sección— siga viéndose debajo de la lista. */}
        <div className="min-w-0">
          <div className={enElIndice ? 'hidden lg:block' : undefined}>
            <div id="panel-familia" role="tabpanel" aria-labelledby="tab-familia" hidden={pestañaActiva !== 'familia'} className="space-y-6 lg:space-y-7">
              <Bloque titulo={t.ajustes.tuFamilia}>
                <FamilyCard family={family} onEdit={esAdmin ? () => setFamilySheetOpen(true) : undefined} />
                {!esAdmin && (
                  <SoloAdmin>{t.ajustes.soloAdminNombre}</SoloAdmin>
                )}

                <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
                  {/* Con una sola familia la lista repetía el nombre que ya está en la
                      tarjeta de arriba, y tocarla no hacía nada. Se enseña cuando hay
                      de dónde elegir; crear una nueva se puede siempre. */}
                  {families.length > 1 && families.map((f: Family) => (
                    <button
                      key={f.id}
                      onClick={() => f.id !== activeFamilyId && switchFamily(f.id)}
                      className={`w-full flex items-center justify-between px-4 py-3 text-left transition-colors border-b border-surface ${f.id === activeFamilyId ? 'bg-hairline' : 'hover:bg-canvas'}`}
                    >
                      <span translate="no" className="text-sm font-semibold text-ink">{f.name}</span>
                      {f.id === activeFamilyId && (
                        <span className="text-xs font-bold text-primary-strong uppercase tracking-wide">{t.ajustes.activa}</span>
                      )}
                    </button>
                  ))}
                  {creatingFamily ? (
                    <form onSubmit={handleCreateFamily} className="flex gap-2 px-4 py-3">
                      <input
                        autoFocus
                        value={newFamilyName}
                        onChange={e => setNewFamilyName(e.target.value)}
                        placeholder={t.ajustes.nombreDeLaFamilia}
                        className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-line bg-canvas text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary-strong"
                      />
                      <button type="submit" className="flex-shrink-0 px-4 py-2 rounded-xl bg-primary-strong text-white text-sm font-semibold">{t.ajustes.crear}</button>
                      <button type="button" onClick={() => { setCreatingFamily(false); setNewFamilyName('') }} aria-label={t.ajustes.cancelar} className="flex flex-shrink-0 items-center justify-center px-3 py-2 rounded-xl border border-line text-muted transition-colors hover:bg-surface hover:text-ink"><X size={16} strokeWidth={2.4} /></button>
                    </form>
                  ) : (
                    <button
                      onClick={() => setCreatingFamily(true)}
                      className="w-full px-4 py-3 text-sm text-primary-strong font-semibold text-left hover:bg-canvas transition-colors"
                    >
                      {t.ajustes.nuevaFamilia}
                    </button>
                  )}
                </div>
              </Bloque>

              <Bloque titulo={t.ajustes.personas}>
                <p className="-mt-1 px-1 text-xs text-muted">{resumenPersonas}</p>

                {/* "Con cuenta" y "sin cuenta" es la frontera de verdad de la app, no
                    adulto/niño: para estar en `family_members` hace falta correo,
                    cuenta y sesión. Antes decían "Adultos" y "Otros adultos", que
                    dejaba a la abuela como un adulto de segunda y no explicaba nada. */}
                <Grupo titulo={t.ajustes.adultosConCuenta}>
                  <MembersList
                    members={members}
                    invites={invites}
                    kids={kids}
                    puedeGestionar={esAdmin}
                    miMemberId={currentMember?.id ?? null}
                    onEdit={openEditMember}
                    onInvite={openInvite}
                    onCancelInvite={cancelInvite}
                  />
                  {!esAdmin && (
                    <SoloAdmin>{t.ajustes.soloAdminPersonas}</SoloAdmin>
                  )}
                </Grupo>

                <Grupo titulo={t.ajustes.adultosSinCuenta}>
                  <ChildrenList kids={otrosAdultos} kind="adulto" onEdit={openEditChild} onAdd={() => openAddChild('adulto')} />
                </Grupo>

                <Grupo titulo={t.ajustes.grupoHijos}>
                  <ChildrenList kids={hijos} kind="hijo" onEdit={openEditChild} onAdd={() => openAddChild('hijo')} />
                </Grupo>
              </Bloque>
            </div>

            <div id="panel-casa" role="tabpanel" aria-labelledby="tab-casa" hidden={pestañaActiva !== 'casa'} className="space-y-6 lg:space-y-7">
              <Bloque titulo={t.ajustes.preferenciasDeLaCasa}>
                <Grupo titulo={t.ajustes.franjasDeComida}>
                  {/* Viven en `families.meal_slots`, así que cambiarlas es
                      actualizar la familia: la policy solo deja hacerlo a un
                      administrador. */}
                  <MealSlotsCard slots={mealSlots} onChange={updateMealSlots} puedeCambiar={esAdmin} />
                  {!esAdmin && (
                    <SoloAdmin>{t.ajustes.soloAdminFranjas}</SoloAdmin>
                  )}
                </Grupo>

                <Grupo titulo={t.ajustes.tiempo.titulo}>
                  {/* Vive en `families.weather_*`: como las franjas, cambiarla es
                      actualizar la familia y la policy solo deja a un administrador. */}
                  <TiempoCard lugar={lugarDeLaFamilia(family)} onChange={updateWeatherPlace} puedeCambiar={esAdmin} />
                  {!esAdmin && (
                    <SoloAdmin>{t.ajustes.tiempo.soloAdmin}</SoloAdmin>
                  )}
                </Grupo>
              </Bloque>
            </div>

            <div id="panel-cuenta" role="tabpanel" aria-labelledby="tab-cuenta" hidden={pestañaActiva !== 'cuenta'} className="space-y-6 lg:space-y-7">
              <Bloque titulo={t.ajustes.pestanas.cuenta}>
                {!IS_DEMO_MODE && (
                  <Grupo titulo={t.ajustes.notificaciones}>
                    <NotificationsCard />
                  </Grupo>
                )}

                {/* El idioma es de este dispositivo y no de la familia, por eso
                    va en Cuenta y no en Casa. Solo sale cuando hay entre qué
                    elegir (`idiomasParaElegir`): con un idioma sería un control
                    que no hace nada. */}
                {idiomas.length > 1 && (
                  <Grupo titulo={t.ajustes.idioma.titulo}>
                    <LanguageCard idiomas={idiomas} />
                  </Grupo>
                )}

                {/* Instalar la app, solo cuando el navegador lo ofrece. **En Cuenta y no en Casa** (28-12-2026), por
                    lo mismo que el idioma y los avisos: se instala en este dispositivo, no es una preferencia de la
                    familia. Los paneles se pintan todos (con `hidden`), así que escucha `beforeinstallprompt`
                    esté donde esté. */}
                <InstallPWA />

                {/* La copia de seguridad son datos de la familia, no de tu cuenta,
                    pero vive en esta pestaña porque es donde se buscan las cosas de
                    "gestionar mi cuenta y mis datos". Funciona igual en modo demo
                    (exporta lo que hay en localStorage), así que no depende de
                    IS_DEMO_MODE: si dependiera, la suite no podría probarla. */}
                <BackupCard onPreparar={() => setBackupSheetOpen(true)} />

                {!IS_DEMO_MODE && <AccountActions />}

                {/* Borrar cuenta, al final de su propia pestaña (28-08-2026). Estuvo
                    en Legal para que no se confundiera con cerrar sesión, que vivía
                    justo encima; ahora cerrar sesión está en el menú de la cuenta y
                    ya no hay con qué confundirla, así que vuelve donde se busca. La
                    separación sigue siendo visual: tarjeta aparte, en rojo y con
                    confirmación. */}
                {!IS_DEMO_MODE && <DeleteAccountCard />}
              </Bloque>
            </div>

            {!IS_DEMO_MODE && (
              <div id="panel-sincronizacion" role="tabpanel" aria-labelledby="tab-sincronizacion" hidden={pestañaActiva !== 'sincronizacion'} className="space-y-6 lg:space-y-7">
                <Bloque titulo={t.ajustes.pestanas.sincronizacion}>
                  <StorageCard />
                </Bloque>
              </div>
            )}

            <div id="panel-legal" role="tabpanel" aria-labelledby="tab-legal" hidden={pestañaActiva !== 'legal'} className="space-y-6 lg:space-y-7">
              <Bloque titulo={t.ajustes.pestanas.legal}>
                <div className="bg-white rounded-2xl border border-line shadow-sm overflow-hidden">
                  <Link href="/privacidad" className="flex items-center justify-between px-4 py-3 text-sm font-semibold text-ink hover:bg-canvas transition-colors border-b border-surface">
                    {t.ajustes.privacidad} <ChevronRight size={16} strokeWidth={2.4} className="flex-shrink-0 text-muted" />
                  </Link>
                  <Link href="/terminos" className="flex items-center justify-between px-4 py-3 text-sm font-semibold text-ink hover:bg-canvas transition-colors border-b border-surface">
                    {t.ajustes.terminos} <ChevronRight size={16} strokeWidth={2.4} className="flex-shrink-0 text-muted" />
                  </Link>
                  <Link href="/borrar-cuenta" className="flex items-center justify-between px-4 py-3 text-sm font-semibold text-ink hover:bg-canvas transition-colors">
                    {t.ajustes.paginaBorrarCuenta} <ChevronRight size={16} strokeWidth={2.4} className="flex-shrink-0 text-muted" />
                  </Link>
                </div>
              </Bloque>
            </div>
          </div>

          {/* Modo demo no entra en pestañas: no es una sección más de la
              pantalla, es un aviso sobre la pantalla entera, así que se queda
              siempre a la vista debajo, pase lo que pase con la pestaña activa. */}
          {IS_DEMO_MODE && (
            <div className="mt-6 lg:mt-7">
              <Bloque titulo={t.ajustes.modoDemo}>
                <div className="rounded-2xl border border-line bg-white px-4 py-4 shadow-sm space-y-3">
                  <p className="text-xs text-muted">{t.ajustes.datosDePrueba}</p>
                  <button
                    onClick={handleReset}
                    onBlur={() => setConfirmReset(false)}
                    className={`w-full min-h-11 rounded-xl text-sm font-semibold transition-colors ${confirmReset ? 'bg-danger-strong text-white' : 'border border-line text-muted hover:bg-surface'}`}
                  >
                    {confirmReset ? t.ajustes.confirmarReinicio : t.ajustes.reiniciarDemo}
                  </button>
                </div>
              </Bloque>
            </div>
          )}
        </div>
      </div>

      {/* La clave y lo elegido no sobreviven a cerrar el sheet: se monta de nuevo. */}
      <BackupSheet
        key={backupSheetOpen ? 'copia-abierta' : 'copia-cerrada'}
        open={backupSheetOpen}
        onClose={() => setBackupSheetOpen(false)}
      />

      <FamilySheet
        key={familySheetOpen ? 'open' : 'closed'}
        open={familySheetOpen}
        family={family}
        contenido={contenidoFamilia}
        puedeEliminar={families.length > 1}
        hayDocumentos={documents.length > 0}
        onClose={() => setFamilySheetOpen(false)}
        onSave={updateFamilyName}
        onDelete={deleteFamily}
      />

      <MemberSheet
        key={memberSheetKey}
        open={memberSheetOpen}
        mode={memberMode}
        initial={editingMember}
        isOnlyAdmin={editingMember?.role === 'admin' && adminCount <= 1}
        documentosSubidos={editingMember ? documents.filter(d => d.storage_owner === editingMember.user_id).length : 0}
        defaultColor={editingMember ? memberColor(members, editingMember.id, kids) : undefined}
        onClose={() => setMemberSheetOpen(false)}
        onInvite={(email) => inviteMember(email)}
        onUpdate={updateMember}
        // Sin `onChangeRole` el sheet no pinta el selector de rol, que es lo que
        // ya hacía cuando llegaba sin él. Cambiar un rol y quitar a alguien los
        // validan `update_family_member_role` y `remove_family_member`, las dos
        // comprobando que quien llama es administrador de esa familia.
        onChangeRole={esAdmin ? updateMemberRole : undefined}
        puedeQuitar={esAdmin}
        onRemove={removeMember}
      />

      <ChildSheet
        key={childSheetKey}
        open={childSheetOpen}
        mode={childMode}
        kind={childKind}
        initial={editingChild}
        onClose={() => setChildSheetOpen(false)}
        onCreate={(draft: ChildDraft) => createKid(draft)}
        onUpdate={updateKid}
        onDelete={deleteKid}
      />
    </>
  )
}
