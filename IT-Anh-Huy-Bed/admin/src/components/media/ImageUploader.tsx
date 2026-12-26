"use client";

import { useRef, useState, type DragEvent } from "react";
import { ImagePlus, Loader2, UploadCloud } from "lucide-react";
import { AdminApiError } from "@/lib/admin-api";
import { opsApi, type UploadedMedia } from "@/lib/ops-api";

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/gif";
const MAX_MB = 10;

interface Props {
  folder?: string;
  multiple?: boolean;
  label?: string;
  compact?: boolean;
  onUploaded: (files: UploadedMedia[]) => void | Promise<void>;
}

/** Drag-and-drop or click-to-pick image upload. Files go to the backend, which stores them in R2 or on disk. */
export default function ImageUploader({ folder = "products", multiple = true, label, compact, onUploaded }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handle(list: FileList | null) {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    const tooBig = files.find((f) => f.size > MAX_MB * 1024 * 1024);
    if (tooBig) {
      setError(`Ảnh "${tooBig.name}" lớn hơn ${MAX_MB}MB.`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const uploaded = await opsApi.upload(files.slice(0, 20), folder);
      await onUploaded(uploaded);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.detail : "Tải ảnh thất bại, vui lòng thử lại.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void handle(e.dataTransfer.files);
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-label={label ?? "Tải ảnh lên"}
        onClick={() => !busy && input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !busy && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed text-center transition-colors ${
          compact ? "px-3 py-3" : "px-4 py-7"
        } ${dragging ? "border-[var(--brand-primary)] bg-sky-50" : "border-[var(--border-subtle)] hover:border-[var(--brand-primary)] hover:bg-slate-50"}`}
      >
        {busy ? (
          <Loader2 className="h-6 w-6 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
        ) : compact ? (
          <ImagePlus className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
        ) : (
          <UploadCloud className="h-7 w-7 text-[var(--brand-primary)]" aria-hidden="true" />
        )}
        <p className="text-sm font-medium text-[var(--text-primary)]">
          {busy ? "Đang tải ảnh..." : label ?? "Kéo thả ảnh vào đây hoặc bấm để chọn"}
        </p>
        {!compact && (
          <p className="text-xs text-[var(--text-secondary)]">
            JPG, PNG, WEBP, AVIF · tối đa {MAX_MB}MB/ảnh{multiple ? " · chọn nhiều ảnh cùng lúc" : ""}
          </p>
        )}
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          multiple={multiple}
          className="sr-only"
          onChange={(e) => void handle(e.target.files)}
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-[var(--status-danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
