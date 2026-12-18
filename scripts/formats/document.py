"""Composición nativa en Word del modelo COM-FR-001, con sus medidas en puntos."""
from decimal import Decimal
from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

CENTER = WD_ALIGN_PARAGRAPH.CENTER
RIGHT = WD_ALIGN_PARAGRAPH.RIGHT
LEFT = WD_ALIGN_PARAGRAPH.LEFT
DARK = "393939"
LOGO = Path(__file__).resolve().parents[2] / "src/assets/arco-iris-print.jpg"


def tag(parent, name, **attrs):
    node = OxmlElement("w:" + name)
    for key, value in attrs.items():
        node.set(qn("w:" + key), str(value))
    parent.append(node)
    return node


def setup(width, height, side, top, bottom):
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)
    fmt = style.paragraph_format
    fmt.space_before = fmt.space_after = Pt(0)
    fmt.line_spacing = 1.0
    fmt.widow_control = False
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Pt(width), Pt(height)
    sec.left_margin = sec.right_margin = Pt(side)
    sec.top_margin, sec.bottom_margin = Pt(top), Pt(bottom)
    doc.core_properties.author = "Arco Iris Maquiservicios"
    return doc


def text(p, value, size=11, bold=False, italic=False, color="000000", underline=False):
    run = p.add_run(value)
    run.bold, run.italic, run.underline = bold, italic, underline
    run.font.size = Pt(size)
    run.font.color.rgb = RGBColor.from_string(color)
    return run


def para(owner, before=0, after=0, align=LEFT, keep=False):
    p = owner.add_paragraph()
    p.alignment = align
    f = p.paragraph_format
    f.space_before, f.space_after = Pt(before), Pt(after)
    f.keep_with_next = keep
    return p


def table(owner, widths, grid=True, padding=3, vertical=1.5):
    t = owner.add_table(rows=0, cols=len(widths), width=Pt(sum(widths))) if not hasattr(owner, "sections") else owner.add_table(rows=0, cols=len(widths))
    t.autofit = False
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for col, width in zip(t.columns, widths):
        col.width = Pt(width)
    props = t._tbl.tblPr
    margin = tag(props, "tblCellMar")
    for key in ("left", "right", "top", "bottom"):
        tag(margin, key, w=int(20 * (padding if key in ("left", "right") else vertical)), type="dxa")
    if grid:
        borders = tag(props, "tblBorders")
        for edge in ("top", "bottom", "left", "right", "insideH", "insideV"):
            tag(borders, edge, val="single", sz=4, color="000000")
    return t


def row(t, height=0, header=False):
    r = t.add_row()
    if height:
        r.height = Pt(height)
    props = r._tr.get_or_add_trPr()
    tag(props, "cantSplit")
    if header:
        tag(props, "tblHeader")
    return r.cells


def fill(c, color):
    tag(c._tc.get_or_add_tcPr(), "shd", fill=color)


def cell(c, value, align=LEFT, size=8.5, bold=False, background=None, keep=False):
    c.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    p = c.paragraphs[0]
    p.alignment = align
    p.paragraph_format.keep_with_next = keep
    p.paragraph_format.line_spacing = Pt(size * 1.22)
    if background:
        fill(c, background)
    text(p, value, size, bold, color="FFFFFF" if background in (DARK, "000000") else "000000")
    return p


def letterhead(doc):
    sec = doc.sections[0]
    sec.header_distance = Pt(34)
    sec.footer_distance = Pt(46)
    h = sec.header.paragraphs[0]
    h.paragraph_format.line_spacing = Pt(1)
    head = table(sec.header, [241, 241], False, 0, 0)
    a, b = row(head, 52)
    a.paragraphs[0].add_run().add_picture(str(LOGO), width=Pt(104))
    cell(b, "COM-FR-001 Cotización rev.0\n20/04/2026", RIGHT, 9).runs[0].italic = True
    tag(tag(head._tbl.tblPr, "tblBorders"), "bottom", val="single", sz=5, color="111111")
    sec.footer.paragraphs[0].paragraph_format.line_spacing = Pt(1)
    foot = table(sec.footer, [319, 27, 136], False, 1, 0)
    company, _, number = row(foot, 31)
    cell(company, "ARCO IRIS MAQUISERVICIOS E.I.R.L. – RUC: 20502475623\n"
         "Contacto: Gianella Vela – costos@arcoiris.com.pe – Cel.: +51 942 762 559\n"
         "AV. UNIVERSITARIA # 5416, MZ J LOTE 41, LOS OLIVOS – LIMA", CENTER, 7, True, "000000")
    p = cell(number, "Página ", CENTER, 12, True, "000000")
    tag(p._p, "fldSimple", instr="PAGE")


def amount(value):
    return f"{Decimal(value):,.{max(2, len(value.partition('.')[2]))}f}"


