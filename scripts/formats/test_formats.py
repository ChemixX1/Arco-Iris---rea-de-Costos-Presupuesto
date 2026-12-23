"""Comprobaciones locales, sin conexión al ERP ni datos de socios reales."""
import tempfile
import unittest
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from docx import Document
from docx.oxml.ns import qn

from convert import check_amounts
from kallpa_format import preparar_textos, TEXTOS_COMERCIALES
from document import write_document
from gloria_format import (
    FIRMA_SVG,
    LOGO_SVG,
    is_gloria_erp_text,
    load_trimmed_asset,
    numero_a_letras_soles,
)


class FormatTest(unittest.TestCase):
    def setUp(self):
        self.item = dict(item="1.01", agrupador="PINTURA", cantidad="2.00",
                         precio="500.00", subtotal="1000.00", descripcion="Pintado de muros", um="M2")
        self.totals = dict(subtotal="1000.00", gastos="100.00", utilidad="50.00", descuento="25.00", total="1125.00")

    def test_amounts(self):
        self.assertEqual(check_amounts([self.item], self.totals), [])
        self.assertTrue(check_amounts([self.item], dict(self.totals, total="1125.01")))
        self.assertTrue(check_amounts([self.item], dict(self.totals, total="1135.00")))
        with self.assertRaises(ValueError):
            check_amounts([self.item], dict(self.totals, total="1114.99"))
        with self.assertRaises(ValueError):
            check_amounts([self.item | {"precio": "55.10"}], self.totals)
        with self.assertRaises(ValueError):
            check_amounts([], self.totals)

    def test_redondeo_del_subtotal_erp(self):
        filas = [dict(self.item, item=str(i), cantidad="1.50", precio="1.01", subtotal="1.52")
                 for i in range(8)]
        totales = dict(subtotal="12.12", gastos="0", utilidad="0", descuento="0", total="12.12")
        avisos = check_amounts(filas, totales)
        self.assertIn("12.16", avisos[0])
        self.assertIn("12.12", avisos[0])
        self.assertTrue(check_amounts(filas, dict(totales, subtotal="12.13", total="12.13")))
        with self.assertRaisesRegex(ValueError, "Subtotal"):
            check_amounts(filas, dict(totales, subtotal="23.00", total="23.00"))
        filas[0]["subtotal"] = "1.53"
        self.assertTrue(check_amounts(filas, totales))
        filas[0]["subtotal"] = "7.00"
        filas[1]["subtotal"] = "7.00"
        with self.assertRaisesRegex(ValueError, "Subtotal"):
            check_amounts(filas, totales)

    def test_redondeo_unitario_erp(self):
        fila = self.item | dict(item="2.01", cantidad="49.00", precio="40.40", subtotal="1979.57")
        totales = dict(subtotal="1979.57", gastos="0", utilidad="0", descuento="0", total="1979.57")
        avisos = check_amounts([fila], totales)
        self.assertEqual(len(avisos), 1)
        self.assertIn("0.03", avisos[0])
        self.assertEqual(fila["subtotal"], "1979.57")
        self.assertTrue(check_amounts([fila | {"precio": "40.41"}], totales))
        with self.assertRaisesRegex(ValueError, "Ítem 2.01"):
            check_amounts([fila | {"precio": "41.00"}], totales)
        self.assertTrue(check_amounts([fila], totales | {"subtotal": "1979.60"}))
        with self.assertRaisesRegex(ValueError, "Subtotal"):
            check_amounts([fila], totales | {"subtotal": "1990.00"})

    def test_inicializacion_comun_conserva_alcance_y_avisa_conflictos(self):
        for cliente in ("KALLPA GENERACION S.A.", "LECHE GLORIA S.A.", "Ejemplo"):
            with self.subTest(cliente=cliente):
                ficha = dict(cliente=cliente, pago="CONTADO", entrega="10 DIAS", validez="30 DIAS CALENDARIOS",
                             alcance="Pintura de muros", consideraciones="Exclusión del ERP")
                datos = preparar_textos({"fields": ficha, "avisos": ["Aviso de importación"]})
                self.assertEqual(ficha["cliente"], cliente)
                self.assertEqual(ficha["alcance"], "Pintura de muros")
                self.assertEqual(len(ficha["incluye"].splitlines()), 7)
                self.assertEqual(len(ficha["aporta"].splitlines()), 4)
                self.assertEqual(len(ficha["consideraciones"].splitlines()), 2)
                self.assertEqual(ficha["pago"], "Valorizaciones mensuales, con factura negociable a 30 días calendarios.")
                self.assertEqual(ficha["validez"], "30 días calendarios.")
                self.assertEqual(ficha["inicio"], "02 a 04 días calendarios después de recibir su orden de compra.")
                self.assertEqual(ficha["entrega"], "18 días calendarios.")
                self.assertEqual(ficha["cierre"], "Sin otro particular, quedamos a su disposición.\nAtentamente,")
                self.assertEqual(datos["avisos"][0], "Aviso de importación")
                self.assertIn("forma de pago, ejecución", datos["avisos"][1])
                self.assertNotIn("validez", datos["avisos"][1])
                self.assertEqual(set(datos["plantilla"]), {"incluye", "aporta", "consideraciones",
                                 "pago", "validez", "inicio", "entrega", "cierre"})
                self.assertEqual(datos["plantilla"], TEXTOS_COMERCIALES)
                ficha["entrega"] = "22 días."
                self.assertEqual(datos["plantilla"]["entrega"], "18 días calendarios.")
                self.assertIsNot(datos["plantilla"], TEXTOS_COMERCIALES)

    def test_propuesta_anterior_y_alcance_ausente(self):
        ficha = dict(descripcion="Instalación de puertas", incluye="Materiales", inicio="Inmediato")
        datos = preparar_textos({"fields": ficha}, propuesta=True)
        self.assertEqual(ficha["alcance"], ficha["descripcion"])
        self.assertEqual(ficha["incluye"], TEXTOS_COMERCIALES["incluye"])
        self.assertEqual(ficha["inicio"], TEXTOS_COMERCIALES["inicio"])
        self.assertIn("inicio", datos["avisos"][0])
        self.assertIn("aportes de Arco Iris", datos["avisos"][0])
        sin_cambios = preparar_textos({"fields": ficha.copy(), "avisos": []}, propuesta=True)
        self.assertEqual(sin_cambios["avisos"], [])

    def test_kallpa_incorpora_svg_originales(self):
        fields = dict(cliente="KALLPA GENERACION S.A.", ruc="20538810682", fecha="17/12/2026",
                      cotizacion="0001 – 2026", solicitante="Ejemplo", direccion="Lima", descripcion="SERVICIO DE PINTURA",
                      alcance="Pintura de prueba", incluye="Equipos", aporta="Agua", consideraciones="Otros trabajos",
                      pago="Crédito", validez="30 días", inicio="A coordinar", entrega="10 días",
                      cierre=TEXTOS_COMERCIALES["cierre"])
        data = dict(codigo="CS-001-000001", fields=fields, partidas=[self.item], totales=self.totals,
                    porcentajes={}, moneda="SOLES", letras="", sin_igv=True)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "ejemplo.docx"
            write_document(data, path)
            doc = Document(path)
            self.assertEqual(doc.styles["Normal"].font.name, "Calibri")
            self.assertEqual(doc.paragraphs[0].runs[0].font.size.pt, 16)
            viñeta = next(p for p in doc.paragraphs if p.text.endswith("Agua"))
            self.assertEqual(viñeta.runs[0].font.name, "Times New Roman")
            self.assertEqual(viñeta.runs[0].font.size.pt, 10)
            self.assertEqual(viñeta.runs[1].font.size.pt, 11)
            self.assertEqual(doc.tables[1].cell(2, 1).paragraphs[0].runs[0].font.size.pt, 8.5)
            with ZipFile(path) as archivo:
                recursos = {archivo.read(n) for n in archivo.namelist() if n.endswith(".svg")}
                self.assertEqual(recursos, {LOGO_SVG.read_bytes(), FIRMA_SVG.read_bytes()})
                self.assertIn(b"svgBlip", archivo.read("word/header1.xml"))
                cuerpo = archivo.read("word/document.xml")
                self.assertGreater(cuerpo.index(b"svgBlip"), cuerpo.index(b"Atentamente,"))

    def test_native_table_and_company_isolation(self):
        fields = dict(ruc="", direccion="", solicitante="", alcance="")
        fields.update(cliente="Ejemplo", fecha="01/01/2026", cotizacion="0123 – 2026", descripcion="Servicio de pintura")
        data = dict(codigo="CS-001-000123", fields=fields, partidas=[self.item], totales=self.totals,
                    porcentajes=dict(gastos="10", utilidad="5", descuento="2.5"), moneda="SOLES", letras="", sin_igv=True)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'cotizacion.docx'
            write_document(preparar_textos(data), path)
            doc = Document(path)
            self.assertIn('Ejemplo', doc.tables[0].cell(0, 0).text)
            self.assertNotIn('KALLPA', doc.tables[0].cell(0, 0).text)
            table = doc.tables[1]
            self.assertEqual(len(table.columns), 6)
            self.assertIsNotNone(table.rows[0]._tr.trPr.find(qn('w:tblHeader')))
            self.assertEqual(table.rows[2].cells[-1].text, '1,000.00')
            self.assertNotIn('S/', table.rows[2].cells[-1].text)
            self.assertEqual(table.rows[-1].cells[-1].text, 'S/ 1,125.00')
            self.assertIn('Descuento', table.rows[-2].cells[-2].text)
            self.assertIn('SOLES', table.rows[-1].cells[0].text)
            self.assertEqual(table.rows[2].cells[2].text, 'M2')
            self.assertIn('Más IGV 18%', [p.text for p in doc.paragraphs])

    def test_mismo_diseno_con_igv_y_cierre_editable(self):
        modelo = None
        for cliente in ("KALLPA GENERACION S.A.", "LECHE GLORIA S.A.", "Ejemplo"):
            with self.subTest(cliente=cliente):
                fields = dict(cliente=cliente, ruc="", direccion="", solicitante="Ejemplo", fecha="01/01/2026",
                              cotizacion="0123 – 2026", descripcion="Servicio de pintura", alcance="Muros de planta")
                data = preparar_textos(dict(
                    codigo="CS-001-000123", fields=fields, partidas=[self.item], es_gloria_erp="GLORIA" in cliente,
                    totales=dict(self.totals, igv="202.50", total_con_igv="1327.50"),
                    porcentajes=dict(igv="18.00"), moneda="SOLES", letras=numero_a_letras_soles("1327.50"),
                    sin_igv=False))
                fields.update(cierre="Gracias por su atención.\nSaludos,", entrega="22 días.")
                path = BytesIO()
                write_document(data, path)
                doc = Document(path)
                parrafos = [p.text for p in doc.paragraphs]
                self.assertIn("-\tMuros de planta", parrafos)
                self.assertIn("EXCLUSIONES:", parrafos)
                self.assertIn("4. Tiempo de ejecución: 22 días.", parrafos)
                self.assertEqual(parrafos[-3:-1], ["Gracias por su atención.", "Saludos,"])
                self.assertNotIn("Más IGV 18%", parrafos)
                tabla = doc.tables[1]
                self.assertEqual(tabla.rows[-4].cells[-1].text, "S/ 1,125.00")
                self.assertEqual(tabla.rows[-3].cells[-2].text, "I.G.V. (18.00%)")
                self.assertEqual(tabla.rows[-3].cells[-1].text, "S/ 202.50")
                self.assertEqual(tabla.rows[-2].cells[-1].text, "S/ 1,327.50")
                self.assertEqual(tabla.rows[-1].cells[0].text, data["letras"])
                with ZipFile(path) as archivo:
                    xml = archivo.read("word/document.xml").replace(cliente.encode(), b"Cliente", 1)
                    self.assertIn(b"svgBlip", xml)
                    self.assertIn(b"svgBlip", archivo.read("word/header1.xml"))
                    if modelo is None:
                        modelo = xml
                    self.assertEqual(xml, modelo)

    def test_partidas_enteras_sin_agrupadores_y_moneda(self):
        fields = dict(cliente="Ejemplo", ruc="", direccion="", solicitante="", fecha="01/01/2026",
                      cotizacion="0123 – 2026", descripcion="Servicio de pintura")
        items = [dict(self.item, agrupador="", item=str(n), cantidad="1.00", subtotal="500.00") for n in (1, 2)]
        data = preparar_textos(dict(codigo="CS-001-000123", fields=fields, partidas=items, totales=self.totals,
                                    porcentajes={}, moneda="DÓLARES", letras="", sin_igv=True))
        path = BytesIO()
        write_document(data, path)
        tabla = Document(path).tables[1]
        self.assertEqual([r.cells[0].text for r in tabla.rows[1:3]], ["1", "2"])
        self.assertEqual(tabla.rows[3].cells[-2].text, "Costo Directo")
        self.assertEqual(tabla.rows[3].cells[-1].text, "US$ 1,000.00")
        self.assertIn("DÓLARES", tabla.rows[-1].cells[0].text)

    def test_gloria_detection_assets_and_amount_in_words(self):
        self.assertEqual(
            numero_a_letras_soles("32538.23"),
            "SON: TREINTA Y DOS MIL QUINIENTOS TREINTA Y OCHO CON 23/100 SOLES",
        )
        self.assertEqual(
            numero_a_letras_soles("70800.58"),
            "SON: SETENTA MIL OCHOCIENTOS CON 58/100 SOLES",
        )
        self.assertEqual(
            numero_a_letras_soles("3510.50"),
            "SON: TRES MIL QUINIENTOS DIEZ CON 50/100 SOLES",
        )
        self.assertTrue(
            is_gloria_erp_text("LECHE GLORIA SOCIEDAD ANONIMA - GLORIA S.A.\nN° COTIZACIÓN: CS-001-006012")
        )
        self.assertFalse(is_gloria_erp_text("Señores: PERUANA DE MOLDEADOS S.A.C.\nNúmero : CS-001-006009"))
        self.assertGreater(len(load_trimmed_asset(LOGO_SVG)), 10000)
        self.assertGreater(len(load_trimmed_asset(FIRMA_SVG, percentile_crop=True)), 10000)


if __name__ == '__main__':
    unittest.main()
