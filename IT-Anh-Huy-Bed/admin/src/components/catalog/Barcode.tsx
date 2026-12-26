import { barcodeBits } from "@/lib/barcode";

/** Crisp SVG barcode with a quiet zone; the human-readable text is printed under it. */
export default function Barcode({ code, height = 40, className }: { code: string; height?: number; className?: string }) {
  const { bits } = barcodeBits(code);
  const quiet = 10;
  const width = bits.length + quiet * 2;
  const rects: { x: number; w: number }[] = [];
  for (let i = 0; i < bits.length; ) {
    if (bits[i] === "1") {
      let j = i;
      while (j < bits.length && bits[j] === "1") j++;
      rects.push({ x: i + quiet, w: j - i });
      i = j;
    } else i++;
  }
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={className} role="img" aria-label={`Mã vạch ${code}`} shapeRendering="crispEdges">
      <rect width={width} height={height} fill="#fff" />
      {rects.map((r) => <rect key={r.x} x={r.x} y={0} width={r.w} height={height} fill="#000" />)}
    </svg>
  );
}
