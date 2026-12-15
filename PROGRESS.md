# Tiến độ nghiệm thu FlashQueue local

## Mốc 1 · Khảo sát và hợp đồng

Đã đọc đặc tả, mã nguồn ngày 1 và đối chiếu mẫu Word. Bản khởi đầu có một danh sách sản phẩm trong RAM, một worker tuần tự, trang giám sát và một bài test. Source ban đầu vẫn có trong FlashQueue-Day1.zip. Đã cài bộ thư viện và lưu phiên bản trong package-lock.json.

[Hợp đồng HTTP](shared/contract.md) quy định thời gian theo máy chủ, giá nguyên VND, vai trò, mã đơn và mã phiên. React truy cập dữ liệu qua Express. Mã TypeScript chung trong [shared](shared/) phục vụ cả frontend và backend.

**Câu hỏi vấn đáp.** Vì sao cần saleId và runId? saleId định danh phiên bán, bảng giá và tồn kho. runId đi theo đơn và sự kiện để nhóm minh chứng của một lượt thử. Reset tạo mới cả hai định danh.

## Mốc 2 · Hoàn tất luồng đặt hàng và phục hồi

Khách chọn SKU → checkout lưu key → Express kiểm tra dữ liệu và giá → SQLite ghi biên nhận, đơn chờ và message → API trả 202 → worker kiểm tra và trừ kho → trang theo dõi hiển thị kết quả. Mỗi SKU trong giỏ có mã đơn và giá chốt riêng.

**Điểm đọc mã.** `Purchase.submit` ghi key vào giỏ trước khi gọi HTTP. `LocalOrders.accept` tìm biên nhận theo chủ đơn và key trước khi kiểm tra cửa sổ bán. `LocalOrders.commit` kiểm tra lượt giao còn hiệu lực rồi cập nhật kho và trạng thái trong cùng transaction. [Checkout](web/src/store/Purchase.tsx) · [Repository đơn hàng](api/orders.ts)

**Kiểm tra.** `npm test` đạt 6/6. Với 15 yêu cầu hợp lệ tranh 5 sản phẩm, kết quả là 5 xác nhận, 10 hết hàng, tồn 0. Các test còn bao phủ 10 lần gửi cùng key, đổi payload, mất ACK, hết lease sau restart SQLite, DLQ/replay, quyền sở hữu đơn và sửa delivery thiếu qua đối soát.

**Câu hỏi vấn đáp.** Nếu trình duyệt mất mạng ngay sau commit thì sao? Gửi lại cùng key và payload sẽ trả đơn đã ghi. Nếu worker gặp lại một delivery đã chốt, điều kiện trạng thái và attempt ngăn trừ kho lần nữa.

## Mốc 3 · Cửa hàng, điều hành và mô phỏng

Cửa hàng có ảnh thật, danh mục/tìm kiếm/bộ lọc/sắp xếp, chi tiết SKU, đếm ngược theo máy chủ, giỏ, thanh toán mô phỏng, theo dõi đơn, lịch sử và hồ sơ. Giao diện mặc định tiếng Việt, có tiếng Anh và chế độ tối. Đăng ký hoặc đăng nhập có thể tiếp nối đơn của khách vãng lai.

Quản trị có dashboard và QR, quản lý sản phẩm, kho, phiên bán, đơn hàng, khách hàng, hàng đợi, worker, DLQ, analytics và nhật ký. React Flow hiển thị sáu bước từ khách đến dữ liệu. Recharts lấy mẫu từ nhật ký local. Trạng thái worker dùng chung toàn hệ thống, số đơn và tồn kho được lọc theo phiên bán.

**Điểm đọc mã.** `Reporting.samples` nhóm sự kiện thành cửa sổ 5 giây để vẽ số đơn vào/ra và backlog. `Worker.pump` nhận việc trong giới hạn concurrency. Chức năng giả lập tạo định danh riêng cho từng khách và gọi lại logic tiếp nhận đơn. [Truy vấn báo cáo](api/reporting.ts) · [Worker](worker/runner.ts) · [Simulation Center](web/src/admin/Monitor.tsx)

