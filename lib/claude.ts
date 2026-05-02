// 後方互換のためのリエクスポート。新規コードは lib/gemini から直接importしてください。
export {
  analyzeMealPhoto,
  generateDailyAiComment,
  sendChatMessage,
  GeminiApiError,
  ClaudeApiError, // エイリアス: ClaudeApiError === GeminiApiError
} from './gemini';
export type { ChatTurn } from './gemini';
