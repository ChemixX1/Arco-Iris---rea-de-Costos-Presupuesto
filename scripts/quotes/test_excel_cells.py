"""Libros sintéticos en memoria, sin Excel, ERP ni llamadas a la API."""

import sys
import unittest
from contextlib import closing
from io import BytesIO
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "src" / "components" / "Script Cotizaciones"
sys.path[:0] = [str(ROOT), str(ROOT / ".deps"), str(Path(__file__).resolve().parent)]

from openpyxl import Workbook, load_workbook

from cotiza.excel import _elegir
from excel_cells import cell_repairs


HEADER = ["Ítem", "Descripción", "UM", "Cantidad", "Precio", "Parcial"]


def repairs(*rows, header=HEADER, cache=None):
    workbook = Workbook()
    sheet = workbook.active
    sheet.append(header)
    for row in rows:
        sheet.append(row)

    def view(values):
        buffer = BytesIO()
        workbook.save(buffer)
        return closing(load_workbook(buffer, data_only=values, read_only=True, keep_links=False))

    with view(False) as formulas:
        for coordinate, value in (cache or {}).items():
            sheet[coordinate] = value
        with view(True) as data:
            table, start, columns = _elegir(data, None)
            return cell_repairs(table, formulas.active, start, columns)


class TestExcelCells(unittest.TestCase):
    def test_recalculate_products_and_summary(self):
        self.assertEqual(repairs(
            [1, "A", "M2", 2, 50, "=D2*E2"],
            [2, "B", "ML", 1.2, 20.5, "=$E$3 * D$3"],
            [3, "C", "UND", 3, 5, 15],
            ["Costo directo", None, None, None, None, "=SUM($F$2:F4)"],
        ), {"F2": ("recalculate", "100"), "F3": ("recalculate", "24.6"),
            "F5": ("recalculate", "139.6")})

    def test_column_order_and_rounding(self):
        self.assertEqual(repairs(
            ["A", 10.01, "M2", 1.5, "=ROUND(B2*D2, 2)"],
            ["B", 10.01, "M2", 1.5, "=B3*D3"],
            header=["Descripción", "Precio", "Unidad", "Metrado", "Subtotal"],
        ), {"E2": ("recalculate", "15.02")})

    def test_equivalent_product_formulas(self):
        self.assertEqual(repairs(
            [1, "A", "M2", 2, 50, "=+($D2 * E$2)"],
            [2, "B", "UND", 3, 5, "=PRODUCT(E3, $D$3)"],
            [3, "C", "ML", 1.5, 10.01, "=ROUND(PRODUCT($D4:E4), 2)"],
            ["Total", None, None, None, None, "=+SUM(F2:F4)"],
        ), {"F2": ("recalculate", "100"), "F3": ("recalculate", "15"),
            "F4": ("recalculate", "15.02"), "F5": ("recalculate", "130.02")})
        # Un rango que incluye la unidad ya no equivale a dos operandos.
        self.assertEqual(repairs(
            ["A", 10, "M2", 2, "=PRODUCT(B2:D2)"],
            ["B", 10, "ML", 2, "=PRODUCT(B3,D3)"],
            header=["Descripción", "Precio", "Unidad", "Metrado", "Subtotal"],
        ), {"E3": ("recalculate", "20")})

    def test_product_rejects_extra_cells_and_non_numeric_operands(self):
        for formula in ("=PRODUCT(D2:F2)", "=PRODUCT(D2:E3)", "=PRODUCT(D2,E2,2)",
                        "=PRODUCT(D2,D2)", "=PRODUCT(D2:E2)+1", "=PRODUCT(Otra!D2,E2)",
                        "=ROUND(PRODUCT(D2:E2),0)", "=+(D2*E2", "=+D2*E2)"):
            with self.subTest(formula=formula):
                self.assertEqual(repairs([1, "A", "M2", 2, 50, formula]), {})
        self.assertEqual(repairs([1, "A", "M2", "2", 50, "=PRODUCT(D2:E2)"]), {})

    def test_never_round_operands_to_make_a_repair(self):
        self.assertEqual(repairs(
            [1, "A", "M2", "2.00000000001 M2", 50, 100],
            [2, "B", "M2", 2, 10.00000000001, "=D3*E3"],
            [3, "C", "M2", "3.00000000000 M2", 5, 15],
        ), {"D4": ("normalize", "3")})

    def test_foreign_or_unknown_formula(self):
        for formula in ("=E2*E2", "=D2*E1", "=Otra!D2*E2", "=D2*E2+1", "=D2*E2/0",
                        "=ROUND(D2*E2,0)", "=D2*E2+NOW()", "=SUM(D2:E2)"):
            with self.subTest(formula=formula):
                self.assertEqual(repairs([1, "A", "M2", 2, 50, formula]), {})

    def test_only_missing_cache(self):
        for value in (100, 101, 0, "#DIV/0!"):
            with self.subTest(value=value):
                self.assertEqual(repairs([1, "A", "M2", 2, 50, "=D2*E2"], cache={"F2": value}), {})
        self.assertEqual(repairs([1, "A", "M2", 2, 50, None]), {})

    def test_sum_only_whole_numeric_range(self):
        a = [1, "A", "M2", 2, 50, 100]
        b = [2, "B", "M2", 3, 50, 150]
        self.assertEqual(repairs(a, ["Subtotal", None, None, None, None, "=SUM(F2:F2)"], b), {})
        for formula in ("=SUM(F3:F3)", "=SUM(F1:F3)", "=SUM(E2:E3)", "=SUM(F2:F4)", "=SUM(F2:F3)+5"):
            with self.subTest(formula=formula):
                self.assertEqual(repairs(a, b, ["Total", None, None, None, None, formula]), {})
        for value in ("100", 101, "#DIV/0!", None):
            with self.subTest(value=value):
                self.assertEqual(repairs(a[:-1] + [value], b,
                                         ["Total", None, None, None, None, "=SUM(F2:F3)"]), {})

    def test_normalize_literal_units_and_invisible_characters(self):
        self.assertEqual(repairs(
            [1, "A", "M2", "2 , 5 m²", "S/\u200b 50", 125],
            [2, "B", "UND", "3und", 25, "=D3*E3"],
            [3, "C", "M2", "2 m2", 50],
            [4, "D", "GLB", 1, "10\ufeff,50", "10,50\u200e"],
        ), {"D2": ("normalize", "2.5"), "E2": ("normalize", "50"),
            "D3": ("normalize", "3"), "F3": ("recalculate", "75"),
            "D4": ("normalize", "2"), "E5": ("normalize", "10.5"), "F5": ("normalize", "10.5")})

    def test_disambiguation_needs_one_exact_answer(self):
        self.assertEqual(repairs(
            [1, "A", "M2", "1,234", 50, 61.7],
            [2, "B", "UND", 5, "S/ 1.234", 6170],
            [3, "C", "M2", 2, 617, "1,234"],
        ), {"D2": ("normalize", "1.234"), "E3": ("normalize", "1234"),
            "F4": ("normalize", "1234")})
        for values in (["1,234", 1, 1.23], ["1,234", 0, 0], ["1,234", "1,000", 1234],
                       ["1,234", 10, "=D2*E2"], ["1,234", 10, None]):
            with self.subTest(values=values):
                self.assertEqual(repairs([1, "A", "M2", *values]), {})

    def test_recognized_text_needs_two_independent_numbers(self):
        self.assertEqual(repairs(
            [1, "A", "UND", 2, "S/ 5O", 100],
            [2, "B", "M2", "I2", 3, 36],
            [3, "C", "ML", 3, 5, "l5"],
        ), {"E2": ("normalize", "50"), "D3": ("normalize", "12"), "F4": ("normalize", "15")})
        for values in (["1O", 0, 0], ["1O", 1, None], [2, "5O", 101], ["I2", "1O", 120],
                       ["1O", 3, "=D2*E2"], [1, "O.104", 0.1], [2, "5O", "100"]):
            with self.subTest(values=values):
                self.assertEqual(repairs([1, "A", "M2", *values]), {})

    def test_never_infer_or_overwrite_discrepancies(self):
        for values in (["2 MLB", 10, 20], ["2 M", 10, 20], ["2 M2", 10, 19],
                       ["2 M2", None, 20], [None, 10, 20], ["2 M2", "#DIV/0!", 20],
                       ["2 M2", "$ 10", 20], ["2 M2", "10%", 20], ["1 2", 10, 120],
                       ["2 M2", -10, -20], [0, 10, "=D2*E2"], ["=A2", 10, "=D2*E2"],
                       ["123456789.12345678 M2", 1, None], [2, "S/ S/10", 20]):
            with self.subTest(values=values):
                self.assertEqual(repairs([1, "A", "M2", *values]), {})


if __name__ == "__main__":
    unittest.main()
