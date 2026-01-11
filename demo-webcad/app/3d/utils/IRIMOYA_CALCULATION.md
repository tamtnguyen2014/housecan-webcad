# Thuật Toán Tính Toán Mái Irimoya (Irimoya Roof Algorithm)

Tài liệu này mô tả chi tiết phương pháp procedural để dựng hình mái Irimoya (mái "Nhập mẫu") trong hệ thống 3D.

## 1. Nguyên Lý Hình Học (Geometric Principle)

Mái Irimoya được mô hình hóa như một cấu trúc lai ghép (hybrid structure):
*   **Phần Đáy (Base/Skirt):** Hoạt động như một mái Hip (mái dốc 4 chiều), nhưng bị cắt cụt ở một cao độ nhất định (thường là 50% chiều cao mái).
*   **Phần Đỉnh (Top):** Hoạt động như một mái Gable (mái dốc 2 chiều - Tam giác hồi) đặt chồng lên phần đáy.

Mục tiêu là tạo ra sự chuyển tiếp liền mạch (seamless) giữa hai phần này, đảm bảo độ dốc (slope) được bảo toàn liên tục từ diềm mái lên đến đỉnh nóc.

## 2. Quy Trình Tính Toán (Calculation Workflow)

### Bước 1: Xác Định Đường Nóc (Ridge Line)
*   Sử dụng logic của **Mái Gable** để tính đường nóc.
*   Đường nóc này có chiều dài toàn phần (Full Length), chạy dọc theo chiều dài của đa giác mái.
*   *Lưu ý:* Không dùng đường nóc ngắn của mái Hip.

### Bước 2: Tính Độ Lùi (Inset Calculation)
Độ lùi (Inset) xác định vị trí đặt mặt dựng tam giác hồi (Gable Face) tính từ mép tường đầu hồi. Để đảm bảo tỷ lệ chuẩn, Inset được tính dựa trên hình học độ dốc.

*   **Tham số:**
    *   `RoofHalfWidth`: Bán kính chiều rộng mái (= Width / 2).
    *   `SkirtRatio`: Tỷ lệ chiều cao của phần chân mái (thường là **0.5**, tức 50%).
*   **Công thức:**
    ```typescript
    const inset = roofHalfWidth * skirtRatio;
    ```
    *Giải thích:* Với độ dốc không đổi, nếu muốn phần chân mái cao 50%, thì vị trí giật vào (Inset) cũng phải bằng 50% khoảng cách từ mép vào tâm.

### Bước 3: Xác Định Khung Gable Base (Gable Base Frame)
Tại vị trí giao tuyến giữa phần Hip và phần Gable, chúng ta xác định một hình chữ nhật ảo (Virtual Rectangle) nằm lơ lửng:

1.  **Cao độ giao tuyến (`SkirtTopZ`):**
    ```typescript
    const skirtTopZ = riseHeight + runHeight * (inset / roofHalfWidth);
    ```
2.  **Độ dốc (Slope):**
    ```typescript
    const slope = runHeight / roofHalfWidth;
    ```
3.  **Chiều rộng tại giao tuyến (`HalfWidthAtGable`):**
    ```typescript
    const drop = (TopZ - SkirtTopZ);
    const halfWidthAtGable = drop / slope;
    ```
4.  **Tọa độ 4 góc (Gable Base Corners):**
    Từ 2 đầu mút của Ridge Line, tịnh tiến sang hai bên (vuông góc với hướng nóc) một khoảng bằng `halfWidthAtGable` để tìm 4 điểm góc: `gStartLeft`, `gStartRight`, `gEndRight`, `gEndLeft`.

### Bước 4: Mapping Góc (Corner Mapping)
Để xử lý các mặt bằng nhà không phải hình chữ nhật hoàn hảo, hệ thống sử dụng thuật toán tìm kiếm lân cận:
*   Với mỗi góc của `Gable Base`, tìm góc tương ứng gần nhất của đa giác mái gốc (`Roof Polygon`).
*   Kết quả: Xác định được chính xác 4 góc diềm mái (`cStartLeft`, `cStartRight`, ...) tương ứng với 4 góc khung trên cao.

### Bước 5: Phân Chia & Dựng Mặt (Panel Construction)
Mái được chia thành các mặt phẳng riêng biệt để đảm bảo đúng cấu trúc xây dựng:

1.  **Mặt Đứng Tam Giác Hồi (Gable Faces - Vertical):**
    *   Là 2 tam giác đứng ở hai đầu.
    *   Đỉnh là đầu mút Ridge, đáy là đoạn thẳng nối `gLeft` và `gRight`.

2.  **Mặt Chân Mái Đầu Hồi (Skirt Ends):**
    *   Hình thang.
    *   Nối từ Diềm mái đầu hồi (Eave End) lên Chân tam giác hồi (Gable Base Line).

3.  **Mặt Bên (Side Panels) - Chia làm 2 phần:**
    *   **Phần Dưới (Lower Side):** Nối từ Diềm mái bên (Side Eave) lên đường biên hông của khung Gable Base. Đây là phần thuộc hệ mái Hip.
    *   **Phần Trên (Upper Side):** Nối từ đường biên hông của khung Gable Base lên Đường Nóc (Ridge). Đây là phần thuộc hệ mái Gable.

## 3. Tổng Kết Cấu Trúc (Structure Summary)

```text
      RIDGE (Đỉnh Nóc)
        |
      [Upper Side Panel]  <-- Mái Gable
        |
  --- GABLE BASE LINE --- (Giao tuyến / Chân tam giác hồi)
        |
      [Lower Side Panel]  <-- Mái Hip
        |
      EAVE (Diềm Mái)
```

Cách tiếp cận này đảm bảo:
1.  Đường giao (Hip Line) đi từ góc nhà và kết thúc chính xác tại chân tam giác hồi.
2.  Mặt phẳng mái liền mạch, không bị gãy khúc về độ dốc.
3.  Tương thích với mọi tỷ lệ `Run/Rise`.
