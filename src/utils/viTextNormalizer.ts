const CODE_BLOCK_PLACEHOLDER = ' (đã đính kèm đoạn mã kỹ thuật trong báo cáo) ';

const CASE_SENSITIVE_ACRONYMS: ReadonlyArray<[RegExp, string]> = [
  [/(?<![\p{L}\p{N}_])AI(?![\p{L}\p{N}_])/gu, 'A I'],
  [/(?<![\p{L}\p{N}_])API(?![\p{L}\p{N}_])/gu, 'A P I'],
  [/(?<![\p{L}\p{N}_])UI(?![\p{L}\p{N}_])/gu, 'U I'],
  [/(?<![\p{L}\p{N}_])UX(?![\p{L}\p{N}_])/gu, 'U X'],
  [/(?<![\p{L}\p{N}_])QA(?![\p{L}\p{N}_])/gu, 'Q A'],
  [/(?<![\p{L}\p{N}_])SQL(?![\p{L}\p{N}_])/gu, 'S Q L'],
  [/(?<![\p{L}\p{N}_])KPI(?![\p{L}\p{N}_])/gu, 'K P I'],
  [/(?<![\p{L}\p{N}_])ROI(?![\p{L}\p{N}_])/gu, 'R O I'],
];

const CASE_INSENSITIVE_TERMS: ReadonlyArray<[RegExp, string]> = [
  [/(?<![\p{L}\p{N}_])GitHub(?![\p{L}\p{N}_])/giu, 'Gít Húp'],
  [/(?<![\p{L}\p{N}_])Git(?![\p{L}\p{N}_])/giu, 'Gít'],
  [/(?<![\p{L}\p{N}_])JSON(?![\p{L}\p{N}_])/giu, 'J-son'],
  [/(?<![\p{L}\p{N}_])Windows(?![\p{L}\p{N}_])/giu, 'Win-đâu'],
  [/(?<![\p{L}\p{N}_])Android(?![\p{L}\p{N}_])/giu, 'An-đrôi'],
];

/**
 * Chuẩn hóa văn bản Markdown kỹ thuật sang tiếng Việt tự nhiên cho bộ đọc TTS.
 */
