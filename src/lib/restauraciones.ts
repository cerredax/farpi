import type { Repos } from './repos/types'
import { borradorDeApunte } from './budgets'
import { borradorDeEvento } from './events'
import { textosDelNavegador } from './i18n'
import { borradorDeComida } from './meals'
import { borradorDePedido } from './quotes'
import type { Event, Expense, ListItem, MealPlan, Note, Quote, Task } from '@/types'

/** Lo que `runMutation` del store sabe hacer: escribir, recargar y decir si se guardó. */
type Mutacion = (accion: () => Promise<unknown>, porciones?: ('tasks' | 'notes' | 'listItems' | 'events' | 'meals' | 'expenses' | 'quotes')[]) => Promise<boolean>

/**
 * Las acciones del «Deshacer»: devolver algo a como estaba.
 *
 * Los repos solo saben crear, no reinsertar la misma fila. Por eso lo eliminado se
 * **crea otra vez igual** con los datos que tenía (cambia el id y, en un ítem, vuelve
 * al final de la lista; nadie apunta a ninguno de los dos). Y lo que se marcó se
 * revierte mirando cómo está ahora y tocando solo lo que cambió, por si otra persona
 * lo ha vuelto a cambiar entretanto.
 */
export function crearRestauraciones(repos: Repos, familyId: string, runMutation: Mutacion) {
  return {
    /**
     * Devolver una tarea a como estaba antes de marcarla. No basta con
     * desmarcarla: si se repite, marcarla no la completa sino que le empuja la
     * fecha a la siguiente vez; por eso se mira qué cambió de verdad.
     */
    async tarea(previo: Task): Promise<void> {
      await runMutation(async () => {
        const actual = (await repos.tasks.getTasks(familyId)).find(t => t.id === previo.id)
        if (!actual) return
        if (actual.completed !== previo.completed) {
          await repos.tasks.toggleTask(previo.id)
        }
        if (actual.due_date !== previo.due_date) {
          await repos.tasks.updateTask(previo.id, {
            title: previo.title,
            notes: previo.notes ?? '',
            priority: previo.priority,
            due_date: previo.due_date ?? '',
            recurrence: previo.recurrence,
            recurrence_end: previo.recurrence_end ?? '',
            child_id: previo.child_id,
            member_id: previo.member_id,
          })
        }
      })
    },

    async tareaEliminada(previa: Task): Promise<void> {
      await runMutation(async () => {
        const nueva = await repos.tasks.createTask(familyId, {
          title: previa.title,
          notes: previa.notes ?? '',
          priority: previa.priority,
          due_date: previa.due_date ?? '',
          recurrence: previa.recurrence,
          recurrence_end: previa.recurrence_end ?? '',
          child_id: previa.child_id,
          member_id: previa.member_id,
        })
        if (previa.completed) await repos.tasks.toggleTask(nueva.id)
      }, ['tasks'])
    },

    /** Solo un evento suelto: una ocurrencia de una serie no se puede volver a atar a ella. */
    async eventoEliminado(previo: Event): Promise<void> {
      await runMutation(async () => {
        await repos.events.createEvent(familyId, borradorDeEvento(previo))
      }, ['events'])
    },

    /**
     * Una comida es única por día y franja: si mientras tanto alguien ha apuntado otra
     * en ese hueco, no se pisa —se dice—, porque el repo la sobrescribiría.
     */
    async comidaEliminada(previa: MealPlan): Promise<void> {
      await runMutation(async () => {
        const hoy = await repos.meals.getMeals(familyId)
        if (hoy.some(m => m.date === previa.date && m.slot === previa.slot)) {
          throw new Error(textosDelNavegador().comun.store.comidaOcupada)
        }
        await repos.meals.createMeal(familyId, borradorDeComida(previa))
      }, ['meals'])
    },

    /** Con su huella del banco, si la tenía: el hueco que dejó el borrado es el suyo. */
    async apunteEliminado(previo: Expense): Promise<void> {
      await runMutation(async () => {
        await repos.expenses.createExpense(familyId, { ...borradorDeApunte(previo), import_ref: previo.import_ref })
      }, ['expenses'])
    },

    async pedidoEliminado(previo: Quote): Promise<void> {
      await runMutation(async () => {
        await repos.quotes.createQuote(familyId, borradorDePedido(previo))
      }, ['quotes'])
    },

    async notaEliminada(previa: Note): Promise<void> {
      await runMutation(async () => {
        await repos.notes.createNote(familyId, {
          title: previa.title,
          body: previa.body ?? '',
          emoji: previa.emoji ?? '📝',
          pinned: previa.pinned,
        })
      }, ['notes'])
    },

    async itemEliminado(previo: ListItem): Promise<void> {
      await runMutation(async () => {
        const nuevo = await repos.listItems.createListItem(previo.list_id, familyId, { text: previo.text })
        if (previo.quantity !== nuevo.quantity) await repos.listItems.setListItemQuantity(nuevo.id, previo.quantity)
        if (previo.completed) await repos.listItems.toggleListItem(nuevo.id)
      }, ['listItems'])
    },

    async marcaDeItem(previo: ListItem): Promise<void> {
      await runMutation(async () => {
        const actual = (await repos.listItems.getListItems(familyId)).find(i => i.id === previo.id)
        if (actual && actual.completed !== previo.completed) await repos.listItems.toggleListItem(previo.id)
      }, ['listItems'])
    },
  }
}
