"""Composición nativa en Word del modelo COM-FR-001, con sus medidas en puntos."""
from decimal import Decimal
import unicodedata

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

CENTER = WD_ALIGN_PARAGRAPH.CENTER
RIGHT = WD_ALIGN_PARAGRAPH.RIGHT
LEFT = WD_ALIGN_PARAGRAPH.LEFT
DARK = "393939"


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


def table(owner, widths, grid=True, padding=3, vertical=1.5, indent=None):
    t = owner.add_table(rows=0, cols=len(widths), width=Pt(sum(widths))) if not hasattr(owner, "sections") else owner.add_table(rows=0, cols=len(widths))
    t.autofit = False
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for col, width in zip(t.columns, widths):
        col.width = Pt(width)
    props = t._tbl.tblPr
    if indent is not None:
        t.alignment = WD_TABLE_ALIGNMENT.LEFT
        tag(props, "tblInd", w=round(indent * 20), type="dxa")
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


def cell_borders(c, **edges):
    props = c._tc.get_or_add_tcPr()
    existing = props.find(qn("w:tcBorders"))
    if existing is not None:
        props.remove(existing)
    borders = tag(props, "tcBorders")
    for edge in ("top", "left", "bottom", "right"):
        if edges.get(edge) == "nil":
            tag(borders, edge, val="nil")
        else:
            tag(borders, edge, val="single", sz=4, color="000000")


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


def colocar_svg(parrafo, archivo, ancho):
    """Incrusta el SVG original y su propia imagen de compatibilidad para Word anterior a 2016."""
    import base64
    import re
    from io import BytesIO
    from docx.opc.part import Part
    from docx.opc.constants import RELATIONSHIP_TYPE as RT
    from lxml import etree

    contenido = archivo.read_bytes()
    imagen = re.search(rb"data:image/png;base64,([A-Za-z0-9+/=\s]+)", contenido)
    if not imagen:
        raise ValueError(f"Falta la imagen de compatibilidad en {archivo.name}.")
    figura = parrafo.add_run().add_picture(BytesIO(base64.b64decode(imagen[1])), width=Pt(ancho))
    paquete = parrafo.part.package
    pieza = Part(paquete.next_partname("/word/media/recurso%d.svg"), "image/svg+xml", contenido, paquete)
    relacion = parrafo.part.relate_to(pieza, RT.IMAGE)
    blip = figura._inline.graphic.graphicData.pic.blipFill.blip
    extensiones = etree.SubElement(blip, qn("a:extLst"))
    ext = etree.SubElement(extensiones, qn("a:ext"), uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}")
    ns = "http://schemas.microsoft.com/office/drawing/2016/SVG/main"
    svg = etree.SubElement(ext, f"{{{ns}}}svgBlip", nsmap={"asvg":ns})
    svg.set(qn("r:embed"), relacion)


def letterhead(doc):
    from gloria_format import LOGO_SVG

    sec = doc.sections[0]
    sec.header_distance = Pt(31)
    sec.footer_distance = Pt(47)
    h = sec.header.paragraphs[0]
    h.paragraph_format.line_spacing = Pt(1)
    head = table(sec.header, [241, 241], False, 0, 0)
    a, b = row(head, 62)
    colocar_svg(a.paragraphs[0], LOGO_SVG, 109)
    revision = cell(b, "COM-FR-001 Cotización rev.0\n20/04/2026", RIGHT, 9)
    revision.runs[0].italic = True
    revision.paragraph_format.space_after = Pt(7.2)
    tag(tag(head._tbl.tblPr, "tblBorders"), "bottom", val="single", sz=5, color="111111")
    sec.footer.paragraphs[0].paragraph_format.line_spacing = Pt(1)
    foot = table(sec.footer, [320, 28, 134], False, 1, 0, indent=4)
    company, _, number = row(foot, 31)
    cell(company, "ARCO IRIS MAQUISERVICIOS E.I.R.L. – RUC: 20502475623\n"
         "Contacto: Gianella Vela – costos@arcoiris.com.pe – Cel.: +51 942 762 559\n"
         "AV. UNIVERSITARIA # 5416, MZ J LOTE 41, LOS OLIVOS – LIMA", CENTER, 7, True, "000000")
    p = cell(number, "Página ", CENTER, 13, True, "000000")

    # CHARFORMAT aplica también al contador automático el estilo del pie.
    def field_run():
        return text(p, "", 13, True, color="FFFFFF")._r

    tag(field_run(), "fldChar", fldCharType="begin")
    tag(field_run(), "instrText").text = r"PAGE \* CHARFORMAT"
    tag(field_run(), "fldChar", fldCharType="separate")
    text(p, "1", 13, True, color="FFFFFF")
    tag(field_run(), "fldChar", fldCharType="end")


