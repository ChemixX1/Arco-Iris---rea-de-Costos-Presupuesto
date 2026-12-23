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
        expected[0]["um"], expected[2]["um"] = "M²", "M"
        apply_original(original, data)
        self.assertEqual(data["partidas"], expected)
        self.assertEqual(data["avisos"], [])
        self.assertEqual(data["unidades"], dict(coincidencias=3, sinCoincidencia=0, sinUsar=0, cambios=[
            dict(item="1.01", erp="GLB", original="M²"), dict(item="1.03", erp="M2", original="M")]))

    def test_titulos_y_grupos_jerarquicos_con_descripciones_repetidas(self):
        original = self.original(HEADER, ["2.03.00", "OBRAS"], ["2.03.01", "VIGAS"],
                                 ["2.03.01.01", "Acero", "kg", 2], ["2.03.02", "ESCALERAS"],
                                 ["2.03.02.01", "Acero", "pza", 2], [None, "01 Operario", "Costo directo", 50])
        data = quote(erp("1.01", "Acero", group="Obras - Escaleras"), erp("2.01", "Acero", group="Obras - Vigas"))
        apply_original(original, data)
        self.assertEqual([line["um"] for line in data["partidas"]], ["PZA", "KG"])
        self.assertEqual(data["unidades"]["sinUsar"], 0)

    def test_recupera_metrado_y_precio_de_global_solo_con_parcial_verificado(self):
        original = self.original(HEADER, [1, "Soldadura", "hh", 8, 2.5, 20],
                                 [2, "Apoyo", "sC/D", 4, 5], [3, "Movilización", "viaje", 5, None, 20])
        data = quote(*(dict(erp(str(i), desc, unit, quantity="1.00"), precio="20.00")
                       for i, (desc, unit) in enumerate([("APOYO", "GLOBAL"), ("Soldadura", "GLB"),
                                                        ("Movilizacion", "Glb.")], 1)))
        apply_original(original, data)
        self.assertEqual([(f["um"], f["cantidad"], f["precio"], f["subtotal"]) for f in data["partidas"]],
                         [("SC/D", "4", "5", "20.00"), ("HH", "8", "2.5", "20.00"),
                          ("VIAJE", "5", "4", "20.00")])
        self.assertEqual(data["unidades"]["coincidencias"], 3)
        self.assertEqual(data["unidades"]["cambios"][0]["cantidadERP"], "1.00")
        self.assertEqual(data["unidades"]["cambios"][0]["precioERP"], "20.00")

    def test_no_desglosa_global_ambiguo_incompatible_ni_reutiliza_una_fila(self):
        original = self.original(HEADER, [1, "Repetida", "hh", 4, 5], [2, "Repetida", "SC/D", 5, 4],
                                 [3, "Cambio", "hh", 4, 6], [4, "Error", "hh", 4, 5, 10],
                                 [5, "Global", "GLB", 4, 5], [6, "Otra", "hh", 4, 5],
                                 [7, "Doble", "hh", 4, 5], [8, "Sin precio", "hh", 4])
        rows = [dict(erp(str(i), desc, "UND" if desc == "Otra" else "GLB", quantity="1"), precio="20.00")
                for i, desc in enumerate(("Repetida", "Cambio", "Error", "Global", "Otra", "Doble", "Sin precio"))]
        data = quote(*deepcopy(rows), dict(erp("8", "Doble", "HH", quantity="4"), precio="5.00"))
        apply_original(original, data)
        self.assertEqual(data["partidas"][:-1], rows)
        self.assertEqual(data["unidades"]["sinCoincidencia"], 7)
        self.assertIn("sin coincidencia", data["avisos"][0])

    def test_global_en_soles_con_metrado_en_dolares_exige_tasa_y_parcial_compatibles(self):
        original = self.original(["Moneda: USD", "Tipo de cambio: 3,75"], HEADER, [1, "Apoyo", "HH", 4, 5, 20])
        row = dict(erp("1", "Apoyo", quantity="1"), precio="75", subtotal="75")
        data = apply_original(original, dict(quote(dict(row)), moneda="SOLES"))
        self.assertEqual(data["partidas"], [dict(row, um="HH", cantidad="4", precio="18.75")])
        for rate in ("", "3.50"):
            data = apply_original(dict(original, tasa=rate), dict(quote(dict(row)), moneda="SOLES"))
            self.assertEqual(data["partidas"], [row])
            self.assertEqual(data["unidades"]["sinCoincidencia"], 1)

    def test_un_global_no_se_confunde_con_una_unidad_de_otro_importe(self):
        original = self.original(HEADER, [1, "Apoyo", "UND", 1, 30], [2, "Apoyo", "HH", 4, 5])
        row = dict(erp("1", "Apoyo", quantity="1"), precio="20")
        data = apply_original(original, quote(dict(row)))
        self.assertEqual(data["partidas"], [dict(row, um="HH", cantidad="4", precio="5")])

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
        self.assertEqual([line["um"] for line in data["partidas"]], ["M²", "GLB", "M²", "GLB"])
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
        original = self.original(["Descripción", "Unidad", "Cantidad", "Precio"], ["Pintado", "m²", 2],
                                 ["Operario", "HH", 8, 25])
        data = quote(erp("1.01", "Pintado", group="OBRA"),
                     dict(erp("1.02", "Operario", group="OBRA", quantity="1.00"), precio="200.00", subtotal="200.00"))
        data.update(fields=dict(cliente="Prueba", ruc="", direccion="", solicitante="", descripcion="Servicio",
                                cotizacion="0001", fecha="01/01/2026"),
                    totales=dict(subtotal="220", gastos="0", utilidad="0", descuento="0", total="220"),
                    porcentajes={}, moneda="SOLES", sin_igv=True, letras="")
        apply_original(original, preparar_textos(data))
        word = BytesIO()
        write_document(data, word)
        table = Document(word).tables[1]
        self.assertEqual(table.cell(2, 2).text, "M²")
        self.assertEqual([table.cell(3, j).text for j in range(2, 6)], ["HH", "8.00", "25.00", "200.00"])
        with tempfile.TemporaryDirectory() as folder:
            pdf = Path(folder) / "prueba.pdf"
            write_pdf(data, pdf)
            text = PdfReader(pdf).pages[0].extract_text()
            for value in ("M²", "HH", "8.00", "25.00", "200.00", "S/ 220.00"):
                self.assertIn(value, text)


if __name__ == "__main__":
    unittest.main()
