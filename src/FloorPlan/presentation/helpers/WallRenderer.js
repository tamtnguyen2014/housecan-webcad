import Konva from 'konva';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { MathUtils } from '../../utils/MathUtils';
import { EventBus } from '../../core/EventBus';

export class WallRenderer {
  constructor(data, group, stage) {
    this.eventBus = EventBus.getInstance();
    this.stage = stage;
    this.data = data;
    this.group = group;
    this.nodes = new Map(); // Map lưu trữ các node (điểm kết nối)
    this.edges = new Map(); // Map lưu trữ các edges (tường | cạnh)
    this.wallPaths = [];
    this.showNodes = true;
    this.groupNode = new Konva.Group({ name: 'nodesGroup' });
    this.detectionRadius = ViewerConfig.WALL.DETECTION_RADIUS;
    this.isFixedDepth = true; // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
    this.drawingWalls = []; // tường đang vẽ
    this.selectedWallId = null; // ID của wall được chọn
    this.onWallSelectCallback = null; // Callback khi wall được chọn

    // Array lưu tất cả các centerWalls (tâm, startPoint, endPoint của mỗi wall)
    // Format: [{point: [x,y], startPoint: [x,y], endPoint: [x,y], roomId, roomName, ...}, ...]
    this.centerWalls = [];

    // Map nhóm centerWalls theo từng room để in ra console theo phòng
    // Key: roomId, Value: {roomId, roomName, walls: [...]}
    this.centerWallsByRoom = new Map();
    this.createWallForm = {
      isCreate: false,
      startX: null,
      startY: null,
      endX: null,
      endY: null,
      currentWall: null,
      drawingWalls: [],
    };
    this.createNewWall();
  }
  setCreateWallChangeStatus() {
    this.createWallForm.isCreate = !this.createWallForm.isCreate;
    this.createNewWall();
  }
  /**
   * Vẽ mạng lưới tường
   * @param {Array} wallPaths - Mảng đường path tường
   */
  drawWallNetwork() {
    // render wall path list
    this.generateWallPaths();
    // Xóa tường cũ
    this.group.destroyChildren(); // Xóa tường cũ
    // console.log('Drawing wall network với', this.wallPaths.length, 'paths');
    this.wallPaths.forEach((path, index) => {
      if (path.points && path.points.length >= 4) {
        // console.log(`Wall Path ${index + 1} - Polygon points:`, path.points);
        const wallLine = new Konva.Line({
          points: path.points,
          // stroke: ViewerConfig.WALL.COLOR, // Màu xanh cũ (#1e3a8a)
          stroke: ViewerConfig.WALL.COLOR, // Màu mặc định từ config
          strokeWidth: !this.isFixedDepth
            ? path.depth
            : ViewerConfig.WALL.THICKNESS,
          lineCap: 'square',
          lineJoin: 'square',
          closed: false,
          listening: true, // Cho phép tương tác
        });

        // Thêm event listener cho việc click vào wall
        this._addWallInteraction(wallLine, path);

        this.group.add(wallLine);
      }
    });
    if (this.showNodes) {
      this.group.add(this.groupNode);
      this.drawNodes();
    }
  }
  setShowNodes(showNodes) {
    this.showNodes = showNodes;
  }
  /**
   * Sinh đường dẫn tường để vẽ
   * @returns {Array} Mảng các đường path cho rendering
   */
  generateWallPaths() {
    const paths = [];
    const processedEdges = new Set();
    for (let [edgeId, edge] of this.edges) {
      if (!processedEdges.has(edgeId)) {
        const startNode = this.nodes.get(edge.startNode);
        const endNode = this.nodes.get(edge.endNode);
        const path = {
          points: [startNode.x, startNode.y, endNode.x, endNode.y],
          closed: false,
          type: 'wall',
          originalData: edge.originalData,
          depth: edge.depth,
        };
        paths.push(path);
        processedEdges.add(edgeId);

        // In ra các dimension polygon
        // console.log('Wall Path Polygon:', {
        //   edgeId: edgeId,
        //   points: path.points,
        //   startNode: { x: startNode.x, y: startNode.y },
        //   endNode: { x: endNode.x, y: endNode.y },
        //   length: edge.length,
        //   depth: edge.depth,
        //   originalData: edge.originalData,
        // });
      }
    }
    this.wallPaths = paths;
    // console.log('Tổng số wall paths (polygons):', paths.length);
    return paths;
  }
  /**
   * Hàm này được thêm vào để:
   * 1. Vẽ wall từ transform matrix (transform[12], transform[14]) với màu cam (#ff6b35)
   * 2. Tính toán và lưu tâm wall (point), startPoint, endPoint
   * 3. Nhóm walls theo room và in ra console theo format:
   *    "room [tên phòng] centerWall: {point: [x,y], startPoint: [x,y], endPoint: [x,y]}"
   *
   * @param {Array} transformMatrix - Ma trận transform (16 phần tử)
   * @param {number} length - Chiều dài tường (meters)
   * @param {number} thickness - Độ dày tường (meters)
   * @param {number} height - Chiều cao tường (meters)
   * @param {string} roomId - ID của phòng (để nhóm walls theo phòng)
   * @param {string} roomName - Tên phòng (để hiển thị trong console log)
   */
  drawWallsToTransformWall(
    transformMatrix,
    length,
    thickness,
    height,
    roomId = 'unknown',
    roomName = 'unknown',
    startPoint = null,
    endPoint = null
  ) {
    console.log(`[WallRenderer] drawWallsToTransformWall được gọi cho ${roomName} (${roomId})`, {
      hasTransform: !!transformMatrix,
      transformLength: transformMatrix?.length,
      length,
      thickness,
      height,
    });
    
    if (!transformMatrix || transformMatrix.length < 16) {
      console.warn('[WallRenderer] Transform matrix không hợp lệ', {
        hasTransform: !!transformMatrix,
        length: transformMatrix?.length
      });
      return null;
    }

    // Lấy tâm wall từ transform matrix (index 12 = x, index 14 = z)
    // Lưu ý: posZ cần đảo chiều như trong extractTransformData
    const centerX = transformMatrix[12];
    const centerZ = -transformMatrix[14]; // Đảo chiều Y

    // Nếu có startPoint và endPoint từ wall object, sử dụng trực tiếp
    // Lưu ý: startPoint và endPoint từ RoomElements.ts đã được tính với Y đảo chiều rồi
    // Nếu không, tính toán từ center và rotation
    let startPointX, startPointY, endPointX, endPointY;
    
    if (startPoint && endPoint) {
      // Sử dụng startPoint và endPoint từ wall object (đã được tính toán sẵn)
      if (startPoint.x !== undefined && startPoint.y !== undefined) {
        // THREE.Vector2 object - sử dụng trực tiếp, không đảo chiều Y nữa
        startPointX = startPoint.x;
        startPointY = startPoint.y; // Không đảo chiều Y vì đã được tính toán sẵn
      } else if (Array.isArray(startPoint)) {
        // Array [x, y] - sử dụng trực tiếp
        startPointX = startPoint[0];
        startPointY = startPoint[1]; // Không đảo chiều Y vì đã được tính toán sẵn
      } else {
        startPointX = startPoint;
        startPointY = startPoint; // Fallback
      }
      
      if (endPoint.x !== undefined && endPoint.y !== undefined) {
        // THREE.Vector2 object - sử dụng trực tiếp, không đảo chiều Y nữa
        endPointX = endPoint.x;
        endPointY = endPoint.y; // Không đảo chiều Y vì đã được tính toán sẵn
      } else if (Array.isArray(endPoint)) {
        // Array [x, y] - sử dụng trực tiếp
        endPointX = endPoint[0];
        endPointY = endPoint[1]; // Không đảo chiều Y vì đã được tính toán sẵn
      } else {
        endPointX = endPoint;
        endPointY = endPoint; // Fallback
      }
    } else {
      // Tính toán từ center và rotation (fallback)
      const rotation = (Math.atan2(transformMatrix[8], transformMatrix[10]) * 180) / Math.PI;
      const halfLength = length / 2;
      const radians = (rotation * Math.PI) / 180;
      
      startPointX = centerX - halfLength * Math.cos(radians);
      startPointY = centerZ - halfLength * Math.sin(radians);
      endPointX = centerX + halfLength * Math.cos(radians);
      endPointY = centerZ + halfLength * Math.sin(radians);
    }

    // Tạo object chứa thông tin tâm, startPoint, endPoint của wall
    const centerWallData = {
      point: [centerX, centerZ],
      startPoint: [startPointX, startPointY],
      endPoint: [endPointX, endPointY],
      length: length,
      thickness: thickness,
      height: height,
      roomId: roomId,
      roomName: roomName,
    };

    // Thêm vào array tổng
    this.centerWalls.push(centerWallData);

    // Tạo entry mới trong Map nếu room chưa tồn tại
    if (!this.centerWallsByRoom.has(roomId)) {
      this.centerWallsByRoom.set(roomId, {
        roomId: roomId,
        roomName: roomName,
        walls: [],
      });
    }
    // Thêm wall vào danh sách walls của room
    this.centerWallsByRoom.get(roomId).walls.push(centerWallData);
    
    // Debug log để xác nhận dữ liệu đã được lưu
    console.log(`[WallRenderer] Đã lưu centerWallData cho ${roomName} (${roomId}):`, {
      totalCenterWalls: this.centerWalls.length,
      roomWallsCount: this.centerWallsByRoom.get(roomId)?.walls.length || 0,
      centerPoint: [centerX, centerZ],
      startPoint: [startPointX, startPointY],
      endPoint: [endPointX, endPointY],
    });

    // TẠM THỜI TẮT: Không vẽ tường, chỉ lưu dữ liệu để tạo polygon cho phòng
    // Dữ liệu đã được lưu trong centerWallsByRoom, có thể dùng getRoomsFromWalls() để lấy
    
    // Vẽ wall với thickness (TẠM THỜI TẮT)
    // thickness đã được xử lý (chia 1000 nếu > 10) ở addWall, nên giờ đã là meters
    // Chuyển sang pixels bằng cách nhân với SCALE
    // const wallThicknessInPixels = thickness * ViewerConfig.COMMON.SCALE;
    
    // Vẽ đường thẳng nối startPoint và endPoint (TẠM THỜI TẮT)
    // const wallLine = new Konva.Line({
    //   points: [startPointX, startPointY, endPointX, endPointY],
    //   stroke: ViewerConfig.WALL.COLOR,
    //   strokeWidth: Math.max(wallThicknessInPixels, ViewerConfig.WALL.THICKNESS),
    //   lineCap: 'square',
    //   lineJoin: 'square',
    //   closed: false,
    //   listening: true,
    //   name: 'transformWall',
    // });

    // try {
    //   this.group.add(wallLine);
      
    //   // Vẽ điểm đậm ở startPoint
    //   const startPointCircle = new Konva.Circle({
    //     x: startPointX,
    //     y: startPointY,
    //     radius: 0.08, // 0.08 meters = 8cm (lớn hơn để đậm hơn)
    //     fill: '#000000', // Màu đen đậm
    //     stroke: '#000000',
    //     strokeWidth: 0.02, // 0.02 meters = 2cm
    //     listening: true,
    //     name: 'wallStartPoint',
    //   });

    //   this.group.add(startPointCircle);

    //   // Vẽ điểm đậm ở endPoint
    //   const endPointCircle = new Konva.Circle({
    //     x: endPointX,
    //     y: endPointY,
    //     radius: 0.08, // 0.08 meters = 8cm (lớn hơn để đậm hơn)
    //     fill: '#000000', // Màu đen đậm
    //     stroke: '#000000',
    //     strokeWidth: 0.02, // 0.02 meters = 2cm
    //     listening: true,
    //     name: 'wallEndPoint',
    //   });

    //   this.group.add(endPointCircle);
      
    //   // Đếm số children trong group để debug
    //   let childrenCount = 0;
    //   try {
    //     if (typeof this.group.children === 'function') {
    //       childrenCount = this.group.children().length;
    //     } else if (Array.isArray(this.group.children)) {
    //       childrenCount = this.group.children.length;
    //     } else if (this.group.getChildren) {
    //       childrenCount = this.group.getChildren().length;
    //     }
    //   } catch (e) {
    //     // Ignore
    //   }
      
    //   // Log để debug - xác nhận đã vẽ thành công
    //   console.log(`[WallRenderer] Đã vẽ wall ${roomName} - Group có ${childrenCount} children`);
    // } catch (error) {
    //   console.error(`[WallRenderer] Lỗi khi thêm wall vào group (${roomName}):`, error);
    //   console.error(`[WallRenderer] Error details:`, {
    //     startPoint: [startPointX, startPointY],
    //     endPoint: [endPointX, endPointY],
    //     groupExists: !!this.group,
    //     groupName: this.group?.name ? this.group.name() : 'unknown'
    //   });
    //   throw error; // Re-throw để caller biết có lỗi
    // }

    // return wallLine;
    return null; // Không vẽ, chỉ lưu dữ liệu
  }

