import { ViewerConfig } from '../constants/ViewerConfig'

export class TransformerManager {
  constructor(stage, layer) {
    this.stage = stage
    this.layer = layer
    this.transformer = null
    this.selectedObject = null

    this.init()
  }
  init() {
    // Create transformer
    this.transformer = new Konva.Transformer({
      nodes: [],
      keepRatio: false,
      enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
      boundBoxFunc: function (oldBox, newBox) {
        // Limit resize
        newBox.width = Math.max(10, newBox.width)
        newBox.height = Math.max(10, newBox.height)
        return newBox
      },
      anchorStroke: ViewerConfig.COLORS.TRANSFORMER,
      anchorFill: ViewerConfig.COLORS.TRANSFORMER,
      borderStroke: ViewerConfig.COLORS.TRANSFORMER,
      borderDash: [3, 3],
    })

    this.layer.add(this.transformer)

    // Setup click handlers
    this.setupClickHandlers()
  }
  setupClickHandlers() {
    // Click on stage to deselect
    this.stage.on('click tap', (e) => {
      // If clicked on stage
      if (e.target === this.stage) {
        this.deselectObject()
        return
      }

      // If clicked on transformer, ignore
      if (e.target === this.transformer || e.target.getParent() === this.transformer) {
        return
      }

      // Check if clicked object is transformable
      const clickedObject = e.target
      console.log('clickedObject: ', clickedObject)
      if (this.isTransformableObject(clickedObject)) {
        console.log('clickedObject: ', clickedObject)
        this.selectObject(clickedObject)
      } else {
        this.deselectObject()
      }
    })
  }

  isTransformableObject(node) {
    if (node.attrs.key == 'FURNITURE_GROUP') {
      return true
    }
    if (node.getParent().attrs.key == 'CHAIR_GROUP') {
      return true
    }
    return false
    // // Check if the node or its parent group is transformable
    // const transformableTypes = ['furniture', 'doors', 'windows', 'objects']
    // // console.log('node.name(): ', node)
    // // // Check node itself
    // // if (node.name && transformableTypes.some((type) => node.name().includes(type))) {
    // //   return true
    // // }

    // // Check parent group
    // const parent = node.getParent()
    // console.log('parent: ', parent.name())
    // if (parent && parent.name && transformableTypes.some((type) => parent.name().includes(type))) {
    //   return true
    // }

    // // Check if it's a furniture group or object group
    // if (node.getClassName() === 'Group') {
    //   const groupName = node.name()
    //   if (
    //     groupName &&
    //     (groupName.includes('furniture') ||
    //       groupName.includes('object') ||
    //       groupName.includes('door') ||
    //       groupName.includes('window'))
    //   ) {
    //     return true
    //   }
    // }

    // return false
  }

  selectObject(object) {
    // Deselect previous object
    this.deselectObject()

    // Determine the target for transformation
    let targetObject = object
    targetObject.draggable(true)
    console.log('object: ', object)
    console.log('object.getParent().getClassName(): ', object.getParent())
    // If clicked on a child of a group, select the group
    if (object.getParent() && object.getParent().getClassName() === 'Group') {
      const parent = object.getParent()
      if (this.isTransformableObject(object)) {
        targetObject = object
      }
    }
    if (object.getParent().attrs.key == 'CHAIR_GROUP') {
      targetObject = object.getParent()
    }

    // Attach transformer
    this.transformer.nodes([targetObject])
    this.selectedObject = targetObject

    // Highlight the object
    // this.highlightObject(targetObject, true)

    this.layer.batchDraw()
  }

  deselectObject() {
    if (this.selectedObject) {
      this.selectedObject.draggable(false)
      // this.highlightObject(this.selectedObject, false)
      this.selectedObject = null
    }

    this.transformer.nodes([])
    this.layer.batchDraw()
  }
}
