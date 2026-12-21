# Formato de cotizaciones

La opción **Formato** trabaja con PDF locales del ERP con texto seleccionable, código CS, agrupadores y seis columnas de partidas. Reutiliza el lector de `src/components/Script Cotizaciones/cotiza`. No consulta el ERP ni escribe en sus tablas.

## Uso

1. Arrastra el informe a **PDF del ERP** y, para recuperar las unidades del presupuesto, añade el **Excel original**. Pulsa **Analizar cotización**.
2. Revisa las partidas y el total en **Ver partidas**. Los importes se conservan tal como aparecen en el archivo. Se avisa de diferencias de un céntimo o compatibles con el redondeo del precio unitario. Se conservan los parciales impresos y se comprueba la suma de la oferta.
3. Para una propuesta comercial, comprueba el destinatario, el alcance y las condiciones. El alcance inicial se forma con los agrupadores del PDF. Si la ejecución figura como cero días, se busca el plazo en las observaciones. En Kallpa los textos se completan con el modelo y la firma del gerente se inserta al final.
4. **Generar PDF y Word** permite elegir una carpeta. La aplicación crea una subcarpeta para cada exportación sin sobrescribir las anteriores.

## Unidades originales

La comparación usa la descripción, el agrupador y el metrado. Cuando coinciden, solo se reemplaza la unidad que difiere del Excel. Si el PDF muestra 1 global, se recuperan el metrado y el precio unitario cuando se identifica una única partida y el parcial cuadra al céntimo. Por ejemplo, 1 GLB de S/ 200 vuelve a mostrarse como 8 HH de S/ 25. Para comprobar un parcial en soles a partir de precios en dólares, el Excel debe indicar el tipo de cambio.

Revisa **Unidades corregidas** y los avisos antes de generar Word y PDF. Los parciales y el total se mantienen. Si faltan datos o hay coincidencias ambiguas, la partida conserva los valores del PDF.

## Modelos

- **Kallpa** admite el informe de seis columnas del ERP y la propuesta comercial COM-FR-001 con texto seleccionable. En una ficha del ERP se precargan el alcance del TDR, los nueve aportes de Arco Iris, los cuatro del cliente, las exclusiones y las condiciones de la revisión 2. Prevalecen los plazos y la forma de pago del archivo. Al cargar una propuesta existente se respetan sus textos. Revisa y edita las pestañas **Alcance** y **Condiciones** según el servicio. La plantilla usa Calibri y guiones en Times New Roman. El logo y la firma proceden de los SVG de Assets Formato.

- **Comercial** reproduce el modelo COM-FR-001 en tamaño carta. Genera un DOCX con tablas editables, repite el encabezado de partidas y usa Microsoft Word de escritorio para producir el PDF. El texto de suma alzada, el tratamiento del IGV y los datos del pie proceden del modelo. Revisa su vigencia antes de enviar el documento.
- **ERP original** conserva el PDF idéntico al de entrada y reconstruye un DOCX editable a partir de las coordenadas de las filas. La posición y paginación del DOCX pueden variar según las fuentes y el contenido.

El directorio parcial y la lista de empresas del carrusel se mantienen en `src/data/partners.ts`. Los logotipos se muestran desde `src/components/formats/CompanyCarousel.tsx`. Para recuperar la selección automática del PDF, vuelve a pulsar la empresa que elegiste manualmente.

## Entorno

Python requiere las dependencias de `requirements.txt` de esta carpeta. La aplicación busca el entorno de ejecución local de Codex, después el entorno virtual del proyecto de cotizaciones y finalmente Python en PATH. Para el formato comercial se utiliza Word cuando permite la automatización. Si Word no está disponible o deniega el acceso, se genera el PDF localmente con ReportLab. La paginación puede variar ligeramente entre ambos motores.

Ejecuta las pruebas desde la raíz del proyecto con `python -B -X utf8 scripts/formats/test_formats.py`. El modo de lectura independiente es `python -B -X utf8 scripts/formats/convert.py read "archivo.pdf"`. La salida JSON puede contener datos privados del cliente.
