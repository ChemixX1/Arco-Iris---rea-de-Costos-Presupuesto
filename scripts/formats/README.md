# Formato de cotizaciones

La opción **Formato** trabaja con PDF locales del ERP con texto seleccionable, código CS, agrupadores y seis columnas de partidas. Reutiliza el lector de `src/components/Script Cotizaciones/cotiza`. No consulta el ERP ni escribe en sus tablas.

## Uso

1. Arrastra un PDF al recuadro **PDF del ERP**. En modo automático, Gloria conserva el modelo ERP y los demás clientes usan el modelo comercial.
2. Revisa las partidas y el total en **Ver partidas**. Los importes se conservan tal como aparecen en el archivo. Una diferencia de un céntimo genera una advertencia y una diferencia mayor detiene la conversión.
3. Para una propuesta comercial, comprueba el destinatario, el alcance y las condiciones. El alcance inicial se forma con los agrupadores del PDF. Si la ejecución figura como cero días, se busca el plazo en las observaciones. La aplicación deja sin completar los datos ausentes. La firma debe ser autorizada para cada documento.
4. **Generar PDF y Word** permite elegir una carpeta. La aplicación crea una subcarpeta para cada exportación sin sobrescribir las anteriores.

## Modelos

- **Comercial** reproduce el modelo COM-FR-001 en tamaño carta. Genera un DOCX con tablas editables, repite el encabezado de partidas y usa Microsoft Word de escritorio para producir el PDF. El texto de suma alzada, el tratamiento del IGV y los datos del pie proceden del modelo. Revisa su vigencia antes de enviar el documento.
- **ERP original** conserva el PDF idéntico al de entrada y reconstruye un DOCX editable a partir de las coordenadas de las filas. La posición y paginación del DOCX pueden variar según las fuentes y el contenido.

El directorio parcial se mantiene en `src/data/partners.ts`. Para cambiar los accesos circulares, revisa `profiles` en `src/components/formats/FormatsView.tsx`.

## Entorno

Windows con Microsoft Word de escritorio activado para el formato comercial. Python requiere las dependencias de `requirements.txt` de esta carpeta. La aplicación busca el entorno de ejecución local de Codex, después el entorno virtual del proyecto de cotizaciones y finalmente Python en PATH.

Ejecuta las pruebas desde la raíz del proyecto con `python -B -X utf8 scripts/formats/test_formats.py`. El modo de lectura independiente es `python -B -X utf8 scripts/formats/convert.py read "archivo.pdf"`. La salida JSON puede contener datos privados del cliente.
