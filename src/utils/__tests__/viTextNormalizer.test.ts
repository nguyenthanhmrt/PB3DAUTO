import { describe, expect, it } from 'vitest';
import {
  chunkVietnameseText,
  normalizeVietnameseForTTS,
  prepareSpeechChunks,
} from '../viTextNormalizer';

describe('viTextNormalizer', () => {
  it('replaces fenced code blocks and strips markdown/inline code/URLs', () => {
    const input = [
      '### Báo cáo kỹ thuật',
      'Tham khảo [tài liệu](https://example.com/docs) và https://foo.bar/test.',
      'Dùng hàm `syncData()` để đồng bộ.',
      '```ts',
      'const secret = 123;',
      '```',
      '**Hoàn tất** kiểm tra.',
    ].join('\n');

    const out = normalizeVietnameseForTTS(input);
    expect(out).toContain('(đã đính kèm đoạn mã kỹ thuật trong báo cáo)');
    expect(out).not.toContain('```');
    expect(out).not.toContain('const secret');
    expect(out).not.toContain('https://');
    expect(out).not.toContain('**');
    expect(out).not.toContain('###');
    expect(out).not.toContain('`');
    expect(out).toContain('tài liệu');
    expect(out).toContain('syncData()');
  });

  it('expands IT and business acronyms accurately without corrupting Vietnamese word "ai"', () => {
    const input =
      'Không ai bỏ qua AI, API, UI/UX, QA, Git, GitHub, JSON, SQL, KPI, ROI trên Windows và Android.';
    const out = normalizeVietnameseForTTS(input);

    expect(out).toContain('Không ai bỏ qua A I');
    expect(out).toContain('A P I');
    expect(out).toContain('U I, U X');
    expect(out).toContain('Q A');
    expect(out).toContain('Gít, Gít Húp');
    expect(out).toContain('J-son');
    expect(out).toContain('S Q L');
    expect(out).toContain('K P I');
    expect(out).toContain('R O I');
    expect(out).toContain('Win-đâu');
    expect(out).toContain('An-đrôi');
  });

  it('normalizes dates, decimals, percentages, currencies, arrows, and ampersands', () => {
    const input =
      'Ngày 26/11/2026: Tỷ lệ đạt 85,5%, chi phí $100 và 50000 VNĐ, luồng A -> B => C & D.';
    const out = normalizeVietnameseForTTS(input);

    expect(out).toContain('ngày 26 tháng 11 năm 2026');
    expect(out).toContain('85 phẩy 5 phần trăm');
    expect(out).toContain('100 đô la');
    expect(out).toContain('50000 đồng');
    expect(out).toContain('A chuyển sang B chuyển sang C và D');
  });

  it('chunks long Vietnamese text into segments <= 180 chars', () => {
    const longSentence =
      'Hệ thống điều phối bảy tác nhân trí tuệ nhân tạo đang thực thi đồng thời nhiều quy trình phần mềm cho nền tảng di động và máy tính để bàn, đảm bảo hiệu năng cao, không gián đoạn giao diện ba chiều, đồng thời chuẩn hóa toàn bộ báo cáo kỹ thuật và phát âm tiếng Việt tự nhiên qua cầu nối âm thanh cục bộ.';
    const chunks = chunkVietnameseText(normalizeVietnameseForTTS(longSentence), 180);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(180);
      expect(chunk.length).toBeGreaterThan(0);
    }
  });

  it('prepends spoken prefix and respects max chunk size', () => {
    const chunks = prepareSpeechChunks(
      'Đã hoàn thành phát hành mã nguồn lên GitHub với tỷ lệ 99,5%.',
      'Quản Lý Phát Hành GitHub thông báo: ',
      180,
    );
    expect(chunks.length).toBeGreaterThanOrEqual(1);
    expect(chunks[0]).toContain('Quản Lý Phát Hành Gít Húp thông báo');
    expect(chunks[0]).toContain('99 phẩy 5 phần trăm');
  });
});
