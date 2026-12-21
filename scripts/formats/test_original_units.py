"""Pruebas locales de conciliación Excel → propuesta, sin Word ni conexión al ERP."""
import tempfile
import unittest
from copy import deepcopy
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from docx import Document
from openpyxl import Workbook
from pypdf import PdfReader

from convert import preparar_textos, read_sources
from document import write_document
from original_units import apply_original, read_original
from pdf_document import write_pdf


HEADER = ["Ítem", "Descripción", "U.M.", "Metrado", "P. Unit.", "Parcial"]


def erp(item, description, unit="GLB", group="", quantity="2.00"):
    return dict(item=item, descripcion=description, agrupador=group, um=unit,
                cantidad=quantity, precio="10.00", subtotal="20.00")


def quote(*lines):
    return dict(codigo="CS-001-000001", partidas=list(lines), avisos=[])


class OriginalUnitsTest(unittest.TestCase):
    def original(self, *rows, other_sheet=False):
        book = Workbook()
        for row in rows:
            book.active.append(row)
        other = book.create_sheet("Otra" if other_sheet else "APU")
        other.append(HEADER)
        other.append(["1", "Pintado", "No usar", 2])
        hidden = book.create_sheet("Anterior")
        hidden.sheet_state = "hidden"
        hidden.append(HEADER)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "Presupuesto.xlsx"
            book.save(path)
            return read_original(path)

    def test_conserva_importes_y_orden_del_pdf_y_texto_exacto_de_unidades(self):
        original = self.original(["CAIM", "CS-001-000001"], HEADER,
                                 ["01.1", "Instalación\n de tubería", "m", 2, 50, "=D2*E2"],
                                 ["01.2", "Pintado", "m²", "2,00", 50], ["01.3", "Montaje", "UND", 2])
        data = quote(erp("1.01", "Pintado"), erp("1.02", "Montaje", "UND"),
                     erp("1.03", "INSTALACION DE TUBERIA", "M2"))
        expected = deepcopy(data["partidas"])
        expected[0]["um"], expected[2]["um"] = "m²", "m"
        apply_original(original, data)
        self.assertEqual(data["partidas"], expected)
        self.assertEqual(data["avisos"], [])
        self.assertEqual(data["unidades"], dict(coincidencias=3, sinCoincidencia=0, sinUsar=0, cambios=[
            dict(item="1.01", erp="GLB", original="m²"), dict(item="1.03", erp="M2", original="m")]))

    def test_titulos_y_grupos_jerarquicos_con_descripciones_repetidas(self):
        original = self.original(HEADER, ["2.03.00", "OBRAS"], ["2.03.01", "VIGAS"],
                                 ["2.03.01.01", "Acero", "kg", 2], ["2.03.02", "ESCALERAS"],
                                 ["2.03.02.01", "Acero", "pza", 2], [None, "01 Operario", "Costo directo", 50])
        data = quote(erp("1.01", "Acero", group="Obras - Escaleras"), erp("2.01", "Acero", group="Obras - Vigas"))
        apply_original(original, data)
        self.assertEqual([line["um"] for line in data["partidas"]], ["pza", "kg"])
        self.assertEqual(data["unidades"]["sinUsar"], 0)

    def test_sin_coincidencia_no_sustituye_ni_reutiliza_partidas(self):
        original = self.original(["Grupo", "Partida", "Unidad de medida", "Cant."],
                                 ["A", "Pintado", "m²", 2], ["A", "Pintado", "m", 2],
                                 ["A", "Tubería", "ML", 2], ["A", "Obra", "kg", 3],
                                 ["A", "Acero", "t", 2], ["A", "Tendido", None, 2])
        data = quote(erp("1", "Pintado"), erp("2", "Pintado"), erp("3", "Tubería"), erp("4", "Tubería"),
                     erp("5", "Obra"), erp("6", "Acero", group="B"), erp("7", "Tendido"), erp("8", "Otra"))
        before = deepcopy(data["partidas"])
        apply_original(original, data)
        self.assertEqual(data["partidas"], before)
        self.assertEqual(data["unidades"], dict(coincidencias=0, cambios=[], sinCoincidencia=8, sinUsar=6))
        self.assertIn("sin coincidencia", data["avisos"][0])

    def test_errores_de_origen(self):
        with self.assertRaisesRegex(ValueError, "varias hojas"):
            self.original(HEADER, ["1", "Pintado", "m²", 2], other_sheet=True)
        with self.assertRaisesRegex(ValueError, "Descripción"):
            self.original(["sin tabla"])
        with self.assertRaisesRegex(ValueError, "recalcula"):
            self.original(HEADER, ["1", "Pintado", "=A1", 2])
        original = self.original(["CAIM: CS-001-000002"], HEADER, ["1", "Pintado", "m²", 2])
        data = quote(erp("1", "Pintado"))
        with self.assertRaisesRegex(ValueError, "código CS"):
            apply_original(original, data)
        self.assertEqual(data["partidas"][0]["um"], "GLB")

    def test_repetidas_con_um_inequivoca_y_ausentes(self):
        original = self.original(["Descripción", "Und. Med.", "Cantidad"],
                                 ["Pintado", "m²", 2], ["Pintado", "m²", 2],
                                 ["Tendido", "ML", 2], ["Tendido", None, 2])
        data = quote(erp("1", "Pintado"), erp("2", "Tendido"), erp("3", "Pintado"), erp("4", "Tendido"))
        apply_original(original, data)
        self.assertEqual([line["um"] for line in data["partidas"]], ["m²", "GLB", "m²", "GLB"])
        self.assertEqual(data["unidades"]["coincidencias"], 2)

    def test_lectura_opcional_y_orden_de_analisis(self):
        pdf = quote(erp("1", "Pintado"))
        with patch("convert.read_erp", return_value=pdf) as read_pdf:
            with self.assertRaisesRegex(ValueError, "Excel original"):
                read_sources("ejemplo.pdf", "incorrecto.txt")
            read_pdf.assert_not_called()
            self.assertEqual(read_sources("ejemplo.pdf"), pdf)
            self.assertNotIn("unidades", pdf)

    def test_word_y_pdf_muestran_la_misma_unidad(self):
        original = self.original(["Descripción", "Unidad", "Cantidad"], ["Pintado", "m²", 2])
        data = quote(erp("1.01", "Pintado", group="OBRA"))
        data.update(fields=dict(cliente="Prueba", ruc="", direccion="", solicitante="", descripcion="Servicio",
                                cotizacion="0001", fecha="01/01/2026"),
                    totales=dict(subtotal="20", gastos="0", utilidad="0", descuento="0", total="20"),
                    porcentajes={}, moneda="SOLES", sin_igv=True, letras="")
        apply_original(original, preparar_textos(data))
        word = BytesIO()
        write_document(data, word)
        self.assertEqual(Document(word).tables[1].cell(2, 2).text, "m²")
        with tempfile.TemporaryDirectory() as folder:
            pdf = Path(folder) / "prueba.pdf"
            write_pdf(data, pdf)
            self.assertIn("m²", PdfReader(pdf).pages[0].extract_text())


if __name__ == "__main__":
    unittest.main()