  /**
   * Hàm này nên được gọi sau khi tất cả walls đã được load
   * In ra startPoint và endPoint của mỗi wall theo từng room
   * VÀ lấy dữ liệu để vẽ phòng thay vì vẽ tường
   */
  printCenterWallsByRoom() {
    // In tổng số centerWalls
    console.log('Tổng số centerWalls:', this.centerWalls.length);

    // In ra centerWalls được nhóm theo từng phòng
    console.log('=== CENTER WALLS THEO TỪNG PHÒNG ===');
    if (this.centerWallsByRoom.size === 0) {
      console.log('Không có walls nào được load!');
      console.log('=====================================\n');
      return;
    }

    this.centerWallsByRoom.forEach((roomData, roomId) => {
      console.log(`\n Phòng: ${roomData.roomName} (ID: ${roomId})`);
      console.log(`   Số lượng walls: ${roomData.walls.length}`);
      roomData.walls.forEach((wall, index) => {
        console.log(`   Wall ${index + 1}:`);
        console.log(`      length: ${wall.length}`);
        console.log(`      thickness: ${wall.thickness}`);
        console.log(`      center: [${wall.point[0].toFixed(3)}, ${wall.point[1].toFixed(3)}]`);
        console.log(`      startPoint: [${wall.startPoint[0].toFixed(3)}, ${wall.startPoint[1].toFixed(3)}]`);
        console.log(`      endPoint: [${wall.endPoint[0].toFixed(3)}, ${wall.endPoint[1].toFixed(3)}]`);
      });
    });
    console.log('=====================================\n');
    
    // Lấy dữ liệu để vẽ phòng thay vì vẽ tường
    const rooms = this.getRoomsFromWalls();
    console.log('=== DỮ LIỆU PHÒNG TỪ WALLS ===');
    console.log(`Tổng số phòng: ${rooms.length}`);
    rooms.forEach((room) => {
      console.log(`\n Phòng: ${room.roomName} (ID: ${room.roomId})`);
      console.log(`   Số điểm polygon: ${room.polygon.length}`);
      console.log(`   Polygon points:`);
      room.polygon.forEach((point, index) => {
        console.log(`      Point ${index + 1}: [${point[0].toFixed(3)}, ${point[1].toFixed(3)}]`);
      });
    });
    console.log('=====================================\n');
    
    return rooms; // Trả về dữ liệu để sử dụng
  }

  /**
   * Lấy dữ liệu từ centerWallsByRoom và tạo polygon cho phòng
   * Thay vì vẽ tường, tạo polygon từ startPoint và endPoint của walls
   * @returns {Array} Mảng các room data với polygon
   */
  getRoomsFromWalls() {
    const rooms = [];
    
    console.log(`[WallRenderer] getRoomsFromWalls: bắt đầu với ${this.centerWallsByRoom.size} phòng`);
    
    this.centerWallsByRoom.forEach((roomData, roomId) => {
      console.log(`[WallRenderer] getRoomsFromWalls: xử lý phòng ${roomData.roomName} (${roomId}) với ${roomData.walls.length} walls`);
      
      // Tạo polygon từ các điểm
      const sortedPoints = this._buildPolygonFromWalls(roomData.walls);
      
      console.log(`[WallRenderer] getRoomsFromWalls: phòng ${roomData.roomName} có ${sortedPoints.length} điểm polygon`);
      
      if (sortedPoints.length >= 2) {
        rooms.push({
          roomId: roomId,
          roomName: roomData.roomName,
          polygon: sortedPoints,
          walls: roomData.walls
        });
        console.log(`[WallRenderer] getRoomsFromWalls: đã thêm phòng ${roomData.roomName} với ${sortedPoints.length} điểm`);
      } else {
        console.warn(`[WallRenderer] getRoomsFromWalls: phòng ${roomData.roomName} không đủ điểm (${sortedPoints.length} < 2)`);
      }
    });
    
    console.log(`[WallRenderer] getRoomsFromWalls: tổng số phòng được tạo: ${rooms.length}`);
    
    return rooms;
  }

