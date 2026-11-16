"""
外包单位作业安全许可单导出 - 替换模板中的占位符
用法: python fill_permit_template.py <模板.docx> <输出.docx> <JSON文件>
"""
import json, sys, re, zipfile, tempfile, shutil
from docx import Document

TEMPLATE = sys.argv[1]
OUT = sys.argv[2]
with open(sys.argv[3], 'r', encoding='utf-8') as f:
    DATA = json.loads(f.read())

doc = Document(TEMPLATE)

# 风险等级复选框处理 — 单元格级别（因 Word 中"高□"可能跨多个 run），默认高风险
risk_level = DATA.get('风险等级', '').strip() or '高'

def replace_risk_checkboxes(cell_text):
    """在完整单元格文本中替换风险复选框，未指定时默认勾选高风险"""
    for level in ('高', '中', '低'):
        pattern = f'{level}□'
        if pattern in cell_text:
            replacement = f'{level}☑' if level == risk_level else f'{level}□'
            cell_text = cell_text.replace(pattern, replacement)
    return cell_text

def replace_text(text):
    """替换占位符（不处理复选框，复选框在单元格级别处理）"""
    if not text:
        return text
    for key, value in DATA.items():
        if key == '风险等级':
            continue
        placeholder = f'«{key}»'
        if placeholder in text:
            text = text.replace(placeholder, value or '')
    return text

# 遍历段落
for para in doc.paragraphs:
    for run in para.runs:
        if run.text:
            run.text = replace_text(run.text)

# 遍历表格 — 先替换占位符，再按单元格处理复选框
for table in doc.tables:
    for row in table.rows:
        for cell in row.cells:
            # 先替换普通占位符
            for para in cell.paragraphs:
                for run in para.runs:
                    if run.text:
                        run.text = replace_text(run.text)
            # 再处理复选框（在单元格级别）
            raw = cell.text
            if '□' in raw and any(f'{l}□' in raw for l in ('高', '中', '低')):
                new_text = replace_risk_checkboxes(raw)
                if new_text != raw:
                    # 清空所有 run，写入新文本到第一个 run
                    first_run = None
                    for para in cell.paragraphs:
                        for run in para.runs:
                            if not first_run:
                                first_run = run
                            else:
                                run.text = ''
                    if first_run:
                        first_run.text = new_text

# 页眉页脚
for section in doc.sections:
    for header in [section.header, section.first_page_header, section.even_page_header]:
        if header:
            for para in header.paragraphs:
                for run in para.runs:
                    if run.text:
                        run.text = replace_text(run.text)
    for footer in [section.footer, section.first_page_footer, section.even_page_footer]:
        if footer:
            for para in footer.paragraphs:
                for run in para.runs:
                    if run.text:
                        run.text = replace_text(run.text)

doc.save(OUT)

# 移除 mail merge SQL 数据链接
tmp = tempfile.NamedTemporaryFile(delete=False, suffix='.docx')
tmp.close()
with zipfile.ZipFile(OUT, 'r') as zin:
    with zipfile.ZipFile(tmp.name, 'w', zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == 'word/settings.xml':
                text = data.decode('utf-8')
                text = re.sub(r'<w:mailMerge[^>]*>.*?</w:mailMerge>', '', text, flags=re.DOTALL)
                data = text.encode('utf-8')
            elif item.filename == 'word/_rels/settings.xml.rels':
                text = data.decode('utf-8')
                text = re.sub(r'<Relationship[^>]*mailMergeSource[^>]*/>', '', text)
                data = text.encode('utf-8')
            zout.writestr(item, data)
shutil.move(tmp.name, OUT)

print(f'OK: generated {OUT}')
