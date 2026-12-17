# FB16 · Kế hoạch triển khai bản nháp giáo án

> Thực hiện tuần tự bằng `executing-plans`. Mỗi bước có kiểm tra riêng trước khi chuyển tiếp.

**Mục tiêu** — Từ số buổi, mục tiêu và dụng cụ, người tập nhận lịch có tên từng buổi, đổi được bài và số hiệp/lần trước khi lưu. Khi mở lại hoặc bắt đầu tập, giáo án phải giống bản vừa duyệt.

**Kiến trúc** — Hàm thuần tạo mẫu từ danh mục đang bật. React giữ bản nháp riêng cho lần tạo, trình chỉnh sửa giáo án hiển thị từng buổi. Zustand kiểm tra lại rồi ghi danh sách chương trình, ngày và bài bằng một lần cập nhật. Dùng đồng bộ tracker hiện hành.

**Nền tảng** — Node 22, TypeScript, React 19, Zustand, Vitest và Playwright Chromium.

**Yêu cầu gốc** — `docs/codex/FEEDBACK_PLAN.md` mục FB16, `AGENTS.md`, nhánh local `codex/fb16-starter-plan-draft` từ `1d9628e`. Không phụ thuộc FB15 hay FB17.

## Giới hạn

- Chỉ tạo gợi ý mới. Không tính lại giáo án cũ, thay dữ liệu lịch sử, đổi cách gợi ý tạ hay sửa buổi đang tập.
- Giao diện tiếng Việt có dấu. Không thêm thư viện, API, chi phí, thay đổi định dạng sao lưu hay migration. Không merge, push hoặc triển khai.
- Bản nháp chưa lưu chỉ tồn tại ở màn tạo. Nêu rõ giới hạn khi rời trang. Khi đã lưu, giữ nguyên đồng bộ và xử lý ngoại tuyến hiện có. Không tuyên bố đã đồng bộ ngay khi ghi local.

## Điểm cần rà soát

1. Lưu từ ba tùy chọn sẽ dựng lại mẫu và mất bài đã đổi. Store phải nhận toàn bộ bản nháp và lưu từng bài chính xác.
2. Bài ghi là trọng lượng cơ thể vẫn có thể cần xà. Chỉ dùng danh sách ID theo động tác và dụng cụ đã đối chiếu. Không dùng bài tính theo giây.
3. Bài bị ẩn sau khi mở mẫu hoặc trùng trong ngày phải bị từ chối trước khi ghi. Giữ bản nháp để sửa và thử lại.
4. Số hiệp quá lớn làm trình duyệt tạo quá nhiều dòng. Áp dụng riêng cho mẫu 1–20 hiệp, 1–100 lần, nguyên, cận dưới không vượt cận trên. Không đổi quy tắc của giáo án cũ.
5. Không để thao tác lặp tạo hai lịch. Khi có buổi dở, giữ buổi cũ, cho lưu riêng và khóa bắt đầu mới.

## Quyết định sản phẩm

| Phương án                 | Ưu điểm                                                                                 | Đánh đổi và quyết định                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Mẫu có quy tắc            | Cùng đầu vào và danh mục cho cùng kết quả. Kiểm tra được cả 36 tổ hợp, dùng ngoại tuyến | Cần biên soạn và kiểm tra danh mục. Chọn cho MVP                                            |
| AI tạo toàn bộ            | Hiểu yêu cầu tự do, nhiều biến thể                                                      | Rủi ro bịa bài, sai dụng cụ, khó lặp lại, có độ trễ, chi phí và vấn đề riêng tư. Không chọn |
| Mẫu trước, AI đề xuất sửa | Người tập xem được từng thay đổi, có thể dùng lịch gốc khi dịch vụ lỗi                  | Cần đồng ý riêng, bộ kiểm tra, giới hạn chi phí và giao diện so sánh. Để sau                |

Nếu phát triển AI, mặc định tắt. Chỉ khi người dùng bật và đồng ý mới gửi tối thiểu các ràng buộc và ID ứng viên. Không gửi tên, hồ sơ sức khỏe, lịch sử hoặc ảnh. Dự kiến nhận một danh sách thao tác có phiên bản, ví dụ `{"version":1,"changes":[{"op":"replaceExercise","day":0,"slot":0,"from":"ex-leg-press","to":"ex-squat"}]}` hoặc `swapDays` với hai chỉ số hợp lệ. Kiểm tra schema đóng, khớp bản gốc, ID có thật, bài đang bật, nhóm động tác, dụng cụ, số buổi, thứ tự và giới hạn số lần. Bỏ toàn bộ gợi ý nếu sai hoặc lỗi mạng. Hiện trước/sau, áp dụng vào nháp khi người dùng xác nhận, vẫn cần thao tác lưu. Không đưa ra tư vấn y tế. FB16 không tích hợp AI.

## Luồng điện thoại

Tập luyện → Lịch trình → Gợi ý giáo án → chọn 2–5 buổi, mục tiêu, dụng cụ → Xem gợi ý → xem từng buổi → tùy chọn Đổi bài hoặc chỉnh hiệp và dải số lần → Lưu giáo án hoặc Lưu và bắt đầu buổi 1.

