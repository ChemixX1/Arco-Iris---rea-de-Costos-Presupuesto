"""Diagnóstico y corrección de copias de Excel, sin ejecutar macros ni fórmulas."""
import json
import re
import sys
from collections import Counter
from contextlib import closing
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from zipfile import ZipFile

# El Python embebido no incluye la carpeta del script en sys.path.
HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from local_review import validate_file  # Configura la ruta del lector de Cotizaciones.
from cotiza import excel
from excel_cells import cell_repairs
from lxml import etree
from openpyxl import load_workbook


# Solo se sustituyen etiquetas completas. No se deduce una columna por su posición.
HEADERS = {
    "Descripción": ("descrip", "descripcin", "descrpcion", "descipcion", "descripcionpartida",
                    "detallepartida", "detalledepartida", "descripciondeltrabajo",
                    "descripciondelproducto", "conceptodelservicio", "description"),
    "Cantidad": ("cantidadtotal", "metradototal", "canitdad", "cantida", "quantity"),
    "UM": ("unidmedida", "uniddemedida", "unimed", "uniddemed", "unidmed", "unidadmed", "unit"),
    "Precio unitario": ("preciounitarioen", "precioporunidad",
                        "preciounitaro", "preciountario", "costounit", "costound", "valorunit", "unitprice"),
    "Parcial": ("importetotal", "importesoles", "parcialtotal", "totalpartida", "importepartida"),
}
ALIASES = {alias: title for title, aliases in HEADERS.items() for alias in aliases}
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"

# Para etiquetas nuevas solo se comparten términos de este vocabulario.
# Una etiqueta desconocida que contenga otros datos queda fuera del análisis.
TERMS = {
    "descripcion": {"denominacion", "detalle", "concepto", "descripcion", "actividad"},
    "um": {"medida", "unidad", "unid", "und", "um"},
    "cantidad": {"cantidad", "cant", "metrado", "unidades", "volumen"},
    "precio": {"precio", "tarifa", "costo", "valor", "p", "pu"},
}
TITLES = {"cantidad": "Cantidad", "precio": "Precio unitario", "um": "UM", "descripcion": "Descripción"}
VOCABULARY = set().union(*TERMS.values()) | set("""
    de del el la los las a por en para cada u c unit unitario unitaria presupuestado
    presupuestada cotizado cotizada requerido requerida solicitado solicitada
    trabajo trabajos servicio servicios partida producto material suministro actividades
    ejecutar ejecutada realizar obra equipo soles
""".split())


def suggest_column(row):
    """Una etiqueta no estándar y un solo campo ausente, con información para cotejarlo."""
    candidates = []
    for position, cell in row.items():
        text = excel._texto(cell)
        if not isinstance(text, str) or not 3 <= len(text) <= 54 or excel._DOLARES.search(text):
            continue
        words = [excel._clave(word) for word in re.findall(r"\w+", excel._DIVISA.sub("", text))]
        if not words or len(words) > 7 or not set(words) <= VOCABULARY or "".join(words) in excel._COLUMNAS:
            continue
        for field, terms in TERMS.items():
            if not terms.intersection(words):
                continue
            trial = {**row, position: SimpleNamespace(value=field)}
            try:
                columns = excel._columnas(trial)
            except ValueError:
                continue
            if columns and (field not in {"cantidad", "precio"} or "subtotal" in columns):
                candidates.append((columns, position, field, words))
    return candidates[0] if len(candidates) == 1 else None


def table(book, name):
    if name and name not in book.sheetnames:
        return None
    sheets = [book[name]] if name else [s for s in book.worksheets if s.sheet_state == "visible"]
    found = None
    for sheet in sheets:
        for index, row in excel._filas(sheet):
            edits = {}
            normalized = dict(row)
            for position, cell in row.items():
                text = excel._texto(cell)
                if cell.data_type != "s" or excel._DOLARES.search(text):
                    continue
                key = excel._clave(excel._DIVISA.sub("", text))
                title = ALIASES.get(key)
                if title and key not in excel._COLUMNAS:
                    normalized[position] = SimpleNamespace(value=title)
                    edits[cell.coordinate] = ("headers", title)
            columns = excel._columnas(normalized)
            hint = None
            if not columns:
                if len(normalized) < 4:
                    continue
                suggested = suggest_column(normalized)
                if not suggested:
                    continue
                columns, pos, field, words = suggested
                edits[row[pos].coordinate] = ("headers", TITLES[field])
                hint = {"words": words, "field": field}
            if any(excel._DOLARES.search(excel._texto(row[i])) for i in columns.values()):
                raise ValueError("Revisa la moneda de las columnas antes de corregir el libro.")
            if found:
                raise ValueError("Se encontró más de una tabla. Elige una sola hoja de partidas.")
            found = sheet, index, columns, edits, hint
            break
    return found


