# Kiến trúc FlashQueue trên localhost

FlashQueue cho phép nhiều khách gửi yêu cầu mua cùng một SKU giới hạn. API ghi yêu cầu xuống đĩa rồi trả mã đơn. Worker tiếp nhận từng lượt giao việc, kiểm tra tồn kho và chốt kết quả. Cửa hàng và phòng điều khiển đọc cùng API nên có thể mở trên hai cửa sổ và theo dõi cùng một phiên.

## Đường đi của một đơn

```mermaid
sequenceDiagram
    participant C as Cửa hàng React
    participant A as Express API
    participant S as SQLite
    participant W as Worker Node.js
    C->>A: POST /api/orders + JWT + Idempotency-Key
    A->>S: BEGIN IMMEDIATE
    A->>S: Kiểm tra key và giá, ghi incoming, orders, messages, logs
    A->>S: COMMIT
    A-->>C: 202, orderId, statusUrl
    W->>S: Claim message READY, ghi LEASED và PROCESSING
    W->>S: Đọc biên nhận theo orderId
    W->>S: Transaction kiểm tra lease, cập nhật kho và đơn, xóa message
    C->>A: GET /api/orders/:id
    A->>S: Đọc đơn và kiểm tra chủ sở hữu
    A-->>C: Trạng thái, giá đã chốt, số lần xử lý
```

Vite phục vụ React ở cổng 4173 và chuyển tiếp `/api` đến Express ở cổng 4174. Hai tiến trình được khởi động bởi `scripts/serve.mjs`. Trong tiến trình Express, `api/index.ts` khởi động vòng lấy việc sau khi máy chủ bắt đầu lắng nghe. Bản local dùng một tệp SQLite với WAL, mặc định là `data/flashqueue.sqlite`. Thông tin tài khoản, biên nhận, đơn, kho, hàng đợi, DLQ, nhật ký và cấu hình worker tồn tại sau khi khởi động lại. [Điểm khởi chạy](api/index.ts) · [Cấu hình lưu trữ](api/database.ts)

## Ranh giới các thành phần

| Thành phần | Điểm đọc mã | Trách nhiệm |
|---|---|---|
| Web | `web/src/core.tsx`, `web/src/store/`, `web/src/admin/` | Gửi HTTP với Bearer JWT, đọc cache TanStack Query, hiển thị giá, số liệu và trạng thái từ backend. Giỏ hàng và tùy chọn ngôn ngữ/giao diện lưu trong trình duyệt. |
| HTTP và kiểm tra dữ liệu | `api/app.ts#createApp`, `api/schemas.ts` | Ghép repository, worker và routes. Zod kiểm tra body, key và tham số phân trang. Middleware phía server kiểm quyền trước các thao tác quản trị. |
| Hợp đồng và quy tắc | `shared/types.ts`, `shared/order-rules.ts`, `shared/contract.md` | Kiểu dữ liệu chung, chữ ký payload, giới hạn mua, cửa sổ bán, giá kỳ vọng và lịch retry. |
| Tài khoản và danh mục | `api/accounts.ts#Accounts`, `api/catalog.ts#CatalogRepository` | Xác thực, chuyển đơn khách vãng lai, truy vấn hàng đang bán, lưu sản phẩm, tạo phiên và chỉnh kho. |
| Ghi nhận và chốt đơn | `api/orders.ts#LocalOrders` | Thực thi ba interface `OrderRepository`, `ReceiptStore`, `QueuePort` bằng SQLite. Các thao tác cần cùng thành công được gói trong `Database.atomic`. |
| Worker | `worker/runner.ts#Worker` | Nhận ba interface qua constructor. `pump` lấy việc, `deliver` mô phỏng thời gian phục vụ, `process` đọc biên nhận và gọi commit hoặc ghi lỗi. |
| Quan sát, đối soát | `api/reporting.ts#Reporting`, `api/reconcile.ts#reconcile` | Tổng hợp dữ liệu theo saleId, phân trang, dựng đồ thị từ sự kiện, tìm biên nhận/đơn/message bị thiếu và chênh lệch tồn kho. |

