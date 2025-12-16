import Konva from 'konva';

export interface ISenttoback {
  sendToBack(
    id: string,
    getKonvaGroup: () => Konva.Group,
    getKonvaItem?: (id: string) => Konva.Group | null
  ): void;
}

/**
 * Service để xử lý send to back cho các elements
 */
export class RoomSendToBackService implements ISenttoback {
  /**
   * Flash highlight effect để người dùng thấy item vừa được send to back
   */
  private flashHighlight(
    target: Konva.Group,
    color: string = '#f59e0b'
  ): void {
    // Đảm bảo target đã có layer
    const layer = target.getLayer();
    if (!layer) {
      console.warn(
        '[RoomSendToBackService] Target group is not in a layer, cannot flash highlight'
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
      name: 'send-to-back-flash-overlay',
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
        console.warn('[RoomSendToBackService] Overlay not in layer, destroying it');
        overlay.destroy();
      }
    }, 0);
  }

  /**
   * Send element to back (move to bottom of z-order)
   * @param id - ID của element cần send to back
   * @param getKonvaGroup - Function để lấy Konva group chứa element
   * @param getKonvaItem - Optional function để lấy Konva item trực tiếp
   */
  public sendToBack(
    id: string,
    getKonvaGroup: () => Konva.Group,
    getKonvaItem?: (id: string) => Konva.Group | null
  ): void {
    if (!id) {
      console.warn('[RoomSendToBackService] Cannot send to back: no ID provided');
      return;
    }

    // Tìm group của element
    const group = getKonvaItem
      ? getKonvaItem(id)
      : (getKonvaGroup().findOne(`#${id}`) as Konva.Group);

    if (!group) {
      console.warn(`[RoomSendToBackService] Cannot find group with ID: ${id}`);
      return;
    }

    // Move to bottom
    group.moveToBottom();
    group.getLayer()?.batchDraw();

    // Flash highlight để người dùng thấy thay đổi
    this.flashHighlight(group, '#f59e0b');
  }
}

// Export singleton instance
export const roomSendToBackService = new RoomSendToBackService();
