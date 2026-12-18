# RentalShop

RentalShop is a rental order management system built with Node.js, Express, MongoDB, Mongoose, EJS, and JWT-based authentication. It is designed for small rental teams that need product tracking, order handling, staff operations, and basic finance management in one app.

## Features

- Role-based authentication for admin and staff users
- Product, accessory, and category management
- Rental order creation, status updates, and payment tracking
- Staff timekeeping, shift management, and payroll flows
- Finance page for payment record management
- Dockerized production setup and GitHub Actions deployment to AWS EC2, using MongoDB Atlas

## Tech Stack

- Node.js
- Express
- MongoDB with Mongoose
- EJS templates
- JWT and cookie-based auth
- Docker and Docker Compose
- Terraform for AWS infrastructure

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and update the values for your machine.

### 3. Start the app

```bash
npm run dev
```

The app runs on `http://localhost:3000` by default. On startup (`npm start`, `npm run dev`, or `node server.js`), it connects to MongoDB, applies pending migrations, seeds initial data, and then accepts requests. Completed migrations are skipped using `migration_history`. If a migration fails, startup stops so the app does not serve requests against an incomplete schema.

## Trợ lý tra cứu

Người dùng admin và staff có nút trợ lý nổi phía trên nút về đầu trang ở mọi trang. Nhấn nút để nói câu hỏi về size, lịch thuê hoặc trạng thái đơn; câu hỏi được gửi qua Gemini rồi kết quả hiện trong popup. Để dùng trợ lý, đặt `GEMINI_API_KEY` trong `.env` (hoặc biến môi trường production); có thể đổi model qua `GEMINI_MODEL`. Khởi động lại ứng dụng sau khi thêm key. Không đưa key vào mã nguồn hoặc trình duyệt.

Micro dùng nhận dạng giọng nói tiếng Việt của trình duyệt. Popup hiển thị câu đã nghe và kết quả, có nút nói lại và đóng. Gemini nhận danh sách danh mục hiện có để hiểu tên danh mục và cách đọc mã như “áo dài 12”, “a đê 12” hay “AD 12”. Backend chuẩn hóa thành mã sản phẩm trước khi tra dữ liệu; nếu thiếu số thứ tự, trợ lý hỏi lại. Nếu trình duyệt không hỗ trợ micro hoặc chưa được cấp quyền, popup cho phép nhập câu hỏi. Trợ lý chỉ tra cứu và không thay đổi đơn hàng. Backend không đính kèm dữ liệu khách hàng vào yêu cầu Gemini; nội dung câu hỏi do nhân viên nhập được gửi để phân loại.

## Customer data migration

Customer data is migrated automatically on startup. You can also run pending migrations manually:

```bash
npm run migrate:customers
```

This uses `MONGODB_URI` from `.env` and the existing migration runner (including any earlier pending migrations). It creates a unique phone index and groups historical orders by trimmed phone, using the latest order's customer name and the number of orders as `totalOrder`. Orders without a usable string phone are skipped and reported. Back up the database before upgrading. Stop older app instances and start one instance first to finish migrations before starting any others. Migration history prevents subsequent runs from applying it again, and partial failures can be retried without adding counts twice.

The `/customers` page supports name/phone search and pagination. Staff can view it; only admins can edit names/phones or delete customers. Counts increase only when a new order is created; order edits/deletions do not change lifetime counts. Editing a customer's phone does not rewrite historical orders. Deleting a customer keeps their orders; a later order with that phone creates a new customer with count 1. New orders preserve the stored customer name.

## Initial Data

You can seed the app with:

```bash
npm run seed
```

To import accessories from `data/accessories.csv`, run:

```bash
npm run seed:accessories
```

It creates accessories whose code does not exist and updates the name, price, and image of existing accessories without changing their quantity or note.

The initial admin credentials are read from environment variables:

- `ADMIN_USERNAME`
- `ADMIN_PASSWORD`

Set secure values before seeding in any shared or production environment.

## Environment Variables

Core variables:

- `PORT`
- `MONGODB_URI`
- `JWT_SECRET`
- `JWT_EXPIRES_IN`
- `COOKIE_NAME`
- `NODE_ENV`
- `ADMIN_USERNAME`
- `ADMIN_PASSWORD`

For production deployment, also see `.env.production.example`.

### Ảnh đơn hàng trên Google Drive

1. Bật Google Drive API cho dự án Google Cloud và tạo thông tin đăng nhập OAuth cho ứng dụng web. Điền `GOOGLE_DRIVE_CLIENT_ID` và `GOOGLE_DRIVE_CLIENT_SECRET` vào môi trường của máy chủ.
2. Dùng tài khoản quản lý ảnh để cấp quyền truy cập ngoại tuyến cho ứng dụng. Đặt refresh token của cùng OAuth client vào `GOOGLE_DRIVE_REFRESH_TOKEN`. Với phạm vi `https://www.googleapis.com/auth/drive.file`, dùng thư mục gốc do chính ứng dụng tạo hoặc được người dùng cấp cho ứng dụng qua Google Picker. [Hướng dẫn OAuth của Google](https://developers.google.com/identity/protocols/oauth2/web-server#offline)
3. Đặt `GOOGLE_DRIVE_FOLDER_ID` bằng ID thư mục gốc (phần sau `/folders/` trong liên kết Drive). Tài khoản phải có quyền tạo thư mục, tải lên và xóa ảnh ở đó. Khi dùng quy trình triển khai GitHub Actions, thêm cả bốn biến vào secret `APP_ENV_FILE`.

Sau khi máy chủ nạp cấu hình, ảnh mới sẽ được lưu trong thư mục có tên theo ngày tạo hiển thị trên đơn, ví dụ `18/12/2026`. Ứng dụng dùng quyền đăng nhập của nhân viên để hiển thị ảnh trong đơn. Mỗi lần lưu có thể thêm tối đa bốn ảnh JPEG, PNG hoặc WebP, mỗi ảnh tối đa 5 MB.

## Deployment

Deployment documentation lives in [DEPLOYMENT.md](./DEPLOYMENT.md). The repository includes:

- A GitHub Actions workflow at `.github/workflows/deploy.yml`
- Docker production files
- Terraform templates under `infra/terraform`

## Health Check

The app exposes a health endpoint at `/health`.

## License

MIT.
