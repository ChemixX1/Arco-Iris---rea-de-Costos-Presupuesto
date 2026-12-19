"""Lectura de propuestas KALLPA en el modelo comercial COM-FR-001."""
import re
from cotiza.pdf_erp import _buscar, _cabecera_comercial, _numero


# Textos editables del modelo COM-FR-001 de Kallpa, revisión 2.
# La identidad del proyecto, su atención y sus importes siempre vienen de la ficha.
TEXTOS_KALLPA = {
    "alcance": "Según el alcance del TDR brindado por el cliente y la visita técnica en planta.",
    "incluye": "\n".join((
        "Personal especializado.",
        "Supervisor de operaciones, supervisor de calidad y supervisor de seguridad HSE.",
        "Implementos de seguridad y SCTR del personal.",
        "Señalización del área de trabajo.",
        "Protección con mantas ignífugas, hermeticidad para control de polución, forrado con plástico para hermetizado y aspirado con ventilación forzada.",
        "Armado y alquiler de andamios multidireccionales certificados.",
        "Movilización y desmovilización de materiales y equipos.",
        "Disposición final de residuos.",
        "Horarios de trabajo a disposición del cliente.",
    )),
    "aporta": "\n".join((
        "Punto de energía eléctrica y agua cercano a la zona de trabajo.",
        "Facilidades para el ingreso del personal, materiales y equipos a planta.",
        "Áreas de trabajo liberadas durante la ejecución de los trabajos.",
        "Zona de acopio temporal para materiales y residuos.",
    )),
    "consideraciones": "No se contempla ningún otro trabajo que no esté indicado en las partidas presupuestadas.",
    "pago": "Factura negociable a 30 días calendarios.",
    "validez": "30 días calendarios.",
    "inicio": "02 a 04 días calendarios después de recibir su orden de compra.",
    "entrega": "20 días calendarios.",
}


def preparar_textos(datos, propuesta=False):
    """Separa el modelo de Kallpa del comercial para poder cambiar de cliente."""
    campos = datos["fields"]
    comercial = {k: "" if propuesta else campos.get(k, "") for k in TEXTOS_KALLPA}
    kallpa = TEXTOS_KALLPA.copy()
    # Los agrupadores y la exclusión genérica del ERP no son el alcance del modelo.
    # Una propuesta existente sí puede tener su propio alcance, listas y condiciones.
    copiar = TEXTOS_KALLPA if propuesta else ("pago", "validez", "inicio", "entrega")
    for clave in copiar:
        if campos.get(clave, "").strip():
            kallpa[clave] = campos[clave]
    datos["textos"] = {"comercial": comercial, "kallpa": kallpa}
    if es_kallpa(campos):
        campos.update(kallpa)
    return datos


def es_kallpa(campos):
    return (campos.get("ruc") == "20538810682" or
            bool(re.search(r"\bKALLPA\b", campos.get("cliente", ""), re.I)))


def _bloque(texto, inicio, fin):
    cuerpo = re.search(r"^" + inicio + r" *:?[ \t]*\n(.*?)(?=^" + fin + r")", texto, re.M | re.I | re.S)
    if not cuerpo:
        return ""
    lineas = re.split(r"(?m)^[ \t]*[-•–][ \t]+", cuerpo[1])
    return "\n".join(" ".join(linea.split()) for linea in lineas if linea.strip()).strip("—")


def _leer_tabla(pdf):
    partidas, totales, tasas = [], {"descuento": "0.00"}, {}
    agrupador, prefijo, vistos = "", "", set()
    letras = ""
    for pagina in pdf.pages:
        for tabla in pagina.extract_tables():
            # Word divide las celdas combinadas en columnas virtuales.
            for fila in tabla:
                datos = [" ".join(c.split()) for c in fila if c and c.strip()]
                if not datos:
                    continue
                item = datos[0]
                if len(datos) == 2 and item.isdigit():
                    prefijo, agrupador = item, datos[1]
                elif re.fullmatch(r"\d+(?:\.\d+)+", item):
                    if len(datos) != 6 or item in vistos or not item.startswith(prefijo + "."):
                        raise ValueError(f"Revisa la partida {item} en la página {pagina.page_number}.")
                    vistos.add(item)
                    partidas.append(dict(item=item, agrupador=agrupador, descripcion=datos[1],
                        um=datos[2], cantidad=_numero(datos[3]), precio=_numero(datos[4]),
                        subtotal=_numero(datos[5]), codigo=""))
                elif len(datos) >= 2:
                    etiqueta = datos[-2].upper()
                    for nombre, campo in (("COSTO DIRECTO", "subtotal"), ("GASTOS GENERALES", "gastos"),
                                          ("UTILIDAD", "utilidad"), ("DESCUENTO", "descuento"),
                                          ("VALOR DE LA OFERTA", "total")):
                        if etiqueta.startswith(nombre):
                            totales[campo] = _numero(datos[-1])
                            tasa = _buscar(etiqueta, r"\(([\d.]+) *%\)")
                            if tasa:
                                tasas[campo] = tasa
                            break
                elif re.search(r"\d+/100\b", item):
                    letras = item
    if not {"subtotal", "gastos", "utilidad", "total"} <= totales.keys():
        raise ValueError("No se pudo leer el resumen de la propuesta económica de Kallpa.")
    return partidas, totales, tasas, letras


def leer_propuesta(pdf, paginas):
    portada = paginas[0]
    encabezado = _cabecera_comercial(portada, paginas[-1])
    codigo = encabezado["codigo"]
    if not codigo or not es_kallpa(encabezado):
        raise ValueError("No se identificaron el cliente Kallpa y el código CAIM.")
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
    filas, totales, tasas, letras = _leer_tabla(pdf)
    moneda = _buscar(letras, r"/100 +(.+)$")
    return dict(codigo=codigo, fields=campos, partidas=filas, totales=totales, porcentajes=tasas,
                letras=letras, moneda=moneda, sin_igv=bool(re.search(r"NO INCLUYE I\.?G\.?V", cuerpo, re.I)),
                observacion="", es_gloria_erp=False)