export function normalizeVietnameseForTTS(rawText: string): string {
  if (!rawText || !rawText.trim()) {
    return '';
  }

  let text = rawText.replace(/\r\n/g, '\n');

  // 1. Thay thế các khối mã nguồn (fenced code blocks) trước khi xử lý Markdown/ký tự.
  text = text.replace(/```[\s\S]*?```/g, CODE_BLOCK_PLACEHOLDER);
  text = text.replace(/```[\s\S]*$/g, CODE_BLOCK_PLACEHOLDER);

  // 2. Loại bỏ ảnh Markdown và rút gọn liên kết Markdown, xóa URL thuần.
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  text = text.replace(/\[([^\]]+)\]\((?:https?:\/\/|mailto:|#)[^)]*\)/gi, '$1');
  text = text.replace(/https?:\/\/[^\s)>\]]+/gi, ' ');
  text = text.replace(/(?<![\p{L}\p{N}_])www\.[^\s)>\]]+/giu, ' ');

  // 3. Loại bỏ cú pháp Markdown (inline backticks, tiêu đề, bảng, dấu nhấn mạnh).
  text = text.replace(/`([^`\n]+)`/g, '$1');
  text = text.replace(/`/g, '');
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  text = text.replace(/^\s*[-*_]{3,}\s*$/gm, ' ');
  text = text.replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*$/gm, ' ');
  text = text.replace(/\|/g, ', ');
  text = text.replace(/^\s*>\s?/gm, '');
  text = text.replace(/^\s*[-*+]\s+/gm, '');
  text = text.replace(/(\*\*|__|~~|\*)/g, '');

  // 4. Chuẩn hóa ngày tháng (DD/MM/YYYY hoặc DD-MM-YYYY) trước quy tắc số/khoảng.
  text = text.replace(
    /(?<![\p{L}\p{N}])(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?![\p{L}\p{N}])/gu,
    (_m, d: string, m: string, y: string) =>
      `ngày ${Number.parseInt(d, 10)} tháng ${Number.parseInt(m, 10)} năm ${y}`,
  );

  // 5. Chuẩn hóa mũi tên và dấu &
  text = text.replace(/=>|->|→/g, ' chuyển sang ');
  text = text.replace(/&/g, ' và ');

  // 6. Chuẩn hóa đơn vị tiền tệ trước dấu thập phân: $100, $85.5, VNĐ, đ.
  text = text.replace(/\$\s*(\d+(?:[.,]\d+)?)/g, '$1 đô la');
  text = text.replace(/\$/g, ' đô la ');
  text = text.replace(/(?<![\p{L}\p{N}_])VNĐ(?![\p{L}\p{N}_])/giu, ' đồng');
  text = text.replace(/(?<![\p{L}\p{N}_])VND(?![\p{L}\p{N}_])/giu, ' đồng');
  text = text.replace(/(\d)\s*đ(?![\p{L}\p{N}_])/gu, '$1 đồng');

  // 7. Chuẩn hóa khoảng số (0-100, 1–3) và số thập phân (85,5 -> 85 phẩy 5).
  text = text.replace(/(\d+)\s*[–—-]\s*(\d+)/g, '$1 đến $2');
  text = text.replace(/(\d+),(\d+)/g, '$1 phẩy $2');
  text = text.replace(/(\d+)\.(\d{1,2})(?![\d.])/g, '$1 phẩy $2');

  // 8. Chuẩn hóa phần trăm (%) và dấu gạch chéo giữa từ.
  text = text.replace(/%/g, ' phần trăm');
  text = text.replace(/([\p{L}\p{N}])\/([\p{L}\p{N}])/gu, '$1, $2');

  // 9. Mở rộng từ viết tắt CNTT / kinh doanh sang cách phát âm tiếng Việt rõ ràng.
  for (const [pattern, replacement] of CASE_INSENSITIVE_TERMS) {
    text = text.replace(pattern, replacement);
  }
  for (const [pattern, replacement] of CASE_SENSITIVE_ACRONYMS) {
    text = text.replace(pattern, replacement);
  }

  // 10. Làm sạch xuống dòng và khoảng trắng thừa.
  text = text.replace(/\n+/g, '. ');
  text = text.replace(/\s*([,;:.!?])\s*/g, '$1 ');
  text = text.replace(/([.!?]\s*){2,}/g, '. ');
  text = text.replace(/\s{2,}/g, ' ').trim();
  text = text.replace(/^[.,;:\s]+/, '').trim();

  return text;
}

function splitAtWordBoundary(segment: string, maxChars: number): string[] {
  const words = segment.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        out.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        out.push(word.slice(i, i + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) out.push(current);
      current = word;
    }
  }

  if (current) {
    out.push(current);
  }
  return out;
}

/**
 * Tách văn bản đã chuẩn hóa thành các đoạn đọc tự nhiên <= 180 ký tự
 * theo ranh giới câu / mệnh đề để giảm độ trễ phát âm thanh đầu tiên.
 */
export function chunkVietnameseText(text: string, maxChars = 180): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentenceParts = clean
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const fineUnits: string[] = [];
  for (const sentence of sentenceParts) {
    if (sentence.length <= maxChars) {
      fineUnits.push(sentence);
      continue;
    }
    const clauseParts = sentence
      .split(/(?<=[;:,])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    for (const clause of clauseParts) {
      if (clause.length <= maxChars) {
        fineUnits.push(clause);
      } else {
        fineUnits.push(...splitAtWordBoundary(clause, maxChars));
      }
    }
  }

  const chunks: string[] = [];
  let buffer = '';

  for (const unit of fineUnits) {
    const candidate = buffer ? `${buffer} ${unit}` : unit;
    if (candidate.length <= maxChars) {
      buffer = candidate;
    } else {
      if (buffer) chunks.push(buffer);
      buffer = unit;
    }
  }

  if (buffer) {
    chunks.push(buffer);
  }

  return chunks;
}

export function prepareSpeechChunks(
  rawText: string,
  prefix = '',
  maxChars = 180,
): string[] {
  const combined = prefix ? `${prefix.trim()} ${rawText}` : rawText;
  const normalized = normalizeVietnameseForTTS(combined);
  return chunkVietnameseText(normalized, maxChars);
}
