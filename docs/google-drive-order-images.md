# Hướng dẫn cấu hình ảnh bill trên Google Drive

Tài liệu này hướng dẫn cấu hình Google Drive cho tính năng ảnh bill của Morina. Bạn cần cấu hình OAuth và thư mục gốc một lần trước khi tải ảnh lên Drive.

## Tính năng hoạt động thế nào

- Nhân viên đăng nhập Morina, tạo hoặc chỉnh sửa bill, rồi chọn ảnh từ thiết bị hoặc chụp ảnh bằng điện thoại.
- Mỗi lần lưu có thể thêm tối đa 4 ảnh JPEG, PNG hoặc WebP. Mỗi ảnh tối đa 5 MB.
- Morina tạo thư mục con theo ngày tạo bill, dạng dd/mm/yyyy, ví dụ 18/12/2026.
- Tệp được đặt tên bằng ObjectId ngẫu nhiên. Bill lưu liên kết Google Drive cho từng ảnh trong trường images kiểu string[].
- Ảnh trong trang chi tiết bill được máy chủ Morina tải từ Drive sau khi kiểm tra quyền đăng nhập và ảnh thuộc bill đó. Không cần chia sẻ ảnh công khai.
- Khi chỉnh sửa bill, đánh dấu Xóa ảnh rồi lưu để xóa cả tệp trên Drive lẫn liên kết trong bill.

## Chuẩn bị

Bạn cần tài khoản Google sẽ giữ ảnh bill, quyền tạo hoặc chọn một dự án trên Google Cloud, và quyền cập nhật cấu hình môi trường của máy chủ Morina.

## 1. Tạo hoặc chọn dự án Google Cloud

