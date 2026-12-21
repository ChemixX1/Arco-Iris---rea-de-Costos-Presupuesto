"""Pruebas del libro corregido, sin red ni credenciales."""
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from repair_excel import repair
from openpyxl import Workbook, load_workbook


class TestRepair(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.source = Path(folder.name) / "Cotización.xlsx"
        self.book = Workbook()
        self.sheet = self.book.active
        self.sheet.append(["Item", "Detalle", "UM", "Cantidad", "Precio", "Parcial"])
        self.sheet.append([1, "Montaje", "M2", "3 M²", 12, "=D2*E2"])
        self.request = dict(source=str(self.source), options={})

    def scan(self):
        self.book.save(self.source)
        return repair(dict(self.request, action="inspect"))

    def fix(self, tools=("normalize", "recalculate"), **kwargs):
        return repair(dict(self.request, action="repair", tools=tools, **kwargs))

    def test_reuses_copy_and_retains_other_members(self):
        self.scan()
        existing = self.source.with_name("Cotización (corregido).xlsx")
        existing.write_bytes(b"otro libro")
        result = self.fix()
        self.assertEqual(existing.read_bytes(), b"otro libro")
        self.assertEqual(self.fix(), result)
        copy = self.source.with_name(result["name"])
        self.assertEqual(len(list(copy.parent.iterdir())), 3)
        with ZipFile(self.source) as original, ZipFile(copy) as output:
            self.assertEqual(original.namelist(), output.namelist())
            self.assertEqual([f for f in original.namelist() if original.read(f) != output.read(f)],
                             ["xl/worksheets/sheet1.xml"])
        self.assertEqual(load_workbook(copy, data_only=True).active["F2"].value, 36)

    def test_product_and_sum_recover_only_the_cache_in_the_copy(self):
        self.sheet["F2"] = "=+PRODUCT(D2:E2)"
        self.sheet.append([2, "Acabado", "M2", 1.5, 10.01, "=ROUND((E3*D3),2)"])
        self.sheet.append(["Total", None, None, None, None, "=ROUND(SUM(F2:F3),2)"])
        self.assertEqual(self.scan()["counts"], {"normalize": 1, "recalculate": 3})
        original = self.source.read_bytes()
        result = self.fix()
        self.assertEqual(result["count"], 2)
        self.assertEqual(self.source.read_bytes(), original)
        copy = self.source.with_name(result["name"])
        formulas = load_workbook(copy).active
        values = load_workbook(copy, data_only=True).active
        for coordinate, amount in (("F2", 36), ("F3", 15.02), ("F4", 51.02)):
            self.assertEqual(formulas[coordinate].value, self.sheet[coordinate].value)
            self.assertEqual(values[coordinate].value, amount)

    def test_never_publishes_partial_or_inconsistent_edits(self):
        self.sheet.append(["Total", None, None, None, None, 40])
        self.scan()
        with self.assertRaisesRegex(ValueError, "todas las correcciones"):
            self.fix(["normalize"])
        with self.assertRaisesRegex(ValueError, "diferencias"):
            self.fix()
        self.assertEqual(list(self.source.parent.iterdir()), [self.source])

    def test_multiple_sheets_require_selection(self):
        self.book.copy_worksheet(self.sheet)
        with self.assertRaisesRegex(ValueError, "más de una tabla"):
            self.scan()
        self.request["options"]["sheet"] = self.sheet.title
        copy = self.source.with_name(self.fix()["name"])
        sheets = load_workbook(copy, data_only=True).worksheets
        self.assertEqual([sheet["D2"].value for sheet in sheets], [3, "3 M²"])

    def test_only_vocabulary_and_independent_subtotal(self):
        self.sheet["D1"] = "Cantidad solicitada"
        self.assertFalse(self.scan())
        self.sheet["F2"] = 36
        self.assertEqual(self.scan()["hint"]["words"], ["cantidad", "solicitada"])
        with self.assertRaisesRegex(ValueError, "certeza"):
            self.fix(["headers", "normalize"], column="precio")
        for title in ("Cantidad cliente ACME", "Cantidad 2026", "Cantidad teléfono"):
            self.sheet["D1"] = title
            self.assertFalse(self.scan())
        self.sheet["D1"] = "Cantidad USD"
        with self.assertRaisesRegex(ValueError, "moneda"):
            self.scan()


if __name__ == "__main__":
    unittest.main()