Sự kiện tiếp nhận được ghi cùng ý định giao việc trong transaction. Bảng `messages` là hàng đợi bền vững trong SQLite. Worker khôi phục công việc từ bảng này khi khởi động. Quan hệ `incoming.orderId → orders.id → messages.orderId` cho phép lần theo từng đơn. Nhật ký lưu `saleId`, `runId`, `orderId`, `messageId`, `attempt` và `durationMs` ở các sự kiện có thông tin tương ứng. Khóa idempotency, mật khẩu và JWT nằm ngoài dữ liệu nhật ký trả về ở dashboard.

## Sơ đồ React Flow và hướng chuyển sang AWS

Nhãn **Local Simulation** trên sơ đồ chỉ môi trường thực thi. Tên dịch vụ AWS mô tả vai trò tương ứng trong kiến trúc đích. [Sơ đồ động](web/src/admin/Charts.tsx) · [Các interface worker](api/ports.ts)

| Nút trên sơ đồ | Bản chạy tại máy | Công việc khi có môi trường AWS |
|---|---|---|
| Customer | React SPA | Phục vụ bundle và cấu hình URL API cho môi trường triển khai. |
| API Gateway | Express, middleware xác thực, DTO Zod | Ánh xạ HTTP API/Lambda vào hợp đồng hiện tại, thiết lập xác thực và quyền quản trị. |
| S3 | Body JSON tại `incoming.path` có dạng `incoming/{saleId}/{orderId}.json` | Ghi object có điều kiện, so nội dung khi key trùng và đối soát object với bản ghi đơn. |
| SQS | `messages` lưu trạng thái, hạn lease và lượt giao | Cấu hình notification, visibility timeout, redrive policy, retry theo record và bộ xử lý sự kiện kiểm tra. |
| Lambda Worker | `Worker.process` đọc và chốt một đơn qua interface | Chuyển SQS record thành job, cung cấp adapter đọc S3 và thực thi nghiệp vụ bằng SDK. Chuyển lỗi tạm thời thành batch item failure. |
| DynamoDB | Transaction SQLite trên `orders` và `inventory` | Thiết kế khóa/truy vấn theo saleId, userId, thực thi transaction có điều kiện và xử lý xung đột ghi. |

Ba interface cho phép tái sử dụng luồng xử lý và các quy tắc nghiệp vụ. Các repository danh mục, tài khoản, tổng hợp số liệu cùng mã khởi tạo hiện gắn với SQLite. Khi thêm AWS cần viết adapter, cấu hình hạ tầng và kiểm thử tích hợp các thành phần này. Với lưu trữ phân tán, một transaction SQLite bao trùm biên nhận, đơn và message sẽ được thay bằng ghi có điều kiện, notification và đối soát. Phiên bản hiện tại vận hành hoàn toàn trên localhost.

## Cách đọc dashboard và số đo

- Chọn `saleId` để xem một phiên. `runId` nhận diện lượt demo. Worker được dùng chung giữa các phiên, nên số worker đang chạy trên thẻ cấu hình có thể gồm việc của phiên khác.
- `queueDepth = pending + retrying`. Một đơn `PROCESSING` đã chiếm một lượt xử lý. Số khách hàng thực tế không thể suy ra từ queue depth.
- `Reporting.samples` nhóm nhật ký theo cửa sổ 5 giây, tối đa 60 mốc gần nhất. Đồ thị đầu vào/đầu ra dùng số sự kiện trong từng cửa sổ. Backlog và worker hoạt động được cộng dồn qua các chuyển trạng thái. Phiên chưa phát sinh sự kiện đơn trả danh sách mẫu rỗng.
- `Reporting.metrics` tính tổng theo trạng thái hiện tại của đơn. Doanh thu dùng tổng giá trị các đơn `CONFIRMED`. Độ trễ end-to-end của một đơn là `completedAt - createdAt`. P95 dùng quan sát ở hạng `ceil(0.95 × số quan sát)` sau khi sắp tăng dần.
- Concurrency mặc định 2, trễ phục vụ mô phỏng 300 ms, nhịp lấy việc 80 ms và lease 5 giây là **tham số cấu hình**. Các giá trị hiển thị cho lượng đơn, thời gian hoàn thành, tồn kho và replay đến từ xử lý thật tại máy. [Worker](worker/runner.ts) · [Báo cáo](api/reporting.ts)

