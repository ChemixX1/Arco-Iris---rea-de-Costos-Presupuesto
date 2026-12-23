"""Recupera las UM del presupuesto sin aplicar las conversiones del envío al ERP."""
import re
import unicodedata
from collections import defaultdict
from contextlib import closing
from decimal import Decimal, ROUND_HALF_UP
from io import BytesIO
from pathlib import Path
from zipfile import BadZipFile

from openpyxl import load_workbook
from cotiza.agrupadores import Agrupadores
from cotiza.descripciones import ordenar_descripcion
from cotiza.control import cambio, redondear
from cotiza.excel import (_CABECERA, _COLUMNAS, _DIVISA, _DOLARES, _MONEDAS, _RESUMEN,
                          _cabecera, _clave, _filas, _numero, _texto)
from cotiza.unidades import GLOBALES, clave_um

_UM = {"um", "undmed", "unidmed", "umed", "unimed", "unidaddemedida"}


def _header(row):
    # El original puede ser un metrado sin precios ni totales.
    columns = {}
    repeated = set()
    for index, cell in row.items():
        label = _clave(_DIVISA.sub("", _DOLARES.sub("", _texto(cell))))
        name = _COLUMNAS.get(label) or ("um" if label in _UM else None)
        if name in ("descripcion", "cantidad", "um", "agrupador", "item", "precio", "subtotal"):
            if name in columns:
                repeated.add(name)
            columns[name] = index
        elif label == "partida":
            columns["partida"] = index
    if "partida" in columns:
        columns.setdefault("item" if "descripcion" in columns else "descripcion", columns.pop("partida"))
    if {"descripcion", "cantidad", "um"} <= columns.keys():
        if repeated - {"precio", "subtotal"}:
            raise ValueError("Hay columnas repetidas en el Excel original. Revisa la tabla de partidas.")
        return {k: v for k, v in columns.items() if k not in repeated}


def _importe(cell, campo):
    """Lee precios del original aunque estén en dólares; el ERP solo admite soles."""
    valor = cell if isinstance(cell, str) else getattr(cell, "value", cell)
    if type(valor) in (int, float):
        numero = Decimal(str(valor))
    else:
        dato = _DIVISA.sub("", _texto(cell) if not isinstance(cell, str) else cell).strip()
        if re.fullmatch(r"[+-]?\d{1,3}(?:\s\d{3})+(?:[.,]\d+)?", dato):
            dato = re.sub(r"\s", "", dato)
        if re.fullmatch(r"[+-]?\d{1,3}(?:,\d{3})+\.\d+", dato):
            dato = dato.replace(",", "")
        elif re.fullmatch(r"[+-]?\d{1,3}(?:\.\d{3})+,\d+", dato):
            dato = dato.replace(".", "")
        elif re.fullmatch(r"[+-]?\d{1,3}([.,])\d{3}(?:\1\d{3})+", dato):
            dato = re.sub(r"[.,]", "", dato)
        elif re.fullmatch(r"[+-]?[1-9]\d{0,2}[.,]\d{3}", dato):
            raise ValueError(f"{campo} ambiguo ({dato}).")
        if not re.fullmatch(r"[+-]?(?:\d+|[0-9]*[.,]\d+)", dato):
            raise ValueError(f"valor inválido en {campo} ({dato!r})")
        numero = Decimal(dato.replace(",", "."))
    if not numero.is_finite() or abs(numero) >= 10**14:
        raise ValueError(f"valor fuera de rango en {campo}")
    return format(numero, "f")


def _prices(row, columns, quantity, usd):
    """Los importes solo aportan evidencia para deshacer una partida de 1 global."""
    values = {}
    for name in ("precio", "subtotal"):
        cell = row.get(columns.get(name))
        if cell is None:
            continue
        try:
            usd = usd or bool(_DOLARES.search(_texto(cell) + " " + getattr(cell, "number_format", "")))
            values[name] = _importe(cell, name)
        except ValueError:
            return {}
    if "precio" in values:
        product = redondear(Decimal(quantity) * Decimal(values["precio"]))
        if "subtotal" in values and product != redondear(Decimal(values["subtotal"])):
            return {}
        values["subtotal"] = str(product)
    if usd:
        values["usd"] = True
    return values


def _sheet(sheet):
    columns = None
    groups = Agrupadores()
    lines = []
    codes = set()
    currency = {}
    usd = False
    for number, row in _filas(sheet):
        header = _header(row)
        if header:
            if columns:
                raise ValueError(f"Hay varias tablas en {sheet.title}. Deja solo la tabla del presupuesto.")
            columns = header
            usd = currency.get("moneda") == "DOLARES_AMERICANOS" or any(
                _DOLARES.search(_texto(row[columns[k]])) for k in ("precio", "subtotal") if k in columns)
            continue
        if not columns:
            for index, cell in row.items():
                codes.update(re.findall(r"\bCS-\d+-\d+\b", _texto(cell).upper()))
                field = _CABECERA.get(_clave(_texto(cell).partition(":")[0]))
                if field in ("moneda", "valor_cambio"):
                    try:
                        _cabecera({i: c for i, c in row.items() if i >= index}, currency)
                    except ValueError:
                        # Una tasa ambigua impide cotejar importes entre monedas.
                        currency["ambiguo"] = True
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
        lines.append(dict(descripcion=description, cantidad=quantity, um=unit.upper(),
                          agrupador=groups.partida(item, description, explicito=group),
                          **_prices(row, columns, quantity, usd)))
    if columns:
        if len(codes) > 1:
            raise ValueError("Hay varios códigos CS en la cabecera del Excel original.")
        result = dict(codigo=next(iter(codes), ""), partidas=lines)
        if currency.get("valor_cambio") and not currency.get("ambiguo"):
            try:
                result["tasa"] = str(cambio(currency["valor_cambio"]))
            except ValueError:
                pass
        return result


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


