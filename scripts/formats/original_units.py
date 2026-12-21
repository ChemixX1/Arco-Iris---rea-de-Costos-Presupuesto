"""Recupera las UM del presupuesto sin aplicar las conversiones del envío al ERP."""
import re
import unicodedata
from collections import defaultdict
from contextlib import closing
from decimal import Decimal
from io import BytesIO
from pathlib import Path
from zipfile import BadZipFile

from openpyxl import load_workbook
from cotiza.agrupadores import Agrupadores
from cotiza.descripciones import ordenar_descripcion
from cotiza.excel import _COLUMNAS, _RESUMEN, _clave, _filas, _numero, _texto


def _header(row):
    # El original puede ser un metrado sin precios ni totales.
    columns = {}
    repeated = set()
    for index, cell in row.items():
        label = _clave(_texto(cell))
        name = _COLUMNAS.get(label)
        if label in ("unidmed", "undmed", "unidmedida", "undmedida"):
            name = "um"
        if name in ("descripcion", "cantidad", "um", "agrupador", "item"):
            if name in columns:
                repeated.add(name)
            columns[name] = index
        elif label == "partida":
            columns["partida"] = index
    if "partida" in columns:
        columns.setdefault("item" if "descripcion" in columns else "descripcion", columns.pop("partida"))
    if {"descripcion", "cantidad", "um"} <= columns.keys():
        if repeated:
            raise ValueError("Hay columnas repetidas en el Excel original. Revisa la tabla de partidas.")
        return columns


def _sheet(sheet):
    columns = None
    groups = Agrupadores()
    lines = []
    codes = set()
    for number, row in _filas(sheet):
        header = _header(row)
        if header:
            if columns:
                raise ValueError(f"Hay varias tablas en {sheet.title}. Deja solo la tabla del presupuesto.")
            columns = header
            continue
        if not columns:
            for cell in row.values():
                codes.update(re.findall(r"\bCS-\d+-\d+\b", _texto(cell).upper()))
            continue

        values = {name: _texto(row.get(index)) for name, index in columns.items()}
        item, group = values.get("item", ""), values.get("agrupador", "")
        description, unit = values["descripcion"], values["um"]
        if not unit and not values["cantidad"] and (group or description):
            groups.titulo(item, group or description)
            continue
        # En AIM-COM-FOR-003, el resumen puede tener texto a la izquierda.
        if not description or _clave(unit) in _RESUMEN or not values["cantidad"]:
            continue
        try:
            quantity = _numero(row[columns["cantidad"]], "cantidad")
        except ValueError as exc:
            raise ValueError(f"Excel original, {sheet.title}, fila {number}. Revisa la cantidad.") from exc
        # Una unidad ausente o errónea sigue contando al detectar duplicados.
        if unit and (row[columns["um"]].data_type == "e" or unit in ("-", "—") or unit.isdecimal()):
            unit = ""
        lines.append(dict(descripcion=description, cantidad=quantity, um=unit,
                          agrupador=groups.partida(item, description, explicito=group)))
    if columns:
        if len(codes) > 1:
            raise ValueError("Hay varios códigos CS en la cabecera del Excel original.")
        return dict(codigo=next(iter(codes), ""), partidas=lines)


def read_original(path):
    source = Path(path)
    ext = source.suffix.lower()
    if ext not in {".xlsx", ".xlsm", ".xltx", ".xltm", ".xls", ".xlt", ".xlsb"}:
        raise ValueError("Selecciona el Excel original de la cotización.")
    content = source.read_bytes()
    if ext in {".xls", ".xlt", ".xlsb"}:
        try:
            from cotiza.libros import abrir_binario
            content = abrir_binario(content, ext)
        except (ImportError, ValueError) as exc:
            raise ValueError("No se pudo leer el Excel binario. Guarda una copia .xlsx sin contraseña.") from exc
    try:
        with closing(load_workbook(BytesIO(content), read_only=True, data_only=True, keep_links=False)) as book:
            original = None
            for sheet in book.worksheets:
                if sheet.sheet_state != "visible" or _clave(sheet.title) in {
                    "apu", "apus", "analisisdepreciosunitarios", "gg", "gastosgenerales", "cronograma"
                }:
                    continue
                candidate = _sheet(sheet)
                if candidate:
                    if original:
                        raise ValueError("Hay varias hojas de partidas. Deja visible solo el presupuesto que corresponde al PDF.")
                    original = candidate
    except (BadZipFile, KeyError, OSError) as exc:
        raise ValueError("No se pudo abrir el Excel original. Verifica su formato y que no tenga contraseña.") from exc
    if not original or not any(line["um"] for line in original["partidas"]):
        if ext == ".xlsb":
            raise ValueError("No se pudo identificar la tabla del archivo XLSB. Guarda una copia .xlsx y vuelve a cargarla.")
        raise ValueError("Revisa las columnas Descripción, Unidad y Cantidad o Metrado del Excel original. "
                         "Si hay fórmulas, recalcula y guarda el libro.")
    return original


def _text(value):
    normal = unicodedata.normalize("NFKD", ordenar_descripcion(value).casefold())
    return " ".join(re.sub(r"[\u0300-\u036f]", "", normal).split())


def _index(lines):
    # Los números de ítem no son estables al pasar por el ERP.
    result = defaultdict(lambda: defaultdict(list))
    for line in lines:
        key = (_text(line["descripcion"]), Decimal(line["cantidad"]))
        result[key][_text(line.get("agrupador", ""))].append(line)
    return result


def _matched_units(original, erp):
    source = _index(original)
    matched = {}
    for key, groups in _index(erp).items():
        available = source.get(key, {})
        for group, lines in groups.items():
            candidates = available.get(group, []) if group else []
            # Sin grupo en un documento solo se admite una correspondencia inequívoca.
            if len(available) == len(groups) == 1 and (not group or "" in available):
                candidates = next(iter(available.values()))
            units = {row["um"] for row in candidates}
            # Las repeticiones solo son intercambiables con la misma UM y multiplicidad.
            if len(candidates) == len(lines) and len(units) == 1 and "" not in units:
                unit = units.pop()
                matched.update((line["item"], unit) for line in lines)
    return matched


def apply_original(original, data):
    if original["codigo"] and original["codigo"] != data["codigo"].upper():
        raise ValueError("El código CS del Excel original no coincide con el del PDF. Revisa ambos archivos.")
    units = _matched_units(original["partidas"], data["partidas"])
    changes, pending = [], []
    for line in data["partidas"]:
        unit = units.get(line["item"])
        if not unit:
            pending.append(line["item"])
        elif line["um"] != unit:
            changes.append(dict(item=line["item"], erp=line["um"], original=unit))
            line["um"] = unit

    data["unidades"] = dict(coincidencias=len(units), cambios=changes, sinCoincidencia=len(pending),
                            sinUsar=len(original["partidas"]) - len(units))
    if pending:
        items = ", ".join(pending[:10]) + ("…" if len(pending) > 10 else "")
        data.setdefault("avisos", []).append(
            f"Se conservó la unidad del PDF en las partidas sin coincidencia segura con el Excel ({items}).")
    return data
