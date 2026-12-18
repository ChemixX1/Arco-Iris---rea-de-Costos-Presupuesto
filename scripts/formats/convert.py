"""Lee el informe de seis columnas y publica una cotización editable con su PDF."""
import json
import os
import re
import shutil
import subprocess
import sys
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

import pdfplumber

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src/components/Script Cotizaciones"))
from cotiza.pdf_erp import _buscar, _fecha, _partidas, _resumen
from cotiza.descripciones import preparar_descripciones


def check_amounts(rows, totals):
    if not rows:
        raise ValueError("No se encontraron partidas de seis columnas en el PDF.")
    warnings = []

    def compare(value, printed, label):
        diff = value.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP) - Decimal(printed)
        if abs(diff) > Decimal('0.01'):
            raise ValueError(f"{label}: la diferencia de {abs(diff):.2f} supera un céntimo. Revisa el PDF del ERP.")
        if diff:
            warnings.append(f"{label}: diferencia de 0.01 por verificar. Se conserva el importe impreso {printed}.")

    for row in rows:
        compare(Decimal(row["cantidad"]) * Decimal(row["precio"]), row["subtotal"], f"Ítem {row['item']}")
    compare(sum(Decimal(r["subtotal"]) for r in rows), totals["subtotal"], "Subtotal")
    compare(Decimal(totals["subtotal"]) + Decimal(totals["gastos"]) + Decimal(totals["utilidad"])
            - Decimal(totals["descuento"]), totals["total"], "Valor de la oferta")
    return warnings


def read_erp(source):
    with pdfplumber.open(source) as pdf:
        if not 1 <= len(pdf.pages) <= 150:
            raise ValueError("Selecciona un informe de 1 a 150 páginas.")
        texts = [page.extract_text() for page in pdf.pages]
        first = texts[0]
        code_pattern = r"N[uú]mero *: *(CS-\d+-\d+)\b"
        code = _buscar(first, code_pattern)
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
        groups = list(dict.fromkeys(row["agrupador"] for row in rows))
        fields["alcance"] = "\n".join(group for group in groups if group.upper() != "OTROS")
        fields["consideraciones"] = _buscar(full, r"^(SOLO SE REALIZAR[AÁ] EL TRABAJO DESCRITO EN LA COTIZACI[OÓ]N\.?)$")
        preparar_descripciones({"cabecera": fields, "partidas": rows, "avisos": warnings})
        return {
            "codigo": code, "moneda": _buscar(first, r"^Tipo Moneda *: *(.*)$"),
            "observacion": notes, "fields": fields, "partidas": rows, "totales": totals,
            "porcentajes": percentages, "avisos": warnings,
            "letras": _buscar(full, r"Valor de la Oferta +[\d,.]+\n([^\n]*\d+/100[^\n]*)"),
            "sin_igv": bool(re.search(r"NO INCLUYE I\.?G\.?V", full, re.I)),
        }


def export_pair(directory, data):
    from document import write_document
    directory = Path(directory)
    docx = directory / "documento.docx"
    pdf = directory / "documento.pdf"
    if data["layout"] == "erp":
        from erp_word import original_word
        original_word(data["source"], docx)
        shutil.copyfile(data["source"], pdf)
        return
    write_document(data, docx)
    # Una instancia independiente solo abre el DOCX recién generado.
    ps = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    command = (Path(__file__).parent / 'export.ps1').read_text(encoding='utf-8')
    proc = subprocess.run(
        [str(ps), "-NoProfile", "-NonInteractive", "-Command", command],
        env={**os.environ, "FORMAT_DOCX": str(docx), "FORMAT_PDF": str(pdf)},
        capture_output=True, timeout=100, creationflags=subprocess.CREATE_NO_WINDOW)
    if proc.returncode or not pdf.exists() or not pdf.stat().st_size:
        raise ValueError("Word no pudo crear el PDF. Comprueba que Microsoft Word esté instalado y activado.")


if __name__ == "__main__":
    try:
        if sys.argv[1] == "read":
            print(json.dumps(read_erp(sys.argv[2]), ensure_ascii=False))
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
