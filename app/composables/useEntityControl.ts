import { toast } from 'vue-sonner'

/**
 * Operates entities. A call that Home Assistant refuses shows one toast with the reason it gave (the shown
 * state stays what Home Assistant reports). Listens while the component that uses it is mounted.
 */
export function useEntityControl() {
  const { t } = useI18n()
  const { control } = useHaApp()

  const stop = control.onError((reason) => {
    toast.error(t('action.failed', { reason }))
  })
  onScopeDispose(stop)

  return { toggle: control.toggle }
}