def _in_pdf_currency(original, currency):
    """Solo comparar importes en la misma moneda. Nunca inferir el tipo de cambio."""
    soles = _MONEDAS.get(currency.strip().upper()) == "SOLES"
    for source in original["partidas"]:
        if not soles or not source.get("usd"):
            yield source
            continue
        row = dict(source)
        row.pop("subtotal", None)
        if original.get("tasa") and "precio" in row:
            price = (Decimal(row["precio"]) * Decimal(original["tasa"])).quantize(Decimal("0.0000000001"), ROUND_HALF_UP)
            row.update(precio=format(price.normalize(), "f"), subtotal=str(redondear(Decimal(row["cantidad"]) * price)))
        yield row


def _index(lines, field):
    # Los números de ítem no son estables al pasar por el ERP.
    result = defaultdict(lambda: defaultdict(list))
    for line in lines:
        if field not in line:
            continue
        value = Decimal(line[field])
        key = (_text(line["descripcion"]), redondear(value) if field == "subtotal" else value)
        result[key][_text(line.get("agrupador", ""))].append(line)
    return result


def _pairs(original, erp, field):
    source = _index(original, field)
    for key, groups in _index(erp, field).items():
        available = source.get(key, {})
        for group, lines in groups.items():
            candidates = available.get(group, []) if group else []
            # Sin grupo en un documento solo se admite una correspondencia inequívoca.
            if len(available) == len(groups) == 1 and (not group or "" in available):
                candidates = next(iter(available.values()))
            if candidates and len(candidates) == len(lines):
                yield candidates, lines


def _is_global(line):
    return clave_um(line["um"]) in GLOBALES and Decimal(line["cantidad"]) == 1


def _matched_units(original, erp):
    matched, used = {}, set()
    # Primero conservar los metrados que ya coinciden, incluso sin columnas de precios.
    for candidates, lines in _pairs(original, erp, "cantidad"):
        units = {row["um"] for row in candidates}
        # En 1 GLB la cantidad puede proceder del ajuste del ERP. No asignar una
        # fila de metrado 1 si el importe apunta a otra partida del mismo nombre.
        if (len(lines) == 1 and _is_global(lines[0]) and "subtotal" in candidates[0]
                and redondear(Decimal(candidates[0]["subtotal"])) != redondear(Decimal(lines[0]["subtotal"]))):
            continue
        if len(units) == 1 and "" not in units:
            unit = units.pop()
            matched.update((line["item"], dict(um=unit)) for line in lines)
            used.update(map(id, candidates))

    # Al agrupar se pierde el metrado. Exigir además un parcial coincidente
    # y una sola correspondencia, sin reutilizar una fila ya vinculada.
    for candidates, lines in _pairs(original, erp, "subtotal"):
        if len(candidates) != 1:
            continue
        source, line = candidates[0], lines[0]
        quantity = Decimal(source["cantidad"])
        if (line["item"] in matched or id(source) in used or not source["um"]
                or not _is_global(line) or clave_um(source["um"]) in GLOBALES
                or quantity <= 0 or quantity == 1):
            continue
        subtotal = Decimal(line["subtotal"])
        if redondear(Decimal(line["precio"])) != redondear(subtotal):
            continue
        price = source.get("precio")
        if price is None:
            price = format((subtotal / quantity).quantize(Decimal("0.0000000001"), ROUND_HALF_UP).normalize(), "f")
        if redondear(Decimal(price) * quantity) != redondear(subtotal):
            continue
        matched[line["item"]] = dict(um=source["um"], cantidad=source["cantidad"], precio=price)
        used.add(id(source))
    return matched


def apply_original(original, data):
    if original["codigo"] and original["codigo"] != data["codigo"].upper():
        raise ValueError("El código CS del Excel original no coincide con el del PDF. Revisa ambos archivos.")
    source = list(_in_pdf_currency(original, data.get("moneda", "")))
    units = _matched_units(source, data["partidas"])
    changes, pending = [], []
    for line in data["partidas"]:
        original_line = units.get(line["item"])
        if not original_line:
            pending.append(line["item"])
        elif line["um"] != original_line["um"]:
            change = dict(item=line["item"], erp=line["um"], original=original_line["um"])
            if "cantidad" in original_line:
                change.update(cantidadERP=line["cantidad"], precioERP=line["precio"])
            changes.append(change)
            line.update(original_line)
        if line.get("um"):
            line["um"] = str(line["um"]).strip().upper()
    for change in changes:
        change["erp"] = str(change["erp"]).strip().upper()
        change["original"] = str(change["original"]).strip().upper()

    data["unidades"] = dict(coincidencias=len(units), cambios=changes, sinCoincidencia=len(pending),
                            sinUsar=len(original["partidas"]) - len(units))
    if pending:
        items = ", ".join(pending[:10]) + ("…" if len(pending) > 10 else "")
        data.setdefault("avisos", []).append(
            f"Se conservó la unidad del PDF en las partidas sin coincidencia segura con el Excel ({items}).")
    return data
