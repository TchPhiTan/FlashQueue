# Nghiệp vụ FlashQueue

## Từ giỏ hàng đến kết quả

1. Khi mở ứng dụng lần đầu, trình duyệt gọi `POST /api/sessions`. Server tạo định danh khách và ký JWT. Khi đăng nhập, API xác minh mật khẩu bằng scrypt và cấp token theo vai trò. Khách vãng lai có thể mua trước rồi đăng ký hoặc đăng nhập để giữ lịch sử.
2. Cửa hàng lấy danh sách từ `GET /api/products?saleId=…`. Giá bán thuộc cặp phiên–SKU. Giao diện dùng thời gian server để đếm ngược. API kiểm tra lại thời điểm nhận yêu cầu theo khoảng `startsAt <= now < endsAt`.
3. Mỗi dòng giỏ gồm một saleId, productId và số lượng nguyên từ 1 đến 10. Checkout thanh toán mô phỏng gửi một yêu cầu riêng cho từng dòng, gồm `expectedPrice` và header `Idempotency-Key`. Giá trị đơn tính từ đơn giá do server đọc trong kho của phiên. Người dùng có thể mở từng đơn nếu giỏ có nhiều SKU.
4. HTTP 202 nghĩa là yêu cầu mua đã được ghi bền vững. Màn hình theo dõi gọi lại sau 2 giây, giãn thành 6 giây khi đơn đã hơn 30 giây, dừng khi tới trạng thái cuối. Trạng thái `CONFIRMED` xác nhận mua thành công. [Checkout](web/src/store/Purchase.tsx) · [Theo dõi đơn](web/src/store/Orders.tsx)

Thông tin tài khoản, validation và quyền truy cập được thực thi tại API. Khách mở mã đơn của người khác nhận HTTP 404. API quản trị yêu cầu admin JWT. Token khách cũ hết quyền khi tài khoản được nâng từ guest lên customer hoặc khi đơn của guest được chuyển sang tài khoản đăng nhập. [Xác thực](api/accounts.ts) · [Routes](api/app.ts)

## Hai lớp chống trùng

**Khi nhận HTTP.** `LocalOrders.accept` tra `(userId, requestKey)` trước bước kiểm tra giá và giờ bán. `purchaseSignature` tạo chữ ký từ saleId, productId, quantity và expectedPrice. Trùng key và chữ ký trả lại orderId ban đầu, kể cả khi phiên vừa đóng. Trùng key khác payload trả 409. Mỗi lần nhận mới ghi biên nhận JSON, bản ghi đơn, message và sự kiện trong một transaction. Chỉ sau commit API mới gửi 202. Khi mất phản hồi, checkout còn giữ key và giá của lần thử trong localStorage để gửi lại đúng yêu cầu. [Mã tiếp nhận](api/orders.ts) · [Chữ ký và luật giá](shared/order-rules.ts)

**Khi giao cho worker.** Lượt giao có messageId, orderId và attempt. Trước khi trừ kho, `LocalOrders.isCurrent` yêu cầu message còn LEASED, đơn còn PROCESSING và attempt khớp. Nếu worker gửi ACK/commit muộn sau một lần xử lý thành công hoặc sau khi lease được cấp lại, phép kiểm tra này chặn thay đổi thứ hai.

## Máy trạng thái

```mermaid
stateDiagram-v2
    [*] --> PENDING: API ghi nhận
    PENDING --> PROCESSING: Worker claim
    PROCESSING --> CONFIRMED: Đủ hàng, trừ kho
    PROCESSING --> REJECTED_OUT_OF_STOCK: Kho thiếu cho cả số lượng
    PROCESSING --> RETRYING: Lỗi hoặc lease hết hạn
    RETRYING --> PROCESSING: Hết thời gian chờ
    PROCESSING --> FAILED: Đã tới giới hạn lượt giao
    FAILED --> PENDING: Admin replay
    CONFIRMED --> [*]
    REJECTED_OUT_OF_STOCK --> [*]
```

