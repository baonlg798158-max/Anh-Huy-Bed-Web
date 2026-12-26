import { formatDateTime, formatVnd } from "@/lib/format";
import { paper, vietQrUrl, type InvoiceData, type PrintStore, type PrintTemplate } from "@/lib/print-templates";
import { CodeBarcode, Footer, Lines, Row, Sheet, Signatures, StoreBlock } from "./DocParts";

/** Hóa đơn bán hàng theo mẫu in đã cấu hình (Mẫu 1 cổ điển, 2 hiện đại, 3 gọn kiểu máy in nhiệt). */
export default function InvoiceDoc({ t, store, d }: { t: PrintTemplate; store: PrintStore; d: InvoiceData }) {
  const narrow = paper(t.size).narrow;
  const compact = t.layout === 3 || narrow;
  const qr = t.showQr ? vietQrUrl(store, d.remaining, d.code) : null;

  const meta = (
    <>
      <div>Mã đơn: <b className="font-mono">{d.code}</b></div>
      <div>Ngày: {formatDateTime(d.createdAt)}</div>
      {d.channel && <div>Kênh: {d.channel}</div>}
      {d.staffName && <div>NV: {d.staffName}</div>}
    </>
  );
  const customer = (
    <>
      <div><b>{d.customerName}</b>{d.customerPhone ? ` · ${d.customerPhone}` : ""}</div>
      {d.address && <div>{d.address}</div>}
      {d.deliveryDate && <div>Hẹn giao: {d.deliveryDate}</div>}
      {d.carrier && <div>Vận chuyển: {d.carrier}</div>}
    </>
  );
  const totals = t.showPrices && (
    <div className="space-y-0.5">
      <Row label="Tạm tính" value={formatVnd(d.subtotal)} />
      {d.discount > 0 && <Row label="Giảm giá" value={`-${formatVnd(d.discount)}`} />}
      {d.shippingFee > 0 && <Row label="Phí giao hàng" value={formatVnd(d.shippingFee)} />}
      {t.showVat && d.tax > 0 && <Row label="Trong đó VAT" value={formatVnd(d.tax)} />}
      <div className="border-t border-black pt-0.5"><Row label="Tổng cộng" value={formatVnd(d.total)} strong /></div>
      {d.paid > 0 && <Row label="Đã thanh toán" value={formatVnd(d.paid)} />}
      {t.showCod && <Row label="Còn phải thu" value={formatVnd(d.remaining)} strong big />}
    </div>
  );
  const qrBlock = qr && (
    <div className="text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt={`QR chuyển khoản ${formatVnd(d.remaining)}`} style={{ width: narrow ? "34mm" : "30mm" }} className="mx-auto" />
      <div style={{ fontSize: "0.85em" }}>Quét để chuyển khoản</div>
    </div>
  );

  if (compact) {
    return (
      <Sheet t={t}>
        <StoreBlock t={t} store={store} center />
        <div className="mt-2 text-center font-bold uppercase" style={{ fontSize: "1.15em" }}>{t.title}</div>
        <div className="text-center"><CodeBarcode code={d.code} t={t} /></div>
        <div className="mt-1">{meta}</div>
        <div className="mt-1 border-t border-dashed border-black pt-1">{customer}</div>
        <Lines t={t} lines={d.lines} prices={t.showPrices} />
        <div className="mt-1">{totals}</div>
        {t.showNote && d.note && <p className="mt-1"><b>Ghi chú:</b> {d.note}</p>}
        {qrBlock && <div className="mt-2">{qrBlock}</div>}
        <Signatures t={t} left="Người bán" right="Khách hàng" />
        <Footer t={t} />
      </Sheet>
    );
  }

  if (t.layout === 2) {
    return (
      <Sheet t={t}>
        <header className="flex items-start justify-between gap-4">
          <StoreBlock t={t} store={store} />
          <div className="text-right"><CodeBarcode code={d.code} t={t} /></div>
        </header>
        <div className="mt-3 bg-black px-3 py-2 text-center font-bold uppercase tracking-wider text-white" style={{ fontSize: "1.25em" }}>{t.title}</div>
        <section className="mt-3 grid grid-cols-2 gap-4">
          <div className="rounded border border-gray-400 p-2"><div className="mb-0.5 text-[0.85em] uppercase text-gray-600">Khách hàng</div>{customer}</div>
          <div className="rounded border border-gray-400 p-2"><div className="mb-0.5 text-[0.85em] uppercase text-gray-600">Thông tin đơn</div>{meta}</div>
        </section>
        <Lines t={t} lines={d.lines} prices={t.showPrices} />
        <section className="mt-3 flex items-start justify-between gap-4">
          <div className="flex-1">
            {t.showNote && d.note && <p><b>Ghi chú:</b> {d.note}</p>}
            {qrBlock && <div className="mt-2 inline-block">{qrBlock}</div>}
          </div>
          {totals && <div className="w-1/2 rounded border-2 border-black p-2">{totals}</div>}
        </section>
        <Signatures t={t} left="Người bán" right="Khách hàng" />
        <Footer t={t} />
      </Sheet>
    );
  }

  return (
    <Sheet t={t}>
      <header className="flex items-start justify-between gap-4 border-b border-black pb-2">
        <StoreBlock t={t} store={store} />
        <div className="text-right">
          <div className="font-bold uppercase" style={{ fontSize: "1.2em" }}>{t.title}</div>
          {meta}
        </div>
      </header>
      <section className="mt-2 flex items-start justify-between gap-4">
        <div><div className="font-semibold">Khách hàng</div>{customer}</div>
        <CodeBarcode code={d.code} t={t} />
      </section>
      <Lines t={t} lines={d.lines} prices={t.showPrices} />
      <section className="mt-3 flex items-start justify-between gap-4">
        <div className="flex-1">
          {t.showNote && d.note && <p><b>Ghi chú:</b> {d.note}</p>}
          {qrBlock && <div className="mt-2 inline-block">{qrBlock}</div>}
        </div>
        {totals && <div className="w-1/2">{totals}</div>}
      </section>
      <Signatures t={t} left="Người bán" right="Khách hàng" />
      <Footer t={t} />
    </Sheet>
  );
}
