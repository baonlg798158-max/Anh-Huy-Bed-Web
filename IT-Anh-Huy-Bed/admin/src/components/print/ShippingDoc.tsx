import { formatDateTime, formatVnd } from "@/lib/format";
import { paper, type PrintStore, type PrintTemplate, type ShippingData } from "@/lib/print-templates";
import { CodeBarcode, Footer, Lines, Sheet, Signatures, StoreBlock } from "./DocParts";

/** Phiếu giao hàng theo mẫu in đã cấu hình. Mã vạch là mã vận đơn (nếu có), nếu chưa có thì mã đóng gói. */
export default function ShippingDoc({ t, store, d }: { t: PrintTemplate; store: PrintStore; d: ShippingData }) {
  const narrow = paper(t.size).narrow;
  const compact = t.layout === 3 || narrow;
  const scanCode = d.tracking || d.code;
  const lines = d.lines;
  const linePrices = t.showPrices && lines.some((l) => l.total > 0);

  const carrierBox = (
    <div className={t.layout === 2 ? "bg-black p-2 text-white" : "border-2 border-black p-2"}>
      <div className="uppercase" style={{ fontSize: "0.85em" }}>{d.carrier || "Tự giao"}</div>
      <div className="font-mono font-bold tracking-wider" style={{ fontSize: compact ? "1.25em" : "1.5em" }}>{d.tracking ?? "—"}</div>
    </div>
  );
  const receiver = (
    <div>
      <div className="uppercase" style={{ fontSize: "0.85em" }}>Người nhận</div>
      <div className="font-bold" style={{ fontSize: "1.2em" }}>{d.customerName} · {d.customerPhone}</div>
      <div>{d.address}</div>
    </div>
  );
  const cod = t.showCod && (
    <div className="mt-2 flex items-center justify-between border-2 border-black p-2 font-bold" style={{ fontSize: "1.25em" }}>
      <span>Thu hộ (COD)</span><span>{formatVnd(d.cod)}</span>
    </div>
  );
  const info = (
    <div style={{ fontSize: "0.9em" }}>
      <div>Phiếu: <span className="font-mono">{d.code}</span> · Đơn: <span className="font-mono">{d.orderCode}</span></div>
      {d.weightG ? <div>Khối lượng: {(d.weightG / 1000).toLocaleString("vi-VN")} kg</div> : null}
      {t.showPrices && <div>Giá trị hàng: {formatVnd(d.total)}</div>}
    </div>
  );

  if (compact) {
    return (
      <Sheet t={t}>
        <StoreBlock t={t} store={store} center />
        <div className="mt-1 text-center font-bold uppercase" style={{ fontSize: "1.15em" }}>{t.title}</div>
        <div className="mt-1">{carrierBox}</div>
        <div className="mt-1 text-center"><CodeBarcode code={scanCode} t={t} /></div>
        <div className="mt-1 border-t border-dashed border-black pt-1">{receiver}</div>
        <div className="mt-1">{info}</div>
        <Lines t={t} lines={lines} prices={linePrices} />
        {t.showNote && d.note && <p className="mt-1"><b>Ghi chú:</b> {d.note}</p>}
        {cod}
        <p className="mt-1" style={{ fontSize: "0.8em" }}>In lúc {formatDateTime(new Date().toISOString())}</p>
        <Footer t={t} />
      </Sheet>
    );
  }

  return (
    <Sheet t={t}>
      <header className={`flex items-start justify-between gap-4 pb-2 ${t.layout === 2 ? "" : "border-b-2 border-black"}`}>
        <div>
          <div className="uppercase" style={{ fontSize: "0.85em" }}>Người gửi</div>
          <StoreBlock t={t} store={store} />
        </div>
        <div className="text-right">
          <div className="font-bold uppercase" style={{ fontSize: "1.2em" }}>{t.title}</div>
          <CodeBarcode code={scanCode} t={t} />
        </div>
      </header>
      <div className={t.layout === 2 ? "mt-2 grid grid-cols-2 gap-3" : "mt-2 space-y-2"}>
        {carrierBox}
        <div className={t.layout === 2 ? "rounded border border-gray-400 p-2" : ""}>{info}</div>
      </div>
      <div className={`mt-2 ${t.layout === 2 ? "rounded border-2 border-black p-2" : ""}`}>{receiver}</div>
      <Lines t={t} lines={lines} prices={linePrices} />
      {t.showNote && d.note && <p className="mt-2"><b>Ghi chú:</b> {d.note}</p>}
      {cod}
      <p className="mt-1" style={{ fontSize: "0.8em" }}>In lúc {formatDateTime(new Date().toISOString())}</p>
      <Signatures t={t} left="Người gửi" right="Người nhận" />
      <Footer t={t} />
    </Sheet>
  );
}
