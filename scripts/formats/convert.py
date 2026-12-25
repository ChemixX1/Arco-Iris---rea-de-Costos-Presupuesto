"""Lee el informe de seis columnas y publica una cotización editable con su PDF."""
import json
import os
import re
import subprocess
import sys
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

# El Python embebido ignora la carpeta del script. Hay que añadirla antes de importar.
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
COTIZA = ROOT / "src/components/Script Cotizaciones"
sys.path[:0] = [str(HERE), str(COTIZA), str(COTIZA / ".deps")]

import pdfplumber

from cotiza.pdf_erp import _buscar, _fecha, _partidas, _resumen
from cotiza.descripciones import preparar_descripciones
from kallpa_format import leer_propuesta, preparar_textos

PRICE_TOLERANCE = Decimal("10.00")


def check_amounts(rows, totals, *, incidencias=None):
    if not rows:
        raise ValueError("No se encontraron partidas de seis columnas en el PDF.")
    warnings = []

    def compare(value, printed, label):
        diff = value.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP) - Decimal(printed)
        if abs(diff) > PRICE_TOLERANCE:
            raise ValueError(f"{label}: la diferencia de {abs(diff):,.2f} supera el margen permitido de 10.00. Revisa el PDF del ERP.")
        if diff:
            warnings.append(f"{label}: variación de {abs(diff):.2f} dentro del margen permitido. Se conserva el importe impreso {printed}.")

    raw_total = Decimal(0)
    printed_total = Decimal(0)
    exact_lines = True
    for row in rows:
        qty, price, printed = (Decimal(row[k]) for k in ("cantidad", "precio", "subtotal"))
        calculated = (qty * price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        raw_total += qty * price
        printed_total += printed
        exact_lines = exact_lines and calculated == printed
        delta = abs(calculated - printed)
        # El ERP puede imprimir el P.U. a dos decimales aunque calcule con más precisión.
        # Aceptar el parcial solo si su precio implícito redondea al P.U. mostrado.
        precision = Decimal(1).scaleb(min(-2, price.as_tuple().exponent))
        if delta > Decimal("0.01") and qty > 0 and (printed / qty).quantize(precision, rounding=ROUND_HALF_UP) == price:
            warnings.append(f"Ítem {row['item']} · Diferencia de {delta:.2f} compatible con redondeo del precio unitario. "
                            f"Se conserva el parcial impreso de {printed:,.2f}.")
        elif delta > PRICE_TOLERANCE and incidencias is not None:
            # En una propuesta ya emitida, conservar los parciales impresos solo si
            # el subtotal y el valor de la oferta cuadran. El usuario revisa al guardar.
            incidencias.append(f"Partida {row['item']} · {qty:,} × {price:,} = {calculated:,.2f}. "
                               f"El PDF indica {printed:,.2f} (diferencia de {delta:,.2f}).")
        else:
            compare(calculated, printed, f"Ítem {row['item']}")
    # Algunos informes del ERP redondean después de sumar los productos.
    subtotal = Decimal(totals["subtotal"])
    if (exact_lines and printed_total != subtotal
            and raw_total.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) == subtotal):
        warnings.append(f"El ERP redondeó el subtotal al final. Los parciales redondeados suman "
                        f"{printed_total:,.2f}. Se conserva el subtotal del PDF de {subtotal:,.2f}.")
    else:
        compare(printed_total, totals["subtotal"], "Subtotal")
    compare(Decimal(totals["subtotal"]) + Decimal(totals["gastos"]) + Decimal(totals["utilidad"])
            - Decimal(totals["descuento"]), totals["total"], "Valor de la oferta")
    if totals.get("igv") and totals.get("total_con_igv"):
        compare(Decimal(totals["total"]) + Decimal(totals["igv"]), totals["total_con_igv"], "Total con IGV")
    return warnings


