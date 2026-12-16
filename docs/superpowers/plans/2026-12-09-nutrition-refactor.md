# Kế hoạch refactor màn Dinh dưỡng

## Mục tiêu

Mở `/nutrition`, người dùng thấy bữa kế tiếp, món cần ăn và số gam cần cân. Khi lịch thay đổi, họ có thể dời, chia hoặc gộp phần meal prep, đổi món và ghi lượng thực ăn. Báo cáo ngày phân biệt số đã ăn với phần dự kiến và dữ liệu chưa ghi.

## Kiến trúc đề xuất

- Giữ feature trong `src/features/nutrition`. Tách nghiệp vụ khẩu phần khỏi các component React. Dùng mô hình này cho màn Dinh dưỡng, Tổng quan và Tiến độ.
- Đọc danh mục 75 mục từ `food_catalog` bằng TanStack Query. Giữ thực phẩm tùy chỉnh trong dữ liệu cá nhân. Danh mục chung có đường đọc riêng và được tra cứu cùng món tùy chỉnh khi chọn món.
- Kế hoạch, nhật ký và mục tiêu theo ngày dùng `personal_tracker_states` trên Supabase. Zustand giữ bản đang chỉnh. Tái dùng bộ đồng bộ có `revision`, bản nháp và xử lý xung đột. Một thao tác dời hoặc tách phần được lưu trong một lần cập nhật tracker, kể cả khi chạm hai ngày.
- Tiếp tục dùng route `/nutrition` và giao diện của GYM. Bản đầu tự hiển thị khẩu phần từ số gam đã chốt trong meal mẫu. Tính lại gram theo mục tiêu là bước tiếp theo sau khi có dữ liệu sử dụng và quy tắc phân bổ cho từng bữa.

## Mô hình nghiệp vụ

| Dữ liệu          | Nội dung                                                                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mẫu bữa          | Giờ dự kiến, danh sách thực phẩm và gam mẫu. Có thể tạo ba phần giống nhau hoặc mỗi phần khác nhau.                                                                                                 |
| Khẩu phần đã tạo | Từng món có ID ổn định, ngày tạo, số gam ban đầu và giá trị trên 100 g đã dùng khi lập kế hoạch. Ghi rõ trạng thái thực phẩm theo mục trong danh mục.                                               |
| Phân bổ vào bữa  | Phần gam đang dự kiến ăn, tham chiếu đến món trong khẩu phần và bữa đích. Một món có thể được chia cho nhiều bữa. Dùng ID của phần gốc để theo dõi khi dời hoặc gộp.                                |
| Nhật ký thực ăn  | ID giao dịch xác nhận, bữa, ngày thực ăn, số gam đã ăn, tên món và kcal, protein, carb, fat tại lúc ghi. Liên kết đến phần meal prep nếu lấy từ phần đó. Giữ nhật ký cũ có lượng gam chưa xác định. |
| Mục tiêu ngày    | Kcal và macro đã áp dụng cho ngày đó. Khi chưa đặt mục tiêu, giao diện vẫn hiện đã ăn và dự kiến.                                                                                                   |

### Quy tắc tính

- Dinh dưỡng theo gam bằng số liệu trên 100 g nhân với gam chia 100. Làm tròn khi hiển thị. Nhập gam với tối đa một chữ số thập phân và dùng đơn vị phần mười gam khi kiểm tra lượng còn có thể phân bổ.
- **Đã ăn** là tổng nhật ký xác nhận theo ngày thực ăn. **Còn so với mục tiêu** là mục tiêu ngày trừ tổng đã ăn. Số âm được hiển thị thành mức vượt. **Dự kiến cuối ngày** là đã ăn cộng các phân bổ còn dự định ăn trong ngày.
- Với mỗi món trong một phần chuẩn bị, tổng gram đã ăn, đã bỏ hoặc thiếu, đang được phân bổ và chưa được xếp lịch phải bằng số gam ban đầu. Dời, chia và gộp thay đổi phân bổ. Xác nhận ăn chuyển phần gam tương ứng từ lịch dự kiến sang nhật ký. Đổi món thay một phân bổ bằng phần đã chọn mới.
- Ăn một phần thì xử lý riêng từng món. Chọn để phần còn lại ở bữa hiện tại, dời sang bữa khác hoặc ghi bỏ phần dư. Nếu ăn thêm lấy từ khẩu phần đã chuẩn bị, trừ đúng lượng của phần đó. Món phát sinh được ghi riêng.
- Khi người dùng đánh dấu thiếu hoặc bỏ, giảm phần dự kiến của ngày. Qua ngày còn phần chưa được giải quyết thì hiển thị **Chưa ghi**. Cho phép ghi bù theo ngày thực ăn trong múi giờ Việt Nam. Ngày có bữa chưa ghi được đánh dấu chưa đầy đủ trong báo cáo.
- Các chỉ số chưa biết của món chỉ có nhãn kcal được biểu diễn riêng theo từng chỉ số. Số đo ước tính có nhãn **Ước tính**. Tổng một phần có nhãn thiếu dữ liệu, và phần “còn so với mục tiêu” tương ứng chỉ hiện khi đủ dữ liệu.
- Nếu còn bữa chưa ghi nhưng các món đã ghi có đủ số liệu, hiển thị phần chênh kèm nhãn **Theo lượng đã ghi**.
- Giữ snapshot macro đã ghi để tra cứu lịch sử. Khi sửa số gam, tính từ snapshot của dòng ăn đó. Khi người dùng đổi thực phẩm, lấy snapshot mới cho dòng đã sửa.

