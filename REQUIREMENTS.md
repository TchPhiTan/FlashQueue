# FlashQueue — Yêu cầu sản phẩm và kế hoạch 5 ngày

Học phần Điện toán đám mây CLCO432779 • HCMUTE • HK1 2026–2027  
Trạng thái: đặc tả trước triển khai. Một người triển khai cùng Codex. Phân công và tỷ lệ đóng góp của bốn thành viên sẽ ghi sau theo công việc thực tế.

## 1. Mục tiêu bảo vệ

Cho khách quét QR, cùng mua một SKU giới hạn và theo dõi kết quả trên điện thoại. Trên máy chiếu, người xem thấy đơn đi qua S3, SQS, Lambda đến DynamoDB, thấy backlog tích lũy khi worker tạm dừng và thấy số đơn khớp tồn kho sau phục hồi. Mỗi lần thử có saleId và runId riêng.

Theo mẫu “File báo cáo kết quả dự án của mỗi nhóm.docx” trong thư mục dự án, báo cáo Word chiếm 1 điểm, kiến trúc 1 điểm, chức năng 3 điểm, thuyết trình, demo và vấn đáp cá nhân 5 điểm. Mục tiêu A+ cần minh chứng thực tế và khả năng giải thích, sửa code tại chỗ.

## 2. Chỉ dẫn bắt đầu cho Codex

Đọc tài liệu này và kiểm tra workspace trước khi sửa. Giữ nguyên mẫu DOCX của thầy. Bắt đầu ngày 1 bằng website chạy local. Dùng React, TypeScript, Vite, Tailwind, Recharts và React Flow. Backend Node.js TypeScript dùng AWS SDK v3. Dùng chung kiểu dữ liệu, schema validation và logic nghiệp vụ. Tách adapter local và AWS qua biến môi trường. Trình duyệt chỉ gọi HTTP API. Giữ khóa AWS ở môi trường backend hoặc CLI.

Bản chạy đầu cần có form mua, màn hình trạng thái và dashboard cùng đọc dữ liệu từ một API local có hàng đợi trong bộ nhớ. Hai cửa sổ phải nhìn thấy cùng một phiên. Gắn nhãn LOCAL hoặc AWS rõ ràng. Dữ liệu local mất khi restart phải ghi trong README. Không dùng số liệu tạo ngẫu nhiên làm kết quả AWS.

Tổ chức web/, api/, worker/, shared/, infra/, tests/load/, docs/, evidence/. Cung cấp .env.example, lockfile và lệnh npm run dev, npm run build, npm test. Sau mỗi mốc ghi cách chạy, file/hàm đã sửa, kết quả kiểm tra và một câu hỏi vấn đáp có đáp án. Không triển khai tài nguyên khi chưa có phiên Lab và thông tin môi trường phù hợp.

## 3. Kế hoạch theo ngày

| Ngày | Việc chính | Điều kiện kết thúc |
|---|---|---|
| 1 | Chốt API, dựng giao diện mobile và dashboard desktop, API local, kiểm quyền Lab song song | Mở hai tab, mua 1 sản phẩm, thấy tồn kho giảm và trạng thái đổi. Xác định Region, role, quota, phương án host |
| 2 | Dựng S3 → SQS → Lambda → DynamoDB, API Gateway, nối giao diện với API thật | POST trả 202 sau lưu thành công, GET trả kết quả. Có ảnh AWS và log cùng orderId. Thử HTTPS trên một điện thoại |
| 3 | Chống trùng, kiểm soát tồn kho, retry, DLQ, phân quyền, dashboard AWS và QR | Qua bài 15 đơn/5 sản phẩm, gửi trùng và tạm dừng worker. Có một đơn lỗi phục hồi được |
| 4 | Chạy k6, bản xử lý đồng bộ đối chứng, biểu đồ, hoàn thiện diagram và báo cáo | Lưu số đo gốc, đối soát từng runId, chụp ảnh, thử nhiều điện thoại. Khóa phạm vi cuối ngày |
| 5 | Sửa lỗi, hoàn thiện Word và mẫu thầy, tập vấn đáp, tổng duyệt, kiểm tra ZIP | Giải nén vào thư mục sạch, build được, kiểm tra QR, đường dẫn minh chứng và bản ghi demo dự phòng |

