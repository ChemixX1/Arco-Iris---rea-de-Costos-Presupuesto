$ErrorActionPreference = 'Stop'
$noSave = 0
$word = New-Object -ComObject Word.Application
try {
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $word.AutomationSecurity = 3
    $document = $word.Documents.Open($env:FORMAT_DOCX, $false, $true, $false)
    try {
        $document.ExportAsFixedFormat($env:FORMAT_PDF, 17)
    } finally {
        $document.Close([ref]$noSave)
    }
} finally {
    $word.Quit([ref]$noSave)
}
