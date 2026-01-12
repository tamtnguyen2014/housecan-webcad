# Chidori Hafu (千鳥破風) Implementation Guide

Thài liệu này giải thích thuật toán và các công thức toán học được sử dụng để tạo sinh (procedural generation) kiến trúc **Chidori-hafu** (mái Chidori) trong ứng dụng.

## 1. Tổng quan (Overview)

Chidori-hafu là một loại mái hồi (gable dormer) trang trí truyền thống của Nhật Bản. Trong mô hình 3D này, nó được tạo ra bằng cách:
1.  Xác định vị trí trên mặt dốc của mái chính.
2.  Tính toán kích thước sao cho **đồng bộ độ dốc** với mái chính.
3.  Tạo hình học (mesh) cắt chính xác vào mái chính để loại bỏ phần thừa.
4.  Thêm các chi tiết trang trí (viền Hafu, Gegyo).

---

## 2. Công thức Toán học (Mathematical Formulas)

### 2.1. Xác định Vị trí (Positioning)

Chidori luôn được đặt trên trục đối xứng của mái.
*   **Tọa độ X (Center X):**
    $$CX = \frac{MinX + MaxX}{2}$$
*   **Tọa độ Y (Depth):**
    Vị trí đặt chân Chidori tính từ mép dưới mái (Eaves). Chúng ta đặt nó ở khoảng **20%** chiều dài mái tính từ dưới lên để tạo không gian thoáng đãng.
    $$TargetY = MinY + (Length \times 0.2)$$
*   **Độ cao cơ sở (Base Z):**
    Độ cao của mặt mái chính tại vị trí $TargetY$. Dựa trên độ dốc của mái chính ($Run/Rise$).
    $$Z_{base} = Rise_{eaves} + (DistFromEaves \times MainSlope)$$

### 2.2. Đồng bộ Độ dốc (Slope Matching)

Đây là quy tắc quan trọng nhất. Để Chidori trông tự nhiên, góc dốc của nó phải bằng góc dốc của mái chính.

*   **Hệ số dốc mái chính ($Slope_{main}$):**
    $$Slope_{main} = \frac{RunHeight}{RunLength}$$
*   **Chiều rộng mục tiêu ($Width_{target}$):** Khoảng 30% chiều rộng mái chính.
*   **Chiều cao lý tưởng ($Height_{ideal}$):**
    $$Height_{ideal} = Slope_{main} \times \frac{Width_{target}}{2}$$

    > **Ví dụ cụ thể:**
    > *   Giả sử mái chính có: chiều cao `Run = 2.0m`, chiều rộng mặt mái `Dist = 4.0m`.
    > *   Hệ số dốc mái chính: $Slope = 2.0 / 4.0 = 0.5$.
    > *   Chiều rộng Chidori mong muốn: $W = 3.0m$.
    > *   Vậy chiều cao Chidori phải là: $H = 0.5 \times (3.0 / 2) = 0.75m$.
    >
    > $\rightarrow$ Điều này đảm bảo tam giác Chidori có cùng độ dốc 0.5 như mái lớn.

### 2.3. Giới hạn Chiều cao (Height Constraint)

Đỉnh của Chidori ($Z_{tip}$) không bao giờ được cao hơn đỉnh mái chính ($Z_{ridge}$). Chúng ta áp dụng quy tắc an toàn: thấp hơn ít nhất **15%**.

*   **Ngưỡng cao tối đa ($Z_{max}$):**
    $$Z_{max} = Z_{main\_ridge} - (RoofRunHeight \times 0.15)$$
*   **Chiều cao thực tế ($Height_{final}$):**
    $$Height_{final} = \min(Height_{ideal}, Z_{max} - Z_{base})$$
