"""Motor especializado para el formato ERP de Leche Gloria S.A.

Combina análisis geométrico vectorial del PDF, rasterizado de alta resolución
(300 DPI con pypdfium2) y verificación mediante Windows WinRT OCR en español
para detectar contenedores con precisión, reemplazar el logotipo en cada hoja,
insertar la firma del Gerente General, anteponer 'S/' en el cuadro final e
incorporar el contenedor oscuro con el monto total en letras.
"""
from __future__ import annotations

import base64
from decimal import Decimal, ROUND_HALF_UP
from functools import lru_cache
from io import BytesIO
import os
from pathlib import Path
import re
import subprocess
import tempfile

import numpy as np
import pdfplumber
from PIL import Image
from pypdf import PdfReader, PdfWriter
import pypdfium2 as pdfium
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as rl_canvas

from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.shared import Pt
from document import setup, table, row, cell, para, text, tag, fill, CENTER, LEFT, RIGHT

ROOT = Path(__file__).resolve().parents[2]
ASSETS_DIR = ROOT / "src/components/formats/Assets Formato"
LOGO_SVG = ASSETS_DIR / "Arcoiris_Maquiservicios.svg"
FIRMA_SVG = ASSETS_DIR / "Firma Gerente General.svg"
OCR_SCRIPT = ROOT / "src/components/Script Cotizaciones/cotiza/ocr.ps1"

# Color exacto del contenedor oscuro según referencia visual (#3E454C)
DARK_BOX_HEX = "3E454C"
DARK_BOX_RGB = (62 / 255.0, 69 / 255.0, 76 / 255.0)

SUMMARY_LABELS = (
    "Sub Total",
    "Gastos Generales",
    "Utilidad",
    "Total",
    "Dsto",
    "Valor de la Oferta",
    "I.G.V.",
    "IGV",
    "Valor Total de la Oferta",
)


@lru_cache(maxsize=1)
def _register_fonts() -> tuple[str, str]:
    """Registra Calibri y Calibri-Bold de Windows para coincidencia exacta con el ERP."""
    win_fonts = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "Fonts"
    reg = win_fonts / "calibri.ttf"
    bold = win_fonts / "calibrib.ttf"
    arial = win_fonts / "arial.ttf"
    regular_name = "Helvetica"
    son_name = "Helvetica"
    if reg.exists():
        pdfmetrics.registerFont(TTFont("GloriaCalibri", str(reg)))
        regular_name = "GloriaCalibri"
    if bold.exists():
        pdfmetrics.registerFont(TTFont("GloriaCalibriBold", str(bold)))
    if arial.exists():
        pdfmetrics.registerFont(TTFont("GloriaArial", str(arial)))
        son_name = "GloriaArial"
    elif regular_name != "Helvetica":
        son_name = regular_name
    return regular_name, son_name


@lru_cache(maxsize=4)
def load_trimmed_asset(svg_path: Path, percentile_crop: bool = False) -> bytes:
    """Extrae la imagen de alta resolución del SVG en Assets Formato y recorta márgenes vacíos."""
    if not svg_path.exists():
        raise FileNotFoundError(f"No se encontró el recurso requerido: {svg_path.name}")
    raw_svg = svg_path.read_text(encoding="utf-8")
    match = re.search(r"data:image/png;base64,([A-Za-z0-9+/=\s]+)", raw_svg)
    if not match:
        raise ValueError(f"El archivo {svg_path.name} no contiene una imagen PNG válida.")
    im = Image.open(BytesIO(base64.b64decode(match.group(1)))).convert("RGBA")
    arr = np.asarray(im)
    mask = (arr[:, :, 3] > 18) & ((arr[:, :, 0] < 248) | (arr[:, :, 1] < 248) | (arr[:, :, 2] < 248))
    ys, xs = np.where(mask)
    if len(xs):
        if percentile_crop:
            # Evita que algún píxel aislado reduzca el tamaño visual de la firma sin recortar trazos
            x0 = max(0, int(np.percentile(xs, 0.05)) - 4)
            y0 = max(0, int(np.percentile(ys, 0.05)) - 4)
            x1 = min(arr.shape[1], int(np.percentile(xs, 99.95)) + 5)
            y1 = min(arr.shape[0], int(np.percentile(ys, 99.95)) + 5)
        else:
            x0 = max(0, int(xs.min()) - 4)
            y0 = max(0, int(ys.min()) - 4)
            x1 = min(arr.shape[1], int(xs.max()) + 5)
            y1 = min(arr.shape[0], int(ys.max()) + 5)
        im = Image.fromarray(arr[y0:y1, x0:x1])
    buf = BytesIO()
    im.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def numero_a_letras_soles(monto_str: str) -> str:
    """Convierte un importe numérico a formato comercial peruano: SON: ... CON XX/100 SOLES."""
    valor = Decimal(str(monto_str).replace(",", "").strip()).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    entero = int(valor)
    centimos = int((valor - Decimal(entero)) * 100)

    unidades = (
        "", "UNO", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE",
        "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISEIS", "DIECISIETE",
        "DIECIOCHO", "DIECINUEVE", "VEINTE", "VEINTIUNO", "VEINTIDOS", "VEINTITRES",
        "VEINTICUATRO", "VEINTICINCO", "VEINTISEIS", "VEINTISIETE", "VEINTIOCHO", "VEINTINUEVE",
    )
    decenas = (
        "", "DIEZ", "VEINTE", "TREINTA", "CUARENTA", "CINCUENTA",
        "SESENTA", "SETENTA", "OCHENTA", "NOVENTA",
    )
    centenas = (
        "", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS",
        "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS",
    )

    def _menor_mil(n: int, apocopar: bool = False) -> str:
        if n == 0:
            return ""
        if n == 100:
            return "CIEN"
        c, resto = divmod(n, 100)
        partes = [centenas[c]] if c else []
        if resto < 30:
            if resto:
                palabra = unidades[resto]
                if apocopar and resto == 1:
                    palabra = "UN"
                elif apocopar and resto == 21:
                    palabra = "VEINTIUN"
                partes.append(palabra)
        else:
            d, u = divmod(resto, 10)
            if u == 0:
                partes.append(decenas[d])
            else:
                u_txt = "UN" if (apocopar and u == 1) else unidades[u]
                partes.append(f"{decenas[d]} Y {u_txt}")
        return " ".join(partes)

    if entero == 0:
        letras = "CERO"
    else:
        millones, resto_m = divmod(entero, 1_000_000)
        miles, resto_u = divmod(resto_m, 1_000)
        bloques = []
        if millones == 1:
            bloques.append("UN MILLON")
        elif millones > 1:
            bloques.append(f"{_menor_mil(millones, True)} MILLONES")
        if miles == 1:
            bloques.append("MIL")
        elif miles > 1:
            bloques.append(f"{_menor_mil(miles, True)} MIL")
        if resto_u:
            bloques.append(_menor_mil(resto_u, False))
        letras = " ".join(bloques)

    return f"SON: {letras} CON {centimos:02d}/100 SOLES"


