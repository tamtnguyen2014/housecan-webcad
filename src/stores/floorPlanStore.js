// =========================== floorPlanStore Old JS Code ===========================
// // stores/floorPlanStore.js
// import { defineStore } from 'pinia'
// import { reactive, readonly, ref } from 'vue'

// export const useFloorPlanStore = defineStore('floorPlan', () => {
//   // =========================== Section CONFIG ===========================
//   const CONFIG = reactive({
//     SCALE_FACTOR: 100,
//     GRID: {
//       SIZE: 50,
//       MAJOR_LINE_COLOR: '#e2e8f0',
//       MINOR_LINE_COLOR: '#f0f0f0',
//     },
//     WALL: {
//       COLOR: '#1e3a8a',
//       THICKNESS: 1,
//       NODE_RADIUS: 6,
//       NODE_COLOR: '#dc2626',
//       NODE_THICKNESS: 1,
//     },
//   })
//   // =========================== Section DATA STATE ===========================
//   const state = reactive({
//     containerSize: {
//       width: null,
//       height: null,
//     },
//     stageScale: 1,
//     fileData: null,
//     walls: [],
//     nodeConnections: [],
//   })
//   // setters
//   const setState = (newState) => {
//     state.value = newState
//   }
//   // =========================== Section STAGE ===========================
//   // state: Khai báo
//   const stage = ref(null)
//   // setters: Khởi tạo
//   const setStage = (stageInstance) => {
//     stage.value = stageInstance
//   }
//   // =========================== Section LAYERS ===========================
//   // state: Khai báo
//   const gridLayer = ref(null)
//   const wallLayer = ref(null)
//   const nodeLayer = ref(null)
//   // setters: Khởi tạo
//   const setGridLayer = (layer) => {
//     gridLayer.value = layer
//   }
//   const setWallLayer = (layer) => {
//     wallLayer.value = layer
//   }
//   const setNodeLayer = (layer) => {
//     nodeLayer.value = layer
//   }
//   // =========================== Section RETURN ===========================
//   return {
//     CONFIG: readonly(CONFIG),
//     state,
//     stage,
//     gridLayer: readonly(gridLayer),
//     wallLayer: readonly(wallLayer),
//     nodeLayer: readonly(nodeLayer),
//     // setters
//     setState,
//     setStage,
//     setGridLayer,
//     setWallLayer,
//     setNodeLayer,
//   }
// })