## Trình tự triển khai

### 1. Khóa tương thích dữ liệu và đọc danh mục

**Tệp dự kiến** `src/features/tracker/model/data-management.ts`, `tracker-store.ts`, `types.ts`, `src/features/tracker/api/personal-tracker.ts`, `src/shared/api/database.types.ts`, `src/features/nutrition/api/food-catalog.ts`, `supabase/011_personal_tracker_backup_v2.sql`.

- [ ] Viết fixture backup v1 có bữa `MISSED`, bữa đã ăn và món tự tạo. Kiểm tra nâng lên v2 giữ đủ ID, giờ ghi và macro của từng dòng. Bữa `MISSED` đã được app tạo tự động được diễn giải thành **Chưa ghi**, còn dòng lịch sử thiếu gam vẫn có số gam chưa xác định.
- [ ] Thêm migration cho phép envelope v1 và v2. Kiểm tra giới hạn 10 MiB, điều kiện cấu trúc backup, RLS theo chủ tài khoản và cập nhật theo revision bằng fixture trong `tests/database/`. Áp dụng migration trước khi phát hành client ghi v2.
- [ ] Cho client mới đọc v1 và v2. Chuyển đổi v1 khi đọc, lưu v2 khi ghi. Kiểm tra export rồi import v2 và kiểm tra một tab cũ đang giữ revision trước chuyển đổi đi vào luồng xung đột sau lần ghi v2.
- [ ] Thêm `foodCatalogQuery()` cho màn Dinh dưỡng. Tra theo tên tiếng Việt và chọn đúng bản sống, chín, có da hoặc bỏ da. Kiểm tra thêm món từ catalog sau khi đăng nhập và tải lại trang. Danh mục lỗi có trạng thái thử lại, các bữa đã lưu vẫn dùng snapshot đã có.

**Mốc đạt** Đọc được backup cũ, chọn được đúng dòng thực phẩm và ghi lại snapshot qua cơ chế đồng bộ của tracker.

### 2. Tạo kế hoạch ngày và xử lý phần ăn

**Tệp dự kiến** `src/features/nutrition/model/meal-planning.ts`, `nutrition-slice.ts`, `tests/unit/nutrition/meal-planning.test.ts` và `tests/unit/tracker/tracker-sync.test.ts`.

- [ ] Tách `buildDailyPlan(date, templates, goal)` để tạo lịch và phân bổ ban đầu một lần cho ngày. Chỉnh mẫu áp dụng cho các ngày tạo sau. Mở lại ngày cũ đọc đúng lịch và mục tiêu đã lưu.
- [ ] Tách `applyMealAction(state, action)` để xác nhận, dời nguyên phần, chia theo từng món, gộp, bỏ, đánh dấu thiếu, ăn thay và ăn thêm. Khi dời sang ngày khác, chọn thêm vào hay thay một phần đã dự kiến ở ngày đích. Cập nhật cả bữa nguồn và đích trong cùng một lần lưu.
- [ ] Mỗi lần xác nhận có ID ổn định cho việc bấm lại hoặc thử gửi lại. Kiểm tra dời hoặc sửa số gam vượt phần còn lại bị chặn, xác nhận lặp chỉ tạo một bộ nhật ký, và chỉnh lượng ăn trả lại hoặc trừ đúng lượng khỏi phần liên quan.
- [ ] Viết fixture ba phần, mỗi phần 600 kcal, 40 g protein. Dời phần sáng xuống trưa cho dự kiến 1.200 kcal trưa và 600 kcal tối. Thiếu một phần cho dự kiến ngày 1.200 kcal và 80 g protein. Kiểm tra dời, chia và gộp khi chưa ăn đều cho tổng đã ăn bằng 0.

**Mốc đạt** Chạy được một ngày 3 phần theo đúng lịch hoặc lệch lịch mà từng gam chỉ được phân bổ và ghi nhận một lần.

### 3. Refactor giao diện để dùng hằng ngày

**Tệp dự kiến** `src/features/nutrition/ui/TrackerNutrition.tsx`, `Nutrition.tsx`, `MealCard.tsx`, `MealEditor.tsx` và `MealTemplateEditor.tsx`.