  /**
   * Xây dựng polygon từ danh sách walls bằng cách nối các startPoint và endPoint đơn giản
   * Chỉ nối các walls theo thứ tự start -> end, không tạo polygon đóng kín
   * @param {Array} walls - Mảng các wall objects
   * @returns {Array} Mảng các điểm polygon [x, y]
   */
  _buildPolygonFromWalls(walls) {
    if (walls.length === 0) return [];
    
    // Sử dụng tolerance để so sánh điểm (vì có thể có sai số nhỏ do floating point)
    const TOLERANCE = 0.01;
    const isSamePoint = (p1, p2) => {
      const dx = Math.abs(p1[0] - p2[0]);
      const dy = Math.abs(p1[1] - p2[1]);
      return dx < TOLERANCE && dy < TOLERANCE;
    };
    
    // Thu thập tất cả các điểm từ startPoint và endPoint
    const points = [];
    const visitedWalls = new Set();
    
    // Tìm điểm bắt đầu (điểm chỉ xuất hiện một lần trong tất cả các walls)
    const pointCount = new Map();
    walls.forEach((wall) => {
      const start = [wall.startPoint[0], wall.startPoint[1]];
      const end = [wall.endPoint[0], wall.endPoint[1]];
      
      const startKey = `${start[0].toFixed(3)},${start[1].toFixed(3)}`;
      const endKey = `${end[0].toFixed(3)},${end[1].toFixed(3)}`;
      
      pointCount.set(startKey, (pointCount.get(startKey) || 0) + 1);
      pointCount.set(endKey, (pointCount.get(endKey) || 0) + 1);
    });
    
    // Tìm điểm bắt đầu (điểm chỉ xuất hiện 1 lần) hoặc điểm đầu tiên
    let currentPoint = null;
    for (let i = 0; i < walls.length; i++) {
      const wall = walls[i];
      const start = [wall.startPoint[0], wall.startPoint[1]];
      const startKey = `${start[0].toFixed(3)},${start[1].toFixed(3)}`;
      
      if (pointCount.get(startKey) === 1) {
        currentPoint = start;
        points.push([start[0], start[1]]);
        visitedWalls.add(i);
        
        // Thêm end point của wall này
        const end = [wall.endPoint[0], wall.endPoint[1]];
        points.push([end[0], end[1]]);
        currentPoint = end;
        break;
      }
    }
    
    // Nếu không tìm thấy điểm bắt đầu duy nhất, dùng điểm đầu tiên
    if (!currentPoint && walls.length > 0) {
      const firstWall = walls[0];
      currentPoint = [firstWall.startPoint[0], firstWall.startPoint[1]];
      points.push([currentPoint[0], currentPoint[1]]);
      visitedWalls.add(0);
      
      const end = [firstWall.endPoint[0], firstWall.endPoint[1]];
      points.push([end[0], end[1]]);
      currentPoint = end;
    }
    
    // Nối các walls còn lại
    while (visitedWalls.size < walls.length && currentPoint) {
      let foundNext = false;
      
      for (let i = 0; i < walls.length; i++) {
        if (visitedWalls.has(i)) continue;
        
        const wall = walls[i];
        const start = [wall.startPoint[0], wall.startPoint[1]];
        const end = [wall.endPoint[0], wall.endPoint[1]];
        
        // Kiểm tra nếu start point trùng với current point
        if (isSamePoint(start, currentPoint)) {
          points.push([end[0], end[1]]);
          currentPoint = end;
          visitedWalls.add(i);
          foundNext = true;
          break;
        }
        
        // Kiểm tra nếu end point trùng với current point
        if (isSamePoint(end, currentPoint)) {
          points.push([start[0], start[1]]);
          currentPoint = start;
          visitedWalls.add(i);
          foundNext = true;
          break;
        }
      }
      
      if (!foundNext) {
        // Không tìm thấy wall tiếp theo, dừng lại
        break;
      }
    }
    
    // Debug log
    console.log(`[WallRenderer] _buildPolygonFromWalls: tạo polygon với ${points.length} điểm từ ${walls.length} walls`);
    
    return points;
  }

