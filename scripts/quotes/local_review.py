"""Revisión de solo lectura cuando falta el conector de envío al ERP."""
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2] / "src" / "components" / "Script Cotizaciones"
sys.path[:0] = [str(root), str(root / ".deps")]


def stage(name):
    print("QT_STAGE:" + name, file=sys.stderr, flush=True)


def review(request):
    from cotiza.control import cambio, leer, usar_m2, validar

    options = request["options"]
    doc = leer(request["source"], options.get("sheet") or None)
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
        return "Hay diferencias entre los importes calculados y los del archivo. Revisa las partidas y los totales."
    stage("erp")
    return f"Se revisaron {count} partidas. Falta envio_directo.py para conectar con el ERP. No se envió el archivo."


if __name__ == "__main__":
    try:
        message = review(json.load(sys.stdin))
    except ImportError:
        message = "Revisa la instalación de Script Cotizaciones y sus dependencias de Python."
    except ValueError as exc:
        message = str(exc)
    except Exception:
        message = "No se pudo revisar el archivo. Comprueba el formato de la cotización."
    # Una revisión local nunca debe generar un token ni habilitar un envío.
    print(json.dumps({"error": message}))