*   **Điều chỉnh lại chiều rộng ($Width_{final}$):**
    Nếu chiều cao bị giảm, chiều rộng cũng phải giảm theo để giữ nguyên độ dốc.
    $$Width_{final} = 2 \times \frac{Height_{final}}{Slope_{main}}$$

    > **Ví dụ cụ thể:**
    > *   Mái chính cao: `Ridge = 5.0m`.
    > *   Chidori đặt tại độ cao: `Base = 3.0m`.
    > *   Giới hạn trần an toàn (thấp hơn 15%): $5.0 - (5.0 \times 0.15) = 4.25m$.
    > *   Khoảng không còn lại: $4.25 - 3.0 = 1.25m$.
    > *   Nếu chiều cao lý tưởng tính ở bước trên là `1.5m` (> 1.25m) $\rightarrow$ **CẮT GIẢM**.
    > *   Chiều cao mới: `1.25m`.
    > *   Chiều rộng mới: Thu nhỏ lại tương ứng để giữ độ dốc 0.5. $W = 2 \times (1.25 / 0.5) = 5.0m$.

---

## 3. Cấu trúc Hình học (Geometry Construction)

Thay vì tạo một khối lăng trụ đặc (prism) gây lỗi hiển thị xuyên thấu, chúng ta tạo ra một hình chóp cụt rỗng gồm 3 mặt phẳng chính:

### Các đỉnh quan trọng (Vertices):
1.  **Tip (Đỉnh):** $(CX, Z_{base} + Height_{final}, -TargetY)$
2.  **Left (Góc trái):** $(CX - \frac{W}{2}, Z_{base}, -TargetY)$
3.  **Right (Góc phải):** $(CX + \frac{W}{2}, Z_{base}, -TargetY)$
4.  **TipIn (Điểm giao cắt):** Điểm mà sống mái Chidori chạm và kết thúc trên mái chính.
    $$TipIn_{Z} = Tip_{Z}$$
    $$TipIn_{Y} = -(TargetY + \frac{W}{2})$$
    *(Lưu ý: Tọa độ Y trong tính toán 3D thường là -Z)*

    > **Ví dụ Tọa độ:**
    > *   Tâm mái: `CX = 10`. Vị trí đặt: `TargetY = 2`.
    > *   Kích thước Chidori: `Cao = 1.5`, `Rộng = 3`, `Nền cao = 3`.
    > *   **Tip:** `(10, 4.5, -2)` $\rightarrow$ Cao độ 4.5 (3+1.5).
    > *   **Left:** `(8.5, 3, -2)` $\rightarrow$ Lệch trái 1.5m.
    > *   **Right:** `(11.5, 3, -2)` $\rightarrow$ Lệch phải 1.5m.
    > *   **TipIn:** `(10, 4.5, -3.5)` $\rightarrow$ Sâu vào trong 1.5m (bằng 1/2 chiều rộng). Điểm này nằm chính xác trên mặt mái dốc phía sau.

### Các mặt (Faces):
1.  **Mặt tiền (Front Face):** Tam giác `(Left, Right, Tip)`.
    *   *Material:* `Base` (Màu tường/Xanh).
2.  **Mái dốc trái (Left Slope):** Tam giác `(Left, Tip, TipIn)`.
    *   *Material:* `Top` (Màu mái/Xám).
3.  **Mái dốc phải (Right Slope):** Tam giác `(Right, TipIn, Tip)`.
    *   *Material:* `Top` (Màu mái/Xám).

Kết quả là một khối hình học kín kẽ bên ngoài nhưng không có phần nào xuyên qua mặt trong của mái chính.

---

## 4. Trang trí (Decoration)

*   **Verge (Viền Hafu):** Sử dụng `THREE.Line` vẽ dọc theo 2 cạnh dốc (`Left -> Tip -> Right`). Màu vàng (Gold).
*   **Gegyo (Đuôi cá):** Hình thoi nhỏ treo tại tọa độ của `Tip` nhưng dịch ra phía trước một chút (`Z + offset`) để không bị chìm vào mặt tường.

---

## 5. Tích hợp (Integration)

Thuật toán này (`addChidoriGable`) được gọi trong quá trình xây dựng các loại mái:
*   `buildirimoyaRoof`
*   `buildHipRoof`
*   `buildGableRoof`

Nó chỉ được thực thi khi cờ `data.hasChidori` là `true`.
