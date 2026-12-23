"""PDF comercial local para equipos donde Word no permite automatización."""
import base64
import os
import re
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, KeepTogether

from document import amount, money, unit
from gloria_format import LOGO_SVG, FIRMA_SVG


def fonts():
    root = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "Fonts"
    names = ("calibri.ttf", "calibrib.ttf", "calibrii.ttf", "calibriz.ttf")
    if all((root / name).exists() for name in names):
        for family, name in zip(("Commercial", "Commercial-Bold", "Commercial-Italic", "Commercial-BoldItalic"), names):
            if family not in pdfmetrics.getRegisteredFontNames():
                pdfmetrics.registerFont(TTFont(family, str(root / name)))
        pdfmetrics.registerFontFamily("Commercial", normal="Commercial", bold="Commercial-Bold",
                                      italic="Commercial-Italic", boldItalic="Commercial-BoldItalic")
        return "Commercial"
    return "Helvetica"


def image_asset(path):
    match = re.search(rb"data:image/png;base64,([A-Za-z0-9+/=\s]+)", path.read_bytes())
    if not match:
        raise ValueError("Falta la imagen de compatibilidad del membrete.")
    return BytesIO(base64.b64decode(match[1]))


def write_pdf(data, dest):
    font = fonts()
    logo = ImageReader(image_asset(LOGO_SVG))
    signature = image_asset(FIRMA_SVG)
    dark = colors.HexColor("#393939")

    def p(value, size=11, bold=False, italic=False, align=TA_LEFT, color="#000000", underline=False):
        value = escape(str(value or "")).replace("\n", "<br/>")
        if underline:
            value = "<u>" + value + "</u>"
        style = ParagraphStyle("text", fontName=font, fontSize=size, leading=size * 1.23,
                               alignment=align, textColor=colors.HexColor(color), splitLongWords=True)
        if bold and italic:
            value = "<b><i>" + value + "</i></b>"
        elif bold:
            value = "<b>" + value + "</b>"
        elif italic:
            value = "<i>" + value + "</i>"
        return Paragraph(value or "&#160;", style)

    def gap(n):
        return Spacer(1, n)

    def numeric(value, width):
        size = 8.5
        measured = pdfmetrics.stringWidth(value, font, size)
        if measured > width - 8:
            size *= (width - 8) / measured
        return p(value, size, align=TA_RIGHT)

    def grid(rows, widths, extra=(), repeat=0):
        table = Table(rows, colWidths=widths, repeatRows=repeat, hAlign="CENTER")
        table.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 3),
            ("RIGHTPADDING", (0, 0), (-1, -1), 3),
            ("TOPPADDING", (0, 0), (-1, -1), 2),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            *extra,
        ]))
        return table

    def draw_image(canvas, image, x, y, width):
        iw, ih = image.getSize()
        canvas.drawImage(image, x, y, width, width * ih / iw, mask="auto")

    def decorate(canvas, doc):
        canvas.saveState()
        draw_image(canvas, logo, 65, 722, 109)
        canvas.setFont(font, 9)
        canvas.drawRightString(547, 750, "COM-FR-001 Cotización rev.0")
        canvas.drawRightString(547, 739, "20/04/2026")
        canvas.line(65, 715, 547, 715)
        canvas.setFillColor(colors.black)
        canvas.rect(69, 31, 482, 32, fill=1, stroke=0)
        canvas.setFillColor(colors.white)
        canvas.setFont(font, 7)
        for y, line in ((53, "ARCO IRIS MAQUISERVICIOS E.I.R.L. – RUC: 20502475623"),
                        (45, "Contacto: Gianella Vela – costos@arcoiris.com.pe – Cel.: +51 942 762 559"),
                        (37, "AV. UNIVERSITARIA # 5416, MZ J LOTE 41, LOS OLIVOS – LIMA")):
            canvas.drawCentredString(229, y, line)
        canvas.setFont(font, 13)
        canvas.drawCentredString(484, 42, "Página " + str(doc.page))
        canvas.restoreState()

    f = data["fields"]
    story = [p("COTIZACIÓN N° " + (f["cotizacion"] or data["codigo"]), 16, True, True, TA_CENTER, underline=True),
             gap(8), p("Fecha: " + f["fecha"], 11, italic=True), gap(10)]
    labels = (("cliente", "CLIENTE"), ("ruc", "RUC"), ("direccion", "DIRECCIÓN"),
              ("solicitante", "ATENCIÓN"), ("descripcion", "ASUNTO"), ("codigo", "CAIM"))
    box = []
    for key, label in labels:
        val = data["codigo"] if key == "codigo" else f[key] or "—"
        box.append([p(label + ":", bold=True), p(val, italic=True)])
    story += [grid(box, [78, 404], [("BOX", (0, 0), (-1, -1), 0.6, colors.black),
                                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]), gap(16),
              p("De nuestra consideración,"), gap(8),
              p("Le hacemos llegar nuestra cotización para " + f["descripcion"] + ", según el siguiente detalle:"), gap(12),
              p("ALCANCE:", bold=True, underline=True), gap(8)]

    def bullets(value):
        for line in (value or "—").splitlines():
            if line.strip():
                story.extend([p("-  " + line.lstrip("•-– "), 11), gap(2.4)])

    bullets(f["alcance"] or f["descripcion"])
    story += [gap(16), p("PROPUESTA ECONÓMICA:", bold=True, underline=True), gap(8),
              p("El presupuesto se contempla a suma alzada, según las siguientes partidas:"), gap(10)]
    rows = [[p(s, 9, True, align=TA_CENTER, color="#FFFFFF") for s in
             ("ITEM", "DESCRIPCIÓN", "UND", "CANT", "P UNIT", "TOTAL")]]
    styles = [("GRID", (0, 0), (-1, -1), 0.4, colors.black),
              ("BACKGROUND", (0, 0), (-1, 0), dark)]
    group = None
    for item in data["partidas"]:
        code = item["item"].split(".")[0]
        if item["agrupador"] and group != code:
            group = code
            idx = len(rows)
            rows.append([p(code, 8.5, True, align=TA_CENTER), p(item["agrupador"], 8.5, True), "", "", "", ""])
            styles.extend([("SPAN", (1, idx), (5, idx)), ("BACKGROUND", (0, idx), (-1, idx), colors.HexColor("#ECECEC"))])
        rows.append([p(item["item"], 8.5, align=TA_CENTER), p(item["descripcion"], 8.5),
                     p(unit(item["um"]), 8.5, align=TA_CENTER),
                     *[numeric(amount(item[k]), width) for k, width in
                       zip(("cantidad", "precio", "subtotal"), (37.5, 61.5, 67.5))]])
    totals = data["totales"]
    lines = [("subtotal", "Costo Directo"), ("gastos", "Gastos Generales"), ("utilidad", "Utilidad")]
    if float(totals["descuento"]):
        lines.append(("descuento", "Descuento"))
    lines.append(("total", "Valor de la Oferta"))
    if "igv" in totals:
        lines.append(("igv", "I.G.V."))
    if "total_con_igv" in totals:
        lines.append(("total_con_igv", "Valor Total de la Oferta"))
    for key, label in lines:
        idx = len(rows)
        rate = data.get("porcentajes", {}).get(key)
        if rate:
            label += " (" + rate + " %)" if key != "igv" else " (" + rate + "%)"
        rows.append(["", "", p(label, 9, True, align=TA_CENTER), "", "",
                     p(money(totals[key], data.get("moneda", "")), 8.5, True, align=TA_RIGHT)])
        styles.extend([("SPAN", (0, idx), (1, idx)), ("SPAN", (2, idx), (4, idx))])
        if key == lines[-1][0]:
            styles.append(("BACKGROUND", (2, idx), (4, idx), colors.HexColor("#F2F2F2")))
            styles.append(("BACKGROUND", (5, idx), (5, idx), colors.HexColor("#FFF2CC")))
    if data.get("letras"):
        idx = len(rows)
        rows.append([p(data["letras"], 8.5, True, color="#FFFFFF"), "", "", "", "", ""])
        styles.extend([("SPAN", (0, idx), (5, idx)), ("BACKGROUND", (0, idx), (5, idx), dark)])
    # ReportLab permite dividir la tabla por filas y repite la cabecera.
    table = Table(rows, colWidths=[36, 245, 34.5, 37.5, 61.5, 67.5], repeatRows=1, hAlign="CENTER")
    table.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                               ("LEFTPADDING", (0, 0), (-1, -1), 3),
                               ("RIGHTPADDING", (0, 0), (-1, -1), 3),
                               ("TOPPADDING", (0, 0), (-1, -1), 2),
                               ("BOTTOMPADDING", (0, 0), (-1, -1), 2), *styles]))
    story.append(table)
    if data.get("sin_igv") and "igv" not in totals:
        story += [gap(7), p("Más IGV " + data.get("porcentajes", {}).get("igv", "18") + "%", 13, True, align=TA_CENTER)]
    for key, label in (("incluye", "Arco Iris Maquiservicios EIRL proporcionará:"),
                       ("aporta", "El cliente proporcionará:"), ("consideraciones", "EXCLUSIONES:")):
        story += [gap(14), p(label, bold=True), gap(6)]
        bullets(f[key])
    story += [gap(12), grid([[p("Condiciones Comerciales:", 11, True, color="#FFFFFF")]], [482],
                             [("BACKGROUND", (0, 0), (-1, -1), colors.black)]), gap(8)]
    for n, (key, label) in enumerate((("pago", "Forma de Pago"), ("validez", "Validez de la oferta"),
                                      ("inicio", "Inicio de obra"), ("entrega", "Tiempo de ejecución")), 1):
        story += [p(f"{n}. {label}: " + (f[key] or "—")), gap(3.2)]
    for i, line in enumerate(f["cierre"].splitlines()):
        story += [gap(22 if i == 0 else 16), p(line, align=TA_CENTER if i else TA_LEFT)]
    iw, ih = ImageReader(signature).getSize()
    signature.seek(0)
    from reportlab.platypus import Image
    sig = Image(signature, width=165, height=165 * ih / iw)
    sig.hAlign = "CENTER"
    story.append(KeepTogether([gap(4), sig]))
    doc = SimpleDocTemplate(str(dest), pagesize=(612, 792), leftMargin=65, rightMargin=65,
                            topMargin=108, bottomMargin=104, title="Cotización " + data["codigo"],
                            author="Arco Iris Maquiservicios")
    doc.build(story, onFirstPage=decorate, onLaterPages=decorate)