Mỗi ngày dành 30 phút ghi báo cáo, chụp minh chứng và tập sửa một hàm. Nếu trễ, bảo toàn pipeline AWS, giao diện mua và giám sát, transaction, chống trùng, DLQ, QR, k6 và đối chứng. Giảm hiệu ứng trước. Các mục mở rộng cần ghi đúng tiến độ thực tế.

## 4. Giao diện và hành vi

| Route | Yêu cầu nghiệm thu |
|---|---|
| /sale/:saleId | Mobile 360–430 px, tên phiên, giờ mở bán theo máy chủ, đếm ngược, ảnh, giá, tồn kho gần nhất, nút mua. Phân biệt chưa mở, đang bán và kết thúc |
| /checkout | Một SKU mỗi đơn, số lượng nguyên dương, xác nhận giá do server tính, khóa nút khi gửi, retry cùng key khi mất mạng |
| /orders/:id | Mã đơn có thể sao chép, tiến trình và lý do từ chối. Poll 2 giây rồi giãn dần, dừng khi hoàn tất hoặc rời trang. Đơn chờ lâu có hướng dẫn tra lại |
| /me/orders | Lịch sử theo phiên khách, mở lại đúng đơn sau refresh |
| /admin | Desktop 1366×768, chọn phiên, QR, thời điểm cập nhật, số đơn tiếp nhận, chờ, xác nhận, hết hàng, lỗi và tồn kho. Biểu đồ đơn vào/ra, backlog, Lambda và phân bố kết quả |
| /admin/orders | Lọc trạng thái, tìm orderId, xem số lần thử, thời gian và lỗi đã lọc thông tin nhạy cảm |
| /admin/sales | Tạo phiên, sản phẩm, giá, tồn đầu, giờ bán. Tạo phiên mới khi demo lại để giữ lịch sử |

Dashboard có sơ đồ React Flow và bảng đơn. Hiển thị số liệu nghiệp vụ và chỉ số AWS riêng, ghi thời gian mẫu. Khi metric chưa có, hiện “Chưa có dữ liệu”. Không suy ra vị trí FIFO hoặc số khách thật từ số message. Dùng chữ và biểu tượng bên cạnh màu trạng thái. UI tiếng Việt mặc định.

## 5. Kiến trúc và hợp đồng

~~~mermaid
flowchart TD
    Web[Khách và quản trị] --> API[API Gateway và Lambda API]
    API -->|Lưu JSON| S3[S3 riêng tư]
    S3 -->|ObjectCreated| Q[SQS Standard]
    Q --> W[Lambda Worker]
    W -->|Đọc yêu cầu| S3
    W -->|Transaction| DB[DynamoDB]
    API -->|Tra cứu| DB
    Q -->|Quá số lần nhận| DLQ[Dead-letter queue]
    API -->|Đọc metrics| CW[CloudWatch]
~~~

- POST /sessions cấp phiên khách demo với định danh do server tạo. Admin cần đăng nhập và kiểm quyền phía server. Ưu tiên Cognito nếu Lab hỗ trợ, dự phòng dùng phiên quản trị ký phía server. QR chỉ chứa URL công khai của phiên bán.
- GET /products?saleId=... trả danh sách và thời gian máy chủ. POST /orders nhận saleId, productId, quantity và header Idempotency-Key. Trả 202 với orderId, status và statusUrl sau khi ghi bền vững. Dữ liệu sai trả 400, cùng key khác payload trả 409. Người dùng chỉ xem đơn của mình qua GET /orders/{id} và GET /me/orders.
- POST /admin/sales, GET /admin/orders, GET /admin/inventory, GET /admin/metrics, GET /admin/failures. Phân trang theo saleId. Thao tác redrive dùng SQS Console trong bản 5 ngày. Mở rộng bằng POST /admin/replay/{id} khi có kho lưu lỗi và kiểm soát quyền.
- Products có khóa productId. Sales có saleId và khoảng mở bán. Inventory dùng saleId + productId. Orders dùng orderId, userId, saleId, runId, quantity, status, attempts, createdAt, completedAt, errorCode. GSI theo saleId/createdAt và userId/createdAt.
- orderId ổn định theo chủ đơn và key. Ghi incoming/{saleId}/{orderId}.json với If-None-Match: *. Khi trùng, so nội dung chuẩn hóa và trả lại đơn gốc kể cả khi phiên đã đóng. Tách lỗi ghi thật khỏi trường hợp đã tồn tại.
- Sau khi S3 lưu, API tạo PENDING có điều kiện nếu chưa có bản ghi. Worker có thể đến trước API nên mọi cập nhật phải ngăn ghi đè trạng thái cuối. Nếu chưa có bản ghi, GET kiểm tra object đúng chủ để trả PENDING. Có script đối soát S3 với Orders, phát hiện đơn treo và gửi lại có kiểm soát.
- Worker giải mã S3 key, xử lý riêng sự kiện kiểm tra s3:TestEvent, đọc JSON, ghi PROCESSING. TransactWriteItems cập nhật đơn chưa chốt và trừ kho với điều kiện remainingStock >= quantity trong cùng transaction. Nếu thiếu hàng xác minh bằng điều kiện tồn kho rồi ghi REJECTED_OUT_OF_STOCK một lần. Xung đột và throttling cần retry. Message lặp của đơn đã chốt được xác nhận thành công.
- Lỗi tạm thời ghi RETRYING, trả messageId lỗi trong batchItemFailures. Sau khi xác minh đơn vào DLQ, công cụ quản trị đối soát ghi FAILED có điều kiện. Giữ message trong DLQ để redrive bằng console. Cho phép replay đơn FAILED sau sửa lỗi, tuyệt đối giữ nguyên đơn đã chốt. Ghi log orderId, runId, messageId, attempt và duration.
- SQS Standard không đảm bảo người bấm trước sẽ mua được trước. 202 xác nhận đã nhận yêu cầu. Chỉ CONFIRMED xác nhận mua thành công.

