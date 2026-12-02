import { defineComponent, provide } from 'vue'
import { MODAL_ID_KEY } from './modalContext'

/** Exposes the id of the modal it sits in to its children (see useCurrentModal). */
export default defineComponent({
  name: 'ModalContent',
  props: { entryId: { type: Number, required: true } },
  setup(props, { slots }) {
    provide(MODAL_ID_KEY, props.entryId)
    return () => slots.default?.()
  },
})
