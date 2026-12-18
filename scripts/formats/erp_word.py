"""Versión editable del formato de origen. Mantiene la separación original por páginas."""
from io import BytesIO

import pdfplumber
from pypdf import PdfReader
from docx.shared import Pt
from document import setup, table, row, cell, para, text, tag, CENTER, LEFT, RIGHT


def body_lines(doc, page, start, end):
    last = start
    for line in page.extract_text_lines():
        if not start <= line["top"] < end:
            continue
        font = line["chars"][0]["fontname"]
        size = round(line["chars"][0]["size"] * 2) / 2
        p = para(doc, max(0, line["top"] - last - 1))
        p.paragraph_format.left_indent = Pt(max(0, line["x0"] - 31))
        p.paragraph_format.line_spacing = Pt(size * 1.25)
        text(p, line["text"], size, "Bold" in font, "Italic" in font)
        last = line["top"] + size * 1.25


def original_word(source, dest):
    reader = PdfReader(source)
    with pdfplumber.open(source) as pdf:
        first = pdf.pages[0]
        doc = setup(first.width, first.height, 31, 90, 52)
        section = doc.sections[0]
        section.header_distance = Pt(13)
        section.footer_distance = Pt(15)
        section.header.paragraphs[0].paragraph_format.line_spacing = Pt(1)
        header = table(section.header, [127, 254, first.width - 409], padding=3, vertical=1)
        logo, slogan, number = row(header, 72)
        if reader.pages[0].images:
            logo.paragraphs[0].alignment = CENTER
            logo.paragraphs[0].add_run().add_picture(BytesIO(reader.pages[0].images[0].data),
                                                      width=Pt(96), height=Pt(43))
        _, middle, info = [c for c in first.find_tables()[0].extract()[0] if c is not None]
        cell(slogan, middle, CENTER, 10)
        p = cell(number, "Pág. ", CENTER, 9)
        tag(p._p, "fldSimple", instr="PAGE")
        text(p, f"/{len(pdf.pages)}\n", 9)
        text(p, "\n".join(info.splitlines()[1:]), 9, True)
        footer = section.footer.paragraphs[0]
        footer.alignment = CENTER
        bottom = first.height - 51
        footer.paragraph_format.line_spacing = Pt(10)
        tag(tag(footer._p.get_or_add_pPr(), "pBdr"), "top", val="single", sz=4, color="888888")
        text(footer, "\n".join(l["text"] for l in first.extract_text_lines() if l["top"] >= bottom),
             8, color="666666")
        for idx, page in enumerate(pdf.pages):
            if idx:
                para(doc).paragraph_format.page_break_before = True
                doc.paragraphs[-1].paragraph_format.line_spacing = Pt(1)
            grid = []
            for detected in page.find_tables():
                for r, vals in zip(detected.rows, detected.extract()):
                    if r.bbox[1] > 85 and r.bbox[3] <= bottom + 1:
                        grid.append((r, [v for v in vals if v is not None]))
            if not grid:
                body_lines(doc, page, 88, bottom)
                continue
            body_lines(doc, page, 88, grid[0][0].bbox[1] - 1)
            cols = next(([c[2] - c[0] for c in r.cells if c] for r, v in grid if len(v) == 6),
                        [44, 283, 35, 44, 56, 57])
            t = table(doc, cols, padding=2, vertical=0)
            for r, values in grid:
                cells = row(t, r.bbox[3] - r.bbox[1] - .45)
                if len(values) == 6:
                    title = not values[2] or values[0] == "ITEM"
                    for i, value in enumerate(values):
                        cell(cells[i], value, LEFT if i == 1 and values[0] != "ITEM" else CENTER,
                             8.5, title and i < 2 or values[0] == "ITEM")
                elif len(values) == 1:
                    cell(cells[0].merge(cells[-1]), values[0], LEFT, 8.5, True)
                elif len(values) in (2, 3):
                    cell(cells[0].merge(cells[1]), values[0] if len(values) == 3 else "", LEFT, 8, True)
                    cell(cells[2].merge(cells[4]), values[-2], CENTER, 8, True)
                    cell(cells[-1], values[-1], RIGHT, 8.5, True)
                else:
                    raise ValueError("La tabla tiene una distribución que no corresponde al formato ERP.")
            body_lines(doc, page, grid[-1][0].bbox[3] - 1, bottom)
        doc.save(dest)
