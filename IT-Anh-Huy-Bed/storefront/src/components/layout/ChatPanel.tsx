"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUp,
  Loader2,
  MessageCircle,
  Phone,
  Send,
  X,
} from "lucide-react";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import {
  ApiError,
  CHAT_TOKEN_KEY,
  CUSTOMER_AUTH_EVENT,
  getChat,
  getChatUnread,
  getCustomerToken,
  getMyChat,
  getMyProfile,
  sendChat,
  startChat,
  type ChatMessage,
} from "@/lib/api-client";

const OPEN_POLL_MS = 4000;
const CLOSED_POLL_MS = 30000;
const HINT_KEY = "anhhuy_chat_hint_seen";

export const OPEN_CHAT_EVENT = "anhhuy:open-chat";

function readToken(): string | null {
  try {
    return window.localStorage.getItem(CHAT_TOKEN_KEY);
  } catch {
    return null;
  }
}

function saveToken(t: string | null) {
  try {
    if (t) window.localStorage.setItem(CHAT_TOKEN_KEY, t);
    else window.localStorage.removeItem(CHAT_TOKEN_KEY);
  } catch {
    // Ignore storage block
  }
}

function hhmm(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Floating Utility Dock (Back-to-top + Zalo + Hotline + Live Web Chat).
 * Bảo mật: Khi khách đăng xuất (loggedIn: true -> false), xóa ngay token & tin nhắn cũ
 * để người sau dùng chung máy không bao giờ đọc được hội thoại trước.
 */
export function ChatPanel({ phone }: { phone: string }) {
  const digits = phone.replace(/[^0-9]/g, "").replace(/^84/, "0");
  const [open, setOpen] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [unread, setUnread] = useState(0);
  const [loggedIn, setLoggedIn] = useState(false);
  const [profile, setProfile] = useState<{ name: string; phone: string } | null>(
    null
  );
  const [name, setName] = useState("");
  const [tel, setTel] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const lastId = useRef(0);
  const wasAuthedRef = useRef<boolean>(false);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 420);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const resetConversation = useCallback(() => {
    saveToken(null);
    setToken(null);
    setMessages([]);
    setUnread(0);
    lastId.current = 0;
  }, []);

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setMessages((cur) => {
      const seen = new Set(cur.map((m) => m.id));
      const next = [...cur, ...incoming.filter((m) => !seen.has(m.id))];
      lastId.current = next.length ? next[next.length - 1].id : 0;
      return next;
    });
  }, []);

  useEffect(() => {
    const sync = async () => {
      const authed = Boolean(getCustomerToken());
      // Nếu vừa chuyển từ Đã đăng nhập -> Đăng xuất: xóa trắng chat của tài khoản cũ!
      if (wasAuthedRef.current && !authed) {
        resetConversation();
      }
      wasAuthedRef.current = authed;
      setLoggedIn(authed);

      let t = readToken();
      if (authed) {
        try {
          const p = await getMyProfile();
          setProfile({ name: p.fullName, phone: p.phone ?? "" });
          const mine = await getMyChat();
          if (mine) {
            if (mine.token !== t) {
              setMessages([]);
              lastId.current = 0;
            }
            t = mine.token;
          }
        } catch {
          setLoggedIn(Boolean(getCustomerToken()));
        }
      } else {
        setProfile(null);
      }

      if (t) {
        saveToken(t);
        setToken(t);
      } else {
        setToken(null);
      }
    };

    void sync();
    const onAuth = () => void sync();
    const onOpen = () => setOpen(true);
    window.addEventListener(CUSTOMER_AUTH_EVENT, onAuth);
    window.addEventListener(OPEN_CHAT_EVENT, onOpen);
    return () => {
      window.removeEventListener(CUSTOMER_AUTH_EVENT, onAuth);
      window.removeEventListener(OPEN_CHAT_EVENT, onOpen);
    };
  }, [resetConversation]);

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(HINT_KEY) === "1";
    } catch {
      // Ignore
    }
    if (seen) return;
    const t = window.setTimeout(() => setHint(true), 5000);
    return () => window.clearTimeout(t);
  }, []);

  const hideHint = useCallback(() => {
    setHint(false);
    try {
      sessionStorage.setItem(HINT_KEY, "1");
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    if (open) hideHint();
  }, [open, hideHint]);

  useEffect(() => {
    if (!token) return;
    let stopped = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        if (open) {
          const c = await getChat(token, lastId.current || undefined);
          if (stopped) return;
          merge(c.messages);
          setUnread(0);
        } else {
          const u = await getChatUnread(token);
          if (!stopped) setUnread(u.unread);
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) {
          resetConversation();
        }
      }
    };
    void tick();
    const id = setInterval(tick, open ? OPEN_POLL_MS : CLOSED_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [token, open, merge, resetConversation]);

  useEffect(() => {
    if (open) {
      listRef.current?.scrollTo({
        top: listRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages.length, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function submit() {
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (token) {
        const c = await sendChat(token, body);
        merge(c.messages);
      } else {
        const c = await startChat({
          name: loggedIn ? profile?.name : name.trim(),
          phone: loggedIn ? profile?.phone : tel.trim(),
          message: body,
          pageUrl: window.location.pathname,
        });
        saveToken(c.token);
        setToken(c.token);
        lastId.current = 0;
        setMessages([]);
        merge(c.messages);
      }
      setDraft("");
    } catch (e) {
      setError(
        e instanceof ApiError ? e.detail : "Chưa gửi được tin nhắn, bạn thử lại nhé."
      );
    } finally {
      setBusy(false);
    }
  }

  const needsContact = !token && !loggedIn;

  return (
    <>
      {/* Chat Dialog (AnimatePresence spring pop) */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.95 }}
            transition={{ duration: 0.24, ease: SHOWROOM_EASE }}
            role="dialog"
            aria-label="Chat trực tuyến với Ánh Huy Bed"
            className="fixed bottom-20 right-4 z-50 flex h-[min(520px,78dvh)] w-[min(370px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white shadow-[var(--shadow-dropdown)] sm:right-6"
          >
          <header className="flex items-center justify-between bg-[var(--bg-night)] px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-badge.png"
                alt=""
                width={34}
                height={34}
                className="h-8 w-8 rounded-full object-contain"
              />
              <div>
                <p className="text-sm font-bold leading-tight">Ánh Huy Bed</p>
                <p className="text-[11px] text-[var(--text-on-night-muted)]">
                  Tư vấn chọn size &amp; chất liệu trực tiếp
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng khung chat"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          {digits && (
            <div className="grid grid-cols-2 gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold">
              <a
                href={`https://zalo.me/${digits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white text-[#0068FF] hover:bg-blue-50/40"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Chat Zalo</span>
              </a>
              <a
                href={`tel:${digits}`}
                className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white text-[var(--brand-primary)] hover:bg-[var(--bg-surface-muted)]"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Gọi ngay</span>
              </a>
            </div>
          )}

          <div
            ref={listRef}
            aria-live="polite"
            className="flex-1 space-y-2.5 overflow-y-auto bg-[var(--bg-page)] p-3.5 text-sm"
          >
            <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-[var(--border-subtle)] bg-white px-3.5 py-2.5 text-[var(--text-primary)] shadow-xs">
              <p>
                Chào bạn! Bạn cần tư vấn kích thước giường (1m6, 1m8…), chất liệu Tencel/Cotton hay nệm nào? Nhắn ngay tại đây nhé.
              </p>
            </div>
            {messages.map((m) => {
              const isStaff = m.sender === "STAFF";
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isStaff ? "items-start" : "items-end"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                      isStaff
                        ? "rounded-tl-sm border border-[var(--border-subtle)] bg-white text-[var(--text-primary)]"
                        : "rounded-tr-sm bg-[var(--brand-primary)] text-white"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  </div>
                  <time className="mt-0.5 px-1 text-[10px] text-[var(--text-muted)]">
                    {hhmm(m.createdAt)}
                  </time>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
            className="border-t border-[var(--border-subtle)] bg-white p-3"
          >
            {needsContact && (
              <div className="mb-2 grid grid-cols-2 gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Tên của bạn *"
                  aria-label="Tên của bạn"
                  autoComplete="name"
                  maxLength={100}
                  required
                  className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs outline-none focus:border-[var(--brand-primary)]"
                />
                <input
                  value={tel}
                  onChange={(e) => setTel(e.target.value)}
                  placeholder="Số điện thoại *"
                  aria-label="Số điện thoại"
                  autoComplete="tel"
                  inputMode="tel"
                  maxLength={15}
                  required
                  className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
            )}
            {error && (
              <p role="alert" className="mb-1.5 text-xs font-medium text-[#991B1B]">
                {error}
              </p>
            )}
            <div className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    void submit();
                  }
                }}
                rows={1}
                maxLength={2000}
                placeholder="Nhập câu hỏi cần tư vấn…"
                aria-label="Nội dung tin nhắn"
                className="max-h-24 min-h-[40px] flex-1 resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm outline-none focus:border-[var(--brand-primary)] focus:bg-white"
              />
              <button
                type="submit"
                disabled={busy || !draft.trim()}
                aria-label="Gửi tin nhắn"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-white transition hover:bg-[var(--brand-primary-hover)] disabled:opacity-45"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </form>
        </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Greeting Pill */}
      <AnimatePresence>
        {hint && !open && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.22, ease: SHOWROOM_EASE }}
            role="status"
            className="fixed bottom-[72px] right-5 z-40 hidden items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 text-xs shadow-md md:flex"
          >
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="text-left font-medium text-[var(--text-primary)] hover:text-[var(--brand-gold-deep)]"
            >
              Cần tư vấn chọn size chăn ga, nệm?
            </button>
            <button
              type="button"
              onClick={hideHint}
              aria-label="Đóng lời chào"
              className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Dock (Back-to-top + Call on mobile + Chat button) */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2">
        <AnimatePresence>
          {showTop && (
            <motion.button
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-label="Lên đầu trang"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white text-[var(--brand-primary)] shadow-sm transition hover:border-[var(--brand-primary)]"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </motion.button>
          )}
        </AnimatePresence>

        <div className="flex items-center gap-2">
          {digits && (
            <a
              href={`tel:${digits}`}
              aria-label={`Gọi ${phone}`}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white text-[var(--brand-primary)] shadow-md transition hover:-translate-y-0.5 sm:hidden"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
            </a>
          )}

          <motion.button
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            aria-label={
              unread > 0 ? `Chat tư vấn (${unread} tin mới)` : "Chat tư vấn trực tuyến"
            }
            className="relative inline-flex h-11 items-center gap-2 rounded-full bg-[var(--brand-primary)] px-4 text-[13.5px] font-semibold text-white shadow-md transition hover:bg-[var(--brand-primary-hover)]"
          >
            {open ? (
              <X className="h-4 w-4 text-[var(--brand-gold-light)]" aria-hidden="true" />
            ) : (
              <MessageCircle className="h-4 w-4 text-[var(--brand-gold-light)]" aria-hidden="true" />
            )}
            <span>Tư vấn</span>
            {unread > 0 && !open && (
              <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--brand-sale)] px-1 text-[11px] font-bold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </motion.button>
        </div>
      </div>
    </>
  );
}
