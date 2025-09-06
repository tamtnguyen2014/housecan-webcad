import { useFloorPlanStore } from '@/stores/floorPlanStore'
import Konva from 'konva'
import { computed } from 'vue'

export function useGrid() {
  const floorPlanStore = useFloorPlanStore()
  const gridLayer = computed(() => floorPlanStore.gridLayer)
  const CONFIG = floorPlanStore.CONFIG
  const initGrid = () => {
    const newGridLayer = new Konva.Layer()
    floorPlanStore.setGridLayer(newGridLayer)
    renderGrid()
  }
  const renderGrid = () => {
    gridLayer.value.destroyChildren()
    const gridSize = CONFIG.GRID.SIZE
    const stageWidth = stage.width()
    const stageHeight = stage.height()

    // Calculate visible area
    const visibleArea = {
      x: -stage.x() / scale,
      y: -stage.y() / scale,
      width: stageWidth / scale,
      height: stageHeight / scale,
    }

    // Calculate grid boundaries
    const startX = Math.floor(visibleArea.x / gridSize) * gridSize
    const endX = Math.ceil((visibleArea.x + visibleArea.width) / gridSize) * gridSize
    const startY = Math.floor(visibleArea.y / gridSize) * gridSize
    const endY = Math.ceil((visibleArea.y + visibleArea.height) / gridSize) * gridSize

    // Draw vertical lines
    for (let i = startX; i <= endX; i += gridSize) {
      const isMajorLine = Math.abs(i) % (gridSize * 5) === 0
      gridLayer.value.add(
        new Konva.Line({
          points: [i, startY, i, endY],
          stroke: isMajorLine ? '#e8e8e8' : '#f0f0f0',
          strokeWidth: isMajorLine ? 1.5 / scale : 1 / scale,
        }),
      )
    }

    // Draw horizontal lines
    for (let j = startY; j <= endY; j += gridSize) {
      const isMajorLine = Math.abs(j) % (gridSize * 5) === 0
      gridLayer.value.add(
        new Konva.Line({
          points: [startX, j, endX, j],
          stroke: isMajorLine ? '#e8e8e8' : '#f0f0f0',
          strokeWidth: isMajorLine ? 1.5 / scale : 1 / scale,
        }),
      )
    }
    gridLayer.value.batchDraw()
  }
  return { initGrid }
}
