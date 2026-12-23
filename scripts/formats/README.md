# Formato de cotizaciones

**Formato** trabaja con el PDF local del ERP y el Excel original opcional. Reutiliza el lector de `src/components/Script Cotizaciones/cotiza`. No consulta el ERP ni escribe en sus tablas.

## Prueba en desarrollo

En `npm run dev`, pulsa **Formato → Generar cotización** sin adjuntar archivos. Confirma el ejemplo de Ajinomoto para ver el progreso y la vista previa. La simulación usa las copias locales de `tmp/formato-demo/`, excluidas de Git. No procesa los adjuntos ni guarda en OneDrive. Para usar el flujo real en desarrollo, configura `VITE_FORMAT_DEMO=false` en `.env.local` y reinicia Vite. La versión compilada siempre usa el flujo real.

## Uso

1. Selecciona la empresa por nombre o RUC. Esa elección busca la carpeta ya existente en OneDrive. Vuelve a pulsar el logo para quitar una selección.
2. Adjunta el PDF con texto seleccionable en **Cotización del ERP**. Añade el Excel en **Cotización original** para comparar unidades y metrados. Cada archivo admite hasta 60 MB.
3. Pulsa **Generar cotización**. Si el destinatario seleccionado difiere del cliente del PDF o si hay incidencias en los importes, la aplicación pide confirmación antes de guardar.
4. Consulta el total, las correcciones, los avisos y la vista previa del PDF. Los botones abren el PDF, el Word, el Excel adjunto y su carpeta. **Nueva cotización** limpia la selección.

## Guardado automático

La aplicación utiliza `%USERPROFILE%\OneDrive\COSTOS Y PRESUPUESTOS - 2026\1 PROFORMAS`. Esta carpeta debe estar disponible en el equipo. **Abrir proformas** permite localizarla. El estado de guardado indica que los archivos se escribieron en la carpeta local. OneDrive gestiona la sincronización.

Se busca la carpeta de la empresa elegida en los contenedores, por nombre corto, razón social o coincidencia única ya existente. Si falta se crea. No se duplica una carpeta que ya corresponde a esa empresa. La subcarpeta usa la codificación CS del ERP, por ejemplo `CS-001-006018`. El correlativo comercial es independiente.

Se guardan `COT CS-001-006018.pdf`, `COT CS-001-006018.docx`, el PDF original del ERP y una copia sin modificar del Excel usado para la comparación. Si está en la carpeta de destino, se reutiliza el propio Excel. Los nombres que ya existen se conservan y las versiones nuevas reciben sufijos como `(2)`. Si el origen cambia durante el proceso, vuelve a cargarlo.

## Comparación y modelo

La comparación usa la descripción, el agrupador y el metrado. Cuando coinciden, se sustituye la unidad que difiere del Excel. Si el PDF muestra 1 global, el conversor recupera el metrado y el precio unitario cuando encuentra una única partida y el parcial cuadra al céntimo. Las coincidencias ambiguas conservan los valores del PDF. Los parciales impresos y el total se mantienen.

El conversor acepta informes del ERP con código CS, agrupadores y seis columnas, el formato de Gloria y propuestas comerciales compatibles con COM-FR-001. Genera una propuesta comercial con los textos del modelo. Revisa los avisos sobre condiciones que difieren del PDF y verifica la propuesta antes de enviarla. El Word queda disponible para edición externa.

## Entorno

Python requiere las dependencias de `requirements.txt` de esta carpeta. La aplicación busca el entorno local de Codex, después el entorno virtual del proyecto de cotizaciones y finalmente Python en PATH. Usa Word de escritorio para producir el PDF. Si Word no está disponible o deniega el acceso, se genera el PDF localmente con ReportLab. La paginación puede variar entre motores.

Desde la raíz del proyecto, ejecuta `python -B -X utf8 -m unittest discover -s scripts/formats` y `node --test scripts/formats/test_archive.mjs`. Las pruebas de guardado usan carpetas temporales.
