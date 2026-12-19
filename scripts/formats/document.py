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


def letterhead(doc, kallpa=False):
    sec = doc.sections[0]
    sec.header_distance = Pt(31 if kallpa else 34)
    sec.footer_distance = Pt(47 if kallpa else 46)
    h = sec.header.paragraphs[0]
    h.paragraph_format.line_spacing = Pt(1)
    head = table(sec.header, [241, 241], False, 0, 0)
    a, b = row(head, 62 if kallpa else 52)
    if kallpa:
        from gloria_format import LOGO_SVG
        colocar_svg(a.paragraphs[0], LOGO_SVG, 109)
    else:
        a.paragraphs[0].add_run().add_picture(str(LOGO), width=Pt(104))
    revision = cell(b, "COM-FR-001 Cotización rev.0\n20/04/2026", RIGHT, 9)
    revision.runs[0].italic = True
    if kallpa:
        revision.paragraph_format.space_after = Pt(7.2)
    tag(tag(head._tbl.tblPr, "tblBorders"), "bottom", val="single", sz=5, color="111111")
    sec.footer.paragraphs[0].paragraph_format.line_spacing = Pt(1)
    foot = (table(sec.footer, [320, 28, 134], False, 1, 0, indent=4) if kallpa else
            table(sec.footer, [319, 27, 136], False, 1, 0))
    company, _, number = row(foot, 31)
    cell(company, "ARCO IRIS MAQUISERVICIOS E.I.R.L. – RUC: 20502475623\n"
         "Contacto: Gianella Vela – costos@arcoiris.com.pe – Cel.: +51 942 762 559\n"
         "AV. UNIVERSITARIA # 5416, MZ J LOTE 41, LOS OLIVOS – LIMA", CENTER, 7, True, "000000")
    p = cell(number, "Página ", CENTER, 13 if kallpa else 12, True, "000000")
    if kallpa:
        # CHARFORMAT aplica también al contador automático el estilo del pie.
        def field_run():
            return text(p, "", 13, True, color="FFFFFF")._r

        tag(field_run(), "fldChar", fldCharType="begin")
        tag(field_run(), "instrText").text = r"PAGE \* CHARFORMAT"
        tag(field_run(), "fldChar", fldCharType="separate")
        text(p, "1", 13, True, color="FFFFFF")
        tag(field_run(), "fldChar", fldCharType="end")
    else:
        tag(p._p, "fldSimple", instr="PAGE")


def amount(value):
    return f"{Decimal(value):,.{max(2, len(value.partition('.')[2]))}f}"


def pricing(doc, data, kallpa=False):
    t = (table(doc, [36, 245, 34.5, 37.5, 61.5, 67.5], padding=3.5, vertical=0, indent=7.2)
         if kallpa else table(doc, [36, 245, 35, 38, 60, 68], vertical=0.5))
    for c, label in zip(row(t, 15.25 if kallpa else 16, True), ("ITEM", "DESCRIPCIÓN", "UND", "CANT", "P UNIT", "TOTAL")):
        cell(c, label, CENTER, 9, True, DARK, True)
    group = None
    for indice, item in enumerate(data["partidas"]):
        code = item["item"].split(".")[0]
        if group != code:
            group = code
            cells = row(t, 15.1 if kallpa else 15)
            cell(cells[0], code, CENTER, 8.5 if kallpa else 9, True, "ECECEC", True)
            if len(item["agrupador"]) > (65 if kallpa else 45):
                cell(cells[1].merge(cells[5]), item["agrupador"], LEFT, 8.5, True, "ECECEC", True)
            else:
                cell(cells[1], item["agrupador"], LEFT, 8.5, True, "ECECEC", True)
                for c in cells[2:]:
                    cell(c, "", background="ECECEC", keep=True)
        cells = row(t, 13.9 if kallpa else 14.5)
        for j, key in enumerate(("item", "descripcion", "um", "cantidad", "precio", "subtotal")):
            value = item[key] if j < 3 else amount(item[key])
            # Evitar una única partida aislada al inicio de la página del resumen.
            cell(cells[j], value, (CENTER, LEFT, CENTER, CENTER if kallpa else RIGHT, RIGHT, RIGHT)[j],
                 keep=kallpa and indice == len(data["partidas"]) - 2)
    totals, rates = data["totales"], data["porcentajes"]
    lines = [("subtotal", "Costo Directo"), ("gastos", "Gastos Generales"), ("utilidad", "Utilidad")]
    if Decimal(totals["descuento"]):
        lines.append(("descuento", "Descuento"))
    for key, label in lines + [("total", "Valor de la Oferta")]:
        last = key == "total"
        cells = row(t, (14.4 if last else 15.15) if kallpa else 15)
        lead, title = cells[0].merge(cells[1]), cells[2].merge(cells[4])
        if key in rates:
            suffix = "%" if kallpa and key == "gastos" else " %"
            label += f" ({rates[key]}{suffix})"
        legend = "PRECIO A TODO COSTO, NO INCLUYE I.G.V" if data["sin_igv"] else data["moneda"]
        if kallpa and not last:
            borders = tag(lead._tc.get_or_add_tcPr(), "tcBorders")
            tag(borders, "left", val="nil")
            if key in ("gastos", "utilidad", "descuento"):
                tag(borders, "bottom", val="nil")
            if key in ("utilidad", "descuento"):
                tag(borders, "top", val="nil")
        cell(lead, legend if last else "", LEFT, 9 if kallpa else 8.5, True, DARK if last else None, True)
        cell(title, label, CENTER, 9 if kallpa else 8.5, True, "F2F2F2" if last else None, True)
        cell(cells[-1], amount(totals[key]), RIGHT, 8.5, True, "FFF2CC" if last else None, True)
    if data["letras"]:
        cells = row(t, 13.9 if kallpa else 15)
        cell(cells[0].merge(cells[-1]), data["letras"], LEFT, 8.5, True, DARK, True)
    if data["sin_igv"]:
        text(para(doc, 7 if kallpa else 6, 10, CENTER), "Más IGV 18%", 13, True)