**Kiểm tra.** Chrome đã thực hiện thêm, sửa, lưu trữ sản phẩm, tạo phiên có SKU mới, đổi tồn/giá và sửa hồ sơ khách. Đã chạy bốn đợt 10, 50, 100, 300 khách khi worker dừng, mỗi khách gửi hai lần cùng key. **920 lượt gửi → 460 đơn riêng biệt → backlog 460**. Sau khi bật worker, 5 đơn xác nhận và 455 đơn hết hàng với SKU có tồn đầu 5. Trong phiên riêng, 10 đơn vào DLQ ở tỷ lệ lỗi 100%. Sau khi sửa cấu hình và replay một đơn, mã đơn đó đạt CONFIRMED, còn 9 đơn trong DLQ. [Dữ liệu đợt tải](evidence/local-browser/burst.json) · [Ảnh dashboard sau xử lý](evidence/local-browser/dashboard-measured.png)

**Câu hỏi vấn đáp.** Vì sao queue depth giảm ngay cả khi một đơn chưa có kết quả? Khi claim, message chuyển từ READY sang LEASED. Đơn chuyển sang PROCESSING và chiếm một suất worker.

## Mốc 4 · Build, trình duyệt và đối chứng hiệu năng

| Nghiệm thu | Kết quả |
|---|---|
| TypeScript, Vite và biên dịch server | `npm run typecheck` và `npm run build` thành công |
| Máy chủ sử dụng thực tế | Chrome mở được storefront, catalogue và API ở cả bản dev lẫn bản build chạy local |
| Bộ test trình duyệt | `npm run test:browser` đạt 9/9 trên SQLite riêng |
| Responsive | Chrome ở 360, 390, 768 và 1366 px. Đã kiểm tra chiều rộng trang, ảnh sản phẩm, menu mobile, điều khiển mô phỏng và sơ đồ sáu nút |
| Mất phản hồi thanh toán | Chrome chặn phản hồi sau khi backend đã trả 202, tải lại trang, đăng nhập vào tài khoản đã có cùng SKU trong giỏ và gửi lại. Thu được đúng hai mã đơn cho hai dòng mua với số lượng 1 và 2 |
| K6 | 1, 5, 10, 20 VU × 3 lần lặp × 2 cách phản hồi. Tổng cộng 216 lần mua, 96 xác nhận và 120 hết hàng. Đối soát riêng theo runId |

[Ảnh desktop](evidence/local-browser/store-1366.png) · [Ảnh tablet](evidence/local-browser/store-768.png) · [Ảnh mobile](evidence/local-browser/store-390.png) · [Bằng chứng k6 theo từng lượt](evidence/local-k6/summary.json)

**Câu hỏi vấn đáp.** P95 của HTTP và p95 hoàn tất khác nhau ở đâu? k6 kết thúc đồng hồ HTTP khi nhận phản hồi đặt hàng. Backend tính thời gian hoàn tất đến khi worker chốt đơn. Với API bất đồng bộ, khoảng chờ trong queue và thời gian xử lý nằm sau phản hồi 202.


### P95 trong đối chứng local

Mỗi dòng ghi trung vị của ba p95 từng lượt, đơn vị mili giây. Cùng một SKU, tồn đầu 5, concurrency 2, trễ phục vụ mô phỏng 300 ms.

| VU | HTTP bất đồng bộ | Hoàn tất bất đồng bộ | HTTP đồng bộ | Hoàn tất đồng bộ |
|---:|---:|---:|---:|---:|
| 1 | 2,50 | 355 | 305,22 | 302 |
| 5 | 3,00 | 1.005 | 927,47 | 926 |
| 10 | 3,37 | 1.652 | 1.542,85 | 1.539 |
| 20 | 4,82 | 3.246 | 3.082,57 | 3.078 |

## Phạm vi bàn giao

Đã kiểm chứng local với SQLite, Chrome và tải giả lập. Các bước dùng điện thoại vật lý, kiểm quyền Learner Lab, nối dịch vụ AWS, đo CloudWatch và đóng gói báo cáo Word thuộc giai đoạn sau. Dữ liệu nghiệm thu nằm trong evidence. Database chạy demo chính vẫn có 6 sản phẩm, một phiên mẫu và worker mặc định.

Đã đối chiếu SHA-256 của REQUIREMENTS.md và mẫu DOCX trước và sau triển khai, hai giá trị trùng khớp với bản ban đầu.
