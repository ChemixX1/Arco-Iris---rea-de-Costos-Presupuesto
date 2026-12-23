"""Lectura de propuestas y textos editables del modelo comercial COM-FR-001."""
import re
import unicodedata
from cotiza.pdf_erp import _buscar, _cabecera_comercial, _numero


TEXTOS_COMERCIALES = {
    "incluye": "\n".join((
        "Personal especializado.",
        "Máquinas, herramientas y lo necesario para ejecutar el servicio.",
        "Supervisor de obra y supervisor de seguridad.",
        "Implementos de señalización colectiva y personalizada.",
        "Movilización y desmovilización de materiales y herramientas.",
        "Disposición final de residuos generados durante el servicio.",
        "El horario de trabajo es a disposición del cliente.",
    )),
    "aporta": "\n".join((
        "Punto de energía eléctrica y agua cercano a la zona de trabajo.",
        "Facilidades para el ingreso del personal, materiales y equipos a planta.",
        "Áreas de trabajo liberadas durante la ejecución de los trabajos.",
        "Espacio para el almacenamiento temporal de nuestros equipos y materiales.",
    )),
    "consideraciones": "\n".join((
        "No incluye trabajos en fines de semana, feriados ni horario nocturno.",
        "No incluye actividades que no estén expresamente contempladas en la presente cotización.",
    )),
    "pago": "Valorizaciones mensuales, con factura negociable a 30 días calendarios.",
    "validez": "30 días calendarios.",
    "inicio": "02 a 04 días calendarios después de recibir su orden de compra.",
    "entrega": "18 días calendarios.",
    "cierre": "Sin otro particular, quedamos a su disposición.\nAtentamente,",
}


def _normalizar(texto):
    limpio = unicodedata.normalize("NFD", texto.casefold())
    return " ".join(re.sub(r"[\u0300-\u036f]", "", limpio).split()).strip(".,-–— ")


def preparar_textos(datos, propuesta=False):
    """Aplica los valores iniciales una sola vez al importar, antes de la edición."""
    campos = datos["fields"]
    condiciones = {"pago": "forma de pago", "validez": "validez", "inicio": "inicio", "entrega": "ejecución"}
    if propuesta:
        condiciones.update(incluye="aportes de Arco Iris", aporta="aportes del cliente", consideraciones="exclusiones")
    diferencias = []
    for clave, etiqueta in condiciones.items():
        original = _normalizar(campos.get(clave, ""))
        if original and original != _normalizar(TEXTOS_COMERCIALES[clave]):
            diferencias.append(etiqueta)
    if diferencias:
        datos.setdefault("avisos", []).append(
            f"Revisa los textos del modelo que difieren del PDF ({', '.join(diferencias)}).")
    if not campos.get("alcance", "").strip():
        campos["alcance"] = campos.get("descripcion", "")
    datos["plantilla"] = TEXTOS_COMERCIALES.copy()
    campos.update(TEXTOS_COMERCIALES)
    return datos


def _bloque(texto, inicio, fin):
    cuerpo = re.search(r"^" + inicio + r" *:?[ \t]*\n(.*?)(?=^" + fin + r")", texto, re.M | re.I | re.S)
    if not cuerpo:
        return ""
    lineas = re.split(r"(?m)^[ \t]*[-•–][ \t]+", cuerpo[1])
    return "\n".join(" ".join(linea.split()) for linea in lineas if linea.strip()).strip("—")


def _importe(valor):
    return _numero(re.sub(r"^(?:S/\.?|US\$|\$)\s*", "", valor, flags=re.I))


