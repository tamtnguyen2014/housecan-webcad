// stores/floorPlanStore.ts
import { defineStore } from 'pinia'
import { reactive, readonly, ref, Ref } from 'vue'
import type * as Konva from 'konva'

interface GridConfig {
  SIZE: number
  MAJOR_LINE_COLOR: string
  MINOR_LINE_COLOR: string
}

interface WallConfig {
  COLOR: string
  THICKNESS: number
  NODE_RADIUS: number
  NODE_COLOR: string
  NODE_THICKNESS: number
}

interface StoreConfig {
  SCALE_FACTOR: number
  GRID: GridConfig
  WALL: WallConfig
}

interface ContainerSize {
  width: number | null
  height: number | null
}

interface Wall {
  id: string
  [key: string]: unknown
}

interface NodeConnection {
  id: string
  [key: string]: unknown
}

interface FloorPlanState {
  containerSize: ContainerSize
  stageScale: number
  fileData: unknown | null
  walls: Wall[]
  nodeConnections: NodeConnection[]
}

export const useFloorPlanStore = defineStore('floorPlan', () => {
  // =========================== Section CONFIG ===========================
  const CONFIG: StoreConfig = reactive({
    SCALE_FACTOR: 100,
    GRID: {
      SIZE: 50,
      MAJOR_LINE_COLOR: '#e2e8f0',
      MINOR_LINE_COLOR: '#f0f0f0',
    },
    WALL: {
      COLOR: '#1e3a8a',
      THICKNESS: 1,
      NODE_RADIUS: 6,
      NODE_COLOR: '#dc2626',
      NODE_THICKNESS: 1,
    },
  })

  // =========================== Section DATA STATE ===========================
  const state: FloorPlanState = reactive({
    containerSize: {
      width: null,
      height: null,
    },
    stageScale: 1,
    fileData: null,
    walls: [],
    nodeConnections: [],
  })

  // setters
  const setState = (newState: Partial<FloorPlanState>): void => {
    Object.assign(state, newState)
  }

  // =========================== Section STAGE ===========================
  // state: Khai báo
  const stage: Ref<Konva.Stage | null> = ref(null)

  // setters: Khởi tạo
  const setStage = (stageInstance: Konva.Stage): void => {
    stage.value = stageInstance
  }

  // =========================== Section LAYERS ===========================
  // state: Khai báo
  const gridLayer: Ref<Konva.Layer | null> = ref(null)
  const wallLayer: Ref<Konva.Layer | null> = ref(null)
  const nodeLayer: Ref<Konva.Layer | null> = ref(null)

  // setters: Khởi tạo
  const setGridLayer = (layer: Konva.Layer): void => {
    gridLayer.value = layer
  }

  const setWallLayer = (layer: Konva.Layer): void => {
    wallLayer.value = layer
  }

  const setNodeLayer = (layer: Konva.Layer): void => {
    nodeLayer.value = layer
  }

  // =========================== Section RETURN ===========================
  return {
    CONFIG: readonly(CONFIG) as Readonly<StoreConfig>,
    state,
    stage,
    gridLayer: readonly(gridLayer),
    wallLayer: readonly(wallLayer),
    nodeLayer: readonly(nodeLayer),
    // setters
    setState,
    setStage,
    setGridLayer,
    setWallLayer,
    setNodeLayer,
  }
})