## Minh chứng tải và câu hỏi vấn đáp

Benchmark k6 dùng 1, 5, 10 và 20 VU, 3 lượt cho mỗi mức, hai chế độ phản hồi HTTP. Mỗi lượt có SQLite riêng, tồn đầu 5 đơn vị của một SKU, concurrency 2 và thời gian phục vụ 300 ms. Chế độ đối chứng đồng bộ giữ HTTP mở, đợi suất và thực thi cùng bước giao việc/commit cho đơn của request. Endpoint đối chứng chỉ được đăng ký trong chương trình benchmark. [Kịch bản và cách tái lập](tests/load/README.md)

Ở 20 VU, ba lượt bất đồng bộ có p95 HTTP đặt hàng 2,51–4,85 ms và p95 đến trạng thái cuối 3.214–3.269 ms. Ba lượt đồng bộ có p95 HTTP 3.067,87–3.099,05 ms. Mỗi dải là giá trị nhỏ nhất và lớn nhất của ba p95 theo từng lượt. Thông lượng xử lý bất đồng bộ đạt 6,07–6,14 đơn/giây. API trả 202 sau khi tiếp nhận, còn worker cần thời gian để giải phóng hàng đợi. [Số đo gốc theo runId](evidence/local-k6/summary.json) · [Môi trường đo](evidence/local-k6/environment.json)

**Khi hai điện thoại mở cùng một QR, dữ liệu nào dùng chung?**  
QR chứa URL phiên. API đọc cùng `sales` và `inventory` cho hai khách. Mỗi trình duyệt nhận định danh từ server. API đối chiếu chủ đơn trước khi trả trạng thái cá nhân.

**Tăng concurrency từ 2 lên 4 ảnh hưởng ở đâu?**  
`LocalOrders.claim` so số message đang `LEASED` với giới hạn mới. Worker có thể giữ thêm hai lượt xử lý đồng thời. SQLite vẫn tuần tự hóa transaction ghi. Có thể đo lại thời gian giải phóng backlog sau khi thay giá trị trong Simulation Center.

**Làm sao truy nguyên con số trên biểu đồ?**  
Chọn phiên trong dashboard, lấy một orderId từ bảng đơn, mở nhật ký cùng phiên và tìm chuỗi `ORDER_ACCEPTED → PROCESSING → trạng thái cuối`. Đường vào/ra là tổng sự kiện theo thời gian. Trạng thái đơn cùng lượng tồn tại mỗi SKU cho biết kết quả nghiệp vụ.

## Cấu hình mạng và phân quyền trên AWS Learner Lab

Đây là cấu hình mục tiêu của FlashQueue. Các phép thử và benchmark local ở trên dùng SQLite. Khi triển khai cloud, lưu minh chứng từ AWS Console và kết quả kiểm thử riêng cho từng luồng.

### Region và phạm vi mạng

| Hạng mục | Quyết định triển khai |
|---|---|
| Region | README Learner Lab cho phép us-east-1 và us-west-2. Chọn us-east-1 (N. Virginia) cho HTTP API, Lambda, bucket S3, SQS, DLQ, DynamoDB và CloudWatch Logs. |
| VPC, subnet và Security Group | Giữ Lambda ở chế độ mạng mặc định, để trống Enable VPC. Kiến trúc này không cần VPC tự quản, public/private subnet, NAT Gateway hoặc quy tắc inbound/outbound do nhóm cấu hình. |
| Inbound / outbound | Inbound kiểm soát lưu lượng mạng vào tài nguyên gắn Security Group. Outbound kiểm soát lưu lượng ra. HTTPS của API Gateway là endpoint do AWS quản lý. Việc công bố API không yêu cầu mở cổng 443 hoặc cổng local 4173/4174 trên Security Group. |
| Website và CORS | React gọi API Gateway qua HTTPS. Nếu gọi trực tiếp từ trình duyệt, cho phép đúng origin của frontend, method cần dùng và các header Authorization, Content-Type, Idempotency-Key. Với Vite proxy cùng origin, cấu hình proxy chuyển đúng stage/path. |
| Frontend khi host | Nếu Lab cấp quyền CloudFront, dùng OAC cho bucket frontend riêng tư. Tách bucket frontend khỏi bucket lưu đơn. Trên sơ đồ, đặt CloudFront ngoài khung Region và đặt các dịch vụ regional trong us-east-1. |
| Giới hạn Lambda | README Lab quy định tối đa 10 môi trường thực thi Lambda đồng thời. Khởi đầu với Maximum concurrency = 2 ở SQS event source mapping để dành năng lực cho API. |

