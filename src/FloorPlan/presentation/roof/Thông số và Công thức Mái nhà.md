# Tài liệu Đặc tả Logic Tính toán - Housing Staff

------------------------------------------------------------------------

## 1. Thông số thiết lập tòa nhà (建物形状設定)

Dữ liệu đầu vào từ giao diện người dùng để xác định quy mô công trình.

  -----------------------------------------------------------------------
  Trường dữ liệu            Ký hiệu         Đơn vị        Ghi chú
  ------------------------- --------------- ------------- ---------------
  Chiều cao tòa nhà         $H$             mm            Khoảng cách từ
  (建物高さ)                                              mặt đất đến
                                                          đỉnh

  Chu vi ngoài              $L_{out}$       mm            Tổng chiều dài
  (建物外周長さ)                                          các mặt tường
                                                          bao

  Chiều dài móng băng       $L_{kiso}$      mm            Tổng chiều dài
  (布基礎長さ)                                            dầm móng

  DT thi công tầng 1        $S_{f1}$        $m^2$         Diện tích sàn
  (1階施工面積)                                           cơ sở

  Diện tích phòng tắm       $S_{bath}$      $m^2$         Dùng tính toán
  (浴室面積)                                              chống thấm

  DT phòng sàn đất          $S_{doma}$      $m^2$         Khu vực không
  (土間部屋面積)                                          lát gỗ (hiên,
                                                          sảnh)
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 2. Thông số thiết lập mái (屋根仕様)

Dựa trên loại hình mái để áp dụng công thức tính diện tích thực tế.

### A. Công thức tính Hệ số dốc (Slope Factor)

Độ dốc mái tại Nhật tính bằng Tấc (寸 - Sun).

$$
k = \sqrt{1 + \left(\frac{Sun}{10}\right)^2}
$$

### B. Diện tích mái thực tế (屋根面積)

Công thức tính bao gồm phần mái đua ra khỏi tường (Nokide và Kerabade).

**Diện tích hình chiếu bằng ($S_{flat}$):**

$$
S_{flat} = (W + 2 \times \text{Kerabade}) \times (D + 2 \times \text{Nokide})
$$

**Diện tích mái nghiêng ($S_{roof}$):**

$$
S_{roof} = S_{flat} \times k
$$

------------------------------------------------------------------------

## 3. Logic điều kiện giao diện (UI Logic)

Hệ thống cần thay đổi các trường nhập liệu dựa trên loại mái được chọn:

### Mái bằng (陸屋根)

-   Ẩn: Độ vươn mái (軒出), Độ vươn rìa mái (ケラバ出).
-   Hiện: Tường chắn mái (パラペット) và Chiều dài tường chắn.

### Mái dốc một phía (片流れ)

-   Hiện: Hướng dốc mái (屋根の下がり方向: Trên/Dưới/Trái/Phải).

### Ràng buộc vật liệu (Pulldown Dependency)

-   Dữ liệu lớp nền (下地) phải tự động thay đổi dựa trên vật liệu hoàn
    thiện (仕上げ) đã chọn.

------------------------------------------------------------------------

## 4. Công thức dự toán khối lượng (Estimation)

### Diện tích tường ngoài (外壁)

$$
S_{wall} = L_{out} \times H - \sum S_{windows}
$$

(Diện tích chu vi ngoài nhân chiều cao, trừ đi tổng diện tích các cửa).

### Khối lượng móng (基礎)

$$
V_{concrete} = L_{kiso} \times \text{Rộng móng} \times \text{Sâu móng}
$$

### Vật liệu mái (屋根材)

-   Dựa vào $S_{roof}$ để tính số lượng tấm lợp (VD: 瓦棒葺き).
