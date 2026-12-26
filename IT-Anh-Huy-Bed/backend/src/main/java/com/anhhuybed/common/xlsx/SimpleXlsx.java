package com.anhhuybed.common.xlsx;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;

/**
 * Minimal .xlsx writer/reader (first sheet, plain values) so product files open in Excel without extra libraries.
 * Also reads CSV (comma or semicolon, UTF-8 with or without BOM) for shops that export from other tools.
 */
public final class SimpleXlsx {

    private SimpleXlsx() {}

    /** Write one sheet. Numbers (Long/Integer/BigDecimal) become numeric cells, everything else text. Row 0 is bold. */
    public static byte[] write(String sheetName, List<List<Object>> rows, int[] widths) {
        try (ByteArrayOutputStream bos = new ByteArrayOutputStream(); ZipOutputStream zip = new ZipOutputStream(bos)) {
            put(zip, "[Content_Types].xml", """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
                <Default Extension="xml" ContentType="application/xml"/>
                <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
                <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
                <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
                </Types>""");
            put(zip, "_rels/.rels", """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
                </Relationships>""");
            put(zip, "xl/workbook.xml", """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
                <sheets><sheet name="%s" sheetId="1" r:id="rId1"/></sheets></workbook>""".formatted(esc(sheetName)));
            put(zip, "xl/_rels/workbook.xml.rels", """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
                <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
                </Relationships>""");
            put(zip, "xl/styles.xml", """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
                <numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>
                <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
                <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
                <fill><patternFill patternType="solid"><fgColor rgb="FFE9DCC8"/><bgColor indexed="64"/></patternFill></fill></fills>
                <borders count="1"><border/></borders>
                <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
                <cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
                <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
                <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>
                <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
                </styleSheet>""");
            StringBuilder sb = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>")
                .append("<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">")
                .append("<sheetViews><sheetView workbookViewId=\"0\"><pane ySplit=\"1\" topLeftCell=\"A2\" activePane=\"bottomLeft\" state=\"frozen\"/></sheetView></sheetViews>");
            if (widths != null && widths.length > 0) {
                sb.append("<cols>");
                for (int i = 0; i < widths.length; i++) sb.append("<col min=\"").append(i + 1).append("\" max=\"").append(i + 1).append("\" width=\"").append(widths[i]).append("\" customWidth=\"1\"/>");
                sb.append("</cols>");
            }
            sb.append("<sheetData>");
            for (int r = 0; r < rows.size(); r++) {
                sb.append("<row r=\"").append(r + 1).append("\">");
                List<Object> row = rows.get(r);
                for (int c = 0; c < row.size(); c++) {
                    Object v = row.get(c);
                    if (v == null) continue;
                    String ref = colName(c) + (r + 1);
                    if (r > 0 && (v instanceof Number)) {
                        sb.append("<c r=\"").append(ref).append("\" s=\"2\"><v>").append(new BigDecimal(v.toString()).toPlainString()).append("</v></c>");
                    } else {
                        sb.append("<c r=\"").append(ref).append("\" t=\"inlineStr\"").append(r == 0 ? " s=\"1\"" : "")
                            .append("><is><t xml:space=\"preserve\">").append(esc(String.valueOf(v))).append("</t></is></c>");
                    }
                }
                sb.append("</row>");
            }
            sb.append("</sheetData></worksheet>");
            put(zip, "xl/worksheets/sheet1.xml", sb.toString());
            zip.finish();
            return bos.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Read the first sheet (or a CSV) as rows of trimmed strings; empty trailing cells are dropped. */
    public static List<List<String>> read(byte[] data, String fileName) {
        boolean zip = data.length > 4 && data[0] == 'P' && data[1] == 'K';
        if (!zip) return readCsv(new String(data, StandardCharsets.UTF_8));
        Map<String, byte[]> parts = new HashMap<>();
        try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(data))) {
            ZipEntry e;
            long total = 0;
            while ((e = z.getNextEntry()) != null) {
                String n = e.getName();
                if (n.equals("xl/sharedStrings.xml") || n.equals("xl/workbook.xml") || n.equals("xl/_rels/workbook.xml.rels") || n.startsWith("xl/worksheets/sheet")) {
                    byte[] b = z.readNBytes(60_000_000);
                    total += b.length;
                    if (total > 80_000_000) throw new IllegalArgumentException("File quá lớn");
                    parts.put(n, b);
                }
            }
        } catch (IOException ex) {
            throw new IllegalArgumentException("Không đọc được file Excel (.xlsx)");
        }
        List<String> shared = parts.containsKey("xl/sharedStrings.xml") ? sharedStrings(parts.get("xl/sharedStrings.xml")) : List.of();
        String sheetPath = firstSheetPath(parts);
        byte[] sheet = parts.get(sheetPath);
        if (sheet == null) throw new IllegalArgumentException("File Excel không có trang tính nào");
        return sheetRows(sheet, shared);
    }

    // ---------------------------------------------------------------- internals

    private static XMLStreamReader xml(byte[] b) throws XMLStreamException {
        XMLInputFactory f = XMLInputFactory.newFactory();
        f.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        f.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        return f.createXMLStreamReader(new ByteArrayInputStream(b));
    }

    private static List<String> sharedStrings(byte[] b) {
        List<String> out = new ArrayList<>();
        try {
            XMLStreamReader r = xml(b);
            StringBuilder cur = null;
            boolean inPhonetic = false;
            while (r.hasNext()) {
                int ev = r.next();
                if (ev == XMLStreamConstants.START_ELEMENT) {
                    switch (r.getLocalName()) {
                        case "si" -> cur = new StringBuilder();
                        case "rPh" -> inPhonetic = true;
                        case "t" -> { if (cur != null && !inPhonetic) cur.append(r.getElementText()); }
                        default -> { }
                    }
                } else if (ev == XMLStreamConstants.END_ELEMENT) {
                    if (r.getLocalName().equals("si") && cur != null) { out.add(cur.toString()); cur = null; }
                    if (r.getLocalName().equals("rPh")) inPhonetic = false;
                }
            }
        } catch (XMLStreamException e) {
            throw new IllegalArgumentException("File Excel bị lỗi (sharedStrings)");
        }
        return out;
    }

    private static String firstSheetPath(Map<String, byte[]> parts) {
        try {
            byte[] wb = parts.get("xl/workbook.xml");
            byte[] rels = parts.get("xl/_rels/workbook.xml.rels");
            if (wb != null && rels != null) {
                String rid = null;
                XMLStreamReader r = xml(wb);
                while (r.hasNext() && rid == null) {
                    if (r.next() == XMLStreamConstants.START_ELEMENT && r.getLocalName().equals("sheet")) {
                        for (int i = 0; i < r.getAttributeCount(); i++) if (r.getAttributeLocalName(i).equals("id")) rid = r.getAttributeValue(i);
                    }
                }
                XMLStreamReader rr = xml(rels);
                while (rid != null && rr.hasNext()) {
                    if (rr.next() == XMLStreamConstants.START_ELEMENT && rr.getLocalName().equals("Relationship") && rid.equals(rr.getAttributeValue(null, "Id"))) {
                        String t = rr.getAttributeValue(null, "Target");
                        if (t.startsWith("/")) return t.substring(1);
                        return "xl/" + t;
                    }
                }
            }
        } catch (XMLStreamException ignored) {
            // fall back below
        }
        return "xl/worksheets/sheet1.xml";
    }

    private static List<List<String>> sheetRows(byte[] b, List<String> shared) {
        List<List<String>> rows = new ArrayList<>();
        try {
            XMLStreamReader r = xml(b);
            List<String> row = null;
            int col = 0;
            String type = null;
            while (r.hasNext()) {
                int ev = r.next();
                if (ev == XMLStreamConstants.START_ELEMENT) {
                    String n = r.getLocalName();
                    if (n.equals("row")) {
                        String rn = r.getAttributeValue(null, "r");
                        int idx = rn == null ? rows.size() : Integer.parseInt(rn) - 1;
                        if (idx < 0 || idx > 50_000) {
                            throw new IllegalArgumentException("File Excel vượt quá giới hạn 50.000 dòng cho phép");
                        }
                        while (rows.size() < idx) rows.add(new ArrayList<>());
                        row = new ArrayList<>();
                        col = 0;
                    } else if (n.equals("c") && row != null) {
                        String ref = r.getAttributeValue(null, "r");
                        if (ref != null) col = colIndex(ref);
                        if (col < 0 || col > 128) {
                            throw new IllegalArgumentException("File Excel vượt quá giới hạn 128 cột cho phép");
                        }
                        type = r.getAttributeValue(null, "t");
                    } else if ((n.equals("v") || (n.equals("t") && "inlineStr".equals(type))) && row != null) {
                        String raw = r.getElementText();
                        String val;
                        if ("s".equals(type)) {
                            int i = Integer.parseInt(raw.trim());
                            val = i >= 0 && i < shared.size() ? shared.get(i) : "";
                        } else if ("b".equals(type)) {
                            val = "1".equals(raw.trim()) ? "TRUE" : "FALSE";
                        } else if ("inlineStr".equals(type) || "str".equals(type) || "e".equals(type)) {
                            val = raw;
                        } else {
                            val = number(raw);
                        }
                        while (row.size() < col) row.add("");
                        if (row.size() == col) row.add(val.trim()); else row.set(col, row.get(col) + val.trim());
                    }
                } else if (ev == XMLStreamConstants.END_ELEMENT) {
                    if (r.getLocalName().equals("c")) col++;
                    if (r.getLocalName().equals("row") && row != null) { rows.add(row); row = null; }
                }
            }
        } catch (XMLStreamException | NumberFormatException e) {
            throw new IllegalArgumentException("File Excel bị lỗi, hãy lưu lại dạng .xlsx rồi thử lại");
        }
        return rows;
    }

    private static String number(String raw) {
        try {
            BigDecimal d = new BigDecimal(raw.trim());
            String s = d.stripTrailingZeros().toPlainString();
            return s;
        } catch (NumberFormatException e) {
            return raw;
        }
    }

    static List<List<String>> readCsv(String text) {
        if (text.startsWith("﻿")) text = text.substring(1);
        String first = text.lines().findFirst().orElse("");
        char sep = first.chars().filter(ch -> ch == ';').count() > first.chars().filter(ch -> ch == ',').count() ? ';' : ',';
        List<List<String>> rows = new ArrayList<>();
        List<String> row = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean q = false;
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (q) {
                if (ch == '"' && i + 1 < text.length() && text.charAt(i + 1) == '"') { cell.append('"'); i++; }
                else if (ch == '"') q = false;
                else cell.append(ch);
            } else if (ch == '"') q = true;
            else if (ch == sep) { row.add(cell.toString().trim()); cell.setLength(0); }
            else if (ch == '\n' || ch == '\r') {
                if (ch == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') i++;
                row.add(cell.toString().trim()); cell.setLength(0);
                rows.add(row); row = new ArrayList<>();
            } else cell.append(ch);
        }
        if (cell.length() > 0 || !row.isEmpty()) { row.add(cell.toString().trim()); rows.add(row); }
        return rows;
    }

    static int colIndex(String ref) {
        int n = 0;
        for (char ch : ref.toCharArray()) {
            if (ch >= 'A' && ch <= 'Z') n = n * 26 + (ch - 'A' + 1); else break;
        }
        return n - 1;
    }

    static String colName(int i) {
        StringBuilder b = new StringBuilder();
        for (int n = i + 1; n > 0; n = (n - 1) / 26) b.insert(0, (char) ('A' + (n - 1) % 26));
        return b.toString();
    }

    private static void put(ZipOutputStream zip, String name, String content) throws IOException {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(content.strip().getBytes(StandardCharsets.UTF_8));
        zip.closeEntry();
    }

    private static String esc(String s) {
        StringBuilder b = new StringBuilder(s.length());
        for (char ch : s.toCharArray()) {
            switch (ch) {
                case '&' -> b.append("&amp;");
                case '<' -> b.append("&lt;");
                case '>' -> b.append("&gt;");
                case '"' -> b.append("&quot;");
                default -> { if (ch >= 0x20 || ch == '\t' || ch == '\n' || ch == '\r') b.append(ch); }
            }
        }
        return b.toString();
    }
}
