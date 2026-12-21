"""Correcciones locales de una tabla ya identificada por cotiza.excel.

Solo propone cambios. El llamante debe aplicarlos a una copia y volver a
leerla y validarla completa. No se ejecutan fórmulas ni se completan campos
vacíos. Los resultados ya guardados y los errores de Excel se conservan.
"""

import re
from decimal import Decimal, Inexact, InvalidOperation, localcontext
from itertools import product
from unicodedata import normalize

from openpyxl.utils import get_column_letter

from cotiza.control import decimal, redondear
from cotiza.excel import _RESUMEN, _clave, _exigir_soles, _numero, _texto


_INVISIBLE = str.maketrans("", "", "\u200b\u200c\u200d\u200e\u200f\u2060\ufeff")
_GLYPHS = str.maketrans({"O": "0", "o": "0", "I": "1", "l": "1"})


def _xml_number(value):
    """Exige que Excel conserve exactamente el valor al convertirlo a número."""
    value = value.normalize()
    text = format(value, "f")
    if len(value.as_tuple().digits) > 15 or Decimal(str(float(text))) != value:
        raise ValueError("precisión insuficiente")
    decimal(text)
    return text


def _choices(cell, source, field, unit):
    """Devuelve las posibles lecturas y si hay que convertir texto en número."""
    if cell.data_type == "e" or "%" in cell.number_format:
        raise ValueError("error o porcentaje")
    _exigir_soles(cell.number_format)
    try:
        return (decimal(_numero(cell, field)),), False, False
    except ValueError:
        if source.data_type != "s" or not isinstance(cell.value, str) or len(cell.value) > 96:
            raise

    text = cell.value.translate(_INVISIBLE).strip()
    _exigir_soles(text)
    if field == "cantidad":
        # Solo se retira la unidad literal de la propia fila, sin convertir
        # longitudes, áreas ni otras magnitudes. Se admite m² junto a M2.
        suffix = re.search(r"[A-Za-z]+[²³23]?\.?$", text)
        if suffix and normalize("NFKC", suffix[0]).upper() == normalize("NFKC", unit).upper():
            text = text[:suffix.start()].strip()
    else:
        text = re.sub(r"^(?:S/\.?|PEN)\s*", "", text, flags=re.I)
        if re.match(r"^(?:S/|PEN)", text, re.I):
            raise ValueError("moneda duplicada")

    text = re.sub(r"^(\+?\d+)[ \t]*([.,])[ \t]*(\d+)$", r"\1\2\3", text)
    # Un dígito mal reconocido en texto importado necesita dos celdas numéricas
    # independientes que confirmen el valor exacto, sin tolerancia de redondeo.
    glyph = bool(re.fullmatch(r"(?=.*[0-9])[0-9.,]*[OoIl][0-9.,]*", text))
    if glyph:
        text = text.translate(_GLYPHS)
    ambiguous = re.fullmatch(r"\+?([1-9]\d{0,2})[.,](\d{3})", text)
    if ambiguous:
        a, b = ambiguous.groups()
        return (Decimal(a + b), Decimal(a + "." + b)), True, glyph
    return (decimal(_numero(text, field)),), True, glyph


def _formula_cache(formula, pattern, amount):
    """Admite un signo + inicial, paréntesis y redondeo explícito a céntimos."""
    body = formula[1:].strip().removeprefix("+").strip() if formula.startswith("=") else ""
    rounded = re.fullmatch(r"ROUND\((.*),\s*2\s*\)", body, re.I | re.S | re.ASCII)
    if rounded:
        body = rounded[1].strip()
    if body.startswith("(") and body.endswith(")"):
        body = body[1:-1].strip()
    if not re.fullmatch(pattern, body, re.I | re.ASCII):
        raise ValueError("fórmula no admitida")
    if not rounded and amount != redondear(amount):
        raise ValueError("parcial con fracciones de céntimo")
    return redondear(amount) if rounded else amount


def _product_cache(formula, row, columns, amount):
    """Únicamente referencias a cantidad y precio en esta misma fila."""
    q, p = (rf"\$?{get_column_letter(columns[k] + 1)}\$?{row}" for k in ("cantidad", "precio"))
    multiply = rf"{q}\s*\*\s*{p}|{p}\s*\*\s*{q}"
    # PRODUCT(D2:E2) solo equivale a PRODUCT(D2,E2) en columnas contiguas.
    sep = "[,:]" if abs(columns["cantidad"] - columns["precio"]) == 1 else ","
    args = rf"{q}\s*{sep}\s*{p}|{p}\s*{sep}\s*{q}"
    return _formula_cache(formula, rf"{multiply}|PRODUCT\(\s*(?:{args})\s*\)", amount)


