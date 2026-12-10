# Giáo án tập luyện cá nhân

Màn **Tập Luyện → Lịch Trình** quản lý giáo án của người tập. Các thao tác trong tài liệu này lưu vào tracker cá nhân và đi cùng bản sao lưu JSON.

## 1. Quản lý giáo án

- Tạo giáo án trống hoặc sao chép một giáo án có sẵn rồi đặt tên. Bản sao mang theo các ngày đang dùng và cấu hình bài tập, gồm số hiệp, khoảng rep, giờ nghỉ và bước tăng tạ.
- Có thể đổi tên, chọn giáo án đang dùng và khôi phục giáo án đã lưu trữ. **Tổng Quan** và **Bắt Đầu** lấy các ngày từ giáo án đang dùng. Nếu lưu trữ giáo án đang dùng, tracker chọn giáo án còn dùng đầu tiên hoặc hiển thị chỗ tạo giáo án.
- Giáo án cá nhân chưa từng ghi buổi có thể xóa. Giáo án mẫu và giáo án đã được dùng có thể lưu trữ. Nhật ký gắn với giáo án và ngày gốc.

## 2. Quản lý ngày tập

- Mỗi ngày có tên, thứ trong tuần, trọng tâm và ghi chú. Có thể thêm, sửa, sao chép, đổi thứ tự, lưu trữ và khôi phục ngày. Các thao tác thêm, sửa, xóa và sắp xếp bài trong ngày tiếp tục dùng cùng màn hình.
- Bản sao của ngày có các bài và thiết lập độc lập. Khi đổi tên ngày đã tập, lịch sử giữ tên cũ tại thời điểm ghi buổi. Các hiệp, tổng khối lượng và PR vẫn lấy từ dữ liệu buổi đã lưu.

## 3. Lịch tuần, xoay vòng và tập bù

- **Theo tuần** đề xuất ngày tập ứng với thứ hiện tại. Có thể dời riêng một lần xuất hiện sang hôm nay hoặc một ngày tương lai, rồi hủy lần dời nếu cần. Thứ trong giáo án vẫn giữ lịch tuần. Nếu nhiều buổi rơi vào cùng một ngày, màn Bắt Đầu hiển thị các lựa chọn.
- **Xoay vòng** dùng thứ tự ngày do người dùng sắp xếp. Tracker đề xuất ngày tiếp sau buổi đã lưu gần nhất có ít nhất một hiệp hoàn thành và quay về đầu vòng sau buổi cuối. Ngày nghỉ hoặc buổi dở dang không làm lịch tiến lên.
- Người tập vẫn có thể chọn trực tiếp ngày muốn tập trong giáo án đang dùng.

## 4. Đổi bài trong buổi

- Khi chỉnh bài trong **Lịch Trình**, có thể chọn trước một **Bài thay thế khi máy bận**, đổi sang bài dự phòng khác hoặc bỏ lựa chọn. Bài dự phòng được lưu theo vị trí trong giáo án và đi cùng bản sao giáo án, ngày tập và bản sao lưu JSON.
- Nếu có bài dự phòng đang dùng được, thẻ bài trong buổi cho phép chuyển sang bài đó bằng một nút. Vẫn có thể mở thư viện để đổi sang một bài khác.
- Thẻ đang tập, màn tổng kết và chi tiết lịch sử hiển thị bài đã thực hiện kèm tên bài gốc nếu có đổi bài.
- Có nút **Đổi bài** trên thẻ bài đang tập trước khi hoàn thành hiệp đầu tiên. Có thể chọn bài khác trong thư viện hoặc quay lại bài gốc.
- Giữ số hiệp và khoảng rep của vị trí trong giáo án. Tải tạ và rep từ lịch sử của bài mới nếu có, hoặc dùng giá trị mặc định của giáo án. Nhật ký, PR và gợi ý của lần sau nhận diện đúng bài đã thực hiện.
- Việc đổi bài có hiệu lực trong buổi đang tập và được khôi phục nếu tải lại trang.

## Chọn bài theo nhóm cơ

