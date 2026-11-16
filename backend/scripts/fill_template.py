"""
施工通知单导出 - 直接使用模板 .docx 替换 MERGEFIELD
用法: python fill_template.py <模板.docx> <输出.docx> <JSON文件>
"""
import json, sys, copy, re, zipfile, tempfile, shutil
from docx import Document
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from lxml import etree

TEMPLATE = sys.argv[1]
OUT = sys.argv[2]
with open(sys.argv[3], 'r', encoding='utf-8') as f:
    DATA = json.loads(f.read())

doc = Document(TEMPLATE)

# 遍历所有段落，替换文本中的 «字段名»
for para in doc.paragraphs:
    for run in para.runs:
        if run.text:
            text = run.text
            for key, value in DATA.items():
                placeholder = f'«{key}»'
                if placeholder in text:
                    text = text.replace(placeholder, value or '')
            run.text = text

# 遍历表格
for table in doc.tables:
    for row in table.rows:
        for cell in row.cells:
            for para in cell.paragraphs:
                for run in para.runs:
                    if run.text:
                        text = run.text
                        for key, value in DATA.items():
                            placeholder = f'«{key}»'
                            if placeholder in text:
                                text = text.replace(placeholder, value or '')
                        run.text = text

# 也处理页眉页脚
for section in doc.sections:
    for header in [section.header, section.first_page_header, section.even_page_header]:
        if header:
            for para in header.paragraphs:
                for run in para.runs:
                    if run.text:
                        text = run.text
                        for key, value in DATA.items():
                            placeholder = f'«{key}»'
                            if placeholder in text:
                                text = text.replace(placeholder, value or '')
                        run.text = text
    for footer in [section.footer, section.first_page_footer, section.even_page_footer]:
        if footer:
            for para in footer.paragraphs:
                for run in para.runs:
                    if run.text:
                        text = run.text
                        for key, value in DATA.items():
                            placeholder = f'«{key}»'
                            if placeholder in text:
                                text = text.replace(placeholder, value or '')
                        run.text = text

# 修复末尾行换行：实际日期比«末尾日期»长，收紧间距
for para in doc.paragraphs:
    runs = para.runs
    for i, run in enumerate(runs):
        if run.text and '印发' in run.text:
            # 找到 all runs between company name run and date run
            company_idx = -1
            date_idx = -1
            for j in range(i - 1, -1, -1):
                t = runs[j].text or ''
                if '生产调度中心' in t:
                    company_idx = j
                    break
            for j in range(i - 1, -1, -1):
                t = runs[j].text or ''
                if t.strip() and '生产调度中心' not in t and '印发' not in t:
                    date_idx = j
                    break
            
            if company_idx >= 0 and date_idx is None:
                # date run is the one before '印发'
                date_idx = i - 1
            
            if company_idx >= 0:
                # 削减公司名和日期之间的所有空格 runs
                for j in range(company_idx + 1, i):
                    t = runs[j].text or ''
                    if t.strip() == '' and j != date_idx:
                        runs[j].text = ''
                # 确保公司名末尾只有一个空格
                ct = runs[company_idx].text or ''
                runs[company_idx].text = ct.rstrip(' ') + ' '
            break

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