def _leer_tabla(pdf):
    partidas, totales, tasas = [], {"descuento": "0.00"}, {}
    agrupador, prefijo, vistos = "", "", set()
    letras = moneda = ""
    for pagina in pdf.pages:
        for tabla in pagina.extract_tables():
            # Word divide las celdas combinadas en columnas virtuales.
            for fila in tabla:
                datos = [" ".join(re.sub(r"(?<=-)\n(?=\d)", "", c).split()) for c in fila if c and c.strip()]
                if not datos:
                    continue
                item = datos[0]
                if len(datos) == 2 and item.isdigit():
                    prefijo, agrupador = item, datos[1]
                elif re.fullmatch(r"\d+(?:\.\d+)*", item):
                    # Algunos presupuestos numeran cada partida sin agrupadores (1, 2, …).
                    if len(datos) != 6 or item in vistos or (prefijo and not item.startswith(prefijo + ".")):
                        raise ValueError(f"Revisa la partida {item} en la página {pagina.page_number}.")
                    vistos.add(item)
                    partidas.append(dict(item=item, agrupador=agrupador, descripcion=datos[1],
                        um=datos[2].upper(), cantidad=_numero(datos[3]), precio=_importe(datos[4]),
                        subtotal=_importe(datos[5]), codigo=""))
                elif len(datos) >= 2:
                    etiqueta = datos[-2].upper().replace("I.G.V", "IGV").replace("SUB TOTAL", "SUBTOTAL")
                    for nombre, campo in (("COSTO DIRECTO", "subtotal"), ("SUBTOTAL", "subtotal"),
                                          ("GASTOS GENERALES", "gastos"), ("IGV", "igv"),
                                          ("VALOR TOTAL DE LA OFERTA", "total_con_igv"),
                                          ("UTILIDAD", "utilidad"), ("DESCUENTO", "descuento"),
                                          ("VALOR DE LA OFERTA", "total")):
                        if etiqueta.startswith(nombre):
                            totales[campo] = _importe(datos[-1])
                            if campo in ("total", "total_con_igv") and len(datos) == 3:
                                # Si no hay importe en letras, el modelo pone la moneda a la izquierda.
                                leyenda = datos[0]
                                if "NO INCLUYE" in leyenda.upper():
                                    moneda = _buscar(leyenda, r"\(([^()]+)\)$")
                                else:
                                    moneda = leyenda
                            tasa = _buscar(etiqueta, r"\(([\d.]+) *%\)")
                            if tasa:
                                tasas[campo] = tasa
                            break
                elif re.search(r"\d+/100\b", item):
                    letras = item
    if not {"subtotal", "gastos", "utilidad", "total"} <= totales.keys():
        raise ValueError("No se pudo leer el resumen de la propuesta económica.")
    return partidas, totales, tasas, letras, moneda


def leer_propuesta(pdf, paginas):
    portada = paginas[0]
    encabezado = _cabecera_comercial(portada, paginas[-1])
    codigo = encabezado["codigo"]
    if not codigo or not encabezado["cliente"]:
        raise ValueError("Revisa el cliente y el código CAIM de la cotización.")
    # Excluir el membrete y el pie repetidos antes de unir listas de varias páginas.
    cuerpo = "\n".join(re.sub(r"^COM-FR-001.*\n\d+/\d+/\d+\n", "", p, flags=re.I)
                       .split("ARCO IRIS MAQUISERVICIOS E.I.R.L.")[0].strip() for p in paginas)
    secciones = [
        ("alcance", r"ALCANCE", r"PROPUESTA ECON[ÓO]MICA"),
        ("incluye", r"Arco Iris Maquiservicios E\.?I\.?R\.?L\.? proporcionar[áa]", r"El cliente (?:proporcionar|proveer)"),
        ("aporta", r"El cliente (?:proporcionar|proveer)[áa]", r"Exclusiones"),
        ("consideraciones", r"Exclusiones", r"Condiciones Comerciales"),
    ]
    campos = {nombre: _bloque(cuerpo, inicio, fin) for nombre, inicio, fin in secciones}
    campos.update(
        cliente=encabezado["cliente"], ruc=encabezado["ruc"], fecha=encabezado["fecha"],
        descripcion=encabezado["descripcion"], solicitante=encabezado["solicitante"],
        cotizacion=_buscar(portada, r"^COTIZACI[ÓO]N +N[°º.]? *(.+)$"),
        direccion=_buscar(portada, r"^DIRECCI[ÓO]N *: *([\s\S]*?)(?=\nATENCI[ÓO]N)"))
    for clave, titulo in (("pago", "Forma de pago"), ("validez", "Validez de la oferta"),
                          ("inicio", "Inicio de obra"), ("entrega", r"Tiempo de ejecuci[óo]n")):
        campos[clave] = _buscar(cuerpo, rf"^\d+\. +{titulo} *: *([\s\S]*?)(?=\n\d+\. |\nSin otro particular|\Z)").strip("—")
    filas, totales, tasas, letras, leyenda = _leer_tabla(pdf)
    moneda = _buscar(letras, r"/100 +(.+)$") or encabezado["moneda"] or leyenda
    if not moneda:
        moneda = _buscar(cuerpo, r"(S/|US\$|\$)\.?\s*\d")
    return dict(codigo=codigo, fields=campos, partidas=filas, totales=totales, porcentajes=tasas,
                letras=letras, moneda=moneda, sin_igv=bool(re.search(r"NO INCLUYE I\.?G\.?V", cuerpo, re.I)),
                observacion="", es_gloria_erp=False)