  /**
   * Vẽ phòng từ dữ liệu polygon lấy từ getRoomsFromWalls()
   * @param {Array} rooms - Mảng các room data từ getRoomsFromWalls()
   */
  drawRoomsFromWalls(rooms) {
    if (!rooms || rooms.length === 0) {
      console.warn('[WallRenderer] Không có dữ liệu phòng để vẽ');
      return;
    }

    rooms.forEach((room) => {
      if (!room.polygon || room.polygon.length < 2) {
        console.warn(`[WallRenderer] Phòng ${room.roomName} không có đủ điểm để vẽ polygon (cần >= 2 điểm)`);
        return;
      }
      
      // Debug: Log tọa độ polygon gốc
      console.log(`[WallRenderer] Vẽ phòng ${room.roomName}:`, {
        roomId: room.roomId,
        polygonPoints: room.polygon,
        polygonLength: room.polygon.length,
      });
      
      // Áp dụng rotation cho một số phòng cụ thể
      // bathroom và unidentified cần rotate -90 độ (quay trái 90 độ)
      // Rotation -90 độ: (x, y) -> (y, -x)
      let rotatedPolygon = room.polygon;
      if (room.roomName === 'bathroom' || room.roomName === 'unidentified') {
        rotatedPolygon = room.polygon.map((point) => {
          const [x, y] = point;
          return [y, -x]; // Rotate -90 độ (quay trái 90 độ)
        });
      }

      // KHÔNG SCALE: floorPlanGroup đã có scaleX và scaleY, nên tọa độ cần ở meters
      // Chỉ flatten array, không nhân với SCALE
      const points = rotatedPolygon.flatMap((point) => [
        point[0],
        point[1],
      ]);
      
      // Debug: Log tọa độ (meters)
      console.log(`[WallRenderer] Phòng ${room.roomName} tọa độ meters:`, {
        pointsInMeters: points,
      });

      // Tạo một Group riêng cho mỗi phòng để có thể di chuyển tất cả cùng nhau
      const roomGroup = new Konva.Group({
        name: `room-group-${room.roomId}`,
        draggable: true, // Cho phép di chuyển cả phòng
        listening: true,
      });

      // Vẽ phòng với Konva.Line - màu xanh dương như trước
      // Nếu có 2 điểm thì vẽ đường thẳng (closed: false), nếu >= 3 điểm thì đóng polygon
      // strokeWidth và hitStrokeWidth cần chuyển sang meters
      const strokeWidthMeters = 2 / ViewerConfig.COMMON.SCALE; // Chuyển 2 pixels sang meters
      const hitStrokeWidthMeters = 20 / ViewerConfig.COMMON.SCALE; // Chuyển 20 pixels sang meters
      
      const roomShape = new Konva.Line({
        points: points, // Tọa độ ở meters, không scale
        fill: room.polygon.length >= 3 ? '#e0f7fa' : undefined, // Màu nền phòng
        stroke: '#00bcd4', // Màu viền phòng xanh dương
        strokeWidth: strokeWidthMeters,
        hitStrokeWidth: hitStrokeWidthMeters, // Tăng vùng clickable để dễ di chuyển (đặc biệt cho đường thẳng 2 điểm)
        closed: room.polygon.length >= 3, // Chỉ đóng khi có >= 3 điểm
        listening: true,
        name: `room-${room.roomId}`,
      });

      try {
        roomGroup.add(roomShape);
        
        // Thêm invisible rectangle cho phòng có 2 điểm (đường thẳng) để tăng vùng clickable
        // Tọa độ ở meters, cần scale offset (20 pixels) về meters
        if (room.polygon.length === 2) {
          const [p1, p2] = rotatedPolygon;
          const minX = Math.min(p1[0], p2[0]);
          const maxX = Math.max(p1[0], p2[0]);
          const minY = Math.min(p1[1], p2[1]);
          const maxY = Math.max(p1[1], p2[1]);
          const offsetMeters = 20 / ViewerConfig.COMMON.SCALE; // Chuyển 20 pixels sang meters
          
          const hitArea = new Konva.Rect({
            x: minX - offsetMeters,
            y: minY - offsetMeters,
            width: (maxX - minX) + 2 * offsetMeters,
            height: (maxY - minY) + 2 * offsetMeters,
            fill: 'transparent',
            listening: true,
            name: `room-hitarea-${room.roomId}`,
          });
          roomGroup.add(hitArea);
        }
        
        // Tính toán trung tâm của polygon để vẽ tên phòng (từ rotatedPolygon)
        // Tọa độ ở meters, không scale
        let centerX = 0;
        let centerY = 0;
        rotatedPolygon.forEach((point) => {
          centerX += point[0];
          centerY += point[1];
        });
        centerX = centerX / rotatedPolygon.length;
        centerY = centerY / rotatedPolygon.length;
        
        // Vẽ tên phòng
        // FontSize cần chuyển sang meters
        const labelFontSizeMeters = 16 / ViewerConfig.COMMON.SCALE; // Chuyển 16 pixels sang meters
        
        const roomLabel = new Konva.Text({
          x: centerX, // Tọa độ ở meters, không scale
          y: centerY, // Tọa độ ở meters, không scale
          text: room.roomName,
          fontSize: labelFontSizeMeters,
          fontFamily: 'Arial',
          fill: '#0097a7',
          align: 'center',
          verticalAlign: 'middle',
          offsetX: 0,
          offsetY: 0,
          listening: false,
          name: `room-label-${room.roomId}`,
        });
        
        // Căn giữa text
        roomLabel.offsetX(roomLabel.width() / 2);
        roomLabel.offsetY(roomLabel.height() / 2);
        
        roomGroup.add(roomLabel);
        
        // Vẽ các điểm start/end của walls (áp dụng cùng rotation như polygon)
        if (room.walls && Array.isArray(room.walls)) {
          room.walls.forEach((wall, index) => {
            // Vẽ startPoint (áp dụng rotation cho bathroom và unidentified)
            if (wall.startPoint && Array.isArray(wall.startPoint)) {
              const [sx, sy] = wall.startPoint;
              let startX, startY;
              
              // Áp dụng rotation cho bathroom và unidentified
              if (room.roomName === 'bathroom' || room.roomName === 'unidentified') {
                [startX, startY] = [sy, -sx]; // Rotate -90 độ: (x, y) -> (y, -x)
              } else {
                [startX, startY] = [sx, sy]; // Không rotation
              }
              
              // Radius và strokeWidth ở pixels, sẽ tự động scale bởi floorPlanGroup
              // Nhưng cần chuyển sang meters để đúng kích thước
              const radiusMeters = 5 / ViewerConfig.COMMON.SCALE; // Chuyển 5 pixels sang meters
              const strokeWidthMeters = 2 / ViewerConfig.COMMON.SCALE; // Chuyển 2 pixels sang meters
              
              const startCircle = new Konva.Circle({
                x: startX, // Tọa độ ở meters, không scale
                y: startY, // Tọa độ ở meters, không scale
                radius: radiusMeters,
                fill: '#ff6b35', // Màu cam cho điểm start
                stroke: '#ffffff',
                strokeWidth: strokeWidthMeters,
                listening: false,
                name: `wall-start-${room.roomId}-${index}`,
              });
              roomGroup.add(startCircle);
              
              // Vẽ label "S" cho điểm start
              // FontSize cũng cần chuyển sang meters
              const fontSizeMeters = 10 / ViewerConfig.COMMON.SCALE; // Chuyển 10 pixels sang meters
              const offsetMeters = 3 / ViewerConfig.COMMON.SCALE; // Chuyển 3 pixels sang meters
              
              const startLabel = new Konva.Text({
                x: startX, // Tọa độ ở meters, không scale
                y: startY, // Tọa độ ở meters, không scale
                text: 'S',
                fontSize: fontSizeMeters,
                fontFamily: 'Arial',
                fill: '#ffffff',
                align: 'center',
                verticalAlign: 'middle',
                offsetX: offsetMeters,
                offsetY: offsetMeters,
                listening: false,
                name: `wall-start-label-${room.roomId}-${index}`,
              });
              roomGroup.add(startLabel);
            }
            
            // Vẽ endPoint (áp dụng rotation cho bathroom và unidentified)
            if (wall.endPoint && Array.isArray(wall.endPoint)) {
              const [ex, ey] = wall.endPoint;
              let endX, endY;
              
              // Công thức đang lôi phải 90 độ nên phải đổi thành -90 độ
              // Áp dụng rotation cho bathroom và unidentified
              if (room.roomName === 'bathroom' || room.roomName === 'unidentified') {
                [endX, endY] = [ey, -ex]; // Rotate -90 độ: (x, y) -> (y, -x)
              } else {
                [endX, endY] = [ex, ey]; // Không rotation
              }
              
              // Radius và strokeWidth ở pixels, sẽ tự động scale bởi floorPlanGroup
              // Nhưng cần chuyển sang meters để đúng kích thước
              const radiusMeters = 5 / ViewerConfig.COMMON.SCALE; // Chuyển 5 pixels sang meters
              const strokeWidthMeters = 2 / ViewerConfig.COMMON.SCALE; // Chuyển 2 pixels sang meters
              
              const endCircle = new Konva.Circle({
                x: endX, // Tọa độ ở meters, không scale
                y: endY, // Tọa độ ở meters, không scale
                radius: radiusMeters,
                fill: '#4ecdc4', // Màu xanh lá cho điểm end
                stroke: '#ffffff',
                strokeWidth: strokeWidthMeters,
                listening: false,
                name: `wall-end-${room.roomId}-${index}`,
              });
              roomGroup.add(endCircle);
              
              // Vẽ label "E" cho điểm end
              // FontSize cũng cần chuyển sang meters
              const fontSizeMeters = 10 / ViewerConfig.COMMON.SCALE; // Chuyển 10 pixels sang meters
              const offsetMeters = 3 / ViewerConfig.COMMON.SCALE; // Chuyển 3 pixels sang meters
              
              const endLabel = new Konva.Text({
                x: endX, // Tọa độ ở meters, không scale
                y: endY, // Tọa độ ở meters, không scale
                text: 'E',
                fontSize: fontSizeMeters,
                fontFamily: 'Arial',
                fill: '#ffffff',
                align: 'center',
                verticalAlign: 'middle',
                offsetX: offsetMeters,
                offsetY: offsetMeters,
                listening: false,
                name: `wall-end-label-${room.roomId}-${index}`,
              });
              roomGroup.add(endLabel);
            }
          });
        }
        
        // Thêm roomGroup vào this.group
        this.group.add(roomGroup);
        
        console.log(`[WallRenderer] Đã vẽ phòng ${room.roomName} với ${room.polygon.length} điểm`);
      } catch (error) {
        console.error(`[WallRenderer] Lỗi khi vẽ phòng ${room.roomName}:`, error);
      }
    });

    // Vẽ lại stage
    if (this.stage) {
      this.stage.batchDraw();
    }
  }

