import type { ReactNode } from "react";
import Barcode from "@/components/catalog/Barcode";
import { formatVnd } from "@/lib/format";
import { paper, type DocLine, type PrintStore, type PrintTemplate } from "@/lib/print-templates";

/** Khung giấy: bề rộng đúng khổ in, cỡ chữ theo khổ. */
export function Sheet({ t, children }: { t: PrintTemplate; children: ReactNode }) {
  const p = paper(t.size);
  return (
    <article
      className="print-doc mx-auto my-4 bg-white text-black shadow-sm print:my-0"
      style={{ width: `${p.widthMm}mm`, fontSize: p.font, lineHeight: 1.45, padding: p.narrow ? "2mm 0" : "4mm 0", fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      {children}
    </article>
  );
}

export function StoreBlock({ t, store, center }: { t: PrintTemplate; store: PrintStore; center?: boolean }) {
  if (!t.showStoreInfo && !(t.showLogo && t.logoUrl)) return null;
  return (
    <div className={center ? "text-center" : ""}>
      {t.showLogo && t.logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={t.logoUrl} alt={store.name} style={{ maxHeight: paper(t.size).narrow ? 36 : 48, maxWidth: "60%" }} className={center ? "mx-auto mb-1" : "mb-1"} />
      )}
      {t.showStoreInfo && (
        <>
          <div className="font-bold" style={{ fontSize: "1.2em" }}>{store.name}</div>
          {store.address && <div>{store.address}</div>}
          {store.phone && <div>Hotline: {store.phone}</div>}
          {t.showVat && store.taxCode && <div>MST: {store.taxCode}</div>}
        </>
      )}
    </div>
  );
}

export function CodeBarcode({ code, t }: { code: string; t: PrintTemplate }) {
  if (!t.showBarcode || !code) return null;
  const narrow = paper(t.size).narrow;
  return (
    <div className="inline-block text-center">
      <Barcode code={code} height={40} className={narrow ? "h-9 w-40" : "h-10 w-48"} />
      <div className="font-mono" style={{ fontSize: "0.85em" }}>{code}</div>
    </div>
  );
}

/** Danh sách hàng: bảng (mẫu 1, 2) hoặc dạng dòng gọn (mẫu 3 / giấy nhiệt). */
export function Lines({ t, lines, prices }: { t: PrintTemplate; lines: DocLine[]; prices: boolean }) {
  if (!t.showItems) return null;
  const compact = t.layout === 3 || paper(t.size).narrow;
  const sub = (l: DocLine) => [t.showSku ? l.sku : "", l.variant].filter(Boolean).join(" · ");
  if (compact) {
    return (
      <div className="mt-2 border-y border-dashed border-black py-1">
        {lines.map((l, i) => (
          <div key={i} className="py-0.5">
            <div className="font-medium">{l.name}</div>
            {sub(l) && <div style={{ fontSize: "0.85em" }}>{sub(l)}</div>}
            <div className="flex justify-between">
              <span>{prices ? `${l.qty} × ${formatVnd(l.unitPrice)}` : `SL: ${l.qty}`}</span>
              {prices && <span className="font-medium">{formatVnd(l.total)}</span>}
            </div>
          </div>
        ))}
      </div>
    );
  }
  const head = t.layout === 2 ? "bg-black text-white" : "border-y border-black";
  return (
    <table className="mt-3 w-full border-collapse">
      <thead>
        <tr className={`${head} text-left`}>
          <th className="px-1 py-1">#</th>
          <th className="px-1 py-1">Sản phẩm</th>
          <th className="px-1 py-1 text-right">SL</th>
          {prices && <><th className="px-1 py-1 text-right">Đơn giá</th><th className="px-1 py-1 text-right">Thành tiền</th></>}
        </tr>
      </thead>
      <tbody>
        {lines.map((l, i) => (
          <tr key={i} className={`align-top ${t.layout === 2 ? "border-b border-gray-300" : "border-b border-dotted border-gray-500"}`}>
            <td className="px-1 py-1">{i + 1}</td>
            <td className="px-1 py-1"><div className="font-medium">{l.name}</div>{sub(l) && <div style={{ fontSize: "0.85em" }}>{sub(l)}</div>}</td>
            <td className="px-1 py-1 text-right">{l.qty}</td>
            {prices && <><td className="px-1 py-1 text-right">{formatVnd(l.unitPrice)}</td><td className="px-1 py-1 text-right">{formatVnd(l.total)}</td></>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Row({ label, value, strong, big }: { label: string; value: string; strong?: boolean; big?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "font-bold" : ""}`} style={big ? { fontSize: "1.2em" } : undefined}>
      <span>{label}</span><span>{value}</span>
    </div>
  );
}

export function Signatures({ t, left, right }: { t: PrintTemplate; left: string; right: string }) {
  if (!t.showSignatures || paper(t.size).narrow) return null;
  return (
    <section className="mt-6 grid grid-cols-2 text-center" style={{ minHeight: "22mm" }}>
      <div><div className="font-semibold">{left}</div><div style={{ fontSize: "0.85em" }}>(Ký, ghi rõ họ tên)</div></div>
      <div><div className="font-semibold">{right}</div><div style={{ fontSize: "0.85em" }}>(Ký, ghi rõ họ tên)</div></div>
    </section>
  );
}

export function Footer({ t }: { t: PrintTemplate }) {
  if (!t.footer) return null;
  return <p className="mt-3 text-center italic" style={{ whiteSpace: "pre-line" }}>{t.footer}</p>;
}
