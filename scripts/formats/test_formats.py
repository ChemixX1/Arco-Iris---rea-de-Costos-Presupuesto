"""Comprobaciones locales, sin conexión al ERP ni datos de socios reales."""
import tempfile
import unittest
from pathlib import Path
from docx import Document
from docx.oxml.ns import qn

from convert import check_amounts
from document import write_document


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


if __name__ == '__main__':
    unittest.main()