  /**
   *
   * Hàm này đã được cập nhật để:
   * 1. Lấy thông tin room (roomId, roomName) từ wall data hoặc roomInfo
   * 2. Gọi drawWallsToTransformWall để vẽ wall với màu cam và lưu thông tin tâm wall
   * 3. Tiếp tục xử lý logic cũ (tạo nodes, edges) để tương thích với hệ thống hiện tại
   *
   * @param {Object} wall - Dữ liệu tường từ JSON (có thể chứa roomId, roomName, parentIdentifier)
   * @param {string|number} index - Chỉ số định danh tường
   * @param {Object} roomInfo - Thông tin phòng (optional) {id, name} - được truyền từ FloorPlan.ts
   */
  addWall(wall, index, roomInfo = null) {
    // ===== THAY ĐỔI: Kiểm tra wall có transform và dimensions =====
    // Kiểm tra dimensions từ nhiều nguồn: dimensions array, _rawDimensions, hoặc wall properties
    const hasDimensions = !!(wall.dimensions || wall._rawDimensions || (wall.length && wall.thickness && wall.height));
    
    if (!wall.transform || !hasDimensions) {
      // console.log(
      //   'addWall: Wall không hợp lệ (thiếu transform hoặc dimensions)',
      //   { 
      //     wall, 
      //     index,
      //     hasTransform: !!wall.transform,
      //     hasDimensions: !!wall.dimensions,
      //     hasRawDimensions: !!wall._rawDimensions,
      //     hasWallProperties: !!(wall.length && wall.thickness && wall.height)
      //   }
      // );
      return;
    }

    // console.log('addWall được gọi:', {
    //   wallId: wall.id,
    //   index,
    //   hasTransform: !!wall.transform,
    //   hasDimensions: !!wall.dimensions,
    //   hasRawDimensions: !!wall._rawDimensions,
    //   roomInfo,
    // });

    // =====  Lấy thông tin room để nhóm walls =====
    // Ưu tiên: roomInfo -> wall.parentIdentifier -> wall.roomId -> 'unknown'
    const roomId =
      roomInfo?.id || wall.parentIdentifier || wall.roomId || 'unknown';
    const roomName = roomInfo?.name || wall.roomName || 'unknown';

    // console.log('addWall: Room info:', { roomId, roomName });

    // =====Vẽ wall với màu cam từ transform matrix =====
    // Chuyển transform về dạng array nếu là object (Matrix4)
    const transformArray = Array.isArray(wall.transform)
      ? wall.transform
      : wall.transform.toArray
        ? wall.transform.toArray()
        : wall.transform.elements
          ? Array.from(wall.transform.elements)
          : [];

    // Chuyển transform về dạng array đã xong ở trên

    if (transformArray.length >= 16) {
      // ===== THAY ĐỔI: Lấy dimensions từ nhiều nguồn =====
      // Ưu tiên: dimensions array -> _rawDimensions -> wall properties
      let length, thickness, height;
      
      if (wall.dimensions && Array.isArray(wall.dimensions)) {
        length = wall.dimensions[0] || 0;
        // Xử lý thickness: nếu > 10 có thể là mm, chia cho 1000
        let rawThickness = wall.dimensions[2] || ViewerConfig.WALL.THICKNESS / ViewerConfig.COMMON.SCALE;
        thickness = (rawThickness > 10) ? rawThickness / 1000 : rawThickness;
        height = wall.dimensions[1] || 3;
      } else if (wall._rawDimensions) {
        length = wall._rawDimensions.d1 || 0;
        // Xử lý thickness: nếu > 10 có thể là mm, chia cho 1000
        let rawThickness = wall._rawDimensions.d2 || ViewerConfig.WALL.THICKNESS / ViewerConfig.COMMON.SCALE;
        thickness = (rawThickness > 10) ? rawThickness / 1000 : rawThickness;
        height = wall._rawDimensions.d3 || 3;
      } else if (wall.length && wall.thickness && wall.height) {
        length = wall.length;
        // Xử lý thickness: nếu > 10 có thể là mm, chia cho 1000
        thickness = (wall.thickness > 10) ? wall.thickness / 1000 : wall.thickness;
        height = wall.height;
      } else {
        length = 0;
        thickness = ViewerConfig.WALL.THICKNESS / ViewerConfig.COMMON.SCALE;
        height = 3;
      }

      // console.log('addWall: Gọi drawWallsToTransformWall với:', {
      //   length,
      //   thickness,
      //   height,
      //   roomId,
      //   roomName,
      //   transformArrayLength: transformArray.length,
      // });

      // Lấy startPoint và endPoint từ wall object (nếu có)
      const startPoint = wall.startPoint || null;
      const endPoint = wall.endPoint || null;

      // Gọi hàm vẽ wall với màu cam, lưu thông tin tâm và nhóm theo room
      try {
        const result = this.drawWallsToTransformWall(
          transformArray,
          length,
          thickness,
          height,
          roomId,
          roomName,
          startPoint,
          endPoint
        );
        // Log để debug - xác nhận wall đã được vẽ
        if (result) {
          // console.log(`[WallRenderer] Đã vẽ wall ${wall.id} (${roomName}) thành công`);
        }
      } catch (error) {
        console.error(`[WallRenderer] Lỗi khi vẽ wall ${wall.id} (${roomName}):`, error);
        console.error(`[WallRenderer] Stack trace:`, error.stack);
        // Tiếp tục vẽ các wall khác thay vì dừng lại
      }
    } else {
      // console.warn(
      //   'addWall: Transform array không hợp lệ (length < 16):',
      //   transformArray.length
      // );
    }

    // Trích xuất dữ liệu biến đổi từ ma trận
    const transformData = MathUtils.extractTransformData(wall.transform);
    
    // Ưu tiên: dimensions array -> _rawDimensions -> wall properties
    let width;
    if (wall.dimensions && Array.isArray(wall.dimensions) && wall.dimensions[0]) {
      width = wall.dimensions[0] * ViewerConfig.COMMON.SCALE;
    } else if (wall._rawDimensions && wall._rawDimensions.d1) {
      width = wall._rawDimensions.d1 * ViewerConfig.COMMON.SCALE;
    } else if (wall.length) {
      width = wall.length * ViewerConfig.COMMON.SCALE;
    } else {
      width = 0; // Fallback nếu không có dimensions
    }
    // Tính toán hai đầu mút của tường
    const endpoints = this._calculateWallEndpoints(
      transformData.posX,
      transformData.posZ,
      width,
      transformData.rotation
    );

    // Thêm hoặc merge các node đầu tường
    const startNode = this._addOrMergeNode(endpoints.startX, endpoints.startY);
    const endNode = this._addOrMergeNode(endpoints.endX, endpoints.endY);

    // Tạo cạnh kết nối hai node
    this._addEdge(startNode, endNode, endpoints, wall);

    // Sử dụng setTimeout để chỉ in một lần sau khi tất cả walls đã được thêm
    if (this._printTimeout) {
      clearTimeout(this._printTimeout);
    }
    
    this._printTimeout = setTimeout(() => {
      this.printCenterWallsByRoom();
    }, 500); // Delay 500ms để đợi tất cả walls được thêm
  }
  /**
   * Thêm edge vào đồ thị
   * @param {string|number} index - Chỉ số edge
   * @param {Object} startNode - Node bắt đầu
   * @param {Object} endNode - Node kết thúc
   * @param {Object} endpoints - Tọa độ đầu mút
   * @param {Object} wall - Dữ liệu tường gốc
   */
  _addEdge(startNode, endNode, endpoints, wall) {
    const edgeId = wall.id;
    const length = MathUtils.calculateDistance(
      endpoints.startX,
      endpoints.startY,
      endpoints.endX,
      endpoints.endY
    );
    // Kiểm tra an toàn: nếu wall.dimensions không tồn tại hoặc không có phần tử [2], dùng giá trị mặc định
    let thicknessValue;
    if (wall.dimensions && Array.isArray(wall.dimensions) && wall.dimensions[2] !== undefined) {
      thicknessValue = wall.dimensions[2];
      // Nếu giá trị > 10, có thể là mm (ví dụ: 200mm, 3000mm), chuyển sang meters
      // Nếu giá trị <= 10, có thể đã là meters (ví dụ: 0.03m, 0.2m)
      if (thicknessValue > 10) {
        thicknessValue = thicknessValue / 1000;
      }
    } else {
      thicknessValue = ViewerConfig.WALL.THICKNESS / ViewerConfig.COMMON.SCALE; // Chuyển từ pixel sang meters
    }
    const depth = Math.max(
      thicknessValue * ViewerConfig.COMMON.SCALE,
      ViewerConfig.WALL.THICKNESS,
    ) // chiều sâu
    // Tạo edge
    this.edges.set(edgeId, {
      id: edgeId,
      startNode: startNode.id,
      endNode: endNode.id,
      type: 'wall',
      length: length,
      depth: depth,
      originalData: wall,
    });
    // Cập nhật kết nối của các node
    startNode.connections.push(edgeId);
    endNode.connections.push(edgeId);
  }
  /**
   * Tính toán tọa độ hai đầu mút của tường
   * @param {number} posX - Vị trí X trung tâm
   * @param {number} posY - Vị trí Y trung tâm
   * @param {number} width - Chiều dài tường
   * @param {number} rotation - Góc xoay
   * @returns {Object} Tọa độ hai đầu tường
   */
  _calculateWallEndpoints(posX, posY, width, rotation) {
    const halfWidth = width / 2;
    const radians = (rotation * Math.PI) / 180;

    return {
      startX: posX - halfWidth * Math.cos(radians),
      startY: posY - halfWidth * Math.sin(radians),
      endX: posX + halfWidth * Math.cos(radians),
      endY: posY + halfWidth * Math.sin(radians),
    };
  }
  /**
   * Thêm node mới hoặc merge với node gần đó
   * @param {number} x - Tọa độ X
   * @param {number} y - Tọa độ Y
   * @returns {Object} Node đã thêm hoặc merge
   */
  _addOrMergeNode(x, y) {
    // Kiểm tra có node nào gần đó không
    for (let [nodeId, node] of this.nodes) {
      const distance = MathUtils.calculateDistance(node.x, node.y, x, y);
      if (distance <= this.detectionRadius) {
        // Merge bằng cách tính trung bình tọa độ
        node.x = (node.x + x) / 2;
        node.y = (node.y + y) / 2;
        return node;
      }
    }

    // Tạo node mới
    const nodeId = `node_${this.nodes.size}`;
    const node = {
      id: nodeId,
      x: x,
      y: y,
      connections: [], // Danh sách edge kết nối
    };

    this.nodes.set(nodeId, node);
    return node;
  }
  /**
   * Lấy danh sách tất cả nodes
   * @returns {Array} Mảng các node
   */
  getNodes() {
    return Array.from(this.nodes.values());
  }
  /**
   * Vẽ các node kết nối
   * @param {Array} nodes - Mảng các node
   * @param {boolean} showNodes - Có hiển thị node không
   */
  drawNodes() {
    this.groupNode.destroyChildren(); // Xóa node cũ
    const nodes = Array.from(this.nodes.values());
    nodes.forEach((node) => {
      const nodeCircle = new Konva.Circle({
        x: node.x,
        y: node.y,
        radius: ViewerConfig.NODE.RADIUS,
        fill: ViewerConfig.NODE.COLOR,
        stroke: ViewerConfig.NODE.STROKE_COLOR,
        strokeWidth: ViewerConfig.NODE.STROKE_WIDTH,
        listening: true, // Đảm bảo node có thể tương tác
        draggable: true,
      });

      // Thêm tooltip khi hover
      this._addNodeInteraction(nodeCircle, node);
      this.groupNode.add(nodeCircle);
    });
    this.groupNode.visible(this.showNodes);
    // Đảm bảo node layer luôn nằm trên cùng
    this.groupNode.moveToTop();
  }
  /**
   * Cập nhật vị trí node và các edge liên quan (có điều kiện theo edge được chọn)
   * @param {string} nodeId - ID của node
   * @param {number} newX - Tọa độ X mới
   * @param {number} newY - Tọa độ Y mới
   */
  updateNodePosition(nodeId, newX, newY) {
    const node = this.nodes.get(nodeId);
    if (!node) return;
    // Kiểm tra xem có edge nào được chọn không
    if (this.selectedEdgeId) {
      // Chỉ di chuyển nếu node này thuộc về edge được chọn
      const selectedEdge = this.edges.get(this.selectedEdgeId);
      if (
        selectedEdge &&
        (selectedEdge.startNode === nodeId || selectedEdge.endNode === nodeId)
      ) {
        this._updateSelectedEdgeNode(nodeId, newX, newY);
      }
    } else {
      // Cập nhật bình thường nếu không có edge nào được chọn
      this._updateAllConnectedEdges(nodeId, newX, newY);
    }
  }
  /**
   * Cập nhật node của edge được chọn
   * @param {string} nodeId - ID của node
   * @param {number} newX - Tọa độ X mới
   * @param {number} newY - Tọa độ Y mới
   */
  _updateSelectedEdgeNode(nodeId, newX, newY) {
    const selectedEdge = this.edges.get(this.selectedEdgeId);
    if (!selectedEdge) return;

    const node = this.nodes.get(nodeId);
    const oldX = node.x;
    const oldY = node.y;

    // Kiểm tra xem có cần tạo node mới không
    // const shouldCreateNewNode = this._shouldCreateNewNode(nodeId, newX, newY)

    // if (shouldCreateNewNode) {
    //   // Tạo node mới cho vị trí mới
    //   const newNode = this._createNewNode(newX, newY)

    //   // Cập nhật edge được chọn để sử dụng node mới
    //   if (selectedEdge.startNode === nodeId) {
    //     selectedEdge.startNode = newNode.id
    //   } else {
    //     selectedEdge.endNode = newNode.id
    //   }

    //   // Thêm kết nối mới
    //   newNode.connections.push(this.selectedEdgeId)

    //   // Xóa kết nối cũ từ node cũ
    //   node.connections = node.connections.filter((conn) => conn !== this.selectedEdgeId)

    //   // Cập nhật độ dài edge
    //   this._updateEdgeLength(this.selectedEdgeId)

    //   console.log(
    //     `Tạo node mới ${newNode.id} tại (${newX.toFixed(2)}, ${newY.toFixed(2)}) cho edge ${this.selectedEdgeId}`,
    //   )
    // } else {
    // Cập nhật vị trí node hiện tại
    node.x = newX;
    node.y = newY;

    // Chỉ cập nhật edge được chọn
    this._updateEdgeLength(this.selectedEdgeId);
    // }
  } /**
   * Cập nhật độ dài của edge
   * @param {string} edgeId - ID của edge
   */
  _updateEdgeLength(edgeId) {
    const edge = this.edges.get(edgeId);
    if (!edge) return;

    const startNode = this.nodes.get(edge.startNode);
    const endNode = this.nodes.get(edge.endNode);

    if (startNode && endNode) {
      edge.length = MathUtils.calculateDistance(
        startNode.x,
        startNode.y,
        endNode.x,
        endNode.y
      );
    }
  }
  /**
   * Cập nhật tất cả edges kết nối với node
   * @param {string} nodeId - ID của node
   * @param {number} newX - Tọa độ X mới
   * @param {number} newY - Tọa độ Y mới
   */
  _updateAllConnectedEdges(nodeId, newX, newY) {
    const node = this.nodes.get(nodeId);
    if (!node) return;

    // Cập nhật vị trí node
    node.x = newX;
    node.y = newY;

    // Cập nhật tất cả edges liên kết với node này
    node.connections.forEach((edgeId) => {
      this._updateEdgeLength(edgeId);
    });
  }
  /**
   * Cập nhật lại tường khi node di chuyển
   */
  updateWallsAfterNodeMove() {
    // Sinh lại wall paths với vị trí node mới
    const wallPaths = this.generateWallPaths();
    this.drawWallNetwork(wallPaths);

    // Vẽ lại canvas
    // this.redraw()
    // this.stage.batchDraw()
    this.group.draw();
  }
  /**
   * Lấy edge được chọn
   * @returns {Object|null} Edge được chọn hoặc null
   */
  getSelectedEdge() {
    return this.selectedEdgeId ? this.edges.get(this.selectedEdgeId) : null;
  }
  createWallBorder(startX, startY, endX, endY, width) {
    // Tạo 4 điểm của hình chữ nhật (theo thứ tự: điểm 1 -> 2 -> 3 -> 4)
    const points = this.renderPoint(startX, startY, endX, endY, width);
    // Tạo hình chữ nhật sử dụng Konva.Line
    // Tạo màu fill với độ trong suốt từ WALL.COLOR
    const wallColor = ViewerConfig.WALL.COLOR;
    const fillColor = wallColor + '3d'; // Thêm alpha channel (3d = ~24% opacity)
    
    const wall = new Konva.Line({
      points, // Các điểm tạo hình chữ nhật
      stroke: ViewerConfig.WALL.COLOR, // Màu mặc định từ config
      strokeWidth: 1, // Độ dày viền
      closed: true, // Khép kín để tạo thành hình
      fill: fillColor, // Màu với độ trong suốt
    });
    return wall; // Trả về hình chữ nhật đại diện cho tường
  }
  renderPoint(startX, startY, endX, endY, width) {
    // Tính vector hướng từ điểm đầu đến điểm cuối
    const dx = endX - startX;
    const dy = endY - startY;
    // Tính độ dài của đoạn thẳng
    const length = Math.sqrt(dx * dx + dy * dy);
    // Tính vector vuông góc (đơn vị) và nhân với nửa chiều rộng tường
    const offsetX = (width * dy) / length / 2;
    const offsetY = (width * -dx) / length / 2;
    const points = [
      startX + offsetX,
      startY + offsetY, // Điểm trên bên trái
      endX + offsetX,
      endY + offsetY, // Điểm trên bên phải
      endX - offsetX,
      endY - offsetY, // Điểm dưới bên phải
      startX - offsetX,
      startY - offsetY, // Điểm dưới bên trái
    ];
    return points;
  }