## 6. Checklist AWS Academy Learner Lab

- [ ] Start Lab, kiểm tra thời gian, ngân sách, Region, LabRole, Lambda concurrency, quyền S3/SQS/DynamoDB/API Gateway/CloudWatch và quyền SAM/CloudFormation. Không giả định quyền tạo IAM role.
- [ ] Ưu tiên SAM với role sẵn có. Nếu bị hạn chế, dựng bằng Console và lưu từng thông số. Tạo DynamoDB, S3 private, DLQ rồi SQS Standard cùng Region.
- [ ] Queue policy cho phép s3.amazonaws.com gửi từ đúng bucket ARN và SourceAccount. Notification ObjectCreated chỉ lọc incoming/ và .json. Thử upload một JSON và xác minh queue nhận event.
- [ ] Worker timeout 10s, visibility 60s, batch 5, window 0, maximum concurrency 2 nếu quota phù hợp, maxReceiveCount 5, ReportBatchItemFailures. Kiểm tra để còn concurrency cho API. Đo trước khi tăng.
- [ ] HTTP API CORS cho localhost và domain HTTPS, cho phép Authorization, Content-Type, Idempotency-Key. Kiểm thử quyền admin và truy cập chéo giữa hai khách.
- [ ] Host web bằng bucket frontend riêng + CloudFront nếu được cấp quyền, dự phòng Vercel nếu môn học cho phép. Kiểm tra refresh deep link, QR bằng 4G và Wi-Fi.
- [ ] Theo dõi SQS visible/in-flight/oldest age, DLQ visible, Lambda duration/errors/throttles/concurrency, lỗi từng record và API latency/5xx. Lưu ảnh có thời gian. Kiểm tra phiên Lab trước buổi bảo vệ.

## 7. Test và bằng chứng

| Ca | Cách chạy | Tiêu chí |
|---|---|---|
| T01 | Hai điện thoại quét QR | Mỗi máy có phiên riêng, không đọc được đơn của nhau |
| T02 | 15 đơn hợp lệ, mỗi đơn 1 sản phẩm, kho 5 | Nếu nhận đủ 15 và xử lý xong thì 5 thành công, 10 hết hàng, kho 0 |
| T03 | Gửi cùng key 10 lần, phát lại event sau commit | 1 orderId, giảm kho đúng 1 lần. Đổi payload cùng key trả 409 |
| T04 | Tắt event source mapping, đợi Disabled, gửi 20 đơn rồi bật lại | Có backlog khi dừng, xử lý hết sau bật, đối soát đủ ID |
| T05 | Một đơn lỗi có kiểm soát trong batch | Đơn tốt hoàn tất, đơn lỗi vào DLQ, sửa lỗi và redrive thành công. Chuẩn bị sẵn trước giờ demo |
| T06 | k6 per-vu-iterations, 1 lần mua/VU, phiên khách riêng, 1/5/10/20 VU | Ghi request thực gửi, 202, 429, 5xx, timeout và số ID duy nhất. Chỉ tăng tải trong giới hạn Lab |
| T07 | So sánh đồng bộ và bất đồng bộ, cùng dữ liệu và logic tồn kho, 3 lượt mỗi mức nếu đủ thời gian | Báo cáo p95 API riêng với p95 đến kết quả cuối, throughput, backlog cực đại, thời gian giải phóng, đơn thiếu/trùng |
| T08 | Mô phỏng mất phản hồi sau ghi S3 và mất ACK sau commit | Retry trả đơn gốc và giữ đúng tồn kho |

