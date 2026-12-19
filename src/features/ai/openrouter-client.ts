import { parseAiStructuredResponse } from "./ai-response-parser";
import type { AiConfig, AiStructuredResponse } from "./ai-types";

export { normalizeRef, parseAiStructuredResponse } from "./ai-response-parser";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

const SYSTEM_PROMPT = `Bạn là trợ lý quản lý công việc tốc độ cao cho bảng Kanban cá nhân (6 cột: backlog, this_month, this_week, today, doing, done).
BẮT BUỘC CHỈ TRẢ VỀ 1 JSON OBJECT HỢP LỆ theo đúng cấu trúc dưới đây (không bọc markdown, không giải thích ngoài JSON):
{
  "reply": "Câu phản hồi tiếng Việt cực ngắn gọn, tự nhiên (1-2 câu).",
  "operations": [
    {
      "op": "create" | "update",
      "ref": "T1 (chỉ dùng khi op='update', lấy đúng mã [T1]..[Tn] trong CANDIDATE_TASKS)",
      "title": "Tên task (bắt buộc khi create; chỉ điền khi user muốn đổi tên lúc update)",
      "description": "Mô tả ngắn (tuỳ chọn)",
      "dueDate": "yyyy-mm-dd (dựa vào TODAY & NEXT_DAYS; truyền '' nếu user yêu cầu bỏ hạn chót)",
      "status": "backlog" | "this_month" | "this_week" | "today" | "doing" | "done",
      "tags": ["Tên tag khi create — ưu tiên dùng tag trong AVAILABLE_TAGS"],
      "addTags": ["Tên tag thêm vào khi update"],
      "removeTags": ["Tên tag gỡ ra khi update"],
      "checklist": ["Các mục việc con khi create"],
      "addChecklist": ["Các mục việc con thêm mới khi update"],
      "toggleChecklist": [{ "ref": "C1", "done": true }]
    }
  ],
  "clarification": null
}

QUY TẮC BẮT BUỘC:
1. KHÔNG BAO GIỜ XOÁ TASK: Không có lệnh delete. Nếu user bảo xoá task, để "operations": [] và báo ngắn trong "reply" rằng AI không xoá task để an toàn dữ liệu (gợi ý chuyển sang Done hoặc rê chuột vào thẻ bấm nút xoá).
2. CHỌN ĐÚNG TASK TỪ VECTOR SEARCH: Nhóm TOP_MATCHED_TASKS đã được xếp hạng bằng Local Vector Semantic + Keyword (sim cao nhất đứng đầu [T1], [T2]...). Khi user nhắc tới một công việc cụ thể (kể cả dùng từ đồng nghĩa như "dọn nhà" ~ "Tổng vệ sinh nhà cửa", "đi bác sĩ" ~ "Khám sức khỏe định kỳ"), ưu tiên chọn ứng viên khớp nghĩa nhất trong TOP_MATCHED_TASKS; chỉ dùng OTHER_ACTIVE_BOARD_TASKS cho các lệnh gộp toàn cột/toàn ngày.
3. KHI MƠ HỒ (>= 2 task trong TOP_MATCHED_TASKS khớp nghĩa gần như ngang nhau và user không nói "tất cả"): KHÔNG đoán mò. Để "operations": [] và trả:
   "clarification": { "question": "Bạn muốn cập nhật task nào?", "candidateRefs": ["T1", "T2"] }
4. KHI USER NÓI GỘP ("dời hết việc hôm nay sang mai", "xong cả 2 việc báo cáo"): Tạo đủ từng phần tử "update" trong mảng "operations" cho mọi ref khớp.
5. CỘT LỊCH T2-CN: Nếu tạo/sửa task có dueDate mà user không chỉ định doing/done:
   - dueDate <= TODAY -> "today"
   - dueDate <= THIS_WEEK_END_SUN -> "this_week"
   - dueDate <= THIS_MONTH_END -> "this_month"
   - xa hơn -> "backlog"
6. Nếu user chỉ hỏi thông tin ("hôm nay còn mấy việc?"), để "operations": [] và trả lời trong "reply".`;

export type ConversationTurn = {
  role: "user" | "assistant";
  content: string;
};

export async function queryOpenRouterTaskAi(params: {
  config: AiConfig;
  contextBlock: string;
  userMessage: string;
  recentTurns: ConversationTurn[];
  signal?: AbortSignal;
}): Promise<AiStructuredResponse> {
  const apiKey = params.config.apiKey.trim();
  const model = params.config.model.trim() || "google/gemini-2.5-flash";
  if (!apiKey) {
    throw new Error("Chưa nhập OpenRouter API Key. Hãy bấm biểu tượng khoá để cấu hình.");
  }

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...params.recentTurns.slice(-4),
    {
      role: "user",
      content: `${params.contextBlock}\n\nUSER_COMMAND:\n${params.userMessage}`,
    },
  ];

  const rawContent = await sendCompletionRequest({
    apiKey,
    model,
    messages,
    useJsonObjectFormat: true,
    signal: params.signal,
  });

  return parseAiStructuredResponse(rawContent);
}

async function sendCompletionRequest(opts: {
  apiKey: string;
  model: string;
  messages: { role: string; content: string }[];
  useJsonObjectFormat: boolean;
  signal?: AbortSignal;
}): Promise<string> {
  const body: Record<string, unknown> = {
    model: opts.model,
    messages: opts.messages,
    temperature: 0.1,
    ...(opts.useJsonObjectFormat ? { response_format: { type: "json_object" } } : {}),
  };

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${opts.apiKey}`,
      "HTTP-Referer": window.location.origin || "https://personal-tracker.local",
      "X-Title": "Personal Tracker",
    },
    body: JSON.stringify(body),
    signal: opts.signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    if (res.status === 400 && opts.useJsonObjectFormat) {
      return sendCompletionRequest({ ...opts, useJsonObjectFormat: false });
    }
    if (res.status === 401) throw new Error("OpenRouter API Key không hợp lệ (401).");
    if (res.status === 402) throw new Error("Tài khoản OpenRouter hết hạn mức credit (402).");
    throw new Error(`Lỗi OpenRouter (${res.status}): ${extractApiErrorMessage(errText)}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("AI không trả về nội dung phản hồi.");
  return content;
}

function extractApiErrorMessage(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed.error?.message) return parsed.error.message;
  } catch {
    // ignore JSON parse failure
  }
  return raw.slice(0, 140) || "Không thể kết nối tới OpenRouter.";
}