  /**
   * Thêm tooltip cho node
   * @param {Konva.Circle} nodeCircle - Hình tròn node
   * @param {Object} node - Dữ liệu node
   */
  _addNodeInteraction(nodeCircle, node) {
    let isDragging = false;

    nodeCircle.on('mouseenter', () => {
      // console.log('node: ', node)
      // console.log(`Node: ${node.connections.length} kết nối`)
      // // Tạo tooltip hiển thị thông tin node
      // const tooltip = new Konva.Text({
      //   x: node.x + 10,
      //   y: node.y - 10,
      //   text: `Node: ${node.connections.length} kết nối`,
      //   fontSize: 12,
      //   fill: '#1f2937',
      //   background: '#ffffff',
      //   padding: 5,
      // })

      // this.groupNode.add(tooltip)

      // // Tự động xóa tooltip sau 2 giây
      // setTimeout(() => {
      //   tooltip.destroy()
      //   this.group.draw()
      // }, 2000)
      // Drag start - thay đổi màu khi bắt đầu kéo
      nodeCircle.on('mousedown', () => {
        console.log('mousedown', node);
        const nodeX = node.x;
        const nodeY = node.y;
        const wallConnections = node.connections;
        wallConnections.forEach((wallId) => {
          const wall = this.getWallById(wallId);
          console.log('các wall được kết nối với node này: ', wall);
          // Tạo drawingWalls với các wall được kết nối với node này
          const wallStartX = wall.points[0];
          const wallStartY = wall.points[1];
          const wallEndX = wall.points[2];
          const wallEndY = wall.points[3];
          const wallPoints = [wallStartX, wallStartY, wallEndX, wallEndY];

          const drawingWall = this.createWallBorder(
            wallStartX,
            wallStartY,
            wallEndX,
            wallEndY,
            ViewerConfig.WALL.DRAWING_THICKNESS
          );
          this.group.add(drawingWall);
          if (wallStartX === nodeX && wallStartY === nodeY) {
            this.drawingWalls.push({
              wallData: wall,
              drawingWall: drawingWall,
              type: 'START',
            });
          } else if (wallEndX === nodeX && wallEndY === nodeY) {
            this.drawingWalls.push({
              wallData: wall,
              drawingWall: drawingWall,
              type: 'END',
            });
          }
        });
        console.log('this.drawingWalls: ', this.drawingWalls);
        //   isDragging = true
        //   nodeCircle.fill(ViewerConfig.NODE.DRAG_COLOR)
        //   nodeCircle.radius(ViewerConfig.NODE.RADIUS + 2) // Tăng kích thước
        //   // this.layers.main.draw()
        //   this.group.draw()
        // this.drawingWall = new Konva.Line({
        //   points: [newPos.x, newPos.y, newPos.x, newPos.y],
        //   stroke: ViewerConfig.WALL.COLOR,
        //   strokeWidth: ViewerConfig.WALL.THICKNESS,
        //   lineCap: 'round',
        //   lineJoin: 'round',
        // })
      });

      // Drag move - cập nhật vị trí node và tường theo thời gian thực
      nodeCircle.on('dragmove', () => {
        const newPos = nodeCircle.position();
        // Cập nhật vị trí của tường đang vẽ
        this.drawingWalls.forEach((item) => {
          console.log('item: ', item);
          if (item.type === 'START') {
            console.log('item.wallData:', item.wallData);
            console.log('item.drawingWall:', item.drawingWall);
            const wallPoints = this.renderPoint(
              newPos.x,
              newPos.y,
              item.wallData.points[2],
              item.wallData.points[3],
              ViewerConfig.WALL.DRAWING_THICKNESS
            );
            item.drawingWall.points(wallPoints);
          } else if (item.type === 'END') {
            const wallPoints = this.renderPoint(
              item.wallData.points[0],
              item.wallData.points[1],
              newPos.x,
              newPos.y,
              ViewerConfig.WALL.DRAWING_THICKNESS
            );
            item.drawingWall.points(wallPoints);
          }
        });
        // Cập nhật vị trí node trong wall graph system
        // this.updateNodePosition(node.id, newPos.x, newPos.y)
        // Cập nhật lại tường
        // this.updateWallsAfterNodeMove()
      });

      // Drag end - khôi phục màu và cursor
      nodeCircle.on('dragend', () => {
        isDragging = false;

        // Kiểm tra xem node có thuộc edge được chọn không để set màu phù hợp
        const selectedEdge = this.getSelectedEdge();
        const isSelectedNode =
          selectedEdge &&
          (selectedEdge.startNode === node.id ||
            selectedEdge.endNode === node.id);

        nodeCircle.fill(
          isSelectedNode
            ? ViewerConfig.NODE.SELECTED_COLOR
            : ViewerConfig.NODE.COLOR
        );
        nodeCircle.radius(ViewerConfig.NODE.RADIUS); // Khôi phục kích thước

        const finalPos = nodeCircle.position();

        // Cập nhật vị trí cuối cùng
        this.updateNodePosition(node.id, finalPos.x, finalPos.y);

        // Cập nhật lại tường và phòng
        this.updateWallsAfterNodeMove();

        console.log(
          `Node ${node.id} đã được di chuyển đến (${finalPos.x.toFixed(2)}, ${finalPos.y.toFixed(2)})`
        );
        this.eventBus.emit('node-move', {
          nodeId: node.id,
          newX: finalPos.x,
          newY: finalPos.y,
        });
      });

      // Thay đổi cursor khi hover
      nodeCircle.on('mouseenter', () => {
        if (!isDragging) {
          this.stage.container().style.cursor = 'grab';
        }
      });

      nodeCircle.on('mouseleave', () => {
        if (!isDragging) {
          this.stage.container().style.cursor = 'default';
        }
      });
    });
    nodeCircle.on('mouseup', () => {
      console.log('mouseup', node);
      this.drawingWalls.forEach((item) => {
        item.drawingWall.destroy();
      });
      this.drawingWalls = [];
    });
  }
  /**
   * Lấy wall theo id
   * @param {string} id - ID của wall
   * @returns {Object|null} Wall được chọn hoặc null
   */
  getWallById(id) {
    const wall = this.wallPaths.find((wall) => wall.originalData.id === id);
    return wall;
  }
  _createStartWall(lastPos = null) {
    const localPos =
      lastPos ||
      MathUtils.getPointerPositionRelativeToGroup(this.stage, this.group);
    const wallStartX = localPos.x;
    const wallStartY = localPos.y;
    const wallEndX = localPos.x;
    const wallEndY = localPos.y;
    this.createWallForm.startX = wallStartX;
    this.createWallForm.startY = wallStartY;
    const drawingWall = this.createWallBorder(
      wallStartX,
      wallStartY,
      wallEndX + 10,
      wallEndY + 10,
      ViewerConfig.WALL.DRAWING_THICKNESS
    );
    drawingWall.visible(false);
    this.group.add(drawingWall);
    this.createWallForm.currentWall = drawingWall;
    this.createWallForm.drawingWalls.push(drawingWall);
  }
  _createWallSnap() {
    const localPos = MathUtils.getPointerPositionRelativeToGroup(
      this.stage,
      this.group
    );
    let snapPos = { x: localPos.x, y: localPos.y };
    const snapDistance = ViewerConfig.NODE.SNAP_DISTANCE; // Khoảng cách để snap
    // Lấy tất cả các node từ groupNode
    const nodes = this.groupNode.children;
    for (let node of nodes) {
      const distance = MathUtils.calculateDistance(
        node.x(),
        node.y(),
        localPos.x,
        localPos.y
      );

      // Nếu khoảng cách nhỏ hơn ngưỡng snap
      if (distance <= snapDistance) {
        snapPos = { x: node.x(), y: node.y() };
        return snapPos;
      }
    }
    const groupRotation = this.group.getParent().getRotation();
    const radians = (groupRotation * Math.PI) / 180;

    // Tính vector hướng từ điểm bắt đầu đến vị trí chuột
    const dx = snapPos.x - this.createWallForm.startX;
    const dy = snapPos.y - this.createWallForm.startY;

    // Tính độ dài vector
    const length = Math.sqrt(dx * dx + dy * dy);

    // Tính góc hiện tại của vector so với trục x
    const currentAngle = Math.atan2(dy, dx);

    // Tính góc sau khi trừ đi góc xoay của group
    const adjustedAngle = currentAngle - radians;

    // Tính góc gần nhất với 0, 90, 180, 270 độ
    const snapAngle = Math.round(adjustedAngle / (Math.PI / 2)) * (Math.PI / 2);

    // Tính lại góc sau khi cộng thêm góc xoay của group
    const finalAngle = snapAngle + radians;

    // Tính lại vị trí kết thúc dựa trên góc đã snap
    const snappedEndX =
      this.createWallForm.startX + length * Math.cos(finalAngle);
    const snappedEndY =
      this.createWallForm.startY + length * Math.sin(finalAngle);

    // Kiểm tra khoảng cách với vị trí chuột để quyết định có snap hay không
    const distanceToSnap = MathUtils.calculateDistance(
      snapPos.x,
      snapPos.y,
      snappedEndX,
      snappedEndY
    );
    const snapThreshold = ViewerConfig.NODE.SNAP_DISTANCE;

    // Nếu khoảng cách đủ gần thì sử dụng vị trí đã snap
    if (distanceToSnap <= snapThreshold) {
      snapPos = { x: snappedEndX, y: snappedEndY };
    }
    return snapPos;
  }
  createNewWall() {
    if (this.createWallForm.isCreate) {
      this.stage.container().style.cursor = 'crosshair';
      this.stage.on('mousedown', () => {
        if (this.createWallForm.isCreate && !this.createWallForm.currentWall) {
          console.log('createNewWall: ', this.createWallForm);
          this._createStartWall();
        } else {
          if (this.createWallForm.isCreate && this.createWallForm.currentWall) {
            this.createRealWall();
          }
        }
      });
      this.stage.on('mousemove', () => {
        if (this.createWallForm.isCreate && this.createWallForm.currentWall) {
          this.createWallForm.currentWall.visible(true);
          // Kiểm tra khoảng cách với các node hiện có
          let snapPos = this._createWallSnap();
          const wallPoints = this.renderPoint(
            this.createWallForm.startX,
            this.createWallForm.startY,
            snapPos.x,
            snapPos.y,
            ViewerConfig.WALL.DRAWING_THICKNESS
          );
          this.createWallForm.currentWall.points(wallPoints);
          this.createWallForm.endX = snapPos.x;
          this.createWallForm.endY = snapPos.y;
        }
      });
      // Xử lý ESC thì huỷ tạo tường
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          this._cancelCreateWall();
        }
      });
    } else {
      this.stage.off('mousedown');
    }
  }
  _cancelCreateWall() {
    this.createWallForm.isCreate = false;
    if (this.createWallForm.currentWall) {
      this.createWallForm.currentWall.destroy();
    }
    this.createWallForm.drawingWalls = [];
    this.createWallForm.startX = null;
    this.createWallForm.startY = null;
    this.createWallForm.endX = null;
    this.createWallForm.endY = null;
    this.stage.container().style.cursor = 'default';
  }
  createRealWall() {
    console.log('createRealWall: ', this.createWallForm);
    console.log('this.nodes: ', this.nodes);
    console.log('this.edges: ', this.edges);
    console.log('this.wallPaths: ', this.wallPaths);
    // Tạo Edge

    // Tạo Node
    // Kiểm tra có node ở vị trí startX, startY không
    // Thêm hoặc merge các node đầu tường
    const createWallForm = this.createWallForm;
    const startNode = this._addOrMergeNode(
      createWallForm.startX,
      createWallForm.startY
    );
    const endNode = this._addOrMergeNode(
      createWallForm.endX,
      createWallForm.endY
    );
    // Tạo edge
    const length = MathUtils.calculateDistance(
      this.createWallForm.startX,
      this.createWallForm.startY,
      this.createWallForm.endX,
      this.createWallForm.endY
    );
    const depth = ViewerConfig.WALL.THICKNESS;
    const edgeId = `WALL-${this.edges.size + 1}`;
    this.edges.set(edgeId, {
      id: edgeId,
      startNode: startNode.id,
      endNode: endNode.id,
      type: 'wall',
      length: length,
      depth: depth,
      originalData: null,
    });
    // Cập nhật kết nối của các node
    startNode.connections.push(edgeId);
    endNode.connections.push(edgeId);
    this.drawWallNetwork();
    this._createStartWall({ x: createWallForm.endX, y: createWallForm.endY });
  }
  /**
   * Thêm interaction cho wall
   */
  _addWallInteraction(wallLine, path) {
    // Tìm edge tương ứng với path này
    let wallId = null;
    for (let [edgeId, edge] of this.edges) {
      const startNode = this.nodes.get(edge.startNode);
      const endNode = this.nodes.get(edge.endNode);
      if (startNode && endNode) {
        const edgePoints = [startNode.x, startNode.y, endNode.x, endNode.y];
        if (JSON.stringify(edgePoints) === JSON.stringify(path.points)) {
          wallId = edgeId;
          break;
        }
      }
    }

    if (!wallId) return;

    // Lưu wallId vào wallLine để sử dụng sau
    wallLine.wallId = wallId;

    // Thêm hover effect
    wallLine.on('mouseenter', () => {
      this.stage.container().style.cursor = 'pointer';
      wallLine.strokeWidth(
        (!this.isFixedDepth ? path.depth : ViewerConfig.WALL.THICKNESS) + 2
      );
      this.stage.batchDraw();
    });

    wallLine.on('mouseleave', () => {
      this.stage.container().style.cursor = 'default';
      wallLine.strokeWidth(
        !this.isFixedDepth ? path.depth : ViewerConfig.WALL.THICKNESS
      );
      this.stage.batchDraw();
    });

    // Thêm click event
    wallLine.on('click', () => {
      this.selectWall(wallId);
    });
  }

  /**
   * Chọn wall
   */
  selectWall(wallId) {
    // Bỏ chọn wall cũ
    if (this.selectedWallId) {
      this.deselectWall();
    }

    // Chọn wall mới
    this.selectedWallId = wallId;
    console.log(`Wall ${wallId} được chọn`);

    // Highlight wall được chọn
    this._highlightSelectedWall();

    // Gọi callback nếu có
    if (this.onWallSelectCallback) {
      this.onWallSelectCallback(wallId);
    }
  }

  /**
   * Bỏ chọn wall
   */
  deselectWall() {
    if (this.selectedWallId) {
      this._unhighlightSelectedWall();
      this.selectedWallId = null;
      console.log('Wall đã được bỏ chọn');
    }
  }

  /**
   * Highlight wall được chọn
   */
  _highlightSelectedWall() {
    this.group.children.forEach((child) => {
      if (child.wallId === this.selectedWallId) {
        child.stroke('#dc2626'); // Màu đỏ cho wall được chọn
        child.strokeWidth(
          (!this.isFixedDepth ? child.depth : ViewerConfig.WALL.THICKNESS) + 3
        );
      }
    });
    this.stage.batchDraw();
  }

  /**
   * Bỏ highlight wall được chọn
   */
  _unhighlightSelectedWall() {
    this.group.children.forEach((child) => {
      if (child.wallId === this.selectedWallId) {
        child.stroke(ViewerConfig.WALL.COLOR);
        child.strokeWidth(
          !this.isFixedDepth ? child.depth : ViewerConfig.WALL.THICKNESS
        );
      }
    });
    this.stage.batchDraw();
  }

  /**
   * Set callback khi wall được chọn
   */
  setWallSelectCallback(callback) {
    this.onWallSelectCallback = callback;
  }

  /**
   * Lấy ID của wall được chọn
   */
  getSelectedWallId() {
    return this.selectedWallId;
  }
}