- [ ] Tạo luồng thiết lập mẫu. Chọn giờ, chọn món từ catalog hoặc món tùy chỉnh, nhập gam, xem tổng bữa. Cho áp dụng bộ ba phần mẫu vào ngày đang xem.
- [ ] Đưa thẻ **Bữa kế tiếp** lên đầu màn hình. Mỗi dòng hiện tên món, trạng thái sống hoặc chín khi có, và số gam. Hiện nút **Ăn đúng kế hoạch** và **Điều chỉnh**. Giữ thao tác xem theo ngày và ghi nước trong màn hình hiện tại.
- [ ] Trong **Điều chỉnh**, hiện **Sửa lượng**, **Dời**, **Chia**, **Gộp**, **Bỏ bữa**, **Ăn thay** và **Ăn thêm** theo tình trạng bữa. Trước khi lưu, hiện phần còn lại và dự kiến ngày tương ứng. Dời sang ngày khác hiện ngày nguồn và đích rõ ràng.
- [ ] Rà trên điện thoại. Người dùng xác nhận một chạm khi ăn đúng bữa, sửa được từng món trong một lượt, và tìm lại bữa chưa ghi để điền bù.

**Mốc đạt** Mở app biết ngay ăn món gì, cân bao nhiêu và có thể ghi đúng khi lịch đổi.

### 4. Hoàn thiện báo cáo và tình huống ghi thiếu

**Tệp dự kiến** `src/features/nutrition/model/nutrition-summary.ts`, `src/features/tracker/model/analytics.ts`, `src/features/overview/ui/TrackerOverview.tsx`, `src/features/progress/ui/Progress.tsx` và `tests/unit/nutrition/nutrition-summary.test.ts`.

- [ ] Dùng `summarizeNutritionDay(date, state)` cho tổng đã ăn, phần chênh và dự kiến. Tái dùng phần tổng hợp nhật ký thực ăn cho Tổng quan và Tiến độ để các màn cùng tính một cách.
- [ ] Hiển thị **Chưa ghi**, **Bỏ bữa** và **Đã ăn một phần**. Cho ghi bù và sửa ngày thực ăn. Kiểm tra bữa gần nửa đêm theo múi giờ Việt Nam, và kiểm tra hai ngày cùng cập nhật khi người dùng đổi ngày của một dòng đã ghi.
- [ ] Thêm ghi nhanh món ngoài theo giá trị biết được. Ví dụ món có 450 kcal và 25 g protein, chưa biết carb và fat. Báo cáo cộng 450 kcal và 25 g protein, đồng thời hiển thị carb và fat chưa đầy đủ.
- [ ] Kiểm tra mục tiêu lịch sử theo ngày, nhãn ước tính và nút sửa lượng sau khi đã đồng bộ. Cập nhật quy tắc nghiệp vụ về bữa chưa xác nhận trong `docs/product-rules.md`.

**Mốc đạt** Màn Dinh dưỡng, Tổng quan và Tiến độ khớp nhau về lượng đã ăn. Báo cáo cho thấy khi nào nhật ký còn thiếu.

## Kiểm thử trước khi phát hành

- [ ] Chạy `npm test`, `npm run lint`, `npm run typecheck` và `npm run build`. Chạy các bài kiểm tra SQL của CI trên Postgres tạm.
- [ ] Đặt bài E2E trong `tests/e2e/` theo quy ước repo. Đi qua luồng tạo ba hộp → dời bữa sáng → chia một phần → ăn ngoài thay bữa → sửa bữa ngày hôm trước → tải lại trang. Đối chiếu số gam, kcal, protein, carb và fat sau từng bước.
- [ ] Dùng hai tab cùng tài khoản để tạo xung đột revision và ngắt mạng giữa lúc lưu. Xác nhận app giữ bản nháp, báo trạng thái lưu rõ ràng và khôi phục mà mỗi lần xác nhận chỉ được ghi một lần.
- [ ] Duyệt với snapshot v1 đại diện trước khi phát hành. Kiểm tra dữ liệu tập luyện, cân nặng và nhật ký dinh dưỡng cũ sau chu kỳ tải, chỉnh một bữa, lưu và mở lại.

## Hạng mục sau bản đầu

- **Nấu theo mẻ và quy đổi khẩu phần.** Lưu nguyên liệu, khối lượng ăn được của mẻ sau nấu và số gam từng hộp. Thêm quy đổi lát, quả hoặc gói khi có khối lượng tương ứng. Kiểm tra chia mẻ thành các hộp có trọng lượng khác nhau và tính đúng phần còn lại.
- **Gợi ý gram theo mục tiêu.** Đặt chỉ tiêu cho từng bữa và xác định món được thay đổi lượng. Hiện trước tổng sau điều chỉnh, phần macro còn lệch và yêu cầu xác nhận trước khi cập nhật. Kiểm tra trường hợp các món còn sẵn không đủ để đạt chỉ tiêu.
