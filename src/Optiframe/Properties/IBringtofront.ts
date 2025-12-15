import Konva from 'konva';

export interface IBringtofront {
  bringToFront(
    id: string,
    getKonvaGroup: () => Konva.Group,
    getKonvaItem?: (id: string) => Konva.Group | null
  ): void;
}

/**
 * Service để xử lý bring to front cho các elements
 */
export class RoomBringToFrontService implements IBringtofront {
  /**
   * Flash highlight effect để người dùng thấy item vừa được bring to front
   */
  private flashHighlight(
    target: Konva.Group,
    color: string = '#22c55e'
  ): void {
    // Đảm bảo target đã có layer
    const layer = target.getLayer();
    if (!layer) {
      console.warn(
        '[RoomBringToFrontService] Target group is not in a layer, cannot flash highlight'
      );
      return;
    }

    const bbox = target.getClientRect({ skipShadow: true, skipStroke: true });
    const overlay = new Konva.Rect({
      x: bbox.x - 6,
      y: bbox.y - 6,
      width: bbox.width + 12,
      height: bbox.height + 12,
      stroke: color,
      strokeWidth: 3,
      dash: [8, 6],
      listening: false,
      opacity: 0.9,
      name: 'bring-to-front-flash-overlay',
    });

    // Add overlay vào layer trước khi tạo Tween
    layer.add(overlay);
    layer.batchDraw();

    // Đảm bảo overlay đã được add vào layer trước khi tạo Tween
    // Sử dụng setTimeout để đảm bảo overlay đã được add
    setTimeout(() => {
      if (overlay.getLayer()) {
        // Tạo fade-out animation rồi tự xóa
        const tween = new Konva.Tween({
          node: overlay,
          duration: 0.6,
          opacity: 0,
          onFinish: () => overlay.destroy(),
        });
        tween.play();
      } else {
        console.warn('[RoomBringToFrontService] Overlay not in layer, destroying it');
        overlay.destroy();
      }
    }, 0);
  }

  /**
   * Bring element to front (move to top of z-order)
   * @param id - ID của element cần bring to front
   * @param getKonvaGroup - Function để lấy Konva group chứa element
   * @param getKonvaItem - Optional function để lấy Konva item trực tiếp
   */
  public bringToFront(
    id: string,
    getKonvaGroup: () => Konva.Group,
    getKonvaItem?: (id: string) => Konva.Group | null
  ): void {
    if (!id) {
      console.warn('[RoomBringToFrontService] Cannot bring to front: no ID provided');
      return;
    }

    // Tìm group của element
    const group = getKonvaItem
      ? getKonvaItem(id)
      : (getKonvaGroup().findOne(`#${id}`) as Konva.Group);

    if (!group) {
      console.warn(`[RoomBringToFrontService] Cannot find group with ID: ${id}`);
      return;
    }

    // Move to top
    group.moveToTop();
    group.getLayer()?.batchDraw();

    // Flash highlight để người dùng thấy thay đổi
    this.flashHighlight(group, '#22c55e');
  }
}

// Export singleton instance
export const roomBringToFrontService = new RoomBringToFrontService();