Mỗi run lưu cấu hình, dữ liệu gốc, mã phiên, commit, biểu đồ và ảnh trong evidence/{runId}/. Đối soát theo orderId duy nhất. Tồn đầu trừ tổng quantity đã CONFIRMED bằng tồn cuối. Không tính hết hàng là lỗi hạ tầng. Trình bày đúng tải đã đo, tách VU khỏi người thật.

## 8. Nộp bài và vấn đáp

1. Word chương 1 tổng quan cloud/AWS, chương 2 bài toán và nghiệp vụ, chương 3 lý thuyết, kiến trúc, cấu hình có ảnh, giao diện và benchmark, chương 4 kết quả, ưu nhược điểm, hướng phát triển.
2. Điền đúng mẫu kết quả của thầy. Bổ sung thành viên, nhiệm vụ thực tế và tỷ lệ sau. Với từng tính năng ghi mức hoàn thành, đường dẫn tương đối, tên hàm thật, chương/hình và test. Chỉ tự chấm khi có minh chứng.
3. Một thư mục chứa hai Word, source, README, cấu hình mẫu, diagram gốc và ảnh xuất, bằng chứng, k6 và số liệu. Loại credentials, token, .env thật, node_modules và .git. Kiểm tra ZIP giải nén sạch. Dự kiến GroupXX_MSSV1_MSSV2_MSSV3_MSSV4.zip theo 4 thành viên, xác minh với thầy vì thông báo minh họa 5 mã.

| Tính năng | % thực tế | File và hàm | Chương, hình | Ca test |
|---|---|---|---|---|
| Đặt và tra đơn | — | — | — | T01 |
| Transaction và chống trùng | — | — | — | T02, T03, T08 |
| Hàng đợi và phục hồi | — | — | — | T04, T05 |
| Dashboard và tải | — | — | — | T06, T07 |

Tập sửa trực tiếp: đổi giới hạn mua từ 1 lên 2 ở server và giao diện, thay ngưỡng cảnh báo backlog, đổi concurrency và giải thích ảnh hưởng, mô phỏng worker lỗi sau commit. Trình bày được đường đi của một orderId và chỉ ra điều kiện ngăn trừ kho hai lần.

## 9. Mở rộng sau các mốc chính

Hoàn thiện SAM nếu ban đầu dùng Console, Cognito, SNS thông báo và replay từ dashboard theo quyền Lab. Thanh toán dùng mô phỏng. AI gợi ý sản phẩm và thanh toán thật là hướng phát triển sau bảo vệ.

## Tài liệu đối chiếu

- https://000083.awsstudygroup.com/
- https://000079.awsstudygroup.com/
- https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html
- https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-errorhandling.html
- https://docs.aws.amazon.com/AmazonS3/latest/userguide/grant-destinations-permissions-to-s3.html
- https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transactions.html
- https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/per-vu-iterations/

## 10. Quyết định ngày 11/12/2026

Modern Tech Store, tiếng Việt mặc định và tiếng Anh, sản phẩm công nghệ. Dự kiến nộp 17/12 chưa rõ giờ. Khóa bản nộp ngày 16/12. Thời lượng bảo vệ chờ xác nhận. Có tài khoản Learner Lab, quyền cụ thể chưa xác minh.
Ưu tiên tiếp theo sau luồng mua một SKU và giám sát là đăng ký/đăng nhập, giỏ hàng, CRUD sản phẩm, tạo phiên, màn hình điều khiển demo và sơ đồ động. Giỏ hàng tạo đơn riêng theo SKU, hiển thị kết quả từng đơn. Bản local ban đầu dùng Node và JavaScript thuần do môi trường chưa tải được npm. Hợp đồng API ở trên là đích tích hợp AWS.