| Thao tác | Điều kiện và hiệu ứng nguyên tử |
|---|---|
| Nhận việc | `LocalOrders.claim` chọn message READY đến hạn, đánh dấu LEASED 5 giây, tăng số lượt giao, cập nhật đơn thành PROCESSING. |
| Chốt đủ hàng | `LocalOrders.commit` kiểm tra lease và biên nhận, thực hiện SQL `UPDATE inventory SET stock=stock-? WHERE saleId=? AND productId=? AND stock>=?`. Một hàng được cập nhật thì ghi CONFIRMED. |
| Chốt hết hàng | Cùng transaction, nếu phép trừ cập nhật 0 hàng thì ghi REJECTED_OUT_OF_STOCK. Cả hai nhánh đều xóa message và ghi log kết quả trước commit. |
| Lỗi tạm thời | `Worker.process` gọi `LocalOrders.fail`. Cấu hình 100% lỗi ép mọi lượt vào nhánh này. Bốn lần đầu chờ lần lượt 100, 200, 400, 800 ms. Message quay về READY và đơn thành RETRYING. |
| Lỗi cuối và chạy lại | Lần giao lỗi thứ 5 đặt message thành DLQ và đơn FAILED. Sau khi sửa nguyên nhân, `LocalOrders.replay` đưa message về READY, trả đơn về PENDING và đặt lại số lần thử của chu kỳ. Trường `orders.attempts` vẫn tính tổng các lần thử qua mọi chu kỳ. |

`Database.atomic` dùng `BEGIN IMMEDIATE`, `COMMIT` và `ROLLBACK`. Nếu server dừng trước commit, SQLite hủy các thay đổi dở dang. Nếu worker dừng sau khi đã claim, lần quét sau hạn lease sẽ ghi lỗi và lên lịch retry. DB lưu cả cấu hình pause, concurrency và failureRate sau khi khởi động lại. [Transaction và schema](api/database.ts) · [Quyết định retry](shared/order-rules.ts) · [Giao việc](worker/runner.ts)

## Phiên bán, tồn kho và thanh toán

- `CatalogRepository.createSale` cấp saleId và runId. Mỗi SKU có tồn ban đầu, tồn còn lại và giá riêng. API kiểm tra sản phẩm đang hoạt động, mỗi SKU chỉ xuất hiện một lần, giờ kết thúc sau giờ mở.
- Đơn lưu lại tên, ảnh, số lượng, đơn giá và tổng tiền tại thời điểm tiếp nhận. Chỉnh giá về sau giữ được giá trên đơn cũ. Khi checkout gửi giá kỳ vọng khác giá hiện tại, API trả 409 `PRICE_CHANGED`.
- Đối soát theo mỗi cặp saleId–productId dùng công thức **tồn đầu sau điều chỉnh − tổng quantity của các đơn CONFIRMED = tồn còn lại**. Chỉnh số còn lại qua `CatalogRepository.setStock` sẽ tính lại tồn đầu có tính phần đã xác nhận. Trường `initialStock` sau thao tác này là tồn đầu quy đổi để đối soát. Lịch sử thao tác có sự kiện INVENTORY_UPDATED.
- Nút tiếp nhận mua ở web dùng dữ liệu tồn gần nhất. Một khách khác có thể mua hết trước khi worker xử lý đơn của mình. API vẫn có thể nhận đơn hợp lệ cho SKU đã hết, sau đó worker ghi kết quả hết hàng. Một đơn nhiều sản phẩm cùng SKU chỉ thành công khi đủ toàn bộ số lượng. Hết hàng là kết quả nghiệp vụ đã chốt.
- Thanh toán được mô phỏng bằng thao tác xác nhận checkout. Tổng doanh thu trên dashboard chỉ cộng giá trị đã CONFIRMED. Tích hợp cổng thanh toán và quyết toán tiền thực thuộc phạm vi mở rộng.
- Ẩn sản phẩm bằng archive giữ các đơn lịch sử. Reset có xác nhận tạo saleId và runId mới, sao chép các SKU đang hoạt động và cho đặt lại stock. Phiên cũ tiếp tục có thể tra cứu. [Danh mục và tồn kho](api/catalog.ts)

## Kịch bản demo dễ kiểm tra

