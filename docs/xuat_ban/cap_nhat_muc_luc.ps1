# Mở file Word bằng Microsoft Word, cập nhật mục lục + danh mục, lưu lại; thêm -Pdf để xuất PDF.
#   .\cap_nhat_muc_luc.ps1 khoa_luan.docx -Pdf
param([Parameter(Mandatory)][string]$Tep, [string]$RaPdf, [switch]$Pdf)
$path = (Resolve-Path $Tep).Path
$word = New-Object -ComObject Word.Application
$coSan = $word.Documents.Count
$word.DisplayAlerts = 0
try {
    $doc = $word.Documents.Open($path)
    foreach ($i in 1..2) { foreach ($t in $doc.TablesOfContents) { $t.Update() } ; $doc.Fields.Update() | Out-Null }
    $doc.Save()
    if ($Pdf -or $RaPdf) {
        $out = if ($RaPdf) { $RaPdf } else { [IO.Path]::ChangeExtension($path, ".pdf") }
        $doc.ExportAsFixedFormat($out, 17)
        "PDF: $out"
    }
    "So trang: $($doc.ComputeStatistics(2)); muc luc: $($doc.TablesOfContents.Count)"
    $doc.Close($false)
} finally {
    if ($coSan -eq 0) { $word.Quit() }
}
