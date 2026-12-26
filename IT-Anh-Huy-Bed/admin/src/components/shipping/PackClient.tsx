"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, Minus, Plus, ScanLine } from "lucide-react";
import { Card, Field, Loading, Notice, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";
import { formatVnd } from "@/lib/format";
import { opsApi, type Carrier } from "@/lib/ops-api";
import { shippingApi, type PackView } from "@/lib/shipping-api";

const digits = (s: string) => s.replace(/\D/g, "");

/** Scan each item (barcode or SKU) until every line is complete, then close the parcel with carrier and COD. */
export default function PackClient({ fulfillmentId }: { fulfillmentId: number }) {
  const router = useRouter();
  const [v, setV] = useState<PackView | null>(null);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [scanned, setScanned] = useState<Record<string, number>>({});
  const [code, setCode] = useState("");
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [cod, setCod] = useState("");
  const [weight, setWeight] = useState("");
  const [note, setNote] = useState("");
  const [skipScan, setSkipScan] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [beep, setBeep] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([shippingApi.packView(fulfillmentId), opsApi.carriers()])
      .then(([pv, cs]) => {
        setV(pv);
        const active = cs.filter((c) => c.active);
        setCarriers(active);
        setCarrier(pv.row.carrierCode ?? active.find((c) => c.code !== "SELF")?.code ?? active[0]?.code ?? "");
        setCod(String(pv.row.dueVnd));
        opsApi.orderExtras(pv.row.orderId).then((x) => {
          if (x.delivery?.plannedCodVnd != null) setCod(String(Math.min(x.delivery.plannedCodVnd, pv.row.dueVnd)));
          if (x.delivery?.weightG) setWeight(String(x.delivery.weightG));
        }).catch(() => undefined);
      })
      .catch((e) => setMsg({ ok: false, text: errText(e, "Không tải được phiếu.") }));
  }, [fulfillmentId]);

  useEffect(() => { scanRef.current?.focus(); }, [v]);

  if (!v) return msg ? <Notice msg={msg} /> : <Loading />;
  const done = v.row.fulfillmentStatus !== "PICKING";
  const total = v.lines.reduce((s, l) => s + l.quantity, 0);
  const got = v.lines.reduce((s, l) => s + Math.min(scanned[String(l.variantId)] ?? 0, l.quantity), 0);
  const complete = v.lines.every((l) => (scanned[String(l.variantId)] ?? 0) === l.quantity);

  function bump(variantId: number | null, d: number) {
    const k = String(variantId);
    setScanned((s) => ({ ...s, [k]: Math.max(0, (s[k] ?? 0) + d) }));
  }

  function scan(e: FormEvent) {
    e.preventDefault();
    const c = code.trim().toLowerCase();
    setCode("");
    if (!c || !v) return;
    const line = v.lines.find((l) => l.barcode?.toLowerCase() === c || l.sku.toLowerCase() === c);
    if (!line) { setBeep({ ok: false, text: `Mã “${c}” không thuộc đơn này.` }); return; }
    const n = scanned[String(line.variantId)] ?? 0;
    if (n >= line.quantity) { setBeep({ ok: false, text: `Thừa: ${line.name} chỉ cần ${line.quantity}.` }); return; }
    bump(line.variantId, 1);
    setBeep({ ok: true, text: `${line.name}: ${n + 1}/${line.quantity}` });
  }

  async function finish() {
    if (!v) return;
    setBusy(true);
    try {
      await shippingApi.pack(fulfillmentId, {
        scanned, skipScan, carrierCode: carrier, trackingNumber: tracking.trim() || undefined,
        codAmountVnd: Number(digits(cod) || 0), weightG: weight ? Number(digits(weight)) : undefined, note: note.trim() || undefined,
      });
      router.push("/shipping/packing?step=PACKED");
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không đóng gói được.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <Link href="/shipping/packing?step=PICKING" aria-label="Quay lại" className="inline-flex h-9 w-9 items-center justify-center rounded ring-1 ring-[var(--border-subtle)] hover:bg-slate-50">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Link>
        <div>
          <h1 className="text-xl font-semibold">Đóng gói {v.row.fulfillmentCode}</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Đơn <Link href={`/orders/${v.row.orderId}`} className="text-[var(--brand-primary)] hover:underline">{v.row.orderCode}</Link> · {v.row.customerName} · {v.row.customerPhone} · {v.row.shippingAddress}
          </p>
        </div>
      </header>
      {v.row.note && <Notice msg={{ ok: true, text: `Ghi chú đơn: ${v.row.note}` }} />}
      {done && <Notice msg={{ ok: true, text: "Phiếu này đã đóng gói xong." }} />}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card title={`Quét sản phẩm (${got}/${total})`}>
            <form onSubmit={scan} className="flex gap-2">
              <label className="relative flex-1">
                <span className="sr-only">Mã vạch hoặc SKU</span>
                <ScanLine className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <input ref={scanRef} className={`${inputCls} pl-8 font-mono`} placeholder="Quét mã vạch hoặc gõ SKU rồi Enter" value={code}
                  onChange={(e) => setCode(e.target.value)} disabled={done || skipScan} autoComplete="off" />
              </label>
              <button type="submit" className={btnGhost} disabled={done || skipScan}>Thêm</button>
            </form>
            {beep && <p role="status" className={`mt-2 text-sm font-medium ${beep.ok ? "text-emerald-700" : "text-red-700"}`}>{beep.text}</p>}
            <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
              {v.lines.map((l) => {
                const n = scanned[String(l.variantId)] ?? 0;
                const ok = n === l.quantity;
                return (
                  <li key={String(l.variantId)} className="flex items-center gap-3 py-2.5">
                    {ok ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label="Đủ" /> : <span className="h-5 w-5 shrink-0 rounded-full ring-2 ring-slate-300" aria-hidden="true" />}
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{l.name}</div>
                      <div className="font-mono text-xs text-[var(--text-secondary)]">{l.sku}{l.barcode ? ` · ${l.barcode}` : ""}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" className="h-8 w-8 rounded ring-1 ring-[var(--border-subtle)] disabled:opacity-40" aria-label="Bớt 1" disabled={done || n === 0} onClick={() => bump(l.variantId, -1)}><Minus className="mx-auto h-3.5 w-3.5" /></button>
                      <span className={`w-14 text-center text-sm font-semibold tabular-nums ${ok ? "text-emerald-700" : ""}`}>{n}/{l.quantity}</span>
                      <button type="button" className="h-8 w-8 rounded ring-1 ring-[var(--border-subtle)] disabled:opacity-40" aria-label="Thêm 1" disabled={done || n >= l.quantity} onClick={() => bump(l.variantId, 1)}><Plus className="mx-auto h-3.5 w-3.5" /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <label className="mt-3 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
              <input type="checkbox" checked={skipScan} onChange={(e) => setSkipScan(e.target.checked)} disabled={done} />
              Bỏ qua quét mã (đóng gói không kiểm)
            </label>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card title="Giao hàng">
            <div className="space-y-3">
              <Field label="Đơn vị vận chuyển">
                <select className={inputCls} value={carrier} onChange={(e) => setCarrier(e.target.value)} disabled={done}>
                  {carriers.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Mã vận đơn" hint="Có thể nhập sau, khi bàn giao hoặc trong trang Vận đơn.">
                <input className={`${inputCls} font-mono`} value={tracking} onChange={(e) => setTracking(e.target.value)} disabled={done} maxLength={80} />
              </Field>
              <Field label="Tiền thu hộ (COD)" hint={`Khách còn phải trả ${formatVnd(v.row.dueVnd)}. Để 0 nếu khách đã chuyển khoản đủ.`}>
                <input className={inputCls} inputMode="numeric" value={cod} onChange={(e) => setCod(digits(e.target.value))} disabled={done} />
              </Field>
              <Field label="Khối lượng (gram)">
                <input className={inputCls} inputMode="numeric" value={weight} onChange={(e) => setWeight(digits(e.target.value))} disabled={done} placeholder="Ví dụ 25000" />
              </Field>
              <Field label="Ghi chú cho shipper">
                <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} disabled={done} maxLength={500} placeholder="Cho xem hàng, gọi trước khi giao…" />
              </Field>
              <Notice msg={msg} />
              <button type="button" className={`${btnPrimary} w-full justify-center`} disabled={done || busy || (!skipScan && !complete) || !carrier} onClick={() => void finish()}>
                {busy ? "Đang lưu..." : !skipScan && !complete ? `Quét đủ hàng để đóng gói (${got}/${total})` : "Đóng gói xong"}
              </button>
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}