def inspect(data, name):
    settings = dict(read_only=True, keep_links=False)
    with closing(load_workbook(BytesIO(data), data_only=True, **settings)) as book:
        selected = table(book, name)
        if not selected:
            return None, {}, None
        sheet, start, columns, edits, hint = selected
        with closing(load_workbook(BytesIO(data), data_only=False, **settings)) as formulas:
            if hint and hint["field"] in {"cantidad", "precio"}:
                for n, row in excel._filas(formulas[sheet.title]):
                    if n > start and columns["descripcion"] in row and columns["um"] in row:
                        partial = row.get(columns["subtotal"])
                        if not partial or partial.data_type != "n":
                            return None, {}, None
            edits.update(cell_repairs(sheet, formulas[sheet.title], start, columns))
        return sheet._worksheet_path, edits, hint


def patch_sheet(xml, edits):
    # Se conserva la fórmula y solo se repone su resultado. Regrabar con openpyxl
    # borraría los resultados de las demás fórmulas del libro.
    root = etree.fromstring(xml, parser=etree.XMLParser(resolve_entities=False, no_network=True))
    pending = dict(edits)
    for cell in root.iterfind(f"{NS}sheetData/{NS}row/{NS}c"):
        edit = pending.pop(cell.get("r"), None)
        if not edit:
            continue
        tool, value = edit
        formula = cell.find(NS + "f")
        cached = cell.find(NS + "v")
        if tool == "recalculate":
            if formula is None or (cached is not None and cached.text):
                raise ValueError("No se pudo verificar la fórmula original.")
        elif formula is not None:
            raise ValueError("No se puede sustituir una fórmula por un dato fijo.")
        for tag in ("v", "is"):
            element = cell.find(NS + tag)
            if element is not None:
                cell.remove(element)
        if tool == "headers":
            cell.set("t", "inlineStr")
            node = etree.Element(NS + "is")
            etree.SubElement(node, NS + "t").text = value
        else:
            cell.set("t", "n")
            node = etree.Element(NS + "v")
            node.text = value
        cell.insert(1 if formula is not None else 0, node)
    if pending:
        raise ValueError("No se localizaron todas las celdas que deben corregirse.")
    return etree.tostring(root, encoding="utf-8", xml_declaration=True)


def save_copy(source, data, member, edits, options):
    with TemporaryDirectory() as folder:
        draft = Path(folder) / source.name
        with ZipFile(BytesIO(data)) as original, ZipFile(draft, "w") as output:
            for entry in original.infolist():
                content = original.read(entry)
                if entry.filename == member:
                    content = patch_sheet(content, edits)
                output.writestr(entry, content)
        count = validate_file(draft, options)["count"]
        corrected = draft.read_bytes()
    if source.read_bytes() != data:
        raise ValueError("El libro cambió durante la corrección. Vuelve a seleccionarlo.")
    for index in range(1, 101):
        number = "" if index == 1 else f" {index}"
        path = source.with_name(f"{source.stem} (corregido{number}){source.suffix}")
        try:
            with path.open("xb") as target:
                target.write(corrected)
            return path.name, count
        except FileExistsError:
            if not path.is_symlink() and path.is_file() and path.stat().st_size == len(corrected) and path.read_bytes() == corrected:
                return path.name, count
    raise ValueError("No hay un nombre libre para la copia corregida.")


def repair(request):
    source = Path(request["source"])
    options = request["options"]
    if source.suffix.lower() not in {".xlsx", ".xlsm", ".xltx", ".xltm"} or source.stat().st_size > 64 * 1024**2:
        return {}
    data = source.read_bytes()
    with ZipFile(BytesIO(data)) as book:
        if (sum(entry.file_size for entry in book.infolist()) > 256 * 1024**2
                or len(set(book.namelist())) != len(book.namelist())
                or any(name.startswith("_xmlsignatures/") for name in book.namelist())):
            return {}
    member, edits, hint = inspect(data, options.get("sheet"))
    counts = Counter(tool for tool, _ in edits.values())
    if request["action"] == "inspect":
        return {"counts": counts, "hint": hint} if counts else {}
    if hint and request.get("column") != hint["field"]:
        raise ValueError("No se identificó con certeza el encabezado.")
    if not edits or request["action"] != "repair" or set(request["tools"]) != set(counts):
        raise ValueError("No se pudieron confirmar todas las correcciones.")
    name, count = save_copy(source, data, member, edits, options)
    return {"name": name, "count": count, "changes": counts}


if __name__ == "__main__":
    try:
        result = {"data": repair(json.load(sys.stdin))}
    except ValueError as error:
        result = {"error": str(error)}
    except PermissionError:
        result = {"error": "No se pudo guardar la copia junto al original. Revisa los permisos de la carpeta."}
    except Exception:
        result = {"error": "No se pudo verificar la corrección del Excel."}
    print(json.dumps(result))
