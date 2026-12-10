# Rà soát tracker sau khi gộp vào main

Mốc rà soát là `be1b7eb`. Danh sách này ưu tiên các lỗi có thể làm sai nhật ký hoặc đưa ra chỉ dẫn trái nhau giữa các màn hình.

| Mục | Vấn đề                                                                                                                             | Đầu ra nghiệm thu                                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Điền tạ theo thứ tự phần tử khi lịch sử thiếu hiệp. Nút tăng tạ có thể tạo số lẻ nhiễu và làm mất kỷ lục đúng mức.                 | Hiệp 2 điền từ hiệp 2. Tăng từ 5,53 kg đến 8,03 kg và hiện đúng lịch sử. Tải lại giữ giá trị.                                                            |
| 2   | Buổi đã kết thúc nhưng chưa lưu có thể mở lại màn ghi hiệp. Store còn cho sửa hiệp ở trạng thái xem lại.                           | Mở lại từ Tổng quan hoặc đường dẫn Tập luyện đưa về bước xem và lưu. Buổi đang xem lại giữ nguyên các hiệp và tổng khối lượng.                           |
| 3   | Lịch Trình có thể dời hoặc hủy một buổi đã ghi. Bắt Đầu và Tổng quan dùng quy tắc đề xuất khác nhau.                               | Hai điểm vào dùng cùng quy tắc. Chặn dời nguồn đã ghi và đích làm dùng nhầm nhật ký. Bắt Đầu chỉ đánh dấu các buổi còn chờ.                              |
| 4   | Giáo án mới thiếu mốc phát hiện buổi lỡ. Đổi thứ hoặc đổi sang giáo án dự phòng có thể tạo một buổi lỡ ở ngày từng nằm ngoài lịch. | Ghi ngày bắt đầu hiệu lực với ngày tập mới, lần đổi thứ và giáo án vừa được áp dụng. Bản lưu cũ vẫn đọc được và giữ cách đối chiếu theo nhật ký hiện có. |
| 5   | Dinh dưỡng mở qua nửa đêm có thể ghi món vào ngày cũ. Ngày trên đầu trang có thể lệch ở trình duyệt dùng múi giờ khác.             | Lịch và trang đang theo dõi hôm nay cùng chuyển ngày theo Việt Nam. Giữ ngày chọn chủ động và số liệu đang nhập qua nửa đêm.                             |
| 6   | Tổng kết tuần có thể bỏ sót món ghi ở ngày khác ngày xếp bữa. Thẻ cân nặng và thẻ tổng kết dùng hai phạm vi tuần.                  | Tính ngày có ghi theo thời điểm ăn, đồng nhất cửa sổ cân nặng với tuần hiện tại.                                                                         |
| 7   | Thẻ calo có thể ghi thặng dư khi còn dưới mục tiêu. Lint có thể lỗi khi Playwright dọn thư mục kết quả.                            | Nhãn calo phản ánh số còn lại hoặc mức vượt mục tiêu. Lint bỏ qua thư mục kết quả sinh tự động.                                                          |

## Kết quả

Đã xử lý cả 7 nhóm. Kiểm thử nghiệp vụ kiểm tra dữ liệu cũ, mốc hiệu lực khi đổi giáo án, thao tác từ màn xem lại và quy tắc dời hoặc hủy một lần tập. Playwright kiểm tra thao tác qua giao diện, tải lại, múi giờ thiết bị khác Việt Nam và giữ nội dung đang nhập qua ngày mới.

Ngày hiệu lực mới được lưu trong dữ liệu ngày tập của tracker. Với những bản lưu không có ngày hiệu lực, lịch cũ được đối chiếu theo mốc đã ghi buổi đầu tiên khi có dữ liệu. Các ca trình duyệt dùng tài khoản và fixture Supabase riêng để kiểm tra ghi và tải lại.