def read_erp(source):
    from gloria_format import is_gloria_erp_text, read_gloria_erp
    with pdfplumber.open(source) as pdf:
        if not 1 <= len(pdf.pages) <= 150:
            raise ValueError("Selecciona un informe de 1 a 150 páginas.")
        first = pdf.pages[0].extract_text() or ""
        if is_gloria_erp_text(first):
            return preparar_textos(read_gloria_erp(source))
        texts = [first] + [page.extract_text() or "" for page in pdf.pages[1:]]
        code_pattern = r"N[uú]mero *: *(CS-\d+-\d+)\b"
        code = _buscar(first, code_pattern)
        if not code and "COM-FR-001" in first and "CAIM" in first.upper():
            data = leer_propuesta(pdf, texts)
            data["incidencias"] = []
            data["avisos"] = check_amounts(data["partidas"], data["totales"], incidencias=data["incidencias"])
            return preparar_textos(data, propuesta=True)
        if not code:
            raise ValueError("Se necesita el PDF original del ERP con texto seleccionable y número CS. No se reconocen escaneos.")
        for n, text in enumerate(texts, 1):
            page = _buscar(text, r"^P[aá]g\.? +(\d+/\d+)")
            if _buscar(text, code_pattern) != code or (page and page != f"{n}/{len(texts)}"):
                raise ValueError(f"El código o la numeración no coinciden en la página {n}.")
        full = "\n".join(texts)
        notes = _buscar(full, r"^OBSERVACIONES *: *([\s\S]*?)\nCOMENTARIOS")
        number = re.search(r"correlativo\s*:?\s*(\d+)\s*[-–/]\s*(\d{4})", notes, re.I)
        fields = {
            "cotizacion": f"{number[1].zfill(4)} – {number[2]}" if number else "",
            "fecha": _fecha(first),
            "cliente": _buscar(first, r"^Señores *: *(.*)$"),
            "solicitante": _buscar(first, r"^Atenci[oó]n *: *(.*)$"),
            "descripcion": _buscar(first, r"^Descripci[oó]n *: *([\s\S]*?)\nTipo Moneda"),
            "pago": _buscar(full, r"^CONDICIONES DE PAGO *: *(.*)$"),
            "validez": _buscar(full, r"^VALIDEZ DE OFERTA *: *(.*)$"),
            "entrega": _buscar(full, r"^TIEMPO EJECUCI[OÓ]N *: *(.*)$"),
            # El RUC del membrete pertenece al emisor.
            "ruc": "", "direccion": "", "alcance": "", "incluye": "", "aporta": "",
            "consideraciones": "", "inicio": "",
        }
        for k in ("entrega", "validez"):
            if re.fullmatch(r"0+\s*d[ií]as?", fields[k], re.I):
                fields[k] = ""
        if not fields["entrega"]:
            fields["entrega"] = _buscar(notes, r"\bPlazo\s*:\s*(.+?)(?=\s+\w+\s*:|$)")
        revision = _buscar(notes, r"\bRevisi[oó]n\s*:\s*(\d+)")
        if fields["cotizacion"] and revision and int(revision):
            fields["cotizacion"] += " - RV" + revision
        percentages = {}
        totals = _resumen(full, percentages)
        rows = list(_partidas(pdf.pages))
        warnings = check_amounts(rows, totals)
        # En ciertos informes el espacio anterior al peso se desplaza entre los dígitos.
        for row in rows:
            row["descripcion"] = re.sub(r"\bDE(\d) *(\d*)\s+(?=KG\b)", r"DE \1\2 ", row["descripcion"], flags=re.I)
        groups = list(dict.fromkeys(row["agrupador"] for row in rows))
        fields["alcance"] = "\n".join(group for group in groups if group.upper() != "OTROS")
        fields["consideraciones"] = _buscar(full, r"^(SOLO SE REALIZAR[AÁ] EL TRABAJO DESCRITO EN LA COTIZACI[OÓ]N\.?)$")
        preparar_descripciones({"cabecera": fields, "partidas": rows, "avisos": warnings})
        return preparar_textos({
            "codigo": code, "moneda": _buscar(first, r"^Tipo Moneda *: *(.*)$"),
            "es_gloria_erp": False,
            "observacion": notes, "fields": fields, "partidas": rows, "totales": totals,
            "porcentajes": percentages, "avisos": warnings,
            "letras": _buscar(full, r"Valor de la Oferta +[\d,.]+\n([^\n]*\d+/100[^\n]*)"),
            "sin_igv": bool(re.search(r"NO INCLUYE I\.?G\.?V", full, re.I)),
        })


def uppercase_units(data):
    for row in data.get("partidas") or []:
        if row.get("um"):
            row["um"] = str(row["um"]).strip().upper()
    unidades = data.get("unidades")
    if unidades:
        for change in unidades.get("cambios") or []:
            for key in ("erp", "original"):
                if change.get(key):
                    change[key] = str(change[key]).strip().upper()
    return data


def read_sources(source, original_path=None, report=None):
    if not original_path:
        return uppercase_units(read_erp(source))
    from original_units import apply_original, read_original
    original = read_original(original_path)
    if report:
        report("pdf")
    data = read_erp(source)
    if report:
        report("units")
    return uppercase_units(apply_original(original, data))


def export_pair(directory, data):
    from document import write_document
    directory = Path(directory)
    docx = directory / "documento.docx"
    pdf = directory / "documento.pdf"
    # El tipo de informe solo determina el lector, todos comparten el DOCX comercial.
    write_document(data, docx)
    # Word conserva la paginación del DOCX cuando permite automatización.
    # Algunas instalaciones deniegan COM incluso con Word activado.
    word_ok = False
    if os.name == "nt" and os.environ.get("SystemRoot"):
        ps = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
        command = (Path(__file__).parent / 'export.ps1').read_text(encoding='utf-8')
        try:
            proc = subprocess.run(
                [str(ps), "-NoProfile", "-NonInteractive", "-Command", command],
                env={**os.environ, "FORMAT_DOCX": str(docx.resolve()), "FORMAT_PDF": str(pdf.resolve())},
                capture_output=True, timeout=60, creationflags=subprocess.CREATE_NO_WINDOW)
            if proc.returncode == 0 and pdf.exists():
                with pdf.open("rb") as stream:
                    word_ok = stream.read(5) == b"%PDF-"
        except (OSError, subprocess.TimeoutExpired):
            pass
    if not word_ok:
        from pdf_document import write_pdf
        write_pdf(data, pdf)


if __name__ == "__main__":
    try:
        if sys.argv[1] == "read":
            original = sys.argv[3] if len(sys.argv) > 3 else None
            result = read_sources(sys.argv[2], original,
                                  lambda stage: print("FM_STAGE:" + stage, file=sys.stderr, flush=True))
            print(json.dumps(result, ensure_ascii=False))
        elif sys.argv[1] == "export":
            export_pair(sys.argv[2], json.load(sys.stdin))
        else:
            raise ValueError("Acción no reconocida.")
    except (ValueError, FileNotFoundError) as exc:
        print(f"FORMATO: {exc}", file=sys.stderr)
        sys.exit(1)
    except subprocess.TimeoutExpired:
        print("FORMATO: Word tardó demasiado en generar el PDF. Revisa si hay algún aviso pendiente.", file=sys.stderr)
        sys.exit(1)