def _line(row, cells, sources, columns):
    choices, convert = {}, []
    glyph_field = None
    for field in ("cantidad", "precio", "subtotal"):
        if field == "subtotal" and (field not in cells or cells[field].value is None):
            continue
        # El lector redondea a diez decimales. Una corrección exige conservar
        # todos los dígitos significativos de los operandos originales.
        with localcontext() as ctx:
            ctx.traps[Inexact] = True
            choices[field], change, glyph = _choices(cells[field], sources[field], field, _texto(cells["um"]))
        if glyph:
            glyph_field = field
        if change:
            convert.append(field)

    # Una sola ambigüedad, y solo si un parcial independiente verifica la
    # igualdad exacta. Nunca despejar precios o cantidades ausentes.
    ambiguous = sum(len(values) > 1 for values in choices.values())
    if ambiguous and (ambiguous > 1 or "subtotal" not in choices or
                      any(sources[k].data_type == "f" for k in choices)):
        raise ValueError("no hay cotejo independiente")
    if glyph_field and (ambiguous or "subtotal" not in choices or
                        any(sources[k].data_type != "n" for k in choices if k != glyph_field)):
        raise ValueError("no hay dos valores independientes para comprobar el dígito")
    matches = []
    for q, p, s in product(choices["cantidad"], choices["precio"], choices.get("subtotal", (None,))):
        if glyph_field and (not p or q * p != s):
            continue
        if q > 0 and (s is None or (redondear(q * p) == s and (not ambiguous or q * p == s))):
            matches.append({"cantidad": q, "precio": p, "subtotal": s})
    if len(matches) != 1:
        raise ValueError("importes ambiguos o discrepantes")
    values = matches[0]
    changes = {cells[k].coordinate: ("normalize", _xml_number(values[k])) for k in convert}
    source = sources.get("subtotal")
    if source is None:
        return changes, None
    if source.data_type == "f" and cells["subtotal"].value is None:
        if (not isinstance(source.value, str) or "%" in source.number_format or
                any(sources[k].data_type != "n" and k not in convert for k in ("cantidad", "precio"))):
            raise ValueError("operandos no numéricos")
        _exigir_soles(source.number_format)
        total = _product_cache(source.value, row, columns, values["cantidad"] * values["precio"])
        changes[source.coordinate] = ("recalculate", _xml_number(total))
        return changes, total
    # SUM ignora el texto, incluso si parece numérico.
    numeric = cells["subtotal"].data_type == "n" or "subtotal" in convert
    return changes, values["subtotal"] if numeric else None


def _summary(raw, cells, sources, first, last, total):
    source = sources.get("subtotal")
    if (not source or source.data_type != "f" or not isinstance(source.value, str)
            or cells["subtotal"].value is not None or "%" in source.number_format):
        return {}
    filled = [c for c in raw if _texto(c)]
    if (len(filled) != 2 or filled[-1] is not source
            or _RESUMEN.get(_clave(_texto(filled[0]))) not in {"subtotal", "total"}):
        return {}
    _exigir_soles(source.number_format)
    col = source.column_letter
    pattern = rf"SUM\(\s*\$?{col}\$?{first}\s*:\s*\$?{col}\$?{last}\s*\)"
    amount = _formula_cache(source.value, pattern, total)
    return {source.coordinate: ("recalculate", _xml_number(amount))}


def cell_repairs(hoja, formulas, inicio, columnas) -> dict[str, tuple[str, str]]:
    """Mapa de coordenadas con herramienta y valor decimal para el XML.

    SUM solo se recupera en un pie de subtotal/total que abarca exactamente
    todas las partidas, contiguas y con parciales numéricos ya comprobados.
    """
    changes, summary = {}, {}
    first, total = None, Decimal(0)
    hoja.reset_dimensions()
    formulas.reset_dimensions()
    rows = zip(hoja.iter_rows(), formulas.iter_rows(), strict=True)
    for n, (data, raw) in enumerate(rows, 1):
        if n <= inicio:
            continue
        cells = {k: data[i] for k, i in columnas.items() if i < len(data)}
        sources = {k: raw[i] for k, i in columnas.items() if i < len(raw)}
        try:
            if _texto(cells.get("descripcion")) and _texto(cells.get("um")):
                summary = {}  # Un subtotal intermedio no cubre todas las partidas.
                if first is None:
                    first = n
                if not all(_texto(cells.get(k)) for k in ("cantidad", "precio")):
                    raise ValueError("partida incompleta")
                line, subtotal = _line(n, cells, sources, columnas)
                changes.update(line)
                total = total + subtotal if total is not None and subtotal is not None else None
            elif first is not None and total is not None:
                # La primera interrupción de la tabla cierra el único rango admitido.
                summary = _summary(raw, cells, sources, first, n - 1, total)
                total = None
        except (Inexact, InvalidOperation, ValueError):
            total = None
    return changes | summary
