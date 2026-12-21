from copy import deepcopy
from docx import Document

doc = Document("tmp/6016-documento-revision.docx")
table = doc.tables[1]
rows = table.rows
assert rows[21].cells[0].text == "7"
assert rows[22].cells[1].text == "TC-01:"
assert rows[24].cells[1].text == "TC-03"
assert rows[32].cells[0].text == "8"
before = [[c.text for c in r.cells[2:]] for r in rows[23:32] if r.cells[2].text]

for title_index, detail_index in ((22, 23), (24, 25)):
    title = rows[title_index].cells[1]
    detail = rows[detail_index].cells[1]
    first = detail.paragraphs[0]._p
    for paragraph in title.paragraphs:
        first.addprevious(deepcopy(paragraph._p))

for index, row_index in enumerate((23, 25, 26, 27, 28, 29, 30, 31), 1):
    cell = rows[row_index].cells[0]
    paragraph = cell.paragraphs[0]
    if paragraph.runs:
        paragraph.runs[0].text = f"7.{index:02d}"
        for run in paragraph.runs[1:]:
            run.text = ""
    else:
        paragraph.add_run(f"7.{index:02d}")

for index in (24, 22):
    row = rows[index]._tr
    row.getparent().remove(row)

after = [[c.text for c in r.cells[2:]] for r in table.rows if r.cells[0].text in
         {f"7.{i:02d}" for i in range(1, 9)}]
assert before == after
assert len(table.rows) == 48
assert [r.cells[0].text for r in table.rows if r.cells[0].text.startswith("7.")] == [
    f"7.{i:02d}" for i in range(1, 9)]
doc.save("tmp/6016-documento-corregido.docx")