def is_gloria_erp_text(first_page_text: str) -> bool:
    """Detecta si el PDF proviene del reporte específico de Gloria en el ERP (rpt_cs_v2)."""
    return bool(
        re.search(r"LECHE\s+GLORIA|GLORIA\s+S\.?A\.?", first_page_text, re.I)
        and re.search(r"N[°º.]?\s*COTIZACI[OÓ]N\s*:\s*CS-\d+-\d+", first_page_text, re.I)
    )


def _clean_amount(raw: str) -> str:
    cleaned = re.sub(r"^(?:S/?\.?\s*)", "", raw.strip(), flags=re.I)
    if not re.fullmatch(r"(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2,6}", cleaned):
        raise ValueError(f"Importe con formato inesperado en el PDF de Gloria: {raw!r}")
    return cleaned.replace(",", "")


def _winrt_ocr_verify(crops: list[Image.Image]) -> list[str]:
    """Ejecuta Windows WinRT OCR en español a alta resolución sobre recortes clave del PDF."""
    if os.name != "nt" or not crops or not OCR_SCRIPT.exists():
        return ["" for _ in crops]
    ps = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    if not ps.exists():
        return ["" for _ in crops]
    with tempfile.TemporaryDirectory(prefix="gloria_ocr_") as folder:
        for idx, crop in enumerate(crops):
            gray = crop.convert("L")
            up = gray.resize((max(60, gray.width * 2), max(30, gray.height * 2)), Image.Resampling.LANCZOS)
            padded = Image.new("RGB", (up.width + 24, up.height + 24), (255, 255, 255))
            padded.paste(up.convert("RGB"), (12, 12))
            padded.save(Path(folder) / f"{idx:04d}.png")
        script = OCR_SCRIPT.read_text(encoding="utf-8")
        proc = subprocess.run(
            [str(ps), "-NoProfile", "-NonInteractive", "-Command", script],
            env={**os.environ, "COTIZA_PNG": folder},
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=45,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        if proc.returncode != 0:
            return ["" for _ in crops]
    words_by_idx: list[list[tuple[float, float, str]]] = [[] for _ in crops]
    for line in proc.stdout.splitlines():
        parts = line.split("|", 5)
        if len(parts) != 6:
            continue
        panel, x, y, _w, h, word = parts
        try:
            i = int(Path(panel).stem)
            if 0 <= i < len(crops):
                words_by_idx[i].append((float(y) + float(h) / 2.0, float(x), word))
        except ValueError:
            continue
    results = []
    for words in words_by_idx:
        if not words:
            results.append("")
            continue
        lines: list[tuple[float, list[tuple[float, str]]]] = []
        for cy, x, w in sorted(words):
            if not lines or abs(cy - lines[-1][0]) > 16:
                lines.append((cy, []))
            lines[-1][1].append((x, w))
        results.append("\n".join(" ".join(t for _, t in sorted(ln)) for _, ln in lines).strip())
    return results


def read_gloria_erp(source: str | Path) -> dict:
    """Lee y valida un PDF del ERP de Gloria, extrayendo partidas, cabecera y totales con IGV."""
    from cotiza.pdf_erp import _buscar, _fecha, _partidas
    from cotiza.descripciones import preparar_descripciones

    source = Path(source)
    with pdfplumber.open(source) as pdf:
        texts = [p.extract_text() or "" for p in pdf.pages]
        first = texts[0]
        full = "\n".join(texts)

        code = _buscar(first, r"N[°º.]?\s*COTIZACI[OÓ]N\s*:\s*(CS-\d+-\d+)\b")
        if not code:
            raise ValueError("No se encontró el número CS de cotización en el formato de Gloria.")

        fecha_raw = _buscar(first, r"FECHA\s*:\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})")
        fecha = _fecha(f"Fecha: {fecha_raw}") if fecha_raw else ""

        cliente = _buscar(first, r"(LECHE\s+GLORIA[^\n]*)") or "LECHE GLORIA SOCIEDAD ANONIMA - GLORIA S.A."
        solicitante = _buscar(first, r"JEFE/SUPERVISOR\s+SOLICITANTE\s*:\s*(.*)$")
        if solicitante == "-":
            solicitante = ""
        pedido = _buscar(first, r"N[°º.]?\s*DE\s+SOLICITUD\s+DE\s+PEDIDO\s*:\s*(.*)$")
        area = _buscar(first, r"^[ÁA]REA\s*:\s*(.*)$")

        rows = list(_partidas(pdf.pages))
        if not rows:
            raise ValueError("No se encontraron partidas de seis columnas en el PDF de Gloria.")

        groups = list(dict.fromkeys(r["agrupador"] for r in rows if r["agrupador"]))
        descripcion = groups[0] if groups else f"Cotización {code}"

        # Extraer resumen económico desde las celdas de tabla para evitar interferencias de SON:
        summary_map: dict[str, tuple[str, str]] = {}
        for page in pdf.pages:
            for tbl in page.find_tables():
                for raw_row in tbl.extract():
                    vals = [v.strip() for v in raw_row if v is not None and v.strip()]
                    if len(vals) < 2:
                        continue
                    # Puede haber SON: a la izquierda en un PDF ya procesado
                    label, amount_txt = vals[-2], vals[-1]
                    for key, pat in (
                        ("subtotal", r"^Sub\s*Total$"),
                        ("gastos", r"^Gastos\s+Generales\s*\(\s*([\d.]+)\s*%\s*\)$"),
                        ("utilidad", r"^Utilidad\s*\(\s*([\d.]+)\s*%\s*\)$"),
                        ("bruto", r"^Total$"),
                        ("descuento", r"^Dsto\s*\(\s*([\d.]+)\s*%\s*\)$"),
                        ("total", r"^Valor\s+de\s+la\s+Oferta$"),
                        ("igv", r"^I\.?G\.?V\.?\s*\(\s*([\d.]+)\s*%\s*\)$"),
                        ("total_con_igv", r"^Valor\s+Total\s+de\s+la\s+Oferta$"),
                    ):
                        m = re.match(pat, " ".join(label.split()), re.I)
                        if m:
                            pct = m.group(1) if m.lastindex else ""
                            summary_map[key] = (_clean_amount(amount_txt), pct)

        required = ("subtotal", "gastos", "utilidad", "descuento", "total")
        missing = [k for k in required if k not in summary_map]
        if missing:
            raise ValueError("El cuadro de resumen económico del PDF de Gloria está incompleto.")

        percentages = {
            k: summary_map[k][1]
            for k in ("gastos", "utilidad", "descuento", "igv")
            if k in summary_map and summary_map[k][1]
        }
        totals = {k: summary_map[k][0] for k in required}
        igv_val = summary_map.get("igv", ("0.00", "18"))[0]
        if "total_con_igv" in summary_map:
            total_final = summary_map["total_con_igv"][0]
        else:
            total_final = str((Decimal(totals["total"]) + Decimal(igv_val)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
        totals["igv"] = igv_val
        totals["total_con_igv"] = total_final

        # Verificación aritmética con margen de redondeo de hasta 10.00
        warnings: list[str] = []
        price_tolerance = Decimal("10.00")
        def _cmp(calc: Decimal, printed: str, lbl: str):
            diff = calc.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) - Decimal(printed)
            if abs(diff) > price_tolerance:
                raise ValueError(f"{lbl}: la diferencia de {abs(diff):,.2f} supera el margen permitido de 10.00 respecto al PDF ({printed}).")
            if diff:
                warnings.append(f"{lbl}: variación de {abs(diff):.2f} dentro del margen permitido. Se conserva el importe impreso {printed}.")

        for r in rows:
            _cmp(Decimal(r["cantidad"]) * Decimal(r["precio"]), r["subtotal"], f"Ítem {r['item']}")
        _cmp(sum(Decimal(r["subtotal"]) for r in rows), totals["subtotal"], "Sub Total")
        _cmp(
            Decimal(totals["subtotal"]) + Decimal(totals["gastos"]) + Decimal(totals["utilidad"]) - Decimal(totals["descuento"]),
            totals["total"],
            "Valor de la Oferta",
        )
        if "igv" in summary_map and "total_con_igv" in summary_map:
            _cmp(Decimal(totals["total"]) + Decimal(igv_val), total_final, "Valor Total de la Oferta")

        entrega = _buscar(full, r"TIEMPO\s+ENTREGA\s*:.*?D[ií]as\s+Calendarios\s*:\s*(\d+)")
        validez = _buscar(full, r"VALIDEZ\s+DE\s+LA\s+OFERTA\s*:.*?D[ií]as\s+Calendarios\s*:\s*(\d+)")
        pago = _buscar(full, r"FORMA\s+DE\s+PAGO\s*:\s*(.*)$")

        obs_parts = []
        if pedido and pedido != "-":
            obs_parts.append(f"Solicitud de pedido: {pedido}")
        if area and area != "-":
            obs_parts.append(f"Área: {area}")

        fields = {
            "cotizacion": code,
            "fecha": fecha,
            "cliente": cliente,
            "ruc": "20100190797",
            "direccion": "",
            "solicitante": solicitante,
            "descripcion": descripcion,
            "alcance": "\n".join(g for g in groups if g.upper() != "OTROS"),
            "incluye": "",
            "aporta": "",
            "consideraciones": "",
            "pago": pago,
            "validez": "" if validez in ("", "0") else f"{validez} días calendarios",
            "inicio": "",
            "entrega": "" if entrega in ("", "0") else f"{entrega} días calendarios",
        }
        preparar_descripciones({"cabecera": fields, "partidas": rows, "avisos": warnings})
        letras = numero_a_letras_soles(total_final)

        return {
            "codigo": code,
            "moneda": "SOLES",
            "es_gloria_erp": True,
            "observacion": " · ".join(obs_parts),
            "fields": fields,
            "partidas": rows,
            "totales": totals,
            "porcentajes": percentages,
            "avisos": warnings,
            "letras": letras,
            "sin_igv": False,
        }


def _detect_logo_box(page, pil_page: Image.Image) -> tuple[float, float, float, float]:
    """Detecta el contenedor superior izquierdo del logotipo combinando rectángulos, imágenes y visión."""
    # 1. Buscar rectángulo con borde en esquina superior izquierda (ej. 28.33, 25.65, 169.31, 94.10)
    candidates = [
        (float(r["x0"]), float(r["top"]), float(r["x1"]), float(r["bottom"]))
        for r in page.rects
        if r["x0"] < 85 and r["top"] < 65 and 95 <= (r["x1"] - r["x0"]) <= 235 and 38 <= (r["bottom"] - r["top"]) <= 115
    ]
    if candidates:
        # Elegir el contenedor externo más amplio de la esquina superior izquierda
        return max(candidates, key=lambda b: (b[2] - b[0]) * (b[3] - b[1]))

    # 2. En formato ERP estándar (3 celdas de cabecera), usar la primera celda de la tabla superior
    tables = page.find_tables()
    if tables and tables[0].bbox[1] < 60 and tables[0].rows and tables[0].rows[0].cells:
        first_cell = tables[0].rows[0].cells[0]
        if first_cell and first_cell[0] < 85 and (first_cell[2] - first_cell[0]) >= 90:
            return tuple(float(v) for v in first_cell)

    # 3. Fallback a imagen incrustada en esquina superior izquierda o detección por píxeles a 300 DPI
    imgs = [
        (float(im["x0"]), float(im["top"]), float(im["x1"]), float(im["bottom"]))
        for im in page.images
        if im["x0"] < 110 and im["top"] < 80
    ]
    if imgs:
        b = imgs[0]
        return (max(20.0, b[0] - 8.0), max(18.0, b[1] - 6.0), b[2] + 8.0, b[3] + 6.0)

    # 4. Detección por contorno en imagen rasterizada a 300 DPI
    scale = pil_page.width / float(page.width)
    roi = np.asarray(pil_page.convert("L"))[: int(120 * scale), : int(220 * scale)]
    ys, xs = np.where(roi < 180)
    if len(xs):
        return (xs.min() / scale, ys.min() / scale, xs.max() / scale, ys.max() / scale)
    return (28.33, 25.65, 169.31, 94.10)


def _detect_signature_box(page, pil_page: Image.Image) -> tuple[float, float, float, float] | None:
    """Detecta el contenedor derecho de firma en DATOS DEL PROVEEDOR y lo valida con Windows OCR."""
    # 1. Buscar celda/rectángulo dedicado a la derecha de DIRECCIÓN / REPRESENTANTE / TEL
    rects = [
        (float(r["x0"]), float(r["top"]), float(r["x1"]), float(r["bottom"]))
        for r in page.rects
        if 380 <= r["x0"] <= 490
        and 510 <= r["x1"] <= 575
        and 110 <= r["top"] <= 225
        and 65 <= (r["x1"] - r["x0"]) <= 150
        and 28 <= (r["bottom"] - r["top"]) <= 85
    ]
    if rects:
        box = max(rects, key=lambda b: (b[2] - b[0]) * (b[3] - b[1]))
        return box

    # 2. Buscar en las celdas de la tabla DATOS DEL PROVEEDOR
    for tbl in page.find_tables():
        if tbl.bbox[1] > 220:
            continue
        for r in tbl.rows:
            for c in r.cells:
                if c and c[0] >= 380 and (c[2] - c[0]) >= 65 and (c[3] - c[1]) >= 28:
                    scale = pil_page.width / float(page.width)
                    crop = pil_page.crop((int(c[0] * scale), int(c[1] * scale), int(c[2] * scale), int(c[3] * scale)))
                    ocr_txt = _winrt_ocr_verify([crop])[0]
                    # Confirmar que no sea una celda de etiquetas del proveedor
                    if not re.search(r"RAZ[OÓ]N|DIRECCI[OÓ]N|REPRESENTANTE|EMAIL", ocr_txt, re.I):
                        return tuple(float(v) for v in c)
    return None


def _detect_final_summary(pdf_pages, pdfium_doc) -> dict | None:
    """Localiza el cuadro final de totales, verifica sus importes con OCR y calcula el contenedor oscuro."""
    summary_re = re.compile(
        r"^(Sub\s*Total|Gastos\s+Generales.*|Utilidad.*|Total|Dsto.*|Valor\s+de\s+la\s+Oferta|I\.?G\.?V\.?.*|Valor\s+Total\s+de\s+la\s+Oferta)$",
        re.I,
    )

    target_page_idx = None
    candidate_rows: list[tuple[tuple[float, float, float, float], tuple[float, float, float, float], str, str]] = []

    # Buscar desde la última página hacia atrás la tabla que cierra la oferta económica
    for p_idx in range(len(pdf_pages) - 1, -1, -1):
        page = pdf_pages[p_idx]
        found_rows = []
        has_final = False
        for tbl in page.find_tables():
            extracted = tbl.extract()
            for r_obj, raw_vals in zip(tbl.rows, extracted):
                non_null = [(c, (v or "").strip()) for c, v in zip(r_obj.cells, raw_vals) if c is not None]
                # Filtrar celdas con texto o las dos últimas columnas del cuadro de resumen
                if len(non_null) < 2:
                    continue
                lbl_cell, lbl_txt = non_null[-2]
                val_cell, val_txt = non_null[-1]
                lbl_clean = " ".join(lbl_txt.split())
                if summary_re.match(lbl_clean) and val_txt:
                    found_rows.append((
                        tuple(float(v) for v in lbl_cell),
                        tuple(float(v) for v in val_cell),
                        lbl_clean,
                        val_txt,
                    ))
                    if re.match(r"^Valor\s+(?:Total\s+)?de\s+la\s+Oferta$", lbl_clean, re.I):
                        has_final = True
        if has_final and found_rows:
            target_page_idx = p_idx
            candidate_rows = found_rows
            break

    if target_page_idx is None or not candidate_rows:
        return None

    # Renderizar la página del cuadro final a 300 DPI y verificar mediante Windows WinRT OCR
    page = pdf_pages[target_page_idx]
    pil_page = pdfium_doc[target_page_idx].render(scale=300.0 / 72.0).to_pil().convert("RGB")
    scale = pil_page.width / float(page.width)

    crops = []
    for _lbl_c, val_c, _lbl, _val in candidate_rows:
        x0, y0, x1, y1 = val_c
        crops.append(pil_page.crop((
            max(0, int((x0 + 1) * scale)),
            max(0, int((y0 + 1) * scale)),
            min(pil_page.width, int((x1 - 1) * scale)),
            min(pil_page.height, int((y1 - 1) * scale)),
        )))
    ocr_values = _winrt_ocr_verify(crops)

    verified_cells = []
    final_amount_dec = Decimal("0.00")
    for (lbl_c, val_c, lbl_txt, val_txt), ocr_txt in zip(candidate_rows, ocr_values):
        amt_str = _clean_amount(val_txt)
        # Si el texto extraído fallara y OCR detectó dígitos claros, respaldar con OCR
        if not amt_str and ocr_txt:
            m_ocr = re.search(r"(\d[\d,]*\.\d{2})", ocr_txt.replace(" ", ""))
            if m_ocr:
                amt_str = _clean_amount(m_ocr.group(1))
        dec = Decimal(amt_str)
        formatted = f"S/ {dec:,.2f}"
        verified_cells.append({
            "label": lbl_txt,
            "label_bbox": lbl_c,
            "value_bbox": val_c,
            "formatted": formatted,
            "decimal": dec,
        })
        if re.match(r"^Valor\s+Total\s+de\s+la\s+Oferta$", lbl_txt, re.I):
            final_amount_dec = dec
        elif final_amount_dec == Decimal("0.00") and re.match(r"^Valor\s+de\s+la\s+Oferta$", lbl_txt, re.I):
            final_amount_dec = dec

    # Calcular geometría exacta del contenedor oscuro a la izquierda de la última fila del cuadro final
    last_row = verified_cells[-1]
    summary_left = last_row["label_bbox"][0]
    last_bottom = last_row["value_bbox"][3]

    # Alinear el borde izquierdo con el margen izquierdo de las tablas de la página (28.33 pt)
    table_lefts = [float(t.bbox[0]) for t in page.find_tables() if t.bbox[0] < 100]
    left_margin = min(table_lefts) if table_lefts else 28.33
    if left_margin < 26.0:
        left_margin = 28.33

    dark_height = 18.8
    dark_box = (
        left_margin,
        last_bottom - dark_height,
        max(left_margin + 180.0, summary_left - 5.5),
        last_bottom,
    )

    # Detectar cualquier contenedor SON: previo (si se reprocesa un PDF) para limpiarlo
    prev_son_rects = [
        (float(c["x0"]), float(c["top"]), float(c["x1"]), float(c["bottom"]))
        for c in (*page.rects, *page.curves)
        if c["x0"] < 80 and abs(float(c["bottom"]) - last_bottom) < 8 and (c["x1"] - c["x0"]) > 180
    ]

    return {
        "page_index": target_page_idx,
        "cells": verified_cells,
        "dark_box": dark_box,
        "prev_son_rects": prev_son_rects,
        "letras": numero_a_letras_soles(str(final_amount_dec)),
    }


def _draw_fitted_image(c: rl_canvas.Canvas, png_bytes: bytes, box: tuple[float, float, float, float],
                       page_height: float, pad_x: float, pad_y: float):
    """Dibuja una imagen RGBA centrada ocupando el máximo del contenedor sin deformarla."""
    im = Image.open(BytesIO(png_bytes))
    iw, ih = float(im.width), float(im.height)
    x0, top, x1, bottom = box
    avail_w = max(10.0, (x1 - x0) - 2.0 * pad_x)
    avail_h = max(10.0, (bottom - top) - 2.0 * pad_y)
    ratio = min(avail_w / iw, avail_h / ih)
    draw_w = iw * ratio
    draw_h = ih * ratio
    dx = x0 + ((x1 - x0) - draw_w) / 2.0
    dy_top = top + ((bottom - top) - draw_h) / 2.0
    dy_pdf = page_height - dy_top - draw_h
    c.drawImage(ImageReader(BytesIO(png_bytes)), dx, dy_pdf, width=draw_w, height=draw_h, mask="auto")


def export_gloria_pdf(source: str | Path, dest_pdf: str | Path, data: dict | None = None):
    """Procesa el PDF del ERP para Gloria conservando su estructura exacta y aplicando las 4 mejoras."""
    source = Path(source)
    dest_pdf = Path(dest_pdf)
    reg_font, son_font = _register_fonts()
    logo_png = load_trimmed_asset(LOGO_SVG, percentile_crop=False)
    firma_png = load_trimmed_asset(FIRMA_SVG, percentile_crop=True)

    reader = PdfReader(str(source))
    writer = PdfWriter()
    pdfium_doc = pdfium.PdfDocument(str(source))
    try:
        with pdfplumber.open(source) as pdf:
            summary_info = _detect_final_summary(pdf.pages, pdfium_doc)
            if summary_info and data and data.get("letras"):
                # Usar las letras verificadas del cuadro final detectado
                son_text = summary_info["letras"]
            elif summary_info:
                son_text = summary_info["letras"]
            else:
                son_text = (data or {}).get("letras") or ""

            for idx, (plumber_page, pypdf_page) in enumerate(zip(pdf.pages, reader.pages)):
                pw = float(plumber_page.width)
                ph = float(plumber_page.height)
                pil_page = pdfium_doc[idx].render(scale=300.0 / 72.0).to_pil().convert("RGB")

                overlay_buf = BytesIO()
                c = rl_canvas.Canvas(overlay_buf, pagesize=(pw, ph))

                # 1. Reemplazar el logotipo antiguo en la esquina superior izquierda de CADA hoja
                logo_box = _detect_logo_box(plumber_page, pil_page)
                lx0, ltop, lx1, lbot = logo_box
                # Cubrir el interior respetando el borde negro original del recuadro (inset 0.85 pt)
                inset = 0.85
                c.setFillColorRGB(1.0, 1.0, 1.0)
                c.rect(
                    lx0 + inset,
                    ph - (lbot - inset),
                    max(1.0, (lx1 - lx0) - 2 * inset),
                    max(1.0, (lbot - ltop) - 2 * inset),
                    stroke=0,
                    fill=1,
                )
                # El nuevo logo ocupa casi todo el contenedor (margen mínimo de 2.4 pt)
                _draw_fitted_image(c, logo_png, logo_box, ph, pad_x=2.6, pad_y=2.2)

                # 2. En la primera hoja, insertar la firma del Gerente General ocupando casi todo su contenedor
                if idx == 0:
                    sig_box = _detect_signature_box(plumber_page, pil_page)
                    if sig_box:
                        sx0, stop, sx1, sbot = sig_box
                        c.setFillColorRGB(1.0, 1.0, 1.0)
                        c.rect(
                            sx0 + inset,
                            ph - (sbot - inset),
                            max(1.0, (sx1 - sx0) - 2 * inset),
                            max(1.0, (sbot - stop) - 2 * inset),
                            stroke=0,
                            fill=1,
                        )
                        _draw_fitted_image(c, firma_png, sig_box, ph, pad_x=1.4, pad_y=0.9)

                # 3 y 4. En la hoja del cuadro final: simbología 'S/' y contenedor oscuro 'SON: ... SOLES'
                if summary_info and summary_info["page_index"] == idx:
                    for cell_item in summary_info["cells"]:
                        vx0, vtop, vx1, vbot = cell_item["value_bbox"]
                        c.setFillColorRGB(1.0, 1.0, 1.0)
                        c.rect(
                            vx0 + 0.75,
                            ph - (vbot - 0.75),
                            max(1.0, (vx1 - vx0) - 1.5),
                            max(1.0, (vbot - vtop) - 1.5),
                            stroke=0,
                            fill=1,
                        )
                        txt_val = cell_item["formatted"]
                        fsize = 8.5
                        avail_val_w = (vx1 - vx0) - 3.0
                        while fsize > 6.5 and pdfmetrics.stringWidth(txt_val, reg_font, fsize) > avail_val_w:
                            fsize -= 0.25
                        tw = pdfmetrics.stringWidth(txt_val, reg_font, fsize)
                        tx = vx0 + ((vx1 - vx0) - tw) / 2.0
                        # Centrado óptico vertical idéntico a Calibri del ERP
                        ty = ph - vbot + ((vbot - vtop) - fsize) / 2.0 + 1.35
                        c.setFillColorRGB(0.0, 0.0, 0.0)
                        c.setFont(reg_font, fsize)
                        c.drawString(tx, ty, txt_val)

                    if son_text:
                        # Si había un contenedor SON previo, cubrir sus bordes sobrantes primero
                        for px0, ptop, px1, pbot in summary_info["prev_son_rects"]:
                            c.setFillColorRGB(1.0, 1.0, 1.0)
                            c.rect(px0 - 0.5, ph - (pbot + 0.5), (px1 - px0) + 1.0, (pbot - ptop) + 1.0, stroke=0, fill=1)

                        dx0, dtop, dx1, dbot = summary_info["dark_box"]
                        dw = dx1 - dx0
                        dh = dbot - dtop
                        c.setFillColorRGB(*DARK_BOX_RGB)
                        c.rect(dx0, ph - dbot, dw, dh, stroke=0, fill=1)

                        son_size = 8.5
                        max_son_w = dw - 14.0
                        while son_size > 6.0 and pdfmetrics.stringWidth(son_text, son_font, son_size) > max_son_w:
                            son_size -= 0.25
                        son_y = ph - dbot + (dh - son_size) / 2.0 + 1.4
                        c.setFillColorRGB(1.0, 1.0, 1.0)
                        c.setFont(son_font, son_size)
                        c.drawString(dx0 + 7.5, son_y, son_text)

                c.save()
                overlay_buf.seek(0)
                overlay_page = PdfReader(overlay_buf).pages[0]
                pypdf_page.merge_page(overlay_page)
                writer.add_page(pypdf_page)

        with dest_pdf.open("wb") as f_out:
            writer.write(f_out)
    finally:
        pdfium_doc.close()


def export_gloria_word(source: str | Path, dest_docx: str | Path, data: dict):
    """Genera la versión editable en Word (.docx) fiel al formato ERP de Gloria."""
    source = Path(source)
    dest_docx = Path(dest_docx)
    if not data.get("es_gloria_erp"):
        from erp_word import original_word
        original_word(source, dest_docx)
        return

    logo_png = load_trimmed_asset(LOGO_SVG, percentile_crop=False)
    firma_png = load_trimmed_asset(FIRMA_SVG, percentile_crop=True)

    with pdfplumber.open(source) as pdf:
        first = pdf.pages[0]
        first_txt = first.extract_text() or ""
        doc = setup(first.width, first.height, 28.35, 98, 36)
        sec = doc.sections[0]
        sec.header_distance = Pt(22)
        sec.footer_distance = Pt(16)
        sec.header.paragraphs[0].paragraph_format.line_spacing = Pt(1)

        # Cabecera repetida en cada hoja: recuadro con logo nuevo a la izquierda + bloque Gloria a la derecha
        hdr_tbl = table(sec.header, [141, 155, 223], grid=False, padding=2, vertical=2)
        c_logo, _c_gap, c_info = row(hdr_tbl, 68)
        borders = tag(c_logo._tc.get_or_add_tcPr(), "tcBorders")
        for edge in ("top", "bottom", "left", "right"):
            tag(borders, edge, val="single", sz=4, color="000000")
        c_logo.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        p_logo = c_logo.paragraphs[0]
        p_logo.alignment = CENTER
        p_logo.add_run().add_picture(BytesIO(logo_png), width=Pt(132))

        header_lines = [
            ln["text"]
            for ln in first.extract_text_lines()
            if ln["top"] < 98 and ln["x0"] > 260
        ]
        c_info.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        for i, hl in enumerate(header_lines):
            p_h = c_info.paragraphs[0] if i == 0 else c_info.add_paragraph()
            p_h.paragraph_format.line_spacing = Pt(10.5 if i < 2 else 8.8)
            text(p_h, hl, 9.5 if i < 2 else 7.2, bold=(i < 2))

        # Tabla DATOS DEL PROVEEDOR con la firma del Gerente General ocupando la celda derecha
        text(para(doc, before=4, after=3, keep=True), "DATOS DEL PROVEEDOR", 9.5, bold=True)
        prov_tbls = first.find_tables()
        prov_vals = prov_tbls[0].extract() if prov_tbls else []
        t_prov = table(doc, [81.3, 345.6, 92.4], grid=True, padding=3, vertical=1.5)
        sig_top_cell = None
        for r_idx in range(min(7, len(prov_vals))):
            vals = [v or "" for v in prov_vals[r_idx]]
            cells = row(t_prov, 20 if r_idx == 3 else 11.5)
            cell(cells[0], vals[0].replace("\n", " "), LEFT, 8)
            if r_idx in (0, 1, 5, 6):
                merged = cells[1].merge(cells[2])
                cell(merged, vals[1], LEFT, 8)
            else:
                cell(cells[1], vals[1], LEFT, 8)
                if r_idx == 2:
                    sig_top_cell = cells[2]
                elif sig_top_cell is not None:
                    sig_top_cell = sig_top_cell.merge(cells[2])
        if sig_top_cell is not None:
            sig_top_cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            p_sig = sig_top_cell.paragraphs[0]
            p_sig.alignment = CENTER
            p_sig.add_run().add_picture(BytesIO(firma_png), width=Pt(78))

        para(doc, before=5, after=0)
        t_cod = table(doc, [519.3], grid=True, padding=3, vertical=1.5)
        cell(row(t_cod, 13)[0], f"N° COTIZACIÓN: {data['codigo']}", CENTER, 8.5, bold=True)
        para(doc, before=5, after=0)

        # Tabla editable de partidas (6 columnas) + cuadro final con S/ y contenedor oscuro SON:
        cols = [44.1, 283.1, 34.9, 43.9, 56.7, 56.6]
        t_items = table(doc, cols, grid=True, padding=2.5, vertical=1.5)
        for c_h, lbl in zip(row(t_items, 15, header=True), ("ITEM", "DESCRIPCIÓN", "UND", "CANT", "P UNIT", "TOTAL")):
            cell(c_h, lbl, CENTER, 8.5, bold=True, keep=True)

        group = None
        for item in data["partidas"]:
            grp_code = item["item"].split(".")[0]
            if group != grp_code:
                group = grp_code
                g_cells = row(t_items, 14)
                cell(g_cells[0], grp_code, CENTER, 8.5, bold=True, keep=True)
                cell(g_cells[1], item["agrupador"], LEFT, 8.5, bold=True, keep=True)
                for empty_c in g_cells[2:]:
                    cell(empty_c, "", CENTER, 8.5, keep=True)
            i_cells = row(t_items, 14.5)
            cell(i_cells[0], item["item"], CENTER, 8)
            cell(i_cells[1], item["descripcion"], LEFT, 8)
            cell(i_cells[2], item["um"], CENTER, 8)
            for idx_num, k_num in enumerate(("cantidad", "precio", "subtotal"), start=3):
                dec = Decimal(item[k_num])
                places = max(2, len(item[k_num].partition(".")[2]))
                cell(i_cells[idx_num], f"{dec:,.{places}f}", CENTER, 8)

        tot = data["totales"]
        pct = data.get("porcentajes", {})
        bruto = Decimal(tot["subtotal"]) + Decimal(tot["gastos"]) + Decimal(tot["utilidad"])
        igv_dec = Decimal(tot.get("igv", "0.00"))
        final_dec = Decimal(tot.get("total_con_igv", tot["total"]))
        son_txt = numero_a_letras_soles(str(final_dec))

        summary_rows = [
            ("Sub Total", Decimal(tot["subtotal"])),
            (f"Gastos Generales ({pct.get('gastos', '0.00')} %)", Decimal(tot["gastos"])),
            (f"Utilidad ({pct.get('utilidad', '0.00')} %)", Decimal(tot["utilidad"])),
            ("Total", bruto),
            (f"Dsto ({pct.get('descuento', '0.00')} %)", Decimal(tot["descuento"])),
            ("Valor de la Oferta", Decimal(tot["total"])),
            (f"I.G.V. ({pct.get('igv', '18')}%)", igv_dec),
            ("Valor Total de la Oferta", final_dec),
        ]

        para(doc, before=2, after=0)
        t_sum = table(doc, [321.7, 5.5, 135.5, 56.6], grid=False, padding=3, vertical=1.5)
        for s_idx, (s_lbl, s_val) in enumerate(summary_rows):
            is_last = s_idx == len(summary_rows) - 1
            s_cells = row(t_sum, 17.5 if is_last else 15)
            # Limpiar bordes de las dos columnas izquierdas; solo las dos derechas forman el cuadro final
            for c_right in (s_cells[2], s_cells[3]):
                b_node = tag(c_right._tc.get_or_add_tcPr(), "tcBorders")
                for edge in ("top", "bottom", "left", "right"):
                    tag(b_node, edge, val="single", sz=4, color="000000")
            if is_last:
                cell(s_cells[0], son_txt, LEFT, 8.2, bold=False, background=DARK_BOX_HEX, keep=True)
                # Texto blanco sobre el contenedor oscuro #3E454C
                s_cells[0].paragraphs[0].runs[0].font.color.rgb = text(para(doc), "", color="FFFFFF").font.color.rgb
                doc._body._body.remove(doc.paragraphs[-1]._p)
            cell(s_cells[2], s_lbl, CENTER, 8.5, keep=True)
            cell(s_cells[3], f"S/ {s_val:,.2f}", CENTER, 8.5, keep=True)

        # Cláusulas finales si existen en el PDF
        full_txt = "\n".join((p.extract_text() or "") for p in pdf.pages)
        if "CLAUSULAS A CONSIDERAR" in full_txt.upper():
            text(para(doc, before=10, after=4, keep=True), "CLAUSULAS A CONSIDERAR", 9.5, bold=True)
            last_tables = pdf.pages[-1].find_tables()
            if last_tables:
                t_cl = table(doc, [85.0, 292.6, 70.9, 70.8], grid=True, padding=3, vertical=1.5)
                # Recoger todas las filas de cláusulas en las páginas finales
                for pg in pdf.pages:
                    for tb in pg.find_tables():
                        ex = tb.extract()
                        if not ex or not any("TIEMPO ENTREGA" in (x or "") or "POLIZAS DE GARANT" in (x or "") for x in ex[0]):
                            continue
                        for rw in ex:
                            vals = [v or "" for v in rw]
                            rc = row(t_cl, 14)
                            if "PENALIDAD" in vals[0]:
                                cell(rc[0].merge(rc[3]), vals[0], LEFT, 7.5)
                            elif "TIEMPO ENTREGA" in vals[0] or "VALIDEZ DE LA OFERTA" in vals[0]:
                                cell(rc[0].merge(rc[1]), vals[0], LEFT, 7.5, bold=True)
                                cell(rc[2], vals[-2], LEFT, 7.5)
                                cell(rc[3], vals[-1], CENTER, 7.5)
                            elif "FORMA DE PAGO" in vals[0]:
                                cell(rc[0], vals[0], LEFT, 7.5, bold=True)
                                cell(rc[1].merge(rc[3]), vals[1] if len(vals) > 1 else "", LEFT, 7.5)
                            elif "POLIZAS" in vals[0]:
                                cell(rc[0], vals[0], LEFT, 7.5, bold=True)
                                mid_txt = next((x for x in vals[1:-1] if x), "")
                                cell(rc[1].merge(rc[2]), mid_txt, LEFT, 7.5)
                                cell(rc[3], vals[-1], CENTER, 7.5)
                            else:
                                cell(rc[0], vals[0], LEFT, 7.5, bold=True)
                                cell(rc[1], vals[1] if len(vals) > 1 else "", LEFT, 7.5)
                                cell(rc[2], vals[2] if len(vals) > 2 else "", LEFT, 7.5)
                                cell(rc[3], vals[3] if len(vals) > 3 else "", CENTER, 7.5)

        doc.save(dest_docx)
