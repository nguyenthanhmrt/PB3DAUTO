# Phòng Kỹ Thuật Phần Mềm 3D v4.0

- **Truy cập trực tuyến (GitHub Pages):** https://nguyenthanhmrt.github.io/PB3DAUTO/
- **Mã nguồn GitHub:** https://github.com/nguyenthanhmrt/PB3DAUTO

Ứng dụng web trực quan hóa **Tòa Nhà Kỹ Thuật Phần Mềm AI 3D hiện đại (`AI Tech HQ`)** với **8 AI Agents chuyên trách tiếng Việt** thực thi quy trình bàn giao phần mềm Android & Windows 8 bước (`1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 8` kèm vòng lặp tự sửa `7 -> 6`).

## Tính năng chính
- **Tòa nhà AI Tech HQ 3D chân thực (`@react-three/fiber`, `@react-three/drei`):** Sảnh kính 2 tầng, 8 phòng ban tương tác có cửa trượt kính mở tự động và ánh sáng theo trạng thái phòng, **Quản Lý AI 3D** tuần tra giám sát ngoài đời thực, vật liệu PBR kiến trúc (`architecturalTextures`), chiếu sáng ACES Filmic, hồ cảnh quan và cụm đô thị 280x280m.
- **Góc nhìn Vệ Tinh -> Tòa Nhà (`Zoom Vệ Tinh`):** Chuyển cảnh điện ảnh 2 pha từ quỹ đạo vệ tinh lao thẳng xuống tòa nhà (`Toàn Cảnh Từ Trên`, `Tòa Nhà 3D`, `Quỹ Đạo Vệ Tinh`, `Tổng Thể 360°`, `Trục Dữ Liệu`) và click trực tiếp từng phòng ban để xem chi tiết / triệu hồi quản lý.
- **Quy trình SDLC 8 bước & Luồng Telemetry trực tiếp:**
  `1. Ý Tưởng -> 2. Biên Tập -> 3. Kiến Trúc Lõi -> 4. Giao Diện -> 5. Hợp Nhất -> 6. Antigravity Auto-Code -> 7. Kiểm Thử QA -> 8. GitHub`, hiển thị log thời gian thực, tiến trình, % hoàn thành mượt và ước tính thời gian (ETA) thích ứng.
- **Chuyển đổi AI Provider tại runtime:** Hỗ trợ `Simulation` (mặc định), `Gemini API` (`generateContent`), và `Local Ollama` (`/api/chat` + `/api/tags`) kèm fallback tự động.
- **Lịch sử phiên & Xuất báo cáo:** Lưu tự động vào `localStorage`, xuất `ANTIGRAVITY_HANDOFF.md`, Markdown (`.md`), JSON đã lọc secret (`.json`), và In/PDF.

## Khả năng chạy Online vs Local Bridge

| Chế độ | Hoạt động trực tuyến (GitHub Pages) | Cần Local Bridge (`scripts/cit-voice-bridge.js`) |
| --- | --- | --- |
| Tham quan 3D, Zoom Vệ Tinh, click 8 phòng ban, Quản lý 3D | Có | Không |
| Simulation Pipeline, Telemetry %, ETA, Log trực tiếp | Có | Không |
| Gemini API (nhập API key trên trình duyệt) & Xuất `.md`/`.json`/PDF | Có | Không |
| Web Speech API TTS dự phòng trên trình duyệt | Có | Không |
| Tự mở Antigravity IDE (`agy.exe`), xuất dự án ra ổ đĩa, Auto-QA & Commit GitHub cục bộ, CIT Voice Bridge | Cần máy Windows cục bộ | **Có** |

## Khởi chạy cục bộ (Full Local Automation)

### 1. Cài đặt phụ thuộc
```powershell
npm install
```

### 2. Chạy Cầu nối Local Bridge (Terminal 1)
```powershell
node scripts/cit-voice-bridge.js
```

### 3. Chạy ứng dụng 3D (Terminal 2)
```powershell
npm run dev
```

Ứng dụng chạy mặc định tại `http://localhost:5174`. Hoặc chạy trực tiếp tệp [start-department.bat](start-department.bat) trên Windows.
