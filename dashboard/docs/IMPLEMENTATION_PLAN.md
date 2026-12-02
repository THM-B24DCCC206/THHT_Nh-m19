# Implementation Plan

## TV3-001 — hoàn thành trong task này

- Audit repository, backend implementation và README.
- Khôi phục frontend foundation vì branch hiện tại không chứa `dashboard/`.
- Thiết lập React + TypeScript + Vite + Ant Design + Axios + React Router.
- Tạo env contract và typed clients cho 6 Middleware endpoint cùng 2 loại endpoint dịch vụ đích.
- Tạo responsive application shell, Overview health, loading/error/empty state, Error Boundary và 404.
- Tạo placeholder trung thực cho Producer, Services, Logs, DLQ, Routing Rules và Test Lab.
- Chạy typecheck, lint, production build và kiểm tra route ở mức build.

## TV3-002 — không triển khai trong task này

- Xây Event Producer và fixture 6 kịch bản.
- Bảng Audit Logs có filter/refresh.
- Bảng DLQ, xem raw payload, sửa event và replay có xác nhận.
- Hiển thị routing rules.
- Tích hợp records/fault-mode sau khi TV1 cung cấp mã nguồn và response contract.
- Integration test end-to-end và bằng chứng chạy demo.

## Tiêu chí an toàn

- Không tự retry POST.
- Không hardcode URL trong component.
- Hủy request đọc khi unmount.
- Không sửa `middleware/` hoặc `services/`.
- Không giả lập kết quả runtime khi backend/dịch vụ chưa chạy.
