// Hộp "Tin nhắn": chat khách gửi từ web bán hàng, nhân viên đọc và trả lời.
import { adminFetch } from "./admin-api";

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export type ChatStatus = "OPEN" | "CLOSED";
export interface ChatConversation {
  id: number; name: string; phone: string; customerId: number | null; status: ChatStatus;
  lastMessageAt: string; lastPreview: string | null; lastSender: "CUSTOMER" | "STAFF" | null; unread: number;
  pageUrl: string | null; createdAt: string;
}
export interface ChatMessage { id: number; sender: "CUSTOMER" | "STAFF"; body: string; staffId: number | null; staffName: string | null; createdAt: string }
export interface ChatThread { conversation: ChatConversation; messages: ChatMessage[] }
export interface ChatUnread { conversations: number; messages: number }

export const chatApi = {
  list: (q: { status?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (q.status) sp.set("status", q.status);
    if (q.q) sp.set("q", q.q);
    const s = sp.toString();
    return adminFetch<ChatConversation[]>(`/admin/chat/conversations${s ? `?${s}` : ""}`);
  },
  unread: () => adminFetch<ChatUnread>("/admin/chat/unread"),
  thread: (id: number) => adminFetch<ChatThread>(`/admin/chat/conversations/${id}`),
  reply: (id: number, body: string) => adminFetch<ChatThread>(`/admin/chat/conversations/${id}/messages`, json("POST", { body })),
  setStatus: (id: number, status: ChatStatus) => adminFetch<ChatConversation>(`/admin/chat/conversations/${id}/status`, json("POST", { status })),
};
