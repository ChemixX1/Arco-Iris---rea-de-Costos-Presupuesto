"""Comprobaciones locales, sin conexión al ERP ni datos de socios reales."""
import tempfile
import unittest
from pathlib import Path
from docx import Document
from docx.oxml.ns import qn

from convert import check_amounts
from kallpa_format import preparar_textos, TEXTOS_KALLPA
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
        with self.assertRaises(ValueError):
            check_amounts([self.item], dict(self.totals, total="1124.95"))
        with self.assertRaises(ValueError):
            check_amounts([self.item | {"precio": "55.10"}], self.totals)
        with self.assertRaises(ValueError):
            check_amounts([], self.totals)

    def test_redondeo_unitario_erp(self):
        fila = self.item | dict(item="2.01", cantidad="49.00", precio="40.40", subtotal="1979.57")
        totales = dict(subtotal="1979.57", gastos="0", utilidad="0", descuento="0", total="1979.57")
        avisos = check_amounts([fila], totales)
        self.assertEqual(len(avisos), 1)
        self.assertIn("0.03", avisos[0])
        self.assertEqual(fila["subtotal"], "1979.57")
        with self.assertRaisesRegex(ValueError, "Ítem 2.01"):
            check_amounts([fila | {"precio": "40.41"}], totales)
        with self.assertRaisesRegex(ValueError, "Subtotal"):
            check_amounts([fila], totales | {"subtotal": "1979.60"})

    def test_kallpa_textos_del_modelo_y_condiciones_del_erp(self):
        ficha = dict(cliente="KALLPA GENERACION S.A.", pago="CREDITO 30 DIAS", entrega="10 DIAS",
                     alcance="AGRUPADOR", consideraciones="Exclusión genérica", incluye="", aporta="")
        datos = preparar_textos({"fields": ficha})
        self.assertEqual(len(ficha["incluye"].splitlines()), 9)
        self.assertEqual(len(ficha["aporta"].splitlines()), 4)
        self.assertTrue(all(ficha[k] for k in TEXTOS_KALLPA))
        self.assertIn("TDR", ficha["alcance"])
        self.assertIn("partidas presupuestadas", ficha["consideraciones"])
        self.assertEqual(ficha["pago"], "CREDITO 30 DIAS")
        self.assertEqual(ficha["entrega"], "10 DIAS")
        self.assertEqual(datos["textos"]["comercial"]["aporta"], "")
        self.assertEqual(datos["textos"]["comercial"]["alcance"], "AGRUPADOR")
        otro = dict(cliente="Ejemplo", aporta="", alcance="Instalación")
        preparar_textos({"fields": otro})
        self.assertEqual(otro, dict(cliente="Ejemplo", aporta="", alcance="Instalación"))

    def test_kallpa_propuesta_con_textos_propios(self):
        ficha = dict(ruc="20538810682", incluye="Materiales", aporta="Agua", inicio="Inmediato")
        datos = preparar_textos({"fields": ficha}, propuesta=True)
        self.assertEqual([ficha[k] for k in ("incluye", "aporta", "inicio")], ["Materiales", "Agua", "Inmediato"])
        self.assertFalse(any(datos["textos"]["comercial"].values()))
        self.assertEqual(ficha["validez"], "30 días calendarios.")

    def test_kallpa_incorpora_svg_originales(self):
        from zipfile import ZipFile
        fields = dict(cliente="KALLPA GENERACION S.A.", ruc="20538810682", fecha="17/12/2026",
                      cotizacion="0001 – 2026", solicitante="Ejemplo", direccion="Lima", descripcion="SERVICIO DE PINTURA",
                      alcance="Pintura de prueba", incluye="Equipos", aporta="Agua", consideraciones="Otros trabajos",
                      pago="Crédito", validez="30 días", inicio="A coordinar", entrega="10 días")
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
        fields = {key: "" for key in (
            "ruc direccion solicitante alcance incluye aporta consideraciones pago validez inicio entrega"
        ).split()}
        fields.update(cliente="Ejemplo", fecha="01/01/2026", cotizacion="0123 – 2026", descripcion="Servicio de pintura")
        data = dict(codigo="CS-001-000123", fields=fields, partidas=[self.item], totales=self.totals,
                    porcentajes=dict(gastos="10", utilidad="5", descuento="2.5"), moneda="SOLES", letras="", sin_igv=True)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'cotizacion.docx'
            write_document(data, path)
            doc = Document(path)
            self.assertIn('Ejemplo', doc.tables[0].cell(0, 0).text)
            self.assertNotIn('KALLPA', doc.tables[0].cell(0, 0).text)
            table = doc.tables[1]
            self.assertEqual(len(table.columns), 6)
            self.assertIsNotNone(table.rows[0]._tr.trPr.find(qn('w:tblHeader')))
            self.assertEqual(table.rows[2].cells[-1].text, '1,000.00')
            self.assertEqual(table.rows[-1].cells[-1].text, '1,125.00')
            self.assertIn('Descuento', table.rows[-2].cells[-2].text)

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
