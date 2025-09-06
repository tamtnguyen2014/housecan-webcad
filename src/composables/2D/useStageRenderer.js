import { computed } from 'vue'
import Konva from 'konva'
import { useFloorPlanStore } from '@/stores/floorPlanStore'

export function useStageRenderer({ containerId }) {
  const floorPlanStore = useFloorPlanStore()

  const state = computed(() => floorPlanStore.state)
  const stage = computed(() => floorPlanStore.stage)

  const initStage = () => {
    // 1. Get container width and height
    const container = document.getElementById(containerId)
    const containerSize = {
      width: container.clientWidth,
      height: container.clientHeight,
    }
    const newState = {
      ...state.value,
      containerSize,
    }
    floorPlanStore.setState(newState)
    // 2. Create stage
    const newStage = new Konva.Stage({
      container: containerId,
      width: containerSize.width,
      height: containerSize.height,
    })
    floorPlanStore.setStage(newStage)
  }
  return { stage, initStage }
}
