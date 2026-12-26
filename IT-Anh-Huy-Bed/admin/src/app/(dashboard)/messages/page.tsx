"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCheck, Loader2, MessageSquareText, Phone, RotateCcw, Search, Send, UserRound } from "lucide-react";
import { PageHeader, Notice, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";
import { chatApi, type ChatConversation, type ChatThread } from "@/lib/chat-api";

const FILTERS = [
  { key: "", label: "Tất cả" },
  { key: "UNREAD", label: "Chưa đọc" },
  { key: "OPEN", label: "Đang mở" },
  { key: "CLOSED", label: "Đã xong" },
] as const;

const LIST_POLL_MS = 10_000;
const THREAD_POLL_MS = 5_000;

function timeShort(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) + " " + d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function Inbox() {
  const router = useRouter();
  const params = useSearchParams();
  const rawId = params.get("id");
  const parsedId = rawId ? Number(rawId) : NaN;
  const selected = Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
  const [filter, setFilter] = useState<string>("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<ChatConversation[] | null>(null);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const loadList = useCallback(async () => {
    try {
      setItems(await chatApi.list({ status: filter || undefined, q: query || undefined }));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được danh sách tin nhắn") });
    }
  }, [filter, query]);

  const loadThread = useCallback(async (id: number, quiet = false) => {
    if (!quiet) setLoadingThread(true);
    try {
      const t = await chatApi.thread(id);
      setThread(t);
      // Vừa đọc xong: bỏ số chưa đọc ở danh sách ngay, không chờ lần tải sau.
      setItems((xs) => xs?.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) ?? xs);
      window.dispatchEvent(new Event("anhhuy:chat-read"));
    } catch (e) {
      if (!quiet) setMsg({ ok: false, text: errText(e, "Không mở được cuộc trò chuyện") });
    } finally {
      if (!quiet) setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
    const t = setInterval(() => document.visibilityState === "visible" && void loadList(), LIST_POLL_MS);
    return () => clearInterval(t);
  }, [loadList]);

  useEffect(() => {
    setThread(null);
    setDraft("");
    lastCount.current = 0;
    if (selected == null) return;
    void loadThread(selected);
    const t = setInterval(() => document.visibilityState === "visible" && void loadThread(selected, true), THREAD_POLL_MS);
    return () => clearInterval(t);
  }, [selected, loadThread]);

  // Cuộn xuống tin mới nhất khi có tin mới.
  useEffect(() => {
    const n = thread?.messages.length ?? 0;
    if (n !== lastCount.current) {
      lastCount.current = n;
      bottomRef.current?.scrollIntoView({ block: "end" });
    }
  }, [thread]);

  async function send() {
    const body = draft.trim();
    if (!body || selected == null || sending) return;
    setSending(true);
    setMsg(null);
    try {
      setThread(await chatApi.reply(selected, body));
      setDraft("");
      void loadList();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Gửi không được, thử lại nhé") });
    } finally {
      setSending(false);
    }
  }

  async function toggleStatus() {
    if (!thread) return;
    const next = thread.conversation.status === "OPEN" ? "CLOSED" : "OPEN";
    try {
      const c = await chatApi.setStatus(thread.conversation.id, next);
      setThread({ ...thread, conversation: c });
      void loadList();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không đổi được trạng thái") });
    }
  }

  const open = (id: number | null) => router.replace(id == null ? "/messages" : `/messages?id=${id}`, { scroll: false });
  const conv = thread?.conversation;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tin nhắn"
        subtitle="Khách nhắn từ nút Chat trên web. Trả lời ở đây, khách thấy ngay trên web (tên hiện là Ánh Huy Bed, không hiện tên nhân viên)."
      />
      <Notice msg={msg} />

      <div className="grid min-h-[70vh] grid-cols-1 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] md:grid-cols-[340px_1fr]">
        {/* Danh sách cuộc trò chuyện */}
        <aside className={`flex min-h-0 flex-col border-[var(--border-subtle)] md:border-r ${selected != null ? "hidden md:flex" : "flex"}`}>
          <div className="space-y-2 border-b border-[var(--border-subtle)] p-3">
            <form
              className="relative"
              onSubmit={(e) => {
                e.preventDefault();
                setQuery(q.trim());
              }}
            >
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" aria-hidden="true" />
              <input className={`${inputCls} pl-8`} placeholder="Tìm tên, SĐT, nội dung" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm cuộc trò chuyện" />
            </form>
            <div className="flex flex-wrap gap-1.5" role="tablist">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    filter === f.key ? "bg-[var(--brand-primary)] text-white" : "bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {items == null && (
              <li className="flex items-center gap-2 p-4 text-sm text-[var(--text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Đang tải...
              </li>
            )}
            {items?.length === 0 && (
              <li className="p-6 text-center text-sm text-[var(--text-secondary)]">
                <MessageSquareText className="mx-auto mb-2 h-6 w-6 opacity-60" aria-hidden="true" />
                Chưa có tin nhắn nào.
              </li>
            )}
            {items?.map((c) => {
              const active = c.id === selected;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => open(c.id)}
                    className={`flex w-full items-start gap-3 border-b border-[var(--border-subtle)] px-3 py-3 text-left transition-colors ${
                      active ? "bg-[var(--brand-primary)]/10" : "hover:bg-[var(--bg-page)]"
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-page)] text-sm font-semibold text-[var(--brand-primary)]">
                      {c.name.trim().charAt(0).toUpperCase() || "?"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={`truncate text-sm ${c.unread > 0 ? "font-bold" : "font-medium"} text-[var(--text-primary)]`}>{c.name}</span>
                        <span className="shrink-0 text-[11px] text-[var(--text-secondary)]">{timeShort(c.lastMessageAt)}</span>
                      </span>
                      <span className="flex items-center justify-between gap-2">
                        <span className={`truncate text-xs ${c.unread > 0 ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}>
                          {c.lastSender === "STAFF" ? "Shop: " : ""}
                          {c.lastPreview ?? ""}
                        </span>
                        {c.unread > 0 ? (
                          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white" aria-label={`${c.unread} tin chưa đọc`}>
                            {c.unread > 99 ? "99+" : c.unread}
                          </span>
                        ) : c.status === "CLOSED" ? (
                          <span className="shrink-0 text-[11px] text-[var(--text-secondary)]">Đã xong</span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Nội dung cuộc trò chuyện */}
        <section className={`min-h-0 flex-col ${selected == null ? "hidden md:flex" : "flex"}`}>
          {selected == null ? (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--text-secondary)]">Chọn một cuộc trò chuyện ở bên trái để đọc và trả lời.</div>
          ) : loadingThread && !thread ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-sm text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Đang mở...
            </div>
          ) : conv ? (
            <>
              <header className="flex flex-wrap items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
                <button type="button" className="rounded p-1 hover:bg-[var(--bg-page)] md:hidden" onClick={() => open(null)} aria-label="Quay lại danh sách">
                  <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[var(--text-primary)]">{conv.name}</p>
                  <p className="flex flex-wrap items-center gap-x-3 text-xs text-[var(--text-secondary)]">
                    <a href={`tel:${conv.phone}`} className="inline-flex items-center gap-1 hover:text-[var(--brand-primary)]">
                      <Phone className="h-3 w-3" aria-hidden="true" /> {conv.phone}
                    </a>
                    {conv.customerId != null && (
                      <Link href={`/customers/${conv.customerId}`} className="inline-flex items-center gap-1 hover:text-[var(--brand-primary)]">
                        <UserRound className="h-3 w-3" aria-hidden="true" /> Hồ sơ khách
                      </Link>
                    )}
                    {conv.pageUrl && <span className="truncate" title={conv.pageUrl}>Nhắn từ trang: {conv.pageUrl}</span>}
                  </p>
                </div>
                <button type="button" className={btnGhost} onClick={toggleStatus}>
                  {conv.status === "OPEN" ? (
                    <>
                      <CheckCheck className="h-4 w-4" aria-hidden="true" /> Đánh dấu đã xong
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-4 w-4" aria-hidden="true" /> Mở lại
                    </>
                  )}
                </button>
              </header>

              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-[var(--bg-page)] px-4 py-4" aria-live="polite">
                {thread!.messages.map((m) => {
                  const mine = m.sender === "STAFF";
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${mine ? "rounded-br-sm bg-[var(--brand-primary)] text-white" : "rounded-bl-sm bg-white text-[var(--text-primary)]"}`}>
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        <p className={`mt-1 text-[10px] ${mine ? "text-white/75" : "text-[var(--text-secondary)]"}`}>
                          {mine ? `${m.staffName ?? "Nhân viên"} · ` : ""}
                          {timeShort(m.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <form
                className="flex items-end gap-2 border-t border-[var(--border-subtle)] p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
              >
                <textarea
                  className={`${inputCls} h-auto min-h-[40px] resize-none py-2`}
                  rows={2}
                  maxLength={2000}
                  placeholder="Nhập câu trả lời (Enter để gửi, Shift+Enter xuống dòng)"
                  aria-label="Nội dung trả lời"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                />
                <button type="submit" className={btnPrimary} disabled={sending || !draft.trim()}>
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                  Gửi
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--text-secondary)]">Không mở được cuộc trò chuyện này.</div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={null}>
      <Inbox />
    </Suspense>
  );
}
