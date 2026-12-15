# FlashQueue · Local Simulation

FlashQueue là cửa hàng công nghệ phục vụ demo flash sale. Khách gửi yêu cầu mua, nhận mã đơn ngay và theo dõi kết quả. Quản trị viên có thể dừng worker để tích lũy backlog, chạy lại để quan sát tồn kho, hoặc tạo lỗi để trình diễn retry và DLQ.

## Khởi chạy

Dùng Node.js **22.13 trở lên** có `node:sqlite` và npm. Chạy ở thư mục chứa `package.json`. Lần cài đầu cần kết nối npm registry.

```sh
npm ci
npm run dev
```

| Điểm vào | Đường dẫn |
|---|---|
| Cửa hàng | [Mở FlashQueue](http://127.0.0.1:4173/) |
| Phiên bán mẫu | [Mở phiên launch](http://127.0.0.1:4173/sale/launch) |
| Dashboard | [Mở quản trị](http://127.0.0.1:4173/admin) |
| Simulation Center | [Mở mô phỏng](http://127.0.0.1:4173/admin/simulation) |
| Sơ đồ luồng dữ liệu | [Mở kiến trúc](http://127.0.0.1:4173/admin/architecture) |
| Kiểm tra API | [Xem health](http://127.0.0.1:4174/api/health) |

Vite phục vụ web ở cổng 4173 và chuyển tiếp `/api` đến Express ở cổng 4174. Nhấn Ctrl+C tại terminal để dừng cả hai. Bản build có thể chạy local bằng `npm run build`, sau đó `npm start`.

### Tài khoản và dữ liệu

| Vai trò | Email | Mật khẩu demo |
|---|---|---|
| Khách hàng | demo@flashqueue.local | FlashQueue123! |
| Quản trị viên | admin@flashqueue.local | FlashQueue123! |

Có thể chọn tài khoản demo ngay trên form đăng nhập. Trình duyệt mới nhận một phiên khách để thử mua ngay. Để demo hai khách độc lập, mở thêm cửa sổ ẩn danh hoặc một trình duyệt khác. Hai tab thông thường trong cùng trình duyệt dùng chung tài khoản.

Lần khởi động đầu tạo sáu sản phẩm, tồn kho, hai tài khoản và một phiên bán kết thúc sau 24 giờ. Dữ liệu đơn, biên nhận, hàng đợi, cấu hình worker và DLQ được giữ trong `data/flashqueue.sqlite` qua lần khởi động lại. Giỏ và khóa cho lần gửi đang chờ phản hồi nằm trong bộ nhớ trình duyệt theo tài khoản. Khi phiên demo hết hạn, mở Simulation Center → **Đặt lại phiên** để tạo phiên mới với lịch sử riêng. Ảnh và phông chữ đã được đóng gói để chạy local.

### Thử trên điện thoại cùng Wi-Fi

Sao chép `.env.example` thành `.env`, đổi `WEB_HOST=0.0.0.0` và khởi động lại. Trên máy trình chiếu, mở dashboard qua IP LAN của máy, chẳng hạn `http://192.168.1.20:4173/admin`, rồi quét QR bằng điện thoại cùng mạng. QR lấy origin đang dùng. QR của địa chỉ 127.0.0.1 sẽ trỏ về chính thiết bị quét. Mặc định ứng dụng lắng nghe trên loopback. Tài khoản demo có quyền quản trị nên chế độ LAN phù hợp cho mạng trình diễn riêng.

## Kịch bản bảo vệ trong năm phút

1. Đăng nhập quản trị, chọn **Trung tâm mô phỏng → Đặt lại phiên** và xác nhận. Ghi lại runId. Đặt tồn của SKU thử nghiệm bằng 5.
2. **Tạm dừng worker**, chọn 10 khách, bật gửi trùng và chạy mô phỏng. Đọc biên nhận của lượt gửi và độ sâu hàng đợi. Mở QR ở dashboard nếu muốn thêm đơn từ điện thoại.
3. **Chạy worker**. Nếu chỉ gửi 10 khách, mỗi khách mua 1 và tồn bằng 5, kết quả cần đạt là 5 đơn xác nhận, 5 đơn hết hàng và tồn SKU bằng 0. Mở một mã đơn, tìm mã đó trong log và đối chiếu runId.
4. Tạo phiên mới, đặt tỷ lệ lỗi 100%, áp dụng và gửi một đợt tải. Đợi đơn xuất hiện ở DLQ. Đổi tỷ lệ lỗi về 0%, áp dụng, mở chi tiết đơn lỗi rồi chọn **Thử lại đơn**. Theo dõi cùng mã đơn đến trạng thái cuối.
5. Mở trang kiến trúc và giải thích chỗ phát sinh từng số liệu. Ở bản local, worker và queue dùng chung cho các phiên. Bộ lọc phiên chỉ đổi phạm vi số đơn, tồn kho và biểu đồ của phiên.

## Kiểm thử và bằng chứng

| Lệnh | Mục đích |
|---|---|
| `npm run typecheck` | Kiểm tra TypeScript cho frontend, API, worker và mã kiểm thử |
| `npm run build` | Build web vào dist/web và biên dịch API/worker vào dist/server |
| `npm test` | Kiểm thử nghiệp vụ, phân quyền, restart, đối soát, retry và giao dịch |
| `npm run test:browser` | Build rồi dùng Playwright chạy Chrome/Chromium trên cổng riêng 4187 với SQLite trong RAM |
| `npm run reconcile` | Đối soát các biên nhận, mã đơn, queue và tồn kho của database đã khởi tạo |
| `npm run benchmark` | Chạy k6 trong 24 phiên SQLite tạm với endpoint đồng bộ đối chứng riêng |

Bộ test trình duyệt tự dùng Google Chrome khi có sẵn trên macOS. Trên máy chưa có Chromium của Playwright, chạy `npx playwright install chromium`. Máy đã cài Chrome cũng có thể đặt `PLAYWRIGHT_CHANNEL=chrome`.

Workspace hiện tại đã có k6 cho macOS ARM64 trong node_modules/.bin. Khi cài lại bằng npm ci hoặc chuyển máy, cài Grafana k6 cho hệ điều hành tương ứng và đặt trong PATH, hoặc chỉ định đường dẫn bằng `K6_BIN`. Xem cách tái hiện, cấu hình và định nghĩa p95 trong [hướng dẫn benchmark](tests/load/README.md). Chỉ số trên website vẫn đọc từ API của phiên đang chọn. Số liệu của các lượt nghiệm thu được lưu riêng trong [kết quả k6](evidence/local-k6/summary.json) và [bằng chứng trình duyệt](evidence/local-browser/).

## Bản đồ mã nguồn

| Thư mục | Vai trò |
|---|---|
| web/src/store | Danh mục, checkout, trạng thái đơn, lịch sử và tài khoản |
| web/src/admin | Quản trị, Recharts, React Flow và điều khiển mô phỏng |
| web/src/core.tsx, web/src/cart.ts | Phiên đăng nhập, HTTP client, giỏ hàng, ngôn ngữ và giao diện |
| api | Express, Zod, xác thực, repository SQLite, truy vấn thống kê và đối soát |
| worker | Vòng nhận message và các tác vụ xử lý bất đồng bộ |
| shared | Kiểu dữ liệu, hợp đồng HTTP, giới hạn mua và quy tắc retry |
| tests | Test nghiệp vụ, test trình duyệt và benchmark k6 |

[Tiến độ và kết quả nghiệm thu](PROGRESS.md) · [Kiến trúc và hướng thay adapter](ARCHITECTURE.md) · [Nghiệp vụ và câu hỏi vấn đáp](BUSINESS_LOGIC.md) · [Hợp đồng API](shared/contract.md) · [Nguồn ảnh sản phẩm](docs/PRODUCT_IMAGES.md)
