# Frontend Architecture — TV3-001

## Phạm vi

TV3-002 cung cấp application shell và bảy màn hình chức năng kết nối API thật. Mỗi màn hình được route-level lazy load.

## Cấu trúc

```text
src/
  api/          Axios clients và hàm gọi Middleware/dịch vụ đích
  components/   ErrorBoundary, StatusTag, PageHeader, JSON inspector/editor
  constants/    URL môi trường và timeout
  layouts/      Sidebar, header, breadcrumb, vùng Outlet
  fixtures/     Factory input cho producer và test lab (không phải mock response)
  pages/        Bảy màn hình chức năng và 404
  styles/       CSS toàn cục/responsive
  types/        Kiểu dữ liệu bám theo backend thực tế
```

Không tạo layer/store bổ sung khi local state và API modules đã đủ.

## Luồng dữ liệu

Component gọi hàm trong `api/`; API client đọc base URL từ `constants/config.ts`; Axios trả dữ liệu đã gắn type hoặc lỗi được chuẩn hóa bằng `toApiError`. API đọc nhận `AbortSignal` và được hủy khi component unmount. POST không có retry interceptor.

## Điều hướng và trạng thái UI

React Router quản lý 7 route trong `MainLayout`. Sidebar dùng breakpoint của Ant Design và thu gọn trên màn hình nhỏ. Overview có loading skeleton, HTTP/network error alert, số liệu health, và empty state khi chưa có log. Lỗi render ngoài dự kiến được chặn ở root Error Boundary. Route lạ hiển thị trang 404.

## Design tokens

Token màu chính, nền, bo góc và font được đặt một lần tại `ConfigProvider` trong `main.tsx`. CSS chỉ phụ trách bố cục và responsive; component ưu tiên Ant Design để giữ tính nhất quán và accessibility sẵn có.

## Ranh giới tích hợp

Frontend không truy cập SQLite hay gọi trực tiếp endpoint nhận event nội bộ của dịch vụ đích. Mọi event nghiệp vụ đi qua Middleware. Chỉ màn hình vận hành dịch vụ trong task sau mới gọi records/fault-mode theo contract TV1.
