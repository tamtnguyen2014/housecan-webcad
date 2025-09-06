src/
├── FloorPlanViewer.js      // Viewer xử lý chính
├── core/                   // Hệ thống cốt lõi
│   ├── EvenBus.js          // Quản lý hệ thống sự kiện on, emit...
│   ├── Stage.js            // Quản lý Konva Stage
│   └── EventManager.js     // Xử lý events
├── components/             // Các thành phần UI
│   ├── Room.js            // Component phòng
│   ├── Wall.js            // Component tường
│   ├── Door.js            // Component cửa
│   ├── Window.js          // Component cửa sổ
│   └── Furniture.js       // Component nội thất
├── loaders/               // Xử lý load dữ liệu
│   ├── JsonLoader.js      // Load JSON room plan
│   └── DataParser.js      // Parse và validate data
├── helpers/                 // Utilities
│   ├── GridHelper.js       // Xử lý vẽ lưới trên stage
└── constants/             // Hằng số và config
    └── Config.js          // Cấu hình ứng dụng