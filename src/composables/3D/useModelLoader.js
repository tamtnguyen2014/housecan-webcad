import * as THREE from 'three'
import { USDZLoader } from 'three-usdz-loader'

export function useModelLoader() {
  let loader = null
  const loadedModels = []

  const initLoader = () => {
    loader = new USDZLoader('/wasm')
  }

  const loadModel = async (file, scene) => {
    if (!loader) {
      throw new Error('Loader not initialized')
    }

    // Create a group for the model
    const group = new THREE.Group()
    scene.add(group)

    try {
      const loadedModel = await loader.loadFile(file, group)
      loadedModels.push(loadedModel)
      return loadedModel
    } catch (error) {
      console.error('Error loading model:', error)
      throw error
    }
  }

  const clearModels = () => {
    loadedModels.forEach((model) => {
      if (model.clear) {
        model.clear()
      }
    })
    loadedModels.length = 0
  }

  return {
    initLoader,
    loadModel,
    clearModels,
  }
}
