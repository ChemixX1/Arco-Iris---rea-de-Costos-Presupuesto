"""Pruebas de propuestas comerciales con páginas y tablas simuladas."""
import unittest
from unittest.mock import Mock, patch

from convert import check_amounts, read_erp


PORTADA = """COM-FR-0019 Cotización rev.0
03/09/2026
COTIZACIÓN N° 0001 – 2026
Fecha: 02/10/2026
CLIENTE: EMPRESA DE PRUEBA
RUC: 00000000000
DIRECCIÓN: Planta de prueba
ATENCIÓN: Mantenimiento
ASUNTO: PINTURA
CAIM: CS-001-000001
ALCANCE:
- Pintar muro.
PROPUESTA ECONÓMICA:
"""

PARTIDA = ["1", "Pintura R-\n10", "M2", "2.00", "S/ 500.00", "S/.1,000.00"]
RESUMEN = [
    ["Sub Total", None, "S/.1,000.00"],
    ["Gastos Generales (8.00%)", None, "S/.80.00"],
    ["Utilidad (10.00%)", None, "S/.100.00"],
    ["PRECIO A TODO COSTO, NO INCLUYE I.G.V", None, "Valor de la Oferta", None, "S/.1,180.00"],
    ["MIL CIENTO OCHENTA CON 00/100 SOLES", None, None, ""],
]


def leer(*paginas):
    with patch("convert.pdfplumber.open") as abrir:
        pdf = abrir.return_value.__enter__.return_value
        pdf.pages = []
        for numero, (texto, tabla) in enumerate(paginas, 1):
            pagina = Mock(page_number=numero)
            pagina.extract_text.return_value = texto
            pagina.extract_tables.return_value = [tabla]
            pdf.pages.append(pagina)
        return read_erp("simulado.pdf")


class PropuestasTest(unittest.TestCase):
    def test_sin_agrupador_con_monto_en_letras(self):
        datos = leer((PORTADA + "NO INCLUYE I.G.V", [PARTIDA, *RESUMEN]))
        self.assertEqual(datos["codigo"], "CS-001-000001")
        self.assertEqual(datos["fields"]["cliente"], "EMPRESA DE PRUEBA")
        self.assertEqual(datos["fields"]["fecha"], "02/10/2026")
        self.assertEqual(datos["fields"]["alcance"], "Pintar muro.")
        self.assertEqual(datos["fields"]["entrega"], "18 días calendarios.")
        self.assertEqual(datos["moneda"], "SOLES")
        self.assertTrue(datos["sin_igv"])
        self.assertEqual(datos["porcentajes"], {"gastos": "8.00", "utilidad": "10.00"})
        self.assertEqual(datos["totales"]["total"], "1180.00")
        self.assertEqual(datos["incidencias"], [])
        partida, = datos["partidas"]
        self.assertEqual(partida["agrupador"], "")
        self.assertEqual(partida["descripcion"], "Pintura R-10")
        self.assertEqual(partida["precio"], "500.00")
        self.assertEqual(partida["subtotal"], "1000.00")

    def test_agrupador_continua_en_otra_pagina_con_igv(self):
        portada = PORTADA.replace("COM-FR-0019", "COM-FR-001").replace("EMPRESA DE PRUEBA", "OTRA EMPRESA")
        datos = leer(
            (portada, [["1", "ACABADOS", None, None, None, None],
                       ["1.01", "Muro", "M2", "1.00", "500.00", "500.00"]]),
            ("Valor Total de la Oferta US$ 1,380.60", [
                ["1.02", "Techo", "M2", "2.00", "US$250.00", "$ 500.00"],
                ["Costo Directo", "1,000.00"], ["Gastos Generales (8%)", "80.00"], ["Utilidad (10 %)", "100.00"],
                ["Descuento (1 %)", "10.00"], ["Valor de la Oferta", "1,170.00"],
                ["I.G.V. (18%)", "210.60"], ["Valor Total de la Oferta", "US$ 1,380.60"],
            ]),
        )
        self.assertEqual(datos["fields"]["cliente"], "OTRA EMPRESA")
        self.assertEqual([(p["item"], p["agrupador"]) for p in datos["partidas"]],
                         [("1.01", "ACABADOS"), ("1.02", "ACABADOS")])
        self.assertEqual(datos["moneda"], "US$")
        self.assertEqual(datos["porcentajes"]["igv"], "18")
        self.assertEqual(datos["totales"]["igv"], "210.60")
        self.assertEqual(datos["totales"]["total_con_igv"], "1380.60")
        self.assertFalse(datos["sin_igv"])
        self.assertTrue(check_amounts(datos["partidas"], dict(datos["totales"], total_con_igv="1380.65"), incidencias=[]))
        with self.assertRaisesRegex(ValueError, "Total con IGV"):
            check_amounts(datos["partidas"], dict(datos["totales"], total_con_igv="1391.00"), incidencias=[])

    def test_rechaza_partida_repetida_en_otra_pagina(self):
        with self.assertRaisesRegex(ValueError, "partida 1 en la página 2"):
            leer((PORTADA, [PARTIDA]), ("Resumen", [PARTIDA, *RESUMEN]))

    def test_moneda_en_la_leyenda_sin_monto_en_letras(self):
        for leyenda in ("SOLES", "PRECIO A TODO COSTO, NO INCLUYE I.G.V (SOLES)"):
            datos = leer((PORTADA + leyenda, [PARTIDA, *RESUMEN[:3],
                [leyenda, "Valor de la Oferta", "1,180.00"]]))
            self.assertEqual(datos["moneda"], "SOLES")

    def test_desajuste_de_partida_solo_se_admite_en_propuesta_con_resumen_coherente(self):
        fila = PARTIDA.copy()
        fila[3] = "3.00"
        datos = leer((PORTADA, [fila, *RESUMEN]))
        self.assertEqual(datos["partidas"][0]["subtotal"], "1000.00")
        self.assertEqual(datos["totales"]["total"], "1180.00")
        incidencia, = datos["incidencias"]
        self.assertIn("Partida 1", incidencia)
        self.assertIn("1,500.00", incidencia)
        self.assertIn("1,000.00", incidencia)
        with self.assertRaisesRegex(ValueError, "Ítem 1"):
            check_amounts(datos["partidas"], datos["totales"])
        with self.assertRaisesRegex(ValueError, "Subtotal"):
            leer((PORTADA, [fila, ["Sub Total", "1,500.00"], *RESUMEN[1:]]))
        self.assertTrue(check_amounts(datos["partidas"], dict(datos["totales"], total="1180.02"), incidencias=[]))
        with self.assertRaisesRegex(ValueError, "Valor de la oferta"):
            check_amounts(datos["partidas"], dict(datos["totales"], total="1191.00"), incidencias=[])


if __name__ == "__main__":
    unittest.main()