1. Đăng nhập admin, mở Simulation Center, chọn phiên và SKU. Ghi lại runId. Tạo phiên thử mới với tồn 5, đặt failureRate 0 và tạm dừng worker. Những việc đã được claim trước thao tác pause vẫn hoàn tất.
2. Chọn 10 khách và bật request trùng. API tạo 10 định danh giả lập, mỗi khách gửi hai lần cùng key qua đúng hàm tiếp nhận. Kết quả mong đợi của **lượt thử mới** là 20 lần gửi, 10 mã đơn và hàng đợi 10 nếu worker vẫn dừng. Ở bước này kho vẫn còn 5.
3. Chạy lại worker. Khi hàng đợi đã xử lý hết, SKU có 5 đơn thành công, 5 đơn hết hàng và 0 tồn. Mở một mã đơn để chỉ ra attempt, giờ hoàn tất và log tương ứng.
4. Tạo phiên khác với tồn đủ. Đặt lỗi 100%, gửi thử một đơn từ trang khách rồi quan sát RETRYING, FAILED và DLQ. Đặt lỗi về 0%, replay chính orderId đó. Kết quả mong đợi là một lần trừ kho khi commit thành công, số attempt cộng dồn qua lần replay.
5. Chạy `npm run reconcile` để đọc danh sách thiếu đơn, biên nhận, message và chênh lệch kho. Nếu một đơn chưa chốt còn biên nhận nhưng thiếu job, `npm run reconcile -- --repair` sẽ khôi phục đúng delivery đó. Đối soát không cấp thêm job cho đơn đã chốt. [Công cụ đối soát](api/reconcile.ts)

Các con số trong kịch bản là tiêu chí nghiệm thu. Bộ test đã thực thi trường hợp 15 đơn tranh 5 sản phẩm, gửi lặp key và giao lại sau commit. Kết quả k6 lưu theo từng runId, tổng cộng 24 lượt, 216 yêu cầu mua, 96 đơn thành công và 120 đơn hết hàng. Mỗi lượt dùng bộ dữ liệu riêng. [Test nghiệp vụ](tests/backend/commerce.test.ts) · [Test HTTP và phân quyền](tests/backend/http.test.ts) · [Kết quả k6](evidence/local-k6/summary.json)

## Các vị trí để sửa khi vấn đáp

| Câu hỏi của giảng viên | Điểm sửa hoặc minh họa |
|---|---|
| Giảm giới hạn mua xuống 2 ở đâu? | Đổi `MAX_ORDER_QUANTITY` trong `shared/order-rules.ts`. Schema HTTP và stepper của cửa hàng đọc cùng hằng số. Chạy typecheck/test và thử gửi quantity 3 để thấy 400. |
| Có thể ép retry và thay giới hạn số lần giao không? | Dùng failureRate trong Simulation Center, rồi xem `shared/order-rules.ts#RETRY_LIMIT` và `retryDecision`. Test T05 cố ý kiểm tra giới hạn 5 nên cần cập nhật tiêu chí test nếu thay đổi yêu cầu. |
| Vì sao thêm worker vẫn giữ đúng kho? | Chỉ ra mệnh đề `stock>=quantity` trong `LocalOrders.commit` và transaction cập nhật cả đơn lẫn tồn kho. Mở test T02 hoặc thay concurrency trong giao diện rồi đối soát. |
| Làm sao thử mất ACK mà không phụ thuộc mạng? | T03/T08 trong `tests/backend/commerce.test.ts` gọi commit hai lần trên cùng job và kiểm tra tồn thực. Một test khác đóng/mở SQLite, hết lease, giao lại, rồi gửi commit với attempt cũ. |
| Vì sao 202 nhanh nhưng đơn vẫn chờ vài giây? | Kết nối HTTP kết thúc sau tiếp nhận. Thời gian còn lại gồm chờ lượt xử lý, mô phỏng công việc và ghi kết quả. Mở p95ApiMs, p95TerminalMs và p95ObservedMs của cùng runId để minh họa. |

Chạy `npm test` để kiểm tra nghiệp vụ và HTTP. Chạy `npm run typecheck`, `npm run build` và `npm run test:browser` khi thay đổi tích hợp hoặc giao diện. Chương trình đo tải có hướng dẫn tái lập riêng. [Hướng dẫn benchmark](tests/load/README.md)