def write_document(data, dest):
    doc = setup(612, 792, 65, 109, 104)
    from kallpa_format import es_kallpa
    f = data["fields"]
    kallpa = es_kallpa(f)
    if kallpa:
        doc.sections[0].top_margin = Pt(108)
    letterhead(doc, kallpa)
    doc.core_properties.title = f"Cotización {data['codigo']}"
    title = f["cotizacion"] or data["codigo"]
    heading = para(doc, 0, 5 if kallpa else 6, CENTER, True)
    if kallpa:
        heading.paragraph_format.line_spacing = Pt(23)
    text(heading, "COTIZACIÓN N° " + title, 16, True, True, underline=True)
    p = para(doc, after=7.4 if kallpa else 8, keep=True)
    text(p, "Fecha: ", 11, True, True)
    text(p, f["fecha"], 11, italic=True, underline=True)
    box = row(table(doc, [482], padding=6, vertical=3.6 if kallpa else 4, indent=12.3 if kallpa else None))[0]
    for i, (key, label) in enumerate((("cliente", "CLIENTE"), ("ruc", "RUC"), ("direccion", "DIRECCIÓN"),
                                     ("solicitante", "ATENCIÓN"), ("descripcion", "ASUNTO"), ("codigo", "CAIM"))):
        p = box.add_paragraph() if i else box.paragraphs[0]
        p.paragraph_format.line_spacing = Pt(14.4 if kallpa else 14.5)
        text(p, label + ": ", 11, True, True)
        text(p, data["codigo"] if key == "codigo" else f[key] or "—", 11, italic=True)
    saludo = "De nuestra consideración;" if kallpa else "De nuestra consideración,"
    text(para(doc, 25 if kallpa else 20, 25.4 if kallpa else 16, keep=True), saludo)
    p = para(doc, after=4, keep=True)
    intro = "Le hacemos llegar nuestra cotización por el servicio de "
    if kallpa:
        intro = "Le hacemos llegar nuestra cotización " + ("por el " if f["descripcion"].upper().startswith("SERVICIO ") else "para ")
    text(p, intro)
    text(p, f["descripcion"], italic=True)
    text(p, ", según el siguiente detalle:")

    def bullets(label, value, under=False, first=False):
        before, after = (16, 7)
        if kallpa:
            if under:
                before, after = 19.5, 17.4
            elif first:
                before, after = 27.3, 7
            else:
                before, after = 23.5, 4
        text(para(doc, before, after, keep=True), label + (":" if kallpa else ""), bold=True, underline=under)
        for line in (s.strip() for s in (value or "—").splitlines() if s.strip()):
            p = para(doc, after=3.5 if kallpa else 4)
            fmt = p.paragraph_format
            fmt.left_indent = Pt(23)
            fmt.first_line_indent = Pt(-13)
            if kallpa and value:
                fmt.keep_together = True
                p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
                fmt.tab_stops.add_tab_stop(Pt(23))
                text(p, "-", size=10).font.name = "Times New Roman"
                text(p, "\t" + line.lstrip("•-– "))
            else:
                text(p, "-    " + line.lstrip("•- ") if value else "—")

    bullets("ALCANCE", f["alcance"] or f["descripcion"], True)
    text(para(doc, 20 if kallpa else 14, 17 if kallpa else 12, keep=True), "PROPUESTA ECONÓMICA:" if kallpa else "PROPUESTA ECONÓMICA", bold=True, underline=True)
    text(para(doc, after=18 if kallpa else 13, keep=True), "El presupuesto se contempla a suma alzada, según las siguientes partidas:")
    pricing(doc, data, kallpa)
    for key, heading in (("incluye", "Arco Iris Maquiservicios EIRL proporcionará"),
                         ("aporta", "El cliente proporcionará"), ("consideraciones", "Exclusiones")):
        bullets(heading, f[key], first=key == "incluye")
    bar = row(table(doc, [482], False, 4.25 if kallpa else 5, 1 if kallpa else 1.5), 16 if kallpa else 17)[0]
    cell(bar, "Condiciones Comerciales:" if kallpa else "Condiciones Comerciales", LEFT, 11, True, "000000", True)
    for n, (key, label) in enumerate((("pago", "Forma de Pago" if kallpa else "Forma de pago"), ("validez", "Validez de la oferta"),
                                    ("inicio", "Inicio de obra"), ("entrega", "Tiempo de ejecución")), 1):
        p = para(doc, (5.5 if n == 1 else 3.5) if kallpa else 4, 0, keep=True)
        p.paragraph_format.left_indent = Pt(5 if kallpa else 7)
        text(p, f"{n}. {label}: " if kallpa else f"{n}.  {label}: ", bold=True)
        text(p, f[key] or "—")
    text(para(doc, before=54 if kallpa else 22, keep=True), "Sin otro particular, quedamos a su disposición.")
    text(para(doc, before=56.9 if kallpa else 16, align=CENTER, keep=True), "Atentamente,")
    if kallpa:
        from gloria_format import FIRMA_SVG
        colocar_svg(para(doc, before=3, align=CENTER), FIRMA_SVG, 165)
    else:
        text(para(doc, before=45, align=CENTER), "ARCO IRIS MAQUISERVICIOS E.I.R.L.", 9, True)
    doc.save(dest)