def pricing(doc, data):
    t = table(doc, [36, 245, 35, 38, 60, 68], vertical=0.5)
    for c, label in zip(row(t, 16, True), ("ITEM", "DESCRIPCIÓN", "UND", "CANT", "P UNIT", "TOTAL")):
        cell(c, label, CENTER, 9, True, DARK, True)
    group = None
    for item in data["partidas"]:
        code = item["item"].split(".")[0]
        if group != code:
            group = code
            cells = row(t, 15)
            cell(cells[0], code, CENTER, 9, True, "ECECEC", True)
            if len(item["agrupador"]) > 45:
                cell(cells[1].merge(cells[5]), item["agrupador"], LEFT, 8.5, True, "ECECEC", True)
            else:
                cell(cells[1], item["agrupador"], LEFT, 8.5, True, "ECECEC", True)
                for c in cells[2:]:
                    cell(c, "", background="ECECEC", keep=True)
        cells = row(t, 14.5)
        for j, key in enumerate(("item", "descripcion", "um", "cantidad", "precio", "subtotal")):
            value = item[key] if j < 3 else amount(item[key])
            cell(cells[j], value, (CENTER, LEFT, CENTER, RIGHT, RIGHT, RIGHT)[j])
    totals, rates = data["totales"], data["porcentajes"]
    lines = [("subtotal", "Costo Directo"), ("gastos", "Gastos Generales"), ("utilidad", "Utilidad")]
    if Decimal(totals["descuento"]):
        lines.append(("descuento", "Descuento"))
    for key, label in lines + [("total", "Valor de la Oferta")]:
        last = key == "total"
        cells = row(t, 15)
        lead, title = cells[0].merge(cells[1]), cells[2].merge(cells[4])
        if key in rates:
            label += f" ({rates[key]} %)"
        legend = "PRECIO A TODO COSTO, NO INCLUYE I.G.V" if data["sin_igv"] else data["moneda"]
        cell(lead, legend if last else "", LEFT, 8.5, True, DARK if last else None, True)
        cell(title, label, CENTER, 8.5, True, "F2F2F2" if last else None, True)
        cell(cells[-1], amount(totals[key]), RIGHT, 8.5, True, "FFF2CC" if last else None, True)
    if data["letras"]:
        cells = row(t, 15)
        cell(cells[0].merge(cells[-1]), data["letras"], LEFT, 8.5, True, DARK, True)
    if data["sin_igv"]:
        text(para(doc, 6, 10, CENTER), "Más IGV 18%", 13, True)


def write_document(data, dest):
    doc = setup(612, 792, 65, 109, 104)
    letterhead(doc)
    f = data["fields"]
    doc.core_properties.title = f"Cotización {data['codigo']}"
    title = f["cotizacion"] or data["codigo"]
    text(para(doc, 0, 6, CENTER, True), "COTIZACIÓN N° " + title, 16, True, True, underline=True)
    p = para(doc, after=8, keep=True)
    text(p, "Fecha: ", 11, True, True)
    text(p, f["fecha"], 11, italic=True, underline=True)
    box = row(table(doc, [482], padding=6, vertical=4))[0]
    for i, (key, label) in enumerate((("cliente", "CLIENTE"), ("ruc", "RUC"), ("direccion", "DIRECCIÓN"),
                                     ("solicitante", "ATENCIÓN"), ("descripcion", "ASUNTO"), ("codigo", "CAIM"))):
        p = box.add_paragraph() if i else box.paragraphs[0]
        p.paragraph_format.line_spacing = Pt(14.5)
        text(p, label + ": ", 11, True, True)
        text(p, data["codigo"] if key == "codigo" else f[key] or "—", 11, italic=True)
    text(para(doc, 20, 16, keep=True), "De nuestra consideración,")
    p = para(doc, after=4, keep=True)
    text(p, "Le hacemos llegar nuestra cotización por el servicio de ")
    text(p, f["descripcion"], italic=True)
    text(p, ", según el siguiente detalle:")

    def bullets(label, value, under=False):
        text(para(doc, 16, 7, keep=True), label, bold=True, underline=under)
        for line in (s.strip() for s in (value or "—").splitlines() if s.strip()):
            p = para(doc, after=4)
            p.paragraph_format.left_indent = Pt(23)
            p.paragraph_format.first_line_indent = Pt(-13)
            text(p, "-    " + line.lstrip("•- ") if value else "—")

    bullets("ALCANCE", f["alcance"] or f["descripcion"], True)
    text(para(doc, 14, 12, keep=True), "PROPUESTA ECONÓMICA", bold=True, underline=True)
    text(para(doc, after=13, keep=True), "El presupuesto se contempla a suma alzada, según las siguientes partidas:")
    pricing(doc, data)
    for key, heading in (("incluye", "Arco Iris Maquiservicios EIRL proporcionará"),
                         ("aporta", "El cliente proporcionará"), ("consideraciones", "Exclusiones")):
        bullets(heading, f[key])
    bar = row(table(doc, [482], False, 5, 1.5), 17)[0]
    cell(bar, "Condiciones Comerciales", LEFT, 11, True, "000000", True)
    for n, (key, label) in enumerate((("pago", "Forma de pago"), ("validez", "Validez de la oferta"),
                                    ("inicio", "Inicio de obra"), ("entrega", "Tiempo de ejecución")), 1):
        p = para(doc, 4, 0, keep=True)
        p.paragraph_format.left_indent = Pt(7)
        text(p, f"{n}.  {label}: ", bold=True)
        text(p, f[key] or "—")
    text(para(doc, before=22, keep=True), "Sin otro particular, quedamos a su disposición.")
    text(para(doc, before=16, align=CENTER, keep=True), "Atentamente,")
    text(para(doc, before=45, align=CENTER), "ARCO IRIS MAQUISERVICIOS E.I.R.L.", 9, True)
    doc.save(dest)