def amount(value):
    return f"{Decimal(value):,.{max(2, len(value.partition('.')[2]))}f}"


def unit(value):
    return str(value or "").strip().upper()


def currency_sign(moneda):
    text = unicodedata.normalize("NFD", moneda or "").encode("ascii", "ignore").decode().upper()
    if "DOLAR" in text or "USD" in text or text.strip() in {"$", "US$"}:
        return "US$"
    return "S/"


def money(value, moneda):
    return f"{currency_sign(moneda)} {amount(value)}"


def pricing(doc, data):
    t = table(doc, [36, 245, 34.5, 37.5, 61.5, 67.5], padding=3.5, vertical=0, indent=7.2)
    for c, label in zip(row(t, 15.25, True), ("ITEM", "DESCRIPCIÓN", "UND", "CANT", "P UNIT", "TOTAL")):
        cell(c, label, CENTER, 9, True, DARK, True)
    group = None
    for indice, item in enumerate(data["partidas"]):
        code = item["item"].split(".")[0]
        if item["agrupador"] and group != code:
            group = code
            cells = row(t, 15.1)
            cell(cells[0], code, CENTER, 8.5, True, "ECECEC", True)
            if len(item["agrupador"]) > 65:
                cell(cells[1].merge(cells[5]), item["agrupador"], LEFT, 8.5, True, "ECECEC", True)
            else:
                cell(cells[1], item["agrupador"], LEFT, 8.5, True, "ECECEC", True)
                for c in cells[2:]:
                    cell(c, "", background="ECECEC", keep=True)
        cells = row(t, 13.9)
        for j, key in enumerate(("item", "descripcion", "um", "cantidad", "precio", "subtotal")):
            value = unit(item[key]) if key == "um" else item[key] if j < 3 else amount(item[key])
            # Evitar una única partida aislada al inicio de la página del resumen.
            cell(cells[j], value, (CENTER, LEFT, CENTER, CENTER, RIGHT, RIGHT)[j],
                 keep=indice == len(data["partidas"]) - 2)
    totals, rates = data["totales"], data["porcentajes"]
    lines = [("subtotal", "Costo Directo"), ("gastos", "Gastos Generales"), ("utilidad", "Utilidad")]
    if Decimal(totals["descuento"]):
        lines.append(("descuento", "Descuento"))
    lines.append(("total", "Valor de la Oferta"))
    if "igv" in totals:
        lines.append(("igv", "I.G.V."))
    if "total_con_igv" in totals:
        lines.append(("total_con_igv", "Valor Total de la Oferta"))
    sin_igv = data["sin_igv"] and "igv" not in totals and "total_con_igv" not in totals
    legend = data["moneda"]
    if sin_igv:
        legend = "PRECIO A TODO COSTO, NO INCLUYE I.G.V"
        if data["moneda"] and not data["letras"]:
            legend += " (" + data["moneda"] + ")"
    for key, label in lines:
        last = key == lines[-1][0]
        cells = row(t, 14.4 if last else 15.15)
        lead, title = cells[0].merge(cells[1]), cells[2].merge(cells[4])
        if key in rates:
            label += f" ({rates[key]} %)" if key != "igv" else f" ({rates[key]}%)"
        cell_borders(lead)
        cell_borders(title)
        cell_borders(cells[-1])
        cell(lead, legend if last else "", LEFT, 9, True, DARK if last else None, True)
        cell(title, label, CENTER, 9, True, "F2F2F2" if last else None, True)
        cell(cells[-1], money(totals[key], data["moneda"]), RIGHT, 8.5, True, "FFF2CC" if last else None, True)
    if data["letras"]:
        cells = row(t, 13.9)
        cell(cells[0].merge(cells[-1]), data["letras"], LEFT, 8.5, True, DARK, True)
    if sin_igv:
        text(para(doc, 7, 10, CENTER), f"Más IGV {rates.get('igv', '18')}%", 13, True)