- Cả hộp **Thêm bài từ thư viện** và **Chọn bài thay thế** chia danh sách theo nhóm cơ chính. Ví dụ, Ngực Trên và Ngực Giữa thuộc **Ngực**, còn Xô thuộc **Lưng**.
- Có thể chọn một nhóm hoặc **Tất cả**, rồi tìm theo tên bài hoặc nhóm cơ, có dấu hoặc không dấu. Bài tùy chỉnh có nhóm cơ chưa nhận diện nằm trong **Khác**.
- Các bài có sẵn hiển thị tên tiếng Anh ở thư viện, giáo án, buổi tập và lịch sử. Có thể tìm bằng tên tiếng Anh hoặc tên tiếng Việt trước đây. Tên nhóm cơ, bộ lọc và các thao tác của giao diện dùng tiếng Việt. Dữ liệu cũ và bản sao lưu giữ mã bài, còn tên tự nhập do người tập quản lý.
- Tracker cá nhân đi kèm danh mục Free Exercise DB cho các bài tập sức mạnh, powerlifting và cử tạ có thể ghi bằng hiệp, rep và kg. Mỗi bài nhập có mã cố định từ nguồn, tên tiếng Anh, cơ chính, cơ phụ và thiết bị. Các bài mẫu tương đương tiếp tục dùng mã cũ để nối với lịch và PR. Nguồn và giấy phép được ghi theo phiên bản dữ liệu đã nhập. [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/1932bd844ae839ec2d9bcdc95be43f49636ee0d4) · [Unlicense](https://github.com/yuhonas/free-exercise-db/blob/1932bd844ae839ec2d9bcdc95be43f49636ee0d4/LICENSE.md)
- **Thư Viện** lọc theo nhóm cơ và tìm theo tên, nhóm cơ hoặc thiết bị. Danh sách mở rộng theo từng lượt khi bấm **Xem thêm**. Hộp chọn trong lịch và trong buổi dùng cùng danh mục, giữ nguyên kích thước khi thay đổi bộ lọc và chỉ cuộn phần kết quả.

## Tiêu chí nghiệm thu

| Mã   | Kiểm tra                                                                                                                                                                                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| KH1  | Tạo trống, sao chép mẫu, đổi tên, chọn giáo án và tải lại. Ngày và bài của bản sao có mã riêng, cấu hình giữ đúng và lịch sử gốc vẫn thuộc bản gốc.                                                                                                                                        |
| KH2  | Xóa giáo án nháp, lưu trữ giáo án đã tập rồi khôi phục. Bắt Đầu chỉ hiện ngày của giáo án đang dùng và lịch sử đọc được sau khi lưu trữ.                                                                                                                                                   |
| KH3  | Thêm, sửa, sao chép, sắp xếp, lưu trữ và khôi phục ngày. Tên buổi đã ghi được giữ sau khi đổi tên ngày.                                                                                                                                                                                    |
| KH4  | Xoay vòng đúng thứ tự kể cả khi bỏ ngày hoặc lưu buổi rỗng. Có thể dời và hủy một lần xuất hiện trong lịch tuần mà các tuần khác giữ nguyên.                                                                                                                                               |
| KH5  | Đổi bài trước hiệp đầu, tải lại, lưu buổi rồi kiểm tra đúng nhãn bài, PR và gợi ý. Đổi bài sau khi đã hoàn thành hiệp không tác động đến dữ liệu.                                                                                                                                          |
| KH6  | Bản sao lưu mới phục hồi được giáo án, lịch dời và bài thay thế. Dữ liệu cũ vẫn mở được với chế độ tuần mặc định. Kiểm thử hồi quy, lint và kiểm tra kiểu dữ liệu đều đạt.                                                                                                                 |
| KH7  | Các bài thuộc cùng nhóm nằm cạnh nhau. Chọn một nhóm chỉ hiện bài của nhóm đó. Tìm `xo` thấy bài kéo xô. Bài tùy chỉnh có thể được chọn từ **Khác**.                                                                                                                                       |
| KH8  | Chọn, đổi và bỏ bài dự phòng từ Lịch Trình. Bắt đầu buổi, bấm đổi một lần để dùng bài đã đặt sẵn, giữ số hiệp và khoảng rep. Tải lại vẫn thấy bài thực tế. Sau khi ghi hiệp, Lịch Sử hiển thị tên bài đã thực hiện. Hộp chọn giữ kích thước khi đổi nhóm và khi tìm kiếm không có kết quả. |
| KH9  | Hiển thị tên tiếng Anh của bài có sẵn trên dữ liệu mới, dữ liệu đã lưu và bản sao lưu cũ. Tìm `bench press` hoặc `day nguc ngang` đều thấy Barbell Bench Press. Kiểm tra nhóm cơ và điều hướng vẫn dùng tiếng Việt, lịch sử và PR giữ đúng mã bài.                                         |
| KH10 | Tracker mới và tracker đã lưu đều có danh mục mở rộng. Lọc theo nhóm, tìm một bài nhập rồi thêm vào ngày tập và tải lại. Có thể chọn bài nhập làm bài thay thế. Kiểm tra bản sao lưu cũ, mã bài mẫu, dữ liệu tùy chỉnh và hộp chọn ở màn hẹp.                                              |
| KH11 | Tracker đọc và lưu dữ liệu của tài khoản đã xác minh trên Supabase. Tải lại vẫn thấy dữ liệu đã đồng bộ. Tài khoản khác và khách không truy cập được dữ liệu riêng.                                                                                                                        |
| KH12 | Lần đầu xác thực tài khoản chưa có bản tracker, app tự tạo bản trống và mở Tổng Quan. Thư viện hệ thống có sẵn. Giáo án, lịch sử, dữ liệu dinh dưỡng đã ghi, cân nặng và mục tiêu bắt đầu trống. Đăng nhập lại dùng bản đã có. Hai phiên cùng mở lần đầu dùng một bản ghi.                 |
| KH13 | Người dùng có bản tracker cũ trong trình duyệt có thể nhập lịch sử và thiết lập vào tài khoản đã đăng nhập. App yêu cầu xác nhận trước khi thay dữ liệu tài khoản.                                                                                                                         |

## Tracker cá nhân trên Supabase

- Tracker dùng bảng `personal_tracker_states` từ migration 006. Bản JSON giữ các mã và quan hệ của giáo án và nhật ký.
- Tài khoản mới có thư viện hệ thống và khung bữa ăn. Trong **Cài đặt**, có thể nhập bản sao JSON hoặc dữ liệu local cũ trên cùng trình duyệt và địa chỉ web.
- Bản ghi Supabase có số phiên bản. Khi hai máy cùng sửa, tracker giữ bản chưa đồng bộ trong phiên trình duyệt và báo nếu bản Supabase đã đổi. Người dùng có thể xuất bản đang chỉnh trước khi tải bản Supabase.

## Kết quả kiểm thử

- KH1–KH6 được kiểm tra bằng các bài test của store và sao lưu, gồm xóa bản nháp, lưu trữ và khôi phục, tên buổi cũ, lịch dời một lần, dữ liệu bài thay thế và PR.
- Trên Brave với dữ liệu test ở một cổng riêng, mình sao chép giáo án mẫu, chọn bản sao làm giáo án đang dùng, thêm ngày và bật xoay vòng. Màn Bắt Đầu đề xuất ngày đầu. Đổi bài Smith sang ép ngực máy giữ 4 hiệp và khoảng 8–10 rep sau khi tải lại.
- KH7 có bài test cho phân nhóm, bài tùy chỉnh và tìm không dấu. Trên Brave, mình chọn **Lưng**, tìm `xo` và thêm thành công **Kéo Xô Rộng Tay** vào ngày tập mẫu.
- KH8 được kiểm tra E2E trên Brave desktop và ở viewport 400 × 596. Mình đặt bài dự phòng, đổi nhanh, quay về bài gốc, tải lại, ghi hiệp và xác nhận Lịch Sử ghi đúng bài. Kế hoạch 4 hiệp, 8–10 rep được giữ. Mình cũng đổi và bỏ lựa chọn trong giáo án, kiểm tra nút **Đổi bài** thủ công vẫn mở thư viện, và thấy hộp chọn đứng yên với toàn bộ thư viện, nhóm lọc và tìm kiếm rỗng.
- KH9 có test cho tìm tên Việt và Anh, tải lại dữ liệu cũ, nhập bản sao lưu và giữ liên kết PR. Trên Brave, Thư Viện và Lịch Trình hiển thị tên bài tiếng Anh cùng nhãn điều hướng và nhóm cơ tiếng Việt.
- KH10 bổ sung 639 bài từ 880 mục nguồn. Danh mục mẫu có tổng cộng 653 bài. Chạy lại `node scripts/import-exercise-catalog.mjs` tạo đúng cùng tệp JSON.
- Trên Brave, lọc **Ngực** và tìm `incline dumbbell press ta don` ra đúng bài. **Xem thêm** tăng từ 24 lên 48 bài và ô tìm giữ vị trí khi danh sách còn một kết quả. Ở viewport rộng 400 px, hộp chọn giữ kích thước với danh sách dài, một kết quả và trạng thái rỗng. Bài mới vẫn có trong lịch sau khi tải lại và dùng được qua nút **Máy bận?**.
- KH11 chạy kiểm thử SQL với hai tài khoản giả lập. Tài khoản khác và khách bị chặn, phiên ghi cũ không thay được bản mới. Đã chạy migration và nhập danh mục trên dự án GYM, đối chiếu 653 bài hệ thống và xác nhận API từ chối truy cập ẩn danh vào bảng tracker cá nhân.
- KH12 được kiểm tra trên Brave với một tài khoản thử chưa có tracker. Tổng Quan mở với trạng thái trống. Sau khi ghi cân nặng thử và tải lại, app hiển thị bản ghi vừa lưu. Test repository kiểm tra việc giữ bản ghi đã có và xử lý hai lần khởi tạo đồng thời.
- Bản demo cũ đã được kiểm thử trên dự án Supabase GYM. Lần kiểm thử đó dùng bảng demo riêng và hai tài khoản.
- KH13 được kiểm tra trên Chrome với API giả lập. Sau khi nhập bản local, tải lại từ API vẫn thấy thông tin hồ sơ và buổi tập đã lưu. Bản local gốc vẫn có thể dùng để khôi phục.
- `npm test` đạt 197 bài test. Lint, typecheck và build Vercel đều đạt.