### Ai được gọi dịch vụ nào?

Trong Lab, chọn **Use an existing role → LabRole** cho hai Lambda. Bảng dưới ghi các quyền nghiệp vụ cần kiểm tra. Các quyền thực tế của LabRole do Lab quản lý.

| Luồng | Cơ chế và cấu hình | Minh chứng |
|---|---|---|
| Khách/admin → HTTP API | Backend xác thực phiên, kiểm tra chủ đơn và vai trò admin. CORS kiểm soát truy cập từ trình duyệt khác origin. | Khách đọc được đơn của mình, bị từ chối khi gọi route admin. |
| API Gateway → Lambda API | Resource-based policy trên Lambda cho apigateway.amazonaws.com gọi lambda:InvokeFunction, giới hạn SourceArn theo HTTP API của nhóm. | Route hoạt động và Lambda API có log tương ứng. |
| Lambda API → S3 | Execution role cho phép s3:PutObject trên prefix incoming/. Cho phép đọc khi kiểm tra yêu cầu trùng. Bật Block Public Access cho bucket đơn hàng. | POST trả 202 sau khi lưu thành công. Gửi lại cùng key và payload trả cùng orderId. |
| S3 → SQS | Trước khi lưu notification, thêm queue policy cho Principal s3.amazonaws.com, Action sqs:SendMessage, Resource là ARN queue chính. Giới hạn aws:SourceArn theo bucket và aws:SourceAccount theo tài khoản Lab. Lọc ObjectCreated theo incoming/ và .json. | Khi tạm dừng trigger của worker, upload đơn mẫu và kiểm tra message chứa đúng object key. |
| SQS → Lambda Worker | Event source mapping của Lambda thăm dò queue bằng execution role với sqs:ReceiveMessage, sqs:DeleteMessage và sqs:GetQueueAttributes. Cấu hình redrive policy của queue chính trỏ đến DLQ. | Bật trigger, đối chiếu orderId trong log. Lỗi kéo dài đến ngưỡng nhận sẽ đưa message vào DLQ. |
| Worker → S3 và DynamoDB | s3:GetObject trên đơn gốc. Với transaction, cấp quyền cho các thao tác trên đúng bảng, như dynamodb:PutItem và dynamodb:UpdateItem. API tra cứu cần GetItem hoặc Query tùy truy vấn. | Chốt đơn và trừ kho cùng transaction. Giao lại message đã chốt giữ nguyên tồn kho. |
| Lambda → CloudWatch Logs | Execution role cần quyền tạo log group/stream và ghi sự kiện log theo cấu hình. | Tra cùng orderId và runId xuyên suốt API và worker. |

Khi nghiệm thu, chụp Region, Lambda Configuration/Permissions, SQS Access policy và redrive policy, S3 Event notification, Lambda trigger, cùng log của một đơn. Khi S3 báo lỗi xác minh destination, kiểm tra Region, ARN, SourceAccount và queue policy trước.

Tài liệu AWS: [Lambda và VPC](https://docs.aws.amazon.com/lambda/latest/dg/configuration-vpc.html) · [Quyền S3 gửi sự kiện](https://docs.aws.amazon.com/AmazonS3/latest/userguide/grant-destinations-permissions-to-s3.html) · [Lambda và SQS](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html) · [IAM cho DynamoDB transaction](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html).