1. Mở [Google Cloud Console](https://console.cloud.google.com/).
2. Chọn dự án cần dùng trên thanh đầu trang. Nếu chưa có, chọn New project, đặt tên, rồi tạo dự án.
3. Kiểm tra tên dự án trên thanh đầu trang để chắc chắn bạn đang cấu hình đúng dự án.

## 2. Bật Google Drive API

1. Mở [Google Drive API trong Cloud Console](https://console.cloud.google.com/apis/library/drive.googleapis.com).
2. Chọn đúng dự án nếu được hỏi.
3. Bấm Enable. Nếu nút hiển thị Manage thì API đã được bật.

## 3. Cấu hình màn hình cấp quyền OAuth

1. Mở [Google Auth Platform](https://console.cloud.google.com/auth/overview). Nếu thấy Get started, bấm vào đó.
2. Ở Branding hoặc App information, nhập tên ứng dụng, ví dụ Morina, cùng email liên hệ.
3. Ở Audience, chọn External nếu tài khoản dùng Drive là Gmail cá nhân hoặc nằm ngoài tổ chức Google Workspace. Chọn Internal nếu mọi tài khoản thuộc cùng tổ chức Workspace.
4. Nếu đang để Testing, vào Audience → Test users → Add users và thêm email Google sẽ sở hữu ảnh. Chỉ những email thử nghiệm được thêm mới cấp quyền được.
5. Mở Data Access → Add or remove scopes. Thêm phạm vi này rồi lưu:

   ~~~text
   https://www.googleapis.com/auth/drive.file
   ~~~

Phạm vi drive.file cho phép ứng dụng quản lý các tệp do ứng dụng tạo hoặc người dùng cấp cho ứng dụng. Hãy tạo thư mục gốc bằng OAuth Playground ở bước 6, bằng chính tài khoản Drive sẽ dùng. [Hướng dẫn chọn phạm vi Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

### Thời hạn token khi thử nghiệm

Nếu ứng dụng External còn ở trạng thái Testing, refresh token cho phạm vi Drive sẽ hết hạn sau 7 ngày. Để sử dụng lâu dài, chuyển ứng dụng sang In production trước khi tạo token. [Quy định thời hạn refresh token của Google](https://developers.google.com/identity/protocols/oauth2#expiration)

## 4. Tạo OAuth client cho ứng dụng web

1. Trong Google Auth Platform, mở Clients → Create client, hoặc mở [trang OAuth clients](https://console.cloud.google.com/auth/clients).
2. Chọn Application type là Web application.
3. Đặt tên, ví dụ Morina Drive.
4. Trong Authorized redirect URIs, bấm Add URI và nhập chính xác:

   ~~~text
   https://developers.google.com/oauthplayground
   ~~~

5. Bấm Create.
6. Sao chép Client ID và Client secret vào nơi lưu trữ riêng tư. Chúng lần lượt là GOOGLE_DRIVE_CLIENT_ID và GOOGLE_DRIVE_CLIENT_SECRET.

Google yêu cầu URI chuyển hướng được đăng ký phải khớp URI mà luồng OAuth sử dụng. [Hướng dẫn tạo thông tin xác thực](https://developers.google.com/workspace/guides/create-credentials)

## 5. Cấp quyền và lấy refresh token

1. Mở [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground/).
2. Bấm biểu tượng bánh răng ở góc trên bên phải.
3. Chọn OAuth flow là Server-side, Access type là Offline, và Force prompt là Consent Screen.
4. Bật Use your own OAuth credentials. Dán Client ID và Client secret vừa tạo, rồi đóng phần cài đặt.
5. Trong Step 1 – Select & authorize APIs, dán phạm vi sau vào ô Input your own scopes:

   ~~~text
   https://www.googleapis.com/auth/drive.file
   ~~~

6. Bấm Authorize APIs.
7. Chọn đúng tài khoản Google sẽ giữ ảnh bill và đồng ý cấp quyền.
8. Trong Step 2 – Exchange authorization code for tokens, bấm Exchange authorization code for tokens.
9. Sao chép ô Refresh token. Giá trị này là GOOGLE_DRIVE_REFRESH_TOKEN. Không dùng Access token để thay thế, vì access token hết hạn định kỳ.

Chọn Offline để ứng dụng có thể tự lấy access token mới khi người dùng không tương tác. [Hướng dẫn OAuth Playground](https://developers.google.com/oauthplayground/) · [Hướng dẫn truy cập ngoại tuyến](https://developers.google.com/identity/protocols/oauth2/web-server#offline)

## 6. Tạo thư mục gốc Drive và lấy ID

Tạo thư mục bằng OAuth Playground đang đăng nhập đúng tài khoản ở bước 5. Cách này cấp quyền cho ứng dụng với thư mục khi dùng phạm vi drive.file.

1. Mở Step 3 – Configure request to API trong Playground.
2. Chọn HTTP Method là POST.
3. Ở Request URI, nhập:

   ~~~text
   https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink
   ~~~

4. Chọn Content-Type là application/json.
5. Mở phần nhập request body và dán nội dung sau:

   ~~~json
   {
     "name": "Morina - Ảnh bill",
     "mimeType": "application/vnd.google-apps.folder"
   }
   ~~~

6. Bấm Close nếu hộp nhập body có nút đó, rồi bấm Send the request một lần.
7. Trong JSON phản hồi, tìm đối tượng có name là Morina - Ảnh bill. Sao chép giá trị id trong chính đối tượng đó. Đó là GOOGLE_DRIVE_FOLDER_ID. Không dùng webViewLink thay cho ID.
8. Mở webViewLink để xác nhận thư mục đã được tạo trong Drive của đúng tài khoản.

Morina sẽ tự tìm hoặc tạo thư mục con theo ngày ở trong thư mục này. Google tạo thư mục bằng MIME type application/vnd.google-apps.folder. [Tài liệu tạo thư mục Drive](https://developers.google.com/workspace/drive/api/guides/folder)

## 7. Cấu hình biến môi trường

Thay nội dung trong dấu ngoặc nhọn bằng giá trị thật. Không nhập dấu ngoặc vào file cấu hình.

~~~dotenv
GOOGLE_DRIVE_CLIENT_ID=<Client ID từ bước 4>
GOOGLE_DRIVE_CLIENT_SECRET=<Client secret từ bước 4>
GOOGLE_DRIVE_REFRESH_TOKEN=<Refresh token từ bước 5>
GOOGLE_DRIVE_FOLDER_ID=<ID thư mục gốc từ bước 6>
~~~

### Chạy trên máy cá nhân

1. Mở file .env trong thư mục gốc của dự án Morina.
2. Thêm bốn biến trên, mỗi biến một dòng.
3. Lưu file rồi khởi động lại tiến trình Node.js để ứng dụng nạp cấu hình.
4. Không commit .env và không đưa thông tin thật vào .env.example.

### Chạy trên máy chủ qua GitHub Actions

Workflow dùng secret APP_ENV_FILE làm toàn bộ nội dung .env triển khai, rồi ghi đè cấu hình .env trên máy chủ bằng nội dung đó.

1. Mở repository Morina trên GitHub.
2. Vào Settings → Environments → production → Environment secrets. Nếu secret nằm ở cấp repository, vào Settings → Secrets and variables → Actions.
3. Chọn secret APP_ENV_FILE.
4. Giữ nguyên toàn bộ cấu hình production hiện tại, thêm bốn biến Drive, rồi lưu secret. Đừng thay APP_ENV_FILE bằng chỉ bốn biến mới, vì việc đó sẽ bỏ mất cấu hình cơ sở dữ liệu, đăng nhập và các dịch vụ khác.
5. Triển khai bản ứng dụng có tính năng ảnh bill để máy chủ nạp cấu hình cập nhật.

Giữ APP_ENV_FILE, Client secret và refresh token riêng tư. [Workflow triển khai của Morina](../.github/workflows/deploy.yml)

## 8. Kiểm tra tính năng

1. Đăng nhập Morina bằng tài khoản nhân viên hoặc quản trị viên.
2. Tạo bill thử hoặc mở bill để chỉnh sửa.
3. Bấm Chọn ảnh để tải ảnh từ thiết bị, hoặc Chụp ảnh trên điện thoại.
4. Lưu bill. Trong thư mục Morina - Ảnh bill trên Drive sẽ xuất hiện thư mục theo ngày tạo bill, ví dụ 18/12/2026.
5. Mở chi tiết bill. Ảnh hiện trong phần Ảnh đơn hàng. Bấm ảnh để xem ảnh lớn.
6. Mở chỉnh sửa bill, đánh dấu Xóa ảnh và lưu. Kiểm tra tệp đã bị xóa khỏi Drive và ảnh không còn hiện trong bill.

Bill cũ chưa có ảnh vẫn hoạt động bình thường. Bạn có thể thêm ảnh cho bill cũ bằng cách mở bill để chỉnh sửa và lưu ảnh.

## Khắc phục sự cố

| Lỗi hoặc triệu chứng | Việc cần kiểm tra |
| --- | --- |
| Báo chưa cấu hình kết nối Google Drive | Kiểm tra ba biến GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET và GOOGLE_DRIVE_REFRESH_TOKEN. Khởi động lại ứng dụng sau khi sửa .env. |
| Báo chưa cấu hình thư mục lưu ảnh | GOOGLE_DRIVE_FOLDER_ID phải là ID thư mục thuần, không phải URL và không có đoạn /folders/. |
| Xác thực thất bại hoặc invalid_grant | Tạo refresh token mới với đúng OAuth client, chọn Offline và cấp quyền bằng đúng tài khoản Drive. Kiểm tra Test users và trạng thái ứng dụng. |
| Không tìm thấy thư mục hoặc thiếu quyền | Tạo thư mục gốc qua Step 3 trong OAuth Playground bằng tài khoản đã cấp quyền. Kiểm tra lại ID thư mục. |
| Lưu ảnh được nhưng không xem được | Kiểm tra token, trạng thái Google Drive API và thư mục. Trang ảnh yêu cầu đăng nhập Morina và kiểm tra ảnh thuộc bill. |
| Ảnh bị từ chối | Chỉ JPEG, PNG hoặc WebP hợp lệ được hỗ trợ. Mỗi ảnh tối đa 5 MB và mỗi lần lưu tối đa 4 ảnh mới. |
| Đã sửa .env nhưng ứng dụng chưa nhận cấu hình | Khởi động lại server. Nodemon có thể không theo dõi thay đổi .env. |

