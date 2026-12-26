"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, BedDouble, LayoutGrid, Search, X } from "lucide-react";
import { getProducts, resolveMediaUrl } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";

export interface SearchCategory {
  slug: string;
  name: string;
}

interface Option {
  key: string;
  kind: "query" | "category" | "product";
  text: string;
  meta: string;
  href: string;
  image?: string | null;
}

function fold(s: string): string {
  let out = "";
  for (const ch of s.toLowerCase()) {
    const f = ch === "đ" ? "d" : ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    out += f.length === 1 ? f : ch;
  }
  return out;
}

function Highlight({ text, term }: { text: string; term: string }) {
  const i = term ? fold(text).indexOf(fold(term)) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-[var(--bg-dawn-soft)] px-0.5 font-semibold text-[var(--brand-primary)]">
        {text.slice(i, i + term.length)}
      </mark>
      {text.slice(i + term.length)}
    </>
  );
}

interface Props {
  categories: SearchCategory[];
  shortcut?: boolean;
  onNavigate?: () => void;
  placeholder?: string;
}

export function SearchAutocomplete({
  categories,
  shortcut = false,
  onNavigate,
  placeholder = "Tìm chăn Tencel, ga Cotton, nệm 1m6, gối…",
}: Props) {
  const router = useRouter();
  const uid = useId().replace(/:/g, "");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [products, setProducts] = useState<Option[]>([]);
  const [kbd, setKbd] = useState("Ctrl K");

  const term = value.trim();

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "")) {
      setKbd("⌘K");
    }
  }, []);

  useEffect(() => {
    if (term.length < 2) {
      setProducts([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      getProducts({ q: term, sizePage: 5 })
        .then((page) => {
          if (!alive) return;
          setProducts(
            page.items.slice(0, 5).map((p) => ({
              key: `p-${p.id}`,
              kind: "product" as const,
              text: p.name,
              meta: p.minPriceVnd > 0 ? formatVnd(p.minPriceVnd) : p.categoryName,
              href: `/san-pham/${encodeURIComponent(p.slug)}`,
              image: resolveMediaUrl(p.primaryImageUrl),
            }))
          );
        })
        .catch(() => alive && setProducts([]));
    }, 180);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [term]);

  const list: Option[] = useMemo(() => {
    if (!term) return [];
    const ft = fold(term);
    const cats = categories
      .filter((c) => fold(c.name).includes(ft))
      .slice(0, 2)
      .map<Option>((c) => ({
        key: `c-${c.slug}`,
        kind: "category",
        text: c.name,
        meta: "Bộ sưu tập",
        href: `/san-pham?category=${encodeURIComponent(c.slug)}`,
      }));
    const first: Option = {
      key: "q-all",
      kind: "query",
      text: `Xem tất cả kết quả cho “${term}”`,
      meta: "Tìm kiếm",
      href: `/san-pham?q=${encodeURIComponent(term)}`,
    };
    return [first, ...cats, ...products].slice(0, 6);
  }, [term, categories, products]);

  useEffect(() => {
    setActiveIdx(0);
  }, [term, products.length]);

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        const el = inputRef.current;
        if (!el || el.offsetParent === null) return;
        e.preventDefault();
        el.focus({ preventScroll: true });
        el.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  const isOpen = open && list.length > 0;

  const go = (opt: Option | undefined) => {
    if (!opt) return;
    setOpen(false);
    if (opt.kind === "product" || opt.kind === "category") {
      setValue(opt.text);
    }
    router.push(opt.href);
    onNavigate?.();
    inputRef.current?.blur();
  };

  return (
    <div
      ref={rootRef}
      className="relative w-full"
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (isOpen && list[activeIdx]) {
            go(list[activeIdx]);
          } else if (term) {
            go({
              key: "submit",
              kind: "query",
              text: term,
              meta: "",
              href: `/san-pham?q=${encodeURIComponent(term)}`,
            });
          } else {
            router.push("/san-pham");
            onNavigate?.();
          }
        }}
      >
        <div className="flex h-10 w-full items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 transition-all focus-within:border-[var(--brand-primary)] focus-within:bg-white focus-within:shadow-xs">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
          <input
            ref={inputRef}
            id={`${uid}-input`}
            type="search"
            role="combobox"
            aria-label="Tìm sản phẩm"
            aria-expanded={isOpen}
            aria-controls={`${uid}-listbox`}
            aria-autocomplete="list"
            aria-activedescendant={isOpen ? `${uid}-opt-${activeIdx}` : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder={placeholder}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setOpen(true);
            }}
            onFocus={() => term && setOpen(true)}
            onKeyDown={(e) => {
              if ((e.key === "ArrowDown" || e.key === "ArrowUp") && list.length > 0) {
                e.preventDefault();
                if (!isOpen) {
                  setOpen(true);
                  return;
                }
                setActiveIdx((cur) => (cur + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length);
              } else if (e.key === "Escape" && isOpen) {
                e.preventDefault();
                setOpen(false);
              }
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
          {value ? (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => {
                setValue("");
                inputRef.current?.focus();
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : shortcut ? (
            <kbd
              aria-hidden="true"
              className="hidden shrink-0 rounded border border-[var(--border-subtle)] bg-white px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-muted)] lg:inline-block"
            >
              {kbd}
            </kbd>
          ) : null}
        </div>
      </form>

      {isOpen && (
        <div
          id={`${uid}-listbox`}
          role="listbox"
          aria-label="Gợi ý tìm kiếm"
          onMouseDown={(e) => e.preventDefault()}
          className="animate-scale-pop absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-white p-1.5 shadow-[var(--shadow-dropdown)]"
        >
          {list.map((opt, i) => {
            const selected = i === activeIdx;
            return (
              <div
                key={opt.key}
                id={`${uid}-opt-${i}`}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setActiveIdx(i)}
                onClick={() => go(opt)}
                className={`flex cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-sm transition-colors ${
                  selected ? "bg-[var(--bg-surface-muted)] text-[var(--brand-primary)]" : "text-[var(--text-primary)]"
                }`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]">
                  {opt.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={opt.image} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : opt.kind === "category" ? (
                    <LayoutGrid className="h-4 w-4 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                  ) : opt.kind === "product" ? (
                    <BedDouble className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Search className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {opt.kind === "query" ? opt.text : <Highlight text={opt.text} term={term} />}
                  </p>
                  <p className="truncate text-xs text-[var(--brand-gold-deep)] font-semibold">{opt.meta}</p>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