- Mặc định 3 buổi, mục tiêu hồ sơ hoặc Duy trì thể lực và phòng gym. Tối đa 4 lần chạm từ form đến bản nháp nếu thay cả ba lựa chọn. Vùng chạm chính ít nhất 44 px.
- Mở sẵn buổi đầu, các buổi sau thu gọn. Thay đổi chỉ tác động một vị trí. Giữ các số đã chỉnh khi đổi bài, cho chọn lại bài gốc. Đổi điều kiện tạo mẫu hoặc thoát sang tạo tay phải bảo vệ phần đã chỉnh. Không âm thầm đặt lại số lỗi.
- Chỉ cho dùng dụng cụ đã chọn. Khi không đủ bài, chỉ cách đổi lựa chọn hoặc tạo thủ công. Khi không có bài thay thế, vẫn sửa được số hiệp và số lần.
- Giữ giáo án xoay vòng. Lưu tạo giáo án cá nhân mới đang dùng. Lưu và tập bắt đầu đúng buổi đầu trong lịch vừa ghi. Kế hoạch không đặt mục tiêu tạ.

## Các bước và kiểm thử

### 1. Bộ mẫu và lựa chọn tương đương

- [x] Mở rộng `tests/unit/workout/starter-plan.test.ts`. Với 4 tần suất × 3 mục tiêu × 3 loại dụng cụ, kiểm tra tên, thứ tự, không trùng, bài hợp lệ và mức hiệp/lần khác nhau trong buổi. Thử danh mục trống, ẩn bài đầu, không còn bài thay thế, ngoại lệ thiếu nhãn dụng cụ.
- [x] Chạy `npm test -- starter-plan` và xác nhận thất bại ở hành vi mới.
- [x] Trong `src/features/workout/model/starter-plan.ts`, giữ `suggestStarterPlan(preferences, catalog): StarterPlan | null`. Lưu lựa chọn ban đầu và mỗi vị trí gồm động tác, bài, hiệp, số lần tối thiểu/tối đa và thời gian nghỉ. Nhóm bài chính, bổ trợ, thân giữa có mức riêng theo mục tiêu. Dùng mẫu toàn thân cho 2–3 buổi và trên/dưới cho 4–5 buổi. Không ép bài kéo dùng xà cho người không có dụng cụ. Dùng chung bộ lọc khi tạo, đổi và xác minh.
- [x] Chạy lại test mẫu, kiểm tra không có bài ngoài danh mục đã duyệt.

### 2. Lưu đúng bản nháp

- [x] Trong cùng tệp test, đổi bài đầu, sửa thành 4 hiệp × 6–9, kiểm tra giáo án cũ, dữ liệu qua `createBackupPayload` và `validateImportPayload`, số hiệp thực khi bắt đầu. Thử sai số, bài trùng, sai dụng cụ và bài vừa bị ẩn. Kiểm tra store không đổi khi thất bại.
- [x] Chạy lại test để thấy lỗi trước khi đổi luồng ghi.
- [x] Trong `src/features/workout/model/workout-slice.ts`, đổi `createStarterProgram(plan: StarterPlan)` giữ kết quả `{programId, firstDayId} | undefined`. Kiểm tra toàn bộ bản nháp với danh mục hiện tại. Chỉ ghi trường đã có trong WorkoutExercise, sinh ID lưu mới và dùng một lần set. Không đưa dữ liệu tạm vào payload.
- [x] Chạy lại test, xác nhận bản sao lưu hợp lệ và buổi đang tập không bị thay.

### 3. Chỉnh tại chỗ, kiểm tra từ giao diện

- [x] Thêm `tests/e2e/starter-plan.spec.ts` dùng mockTracker. Chạy `npm run test:e2e -- tests/e2e/starter-plan.spec.ts` trước khi làm UI. Xác nhận luồng mới chưa hoạt động.
- [x] Sửa `src/features/workout/ui/StarterPlanForm.tsx`, `TrackerProgramEditor.tsx`, `ProgramEditor.tsx` và thêm `StarterPlanEditor.tsx` cùng thư mục. Dùng lại khung từng ngày của trình chỉnh sửa. Đổi bài bằng lựa chọn có nhãn. Nháp lỗi chặn cả hai nút lưu và chỉ rõ vị trí. Chặn bấm lặp, bảo vệ phần đã sửa và xử lý buổi dở.
- [x] Trên màn cảm ứng giả lập, kiểm tra 3 buổi, sửa bài, sửa số, lỗi và sửa lại, không ghi trước khi lưu, tải lại, bắt đầu từ lịch và xác nhận số hiệp. Kiểm tra lưu và tập ngay, luồng thủ công và chiều rộng không tràn.
- [x] Chạy lại Playwright theo tệp và rà giao diện. Chạy `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, Prettier trên tệp đã đổi và `git diff --check`. Chỉ commit tệp FB16 và xác nhận nhánh local, SHA, trạng thái Git.

## Kết quả kiểm tra tại máy ngày 17/12/2026

- Node 22.23.5. Lint, TypeScript, 317 kiểm thử đơn vị trong 27 tệp, build và 56 ca Playwright đều đạt. Đã kiểm tra định dạng các tệp FB16.
- Mẫu được kiểm tra với cả 36 tổ hợp. Đổi bài sang Plie Dumbbell Squat, đặt 4 hiệp × 6–9 lần, lưu, tải lại rồi bắt đầu buổi đầu cho đúng 4 hiệp. Bài có lịch sử giữ gợi ý tạ và số lần của lần tập trước, tách riêng với dải mục tiêu mới.
- Đã thử cả lưu và tập ngay, nhấn lặp, từ chối bỏ nháp, thiếu bài phù hợp, mất kết nối và thử lại, cùng luồng tự tạo. Các ca dùng Chromium và API giả lập ở máy. Chưa thử trên điện thoại vật lý hoặc Supabase thật.
- Khi đang tập, ứng dụng hiện có ưu tiên màn buổi dở. Kiểm tra ở store cho thấy lưu giáo án không thay thế buổi dở. Bản nháp chưa lưu chỉ có trong màn tạo. Nhánh chỉ lưu tại máy.
