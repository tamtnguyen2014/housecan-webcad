/**
 * Example: How to use InspectionIconLayer
 * 
 * This example demonstrates how to integrate InspectionIconLayer
 * with the existing FloorPlanViewer to display inspection icons.
 */

// When using as NPM package:
// import { FloorPlanViewer, InspectionIconLayer } from '@ota-vn/housecan-webcad';

// When using within the project:
import { FloorPlanViewer } from '../../src/FloorPlan/presentation/FloorPlanViewer';
import { InspectionIconLayer } from '../../src/FloorPlan/presentation/layers';

// ================================================================
// Example 1: Basic Usage
// ================================================================

/**
 * Basic integration with FloorPlanViewer
 */
async function basicUsage() {
  // 1. Create FloorPlanViewer as usual
  const container = document.getElementById('floor-plan-container')!;
  const viewer = new FloorPlanViewer(container);
  
  // 2. Get the floorPlanGroup from viewer (assuming you have a getter)
  // Note: You may need to add this getter to FloorPlanViewer if not available
  const floorPlanGroup = (viewer as any).floorPlanGroup;
  
  // 3. Create InspectionIconLayer
  const inspectionLayer = new InspectionIconLayer({
    parentGroup: floorPlanGroup,
    scale: 100, // 1 meter = 100 pixels (same as FloorPlanViewer default)
    visible: true,
  });
  
  // 4. Load inspection data from URL
  await inspectionLayer.loadDataFromUrl('/assets/data-inspection/data-inspection.json');
  
  // 5. Render the icons
  inspectionLayer.render();
  
  console.log(`Rendered ${inspectionLayer.getIconCount()} inspection icons`);
}

// ================================================================
// Example 2: Load from JSON object directly
// ================================================================

async function loadFromJsonObject() {
  const container = document.getElementById('floor-plan-container')!;
  const viewer = new FloorPlanViewer(container);
  const floorPlanGroup = (viewer as any).floorPlanGroup;
  
  const inspectionLayer = new InspectionIconLayer({
    parentGroup: floorPlanGroup,
  });
  
  // Load from API response directly
  const response = await fetch('/api/inspection/session/start');
  const data = await response.json();
  
  // Data structure: { success: true, message: "...", data: InspectionData }
  inspectionLayer.loadData(data);
  inspectionLayer.render();
}

// ================================================================
// Example 3: Toggle visibility
// ================================================================

function toggleExample(inspectionLayer: InspectionIconLayer) {
  // Toggle visibility
  inspectionLayer.toggle();
  
  // Or explicitly show/hide
  inspectionLayer.show();
  inspectionLayer.hide();
  
  // Check current visibility
  const isVisible = inspectionLayer.getVisibility();
  console.log('Inspection icons visible:', isVisible);
}

// ================================================================
// Example 4: Access loaded icons data
// ================================================================

function accessIconsData(inspectionLayer: InspectionIconLayer) {
  // Get all loaded icons
  const icons = inspectionLayer.getIcons();
  
  for (const icon of icons) {
    console.log(`Icon: ${icon.id}`);
    console.log(`  Position: (${icon.x}, ${icon.y})`);
    console.log(`  Size: ${icon.width} x ${icon.height}`);
    console.log(`  Path: ${icon.iconPath}`);
    console.log(`  Value: ${icon.valueAnswer}`);
    console.log(`  Result: ${icon.result}`);
  }
}

// ================================================================
// Example 5: Cleanup
// ================================================================

function cleanup(inspectionLayer: InspectionIconLayer) {
  // Clear all rendered icons (but keep the layer)
  inspectionLayer.clear();
  
  // Or completely destroy the layer
  inspectionLayer.destroy();
}

// ================================================================
// Example 6: Integration with FloorPlanViewer (recommended approach)
// ================================================================

/**
 * This example shows the recommended way to integrate InspectionIconLayer
 * as a member of an extended FloorPlanViewer or wrapper class.
 */
class FloorPlanViewerWithInspection {
  private viewer: FloorPlanViewer;
  private inspectionLayer: InspectionIconLayer | null = null;
  
  constructor(container: HTMLElement) {
    this.viewer = new FloorPlanViewer(container);
  }
  
  /**
   * Initialize inspection layer after floor plan is loaded
   */
  initInspectionLayer(): void {
    // Get the floorPlanGroup from viewer
    const floorPlanGroup = (this.viewer as any).floorPlanGroup;
    
    if (!this.inspectionLayer) {
      this.inspectionLayer = new InspectionIconLayer({
        parentGroup: floorPlanGroup,
        scale: 100,
        visible: true,
      });
    }
  }
  
  /**
   * Load and render inspection icons
   */
  async loadInspectionData(url: string): Promise<void> {
    if (!this.inspectionLayer) {
      this.initInspectionLayer();
    }
    
    await this.inspectionLayer!.loadDataFromUrl(url);
    this.inspectionLayer!.render();
  }
  
  /**
   * Toggle inspection icons visibility
   */
  toggleInspectionIcons(): void {
    this.inspectionLayer?.toggle();
  }
  
  /**
   * Clean up
   */
  destroy(): void {
    this.inspectionLayer?.destroy();
    // Also destroy viewer if needed
  }
}

// Usage
async function main() {
  const container = document.getElementById('floor-plan-container')!;
  const viewer = new FloorPlanViewerWithInspection(container);
  
  // Load floor plan data first...
  // viewer.loadData(floorPlanData);
  
  // Then load inspection icons
  await viewer.loadInspectionData('/assets/data-inspection/data-inspection.json');
  
  // Toggle visibility as needed
  document.getElementById('toggle-inspection')?.addEventListener('click', () => {
    viewer.toggleInspectionIcons();
  });
}
