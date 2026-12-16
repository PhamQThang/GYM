# Gợi ý tạ và rep cho tracker cá nhân

## Mục tiêu

Khi mở một bài trong buổi tập, người tập xem được mức tạ và số rep đề xuất dựa trên buổi gần nhất. Họ quyết định có áp dụng đề xuất hay tiếp tục với các giá trị đã được điền từ lịch sử.

## Yêu cầu

1. Trong **Tập Luyện → Lịch Trình**, mỗi bài có một trường tùy chọn **Bước tăng tạ (kg)**. Trường để trống mặc định. Giá trị phải lớn hơn 0 và có tối đa hai chữ số thập phân. Xóa giá trị sẽ tắt gợi ý cho vị trí bài đó.
2. Gợi ý dùng buổi đã lưu gần nhất của cùng người tập và cùng vị trí bài trong giáo án. Một buổi mới hơn đã mở bài nhưng tập thiếu hiệp vẫn được coi là buổi gần nhất. Các hiệp thêm hoặc sao chép ngoài kế hoạch được bỏ qua. Với bản ghi cũ, số thứ tự hiệp được dùng để đối chiếu với số hiệp trong giáo án hiện tại.
3. Gợi ý áp dụng cho bài có ngưỡng rep dưới lớn hơn 0. Buổi trước phải hoàn thành đủ các hiệp kế hoạch ở cùng một mức tạ dương, với mỗi hiệp đạt ít nhất ngưỡng rep dưới. Nếu tất cả đạt ngưỡng trên, đề xuất cộng bước tăng tạ, làm tròn tới hai chữ số thập phân và đưa rep của từng hiệp về ngưỡng dưới. Nếu còn hiệp dưới ngưỡng trên, đề xuất giữ tạ và tăng 1 rep cho từng hiệp đó, tối đa bằng ngưỡng trên.
4. Thẻ bài tập hiển thị mức tạ, rep theo từng hiệp, lý do và nút **Áp dụng gợi ý**. Khi mở buổi, set vẫn được điền theo luồng hiện tại. Nút chỉ có hiệu lực khi còn đủ các hiệp kế hoạch và tất cả đang ở trạng thái chưa hoàn thành. Nút áp dụng cho các hiệp kế hoạch của bài đang mở. Sau khi áp dụng, người tập vẫn chỉnh được các giá trị như bình thường.
5. Bước tăng tạ và thông tin phân biệt hiệp thêm đi cùng dữ liệu local và bản sao lưu JSON. Bản sao lưu cũ vẫn mở được với gợi ý tắt mặc định. Tính năng thuộc tracker cá nhân. Luồng PT, học viên và Supabase nằm ngoài phạm vi bản này.

## Tiêu chí nghiệm thu

| Mã  | Tình huống                                                                            | Kết quả mong đợi                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC1 | Điền bước tăng `2,5 kg`, lưu rồi mở lại Lịch Trình                                    | Giá trị được giữ. Có thể xóa để tắt. Giá trị âm, 0 hoặc quá hai số thập phân bị từ chối.                                                                        |
| TC2 | Mục tiêu 3 hiệp × 8–12, buổi trước 30 kg × 12/12/12, bước tăng 2,5 kg                 | Gợi ý 32,5 kg × 8/8/8. Trước khi bấm áp dụng, 3 hiệp vẫn là 30 kg × 12/12/12.                                                                                   |
| TC3 | Cùng mục tiêu, buổi trước 30 kg × 12/11/10                                            | Gợi ý 30 kg × 12/12/11.                                                                                                                                         |
| TC4 | Bài mới, gợi ý tắt, buổi trước thiếu hiệp, có hiệp dưới 8, khác mức tạ hoặc tạ bằng 0 | Không hiện gợi ý. Một buổi cũ hơn đạt đủ rep không thay thế buổi gần nhất bị thiếu hiệp.                                                                        |
| TC5 | Cùng bài có ở ngày khác hoặc có hiệp thêm và sao chép                                 | Gợi ý dùng đúng vị trí bài. Hiệp thêm không bù cho hiệp kế hoạch bị thiếu.                                                                                      |
| TC6 | Bấm áp dụng, tải lại trang hoặc thử áp dụng lần nữa                                   | Chỉ các hiệp kế hoạch của bài đang mở nhận giá trị đề xuất. Các hiệp thêm, lịch sử và giáo án giữ dữ liệu cũ. Tải lại vẫn giữ số đã áp dụng và không thêm hiệp. |
| TC7 | Đã hoàn thành hoặc đã xóa một hiệp kế hoạch của bài đang mở                           | Gợi ý không thể áp dụng. Các hiệp đã ghi giữ nguyên.                                                                                                            |
| TC8 | Xuất và nhập lại backup mới hoặc nhập backup cũ                                       | Backup mới giữ bước tăng tạ và thông tin hiệp thêm. Backup cũ vẫn hợp lệ khi thiếu các trường mới.                                                              |
| TC9 | Mở màn hình tập cá nhân và chạy kiểm thử hồi quy                                      | Thẻ bài có lý do và nút áp dụng khi đủ điều kiện. Lập giáo án, ghi hiệp, lưu buổi, đồng hồ nghỉ và kiểm tra kiểu dữ liệu đều đạt.                               |

## Kết quả kiểm thử

- TC1–TC8 được kiểm tra qua các bài test của store và sao lưu. Hai ví dụ trong TC2 và TC3 đều cho đúng tạ và rep.
- Trên Brave, mình nhập bản sao lưu mẫu vào một phiên tracker chạy ở cổng riêng. Màn hình vẫn điền 30 kg × 12/12/12 trước khi áp dụng. Sau khi bấm **Áp dụng gợi ý**, cả ba hiệp hiển thị 32,5 kg × 8 và giữ đúng giá trị sau khi tải lại. Kiểm tra này xác nhận TC2, TC6 và phần giao diện của TC9.
- `pnpm test` đạt 173 bài test. `pnpm run typecheck` và `pnpm lint` đều đạt.
