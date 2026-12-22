"""Revisión de solo lectura cuando falta el conector de envío al ERP."""
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2] / "src" / "components" / "Script Cotizaciones"
sys.path[:0] = [str(root), str(root / ".deps")]


def stage(name):
    print("QT_STAGE:" + name, file=sys.stderr, flush=True)


def validate_file(source, options, *, include_lines=False):
    from cotiza.control import cambio, leer, usar_m2, validar, criterio_fecha

    doc = leer(source, options.get("sheet") or None, moneda_origen=options.get("currency"), tasa=options.get("rate"),
               criterio_fecha=criterio_fecha(options))
    stage("structure")
    if options.get("squareMeters"):
        usar_m2(doc)
    header = doc["cabecera"]
    if options.get("rate") and options.get("currency") is None:
        header["moneda"] = "DOLARES_AMERICANOS"
        header["valor_cambio"] = str(cambio(options["rate"], options.get("roundRate")))
    if options.get("mode") == "crear":
        if options.get("company"):
            header["cliente"] = options["company"]
        if options.get("ruc"):
            header["ruc"] = options["ruc"]
    for key, field in (("gastos", "overheadPct"), ("utilidad", "profitPct")):
        if options.get(field):
            header[key] = options[field].replace(",", ".")
    stage("validate")
    result = validar(doc)
    count = len(doc["partidas"])
    if result["diferencias"] or result["desvios"]:
        raise ValueError("Hay diferencias entre los importes calculados y los del archivo. Revisa las partidas y los totales.")
    summary = {"count": count, "date": header.get("fecha") or "", "total": result["calculado"]["total"]}
    if header.get("moneda_origen") == "USD":
        from cotiza.destino import para_erp
        converted = para_erp(doc)
        summary["conversionRate"] = converted["cabecera"]["valor_cambio"]
        summary["total"] = validar(converted)["calculado"]["total"]
    if include_lines and header.get("moneda") != "DOLARES_AMERICANOS":
        fields = ("item", "agrupador", "descripcion", "um", "cantidad", "precio", "subtotal", "codigo")
        summary["lines"] = [{k: str(row.get(k) or "") for k in fields} for row in doc["partidas"]]
        for line in summary["lines"]:
            if not line["codigo"]:
                line["codigo"] = options.get("service") or ""
    return summary


def review(request):
    from cotiza.excel import FechaDocumental
    if request.get("action") == "snapshot":
        return validate_file(request["source"], request["options"], include_lines=True)
    try:
        local = validate_file(request["source"], request["options"])
    except FechaDocumental as pendiente:
        return {"dateHint": pendiente.etiquetas}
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
