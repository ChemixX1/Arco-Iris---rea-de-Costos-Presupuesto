"""Revisión de solo lectura cuando falta el conector de envío al ERP."""
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2] / "src" / "components" / "Script Cotizaciones"
sys.path[:0] = [str(root), str(root / ".deps")]


def stage(name):
    print("QT_STAGE:" + name, file=sys.stderr, flush=True)


def validate_file(source, options, *, include_lines=False):
    from cotiza.control import cambio, leer, usar_m2, validar

    doc = leer(source, options.get("sheet") or None)
    stage("structure")
    if options.get("squareMeters"):
        usar_m2(doc)
    header = doc["cabecera"]
    if options.get("rate"):
        header["moneda"] = "DOLARES_AMERICANOS"
        header["valor_cambio"] = str(cambio(options["rate"], options.get("roundRate")))
    if options.get("mode") == "crear":
        for key, field in (("ruc", "ruc"), ("gastos", "overheadPct"), ("utilidad", "profitPct")):
            if options.get(field):
                header[key] = options[field].replace(",", ".")
    stage("validate")
    result = validar(doc)
    count = len(doc["partidas"])
    if result["diferencias"] or result["desvios"]:
        raise ValueError("Hay diferencias entre los importes calculados y los del archivo. Revisa las partidas y los totales.")
    summary = {"count": count, "date": header.get("fecha") or "", "total": result["calculado"]["total"]}
    if include_lines and header.get("moneda") != "DOLARES_AMERICANOS":
        fields = ("item", "agrupador", "descripcion", "um", "cantidad", "precio", "subtotal", "codigo")
        summary["lines"] = [{k: str(row.get(k) or "") for k in fields} for row in doc["partidas"]]
        for line in summary["lines"]:
            if not line["codigo"]:
                line["codigo"] = options.get("service") or ""
    return summary


def review(request):
    if request.get("action") == "snapshot":
        return validate_file(request["source"], request["options"], include_lines=True)
    local = validate_file(request["source"], request["options"])
    stage("erp")
    # Una revisión correcta solo acredita la lectura y el cotejo. Nunca autoriza un envío.
    return {"local": local}


if __name__ == "__main__":
    try:
        response = {"data": review(json.load(sys.stdin))}
    except ImportError:
        response = {"error": "Revisa la instalación de Script Cotizaciones y sus dependencias de Python."}
    except ValueError as exc:
        response = {"error": str(exc)}
    except Exception:
        response = {"error": "No se pudo revisar el archivo. Comprueba el formato de la cotización."}
    print(json.dumps(response))
