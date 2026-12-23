"""Prueba la exportación cuando Windows deniega la automatización de Word."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from docx import Document
from pypdf import PdfReader

from convert import export_pair


class ExportTest(unittest.TestCase):
    def test_export_sin_word(self):
        fields = dict(cliente="Cliente de prueba", ruc="", direccion="Lima", solicitante="Área técnica",
                      fecha="21/12/2026", cotizacion="0001 – 2026", descripcion="Pintura de muros",
                      alcance="Pintura de muros", incluye="Materiales", aporta="Agua",
                      consideraciones="Otros trabajos", pago="Contado", validez="30 días",
                      inicio="A coordinar", entrega="10 días", cierre="Atentamente,")
        item = dict(item="1.01", agrupador="PINTURA", descripcion="Pintado de muros", um="M2",
                    cantidad="2.00", precio="500.00", subtotal="1000.00")
        data = dict(codigo="CS-001-000001", fields=fields, partidas=[item], moneda="SOLES",
                    porcentajes={}, letras="", sin_igv=True,
                    totales=dict(subtotal="1000.00", gastos="100.00", utilidad="50.00",
                                 descuento="0.00", total="1150.00"))
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            with patch("convert.subprocess.run", side_effect=OSError("Acceso denegado")):
                export_pair(folder, data)
            self.assertTrue(Document(folder / "documento.docx").tables)
            pdf = PdfReader(folder / "documento.pdf")
            text = "\n".join(page.extract_text() for page in pdf.pages)
            for expected in ("Cliente de prueba", "Pintado de muros", "S/ 1,150.00", "Contado", "M2"):
                self.assertIn(expected, text)


if __name__ == "__main__":
    unittest.main()
