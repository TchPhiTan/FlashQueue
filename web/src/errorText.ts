type Translate = (vi: string, en: string) => string
type Translation = readonly [vi: string, en: string]

const messages: Record<string, Translation> = {
  INVALID_CREDENTIALS: ['Email hoặc mật khẩu chưa đúng.', 'Incorrect email or password.'],
  EMAIL_IN_USE: [
    'Đã có tài khoản sử dụng email này. Hãy đăng nhập hoặc dùng email khác.',
    'This email already belongs to an account. Sign in or use another email.',
  ],
  UNAUTHORIZED: [
    'Phiên đăng nhập đã hết hạn. Hãy tải lại trang và đăng nhập.',
    'Your session has expired. Reload the page and sign in.',
  ],
  FORBIDDEN: [
    'Bạn cần tài khoản quản trị để thực hiện thao tác này.',
    'An administrator account is required for this action.',
  ],
  NOT_FOUND: ['Không tìm thấy dữ liệu bạn yêu cầu.', 'The requested item could not be found.'],
  PRICE_CHANGED: [
    'Giá sản phẩm vừa thay đổi. Hãy kiểm tra tổng tiền mới trước khi xác nhận lại.',
    'The price changed. Review the updated total before confirming again.',
  ],
  SALE_CLOSED: [
    'Phiên chưa mở hoặc đã kết thúc. Hãy kiểm tra thời gian bán.',
    'This sale is outside its purchase window. Check the sale times.',
  ],
  IDEMPOTENCY_CONFLICT: [
    'Mã yêu cầu này đã dùng cho một đơn có nội dung khác. Hãy kiểm tra lịch sử đơn hàng.',
    'This request key belongs to a different order. Check your order history.',
  ],
  INVALID_WINDOW: ['Giờ kết thúc phải sau giờ mở bán.', 'The end time must be after the opening time.'],
  DUPLICATE_SKU: [
    'Mỗi sản phẩm chỉ được thêm một lần trong cùng phiên bán.',
    'Add each product only once per sale.',
  ],
  PRODUCT_ARCHIVED: [
    'Phiên đang chứa một sản phẩm đã lưu trữ. Hãy bỏ sản phẩm đó và thử lại.',
    'Remove the archived product from this sale and try again.',
  ],
  EMPTY_SALE: [
    'Phiên bán cần ít nhất một sản phẩm đang hoạt động.',
    'The sale needs at least one active product.',
  ],
  NOT_FAILED: ['Chỉ có thể chạy lại đơn ở trạng thái xử lý thất bại.', 'Only failed orders can be replayed.'],
  MISSING_DLQ_MESSAGE: [
    'Không tìm thấy thông điệp của đơn trong hàng đợi lỗi.',
    'No dead-letter message was found for this order.',
  ],
  INVALID_BODY: [
    'Dữ liệu gửi lên không hợp lệ. Hãy kiểm tra biểu mẫu.',
    'The submitted data is invalid. Review the form.',
  ],
  INTERNAL_ERROR: [
    'Máy chủ local chưa xử lý được yêu cầu. Hãy thử lại.',
    'The local server could not complete this request. Please try again.',
  ],
}
const fieldNames: Record<string, Translation> = {
  name: ['Tên', 'Name'],
  email: ['Email', 'Email'],
  password: ['Mật khẩu', 'Password'],
  phone: ['Số điện thoại', 'Phone number'],
  address: ['Địa chỉ', 'Address'],
  quantity: ['Số lượng', 'Quantity'],
  stock: ['Tồn kho', 'Stock'],
  price: ['Giá bán', 'Price'],
  originalPrice: ['Giá niêm yết', 'List price'],
  brand: ['Thương hiệu', 'Brand'],
  category: ['Danh mục', 'Category'],
  image: ['Đường dẫn ảnh', 'Image URL'],
  description: ['Mô tả', 'Description'],
  descriptionEn: ['Mô tả tiếng Anh', 'English description'],
  specs: ['Thông số kỹ thuật', 'Specifications'],
  items: ['Sản phẩm trong phiên', 'Sale items'],
  startsAt: ['Thời gian mở bán', 'Opening time'],
  endsAt: ['Thời gian kết thúc', 'End time'],
  productId: ['Sản phẩm', 'Product'],
  saleId: ['Phiên bán', 'Sale'],
  concurrency: ['Số tác vụ đồng thời', 'Worker concurrency'],
  failureRate: ['Tỷ lệ lỗi', 'Failure rate'],
  count: ['Số khách mô phỏng', 'Simulated customer count'],
}
export function errorText(error: unknown, t: Translate): string {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : undefined
  if (code && Object.hasOwn(messages, code)) return t(...messages[code])
  if (code === 'VALIDATION_ERROR') {
    const field = error instanceof Error ? error.message.split(/\s+/)[0].split('.').pop() : undefined
    if (field && Object.hasOwn(fieldNames, field)) {
      const label = t(...fieldNames[field])
      return t('Vui lòng kiểm tra trường “' + label + '”.', 'Please check the “' + label + '” field.')
    }
    return t(
      'Một số thông tin chưa hợp lệ. Hãy kiểm tra lại biểu mẫu.',
      'Some information is invalid. Review the form and try again.',
    )
  }
  if (error instanceof TypeError)
    return t(
      'Không kết nối được máy chủ local. Hãy kiểm tra kết nối và thử lại.',
      'Cannot reach the local server. Check the connection and try again.',
    )
  return t(
    'Chưa hoàn thành được yêu cầu. Hãy thử lại.',
    'The request could not be completed. Please try again.',
  )
}