def write_document(data, dest):
    from gloria_format import FIRMA_SVG

    doc = setup(612, 792, 65, 108, 104)
    f = data["fields"]
    letterhead(doc)
    doc.core_properties.title = f"Cotización {data['codigo']}"
    title = f["cotizacion"] or data["codigo"]
    heading = para(doc, 2, 8, CENTER, True)
    heading.paragraph_format.line_spacing = Pt(22)
    text(heading, "COTIZACIÓN N° " + title, 16, True, True, underline=True)
    p = para(doc, after=10, keep=True)
    text(p, "Fecha: ", 11, True, True)
    text(p, f["fecha"], 11, italic=True, underline=True)
    box = row(table(doc, [482], padding=8, vertical=4.2, indent=12.3))[0]
    for i, (key, label) in enumerate((("cliente", "CLIENTE"), ("ruc", "RUC"), ("direccion", "DIRECCIÓN"),
                                     ("solicitante", "ATENCIÓN"), ("descripcion", "ASUNTO"), ("codigo", "CAIM"))):
        p = box.add_paragraph() if i else box.paragraphs[0]
        p.paragraph_format.line_spacing = Pt(15.2)
        p.paragraph_format.space_after = Pt(1.4)
        p.paragraph_format.tab_stops.add_tab_stop(Pt(78), WD_TAB_ALIGNMENT.LEFT)
        text(p, label + ":", 11, True, True)
        text(p, "\t" + (data["codigo"] if key == "codigo" else f[key] or "—"), 11, italic=True)
    text(para(doc, 16, 8, keep=True), "De nuestra consideración,")
    p = para(doc, after=12, keep=True)
    intro = "Le hacemos llegar nuestra cotización " + ("por el " if f["descripcion"].upper().startswith("SERVICIO ") else "para ")
    text(p, intro)
    text(p, f["descripcion"], italic=True)
    text(p, ", según el siguiente detalle:")

    def bullets(label, value, under=False, first=False):
        if under:
            before, after = 14, 8
        elif first:
            before, after = 16, 8
        else:
            before, after = 14, 6
        text(para(doc, before, after, keep=True), label + ":", bold=True, underline=under)
        for line in (s.strip() for s in (value or "—").splitlines() if s.strip()):
            p = para(doc, after=2.4)
            fmt = p.paragraph_format
            fmt.left_indent = Pt(22)
            fmt.first_line_indent = Pt(-12)
            if value:
                fmt.keep_together = True
                p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
                fmt.tab_stops.add_tab_stop(Pt(22))
                text(p, "-", size=10).font.name = "Times New Roman"
                text(p, "\t" + line.lstrip("•-– "))
            else:
                text(p, "—")

    bullets("ALCANCE", f["alcance"] or f["descripcion"], True)
    text(para(doc, 16, 8, keep=True), "PROPUESTA ECONÓMICA:", bold=True, underline=True)
    text(para(doc, after=10), "El presupuesto se contempla a suma alzada, según las siguientes partidas:")
    pricing(doc, data)
    for key, heading in (("incluye", "Arco Iris Maquiservicios EIRL proporcionará"),
                         ("aporta", "El cliente proporcionará"), ("consideraciones", "EXCLUSIONES")):
        bullets(heading, f[key], first=key == "incluye")
    para(doc, before=8)
    bar = row(table(doc, [482], False, 4.25, 1), 16)[0]
    cell(bar, "Condiciones Comerciales:", LEFT, 11, True, "000000", True)
    for n, (key, label) in enumerate((("pago", "Forma de Pago"), ("validez", "Validez de la oferta"),
                                    ("inicio", "Inicio de obra"), ("entrega", "Tiempo de ejecución")), 1):
        p = para(doc, 6 if n == 1 else 3.2, keep=True)
        p.paragraph_format.left_indent = Pt(5)
        text(p, f"{n}. {label}: ", bold=True)
        text(p, f[key] or "—")
    cierre = [line.strip() for line in f["cierre"].splitlines() if line.strip()]
    for i, line in enumerate(cierre):
        firma = i == len(cierre) - 1
        text(para(doc, before=22 if i == 0 else 16 if firma else 3.5,
                  align=CENTER if firma else LEFT, keep=True), line)
    colocar_svg(para(doc, before=4, align=CENTER), FIRMA_SVG, 165)
    doc.save(dest)
