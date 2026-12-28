import { Pencil, UserPlus, X } from 'lucide-react'
import type { Child, FamilyMember, FamilyInvite } from '@/types'
import { defaultMemberColor, memberColor, textColorOn } from '@/lib/assignees'
import { invitacionCaducada } from '@/lib/selectors'
import { useT } from '@/lib/i18n/contexto'

interface MembersListProps {
  members: FamilyMember[]
  invites: FamilyInvite[]
  /** Para no repartir a un adulto un color que ya lleva un hijo. */
  kids: Child[]
  /**
   * Si quien mira es administrador. Invitar, cancelar una invitación y editar a
   * otro son suyos: lo dicen las policies de `family_invites` y la RPC
   * `update_family_member_profile`. Sin esto, la lista los ofrecía a todo el
   * mundo y quien no podía se enteraba al pulsar Guardar.
   */
  puedeGestionar: boolean
  /** Tu propia fila: tu nombre y tu color los cambias seas lo que seas. */
  miMemberId: string | null
  onEdit: (member: FamilyMember) => void
  onInvite: () => void
  onCancelInvite: (id: string) => void
}


function initials(name: string) {
  return name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()
}

export function MembersList({ members, invites, kids, puedeGestionar, miMemberId, onEdit, onInvite, onCancelInvite }: MembersListProps) {
  const m = useT().ajustes.miembros
  return (
    <div className="bg-white rounded-2xl border border-line shadow-sm overflow-hidden">
      {members.map((member, i) => {
        const color = memberColor(members, member.id, kids)
        return (
          <div key={member.id} className={`flex items-center gap-3 px-4 py-3.5 ${i > 0 ? 'border-t border-hairline' : ''}`}>
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold flex-shrink-0"
              style={{ backgroundColor: color, color: textColorOn(color) }}
            >
              {initials(member.display_name)}
            </span>
            <div className="flex-1 min-w-0">
              <p translate="no" className="font-semibold text-ink text-sm leading-tight truncate">{member.display_name}</p>
              <p className="text-xs text-muted mt-0.5">
                {member.role === 'admin' ? m.administrador : m.miembro}
              </p>
            </div>
            {/* A ti siempre; a los demás, solo un administrador. Es lo mismo
                que comprueba `update_family_member_profile`. */}
            {(puedeGestionar || member.id === miMemberId) && (
              <button
                onClick={() => onEdit(member)}
                aria-label={m.editarA(member.display_name)}
                className="w-11 h-11 flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-surface transition-colors flex-shrink-0"
              >
                <Pencil size={15} strokeWidth={1.8} />
              </button>
            )}
          </div>
        )
      })}

      {/* Las invitaciones, solo para quien gestiona (28-12-2026): llevan el correo de alguien que puede no haber
          entrado nunca, y desde esa fecha la RLS solo se las da a un admin. Un miembro no tenía nada que hacer
          con ellas: no puede cancelarlas ni volver a invitar. */}
      {puedeGestionar && invites.map((invite, i) => {
        // Una invitación caducada seguía diciendo «Pendiente», y quien la mandó
        // esperaba a alguien que ya no podía llegar: pasados los 30 días la RPC
        // `accept_family_invite` no la acepta. Sabiéndolo, se cancela y se vuelve
        // a invitar, que es el botón de al lado.
        const caducada = invitacionCaducada(invite.created_at)
        return (
        <div key={invite.id} className="flex items-center gap-3 px-4 py-3.5 border-t border-hairline">
          <span
            className="w-9 h-9 rounded-full border-2 border-dashed border-sand flex items-center justify-center text-sand-strong text-xs font-extrabold flex-shrink-0"
            style={{ backgroundColor: defaultMemberColor(members.length + i) + '22' }}
          >
            {invite.email[0].toUpperCase()}
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-semibold text-ink text-sm leading-tight truncate">{invite.email}</p>
              <span
                className={`flex-shrink-0 text-[11px] font-bold px-1.5 py-0.5 rounded-full ${
                  caducada ? 'bg-danger-soft text-danger-strong' : 'bg-sand/30 text-sand-strong'
                }`}
              >
                {caducada ? m.caducada : m.pendiente}
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5">
              {caducada ? m.yaNoSePuedeAceptar : m.invitacionEnviada}
            </p>
          </div>
          {puedeGestionar && (
            <button
              onClick={() => onCancelInvite(invite.id)}
              aria-label={m.cancelarInvitacionA(invite.email)}
              className="w-11 h-11 flex items-center justify-center rounded-full text-muted hover:text-danger-strong hover:bg-danger-soft transition-colors flex-shrink-0"
            >
              <X size={15} strokeWidth={1.8} />
            </button>
          )}
        </div>
        )
      })}

      {puedeGestionar && (
      <div className="border-t border-hairline">
        <button
          onClick={onInvite}
          className="w-full flex items-center gap-3 px-4 py-3.5 text-primary-strong hover:bg-primary-tint active:bg-primary-tint transition-colors"
        >
          <span className="w-9 h-9 rounded-full border-2 border-dashed border-primary-strong flex items-center justify-center flex-shrink-0">
            <UserPlus size={16} strokeWidth={1.8} />
          </span>
          <span className="text-sm font-semibold">{m.invitarPersona}</span>
        </button>
      </div>
      )}
    </div>
  )
}
