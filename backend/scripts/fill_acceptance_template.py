"""
验收单导出 - 基于模板替换（仅改文字 + 图片插入，保留原模板全部排版）
"""
import json, sys, os, base64, urllib.request
from io import BytesIO
from docx import Document
from docx.shared import Cm, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn

TEMPLATE, OUT, JSON_PATH = sys.argv[1], sys.argv[2], sys.argv[3]
with open(JSON_PATH, 'r', encoding='utf-8') as f:
    D = json.loads(f.read())

doc = Document(TEMPLATE)

# ===== 文字替换（仅替换 run 文本，保留所有格式） =====
TEXT_MAP = {
    '广西恒达电机科技有限公司': D.get('施工单位', ''),
    '曹徐荣': D.get('负责人', ''),
    '高压电机更换轴承': D.get('工程名称', ''),
    'YPKK630-8高压电机维修（1600kw）': D.get('工程详细地址', ''),
    # 工程量单元格的占位文本是完整一句，且包含 '3#水泥磨主电机' 子串，
    # 因此必须先于下面的 '3#水泥磨主电机' 替换，否则会残留「前轴承异响、现场更换1套轴承」
    '3#水泥磨主电机前轴承异响、现场更换1套轴承': D.get('工程量', D.get('验收范围', '')),
    '3#水泥磨主电机': D.get('验收范围', ''),
}

for table in doc.tables:
    for row in table.rows:
        for cell in row.cells:
            for para in cell.paragraphs:
                for run in para.runs:
                    t = run.text
                    if t:
                        for old, new in TEXT_MAP.items():
                            if old in t:
                                t = t.replace(old, str(new or ''))
                        run.text = t

# 合同编号：row[1] col[11] 为空值格，需要直接写入
if D.get('合同编号'):
    contract_cell = doc.tables[0].rows[1].cells[11]
    for para in contract_cell.paragraphs:
        para.clear()
    p = contract_cell.paragraphs[0] if contract_cell.paragraphs else contract_cell.add_paragraph()
    run = p.add_run(str(D.get('合同编号', '')))
    run.font.size = Pt(10.5)
    run.font.name = '宋体'
# 日期替换（按出现顺序替换 2025.11.25）
dates = [D.get('开工日期', ''), D.get('竣工日期', ''), D.get('验收日期', '')]
date_idx = 0
for table in doc.tables:
    for row in table.rows:
        for cell in row.cells:
            for para in cell.paragraphs:
                for run in para.runs:
                    if '2025.11.25' in run.text and date_idx < 3:
                        run.text = run.text.replace('2025.11.25', dates[date_idx])
                        date_idx += 1

# ===== 图片插入 =====
def load_image(src):
    if not src: return None
    s = str(src)
    try:
        if s.startswith('data:'):
            _, b64 = s.split(',', 1)
            return BytesIO(base64.b64decode(b64))
        elif s.startswith('http'):
            with urllib.request.urlopen(s) as r:
                return BytesIO(r.read())
        elif os.path.exists(s):
            with open(s, 'rb') as f:
                return BytesIO(f.read())
    except: pass
    return None

def insert_img(cell, img_stream, width_cm):
    """清空单元格并插入图片"""
    for p in cell.paragraphs:
        p.clear()
    p = cell.paragraphs[0] if cell.paragraphs else cell.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run()
    run.add_picture(img_stream, width=Cm(width_cm))

# 收集6张照片
photos = []
for k in ['照片1','照片2','照片3','照片4','照片5','照片6']:
    v = D.get(k, '')
    if not v: v = D.get(k + 'b', '')
    photos.append(v)

t = doc.tables[0]

# 模板有12列（WPS合并后的内部结构）
# Row 6 (index 6): 验收情况(col 0) + 11个空单元格(cols 1-11) 
#   col 1-3 → 照片1, col 4-7 → 照片2, col 8-11 → 照片3
# Row 7 (index 7): 验收情况(col 0) + "二"(col 1-2) + 空(cols 3-11)
#   col 1-3 → 照片4, col 4-7 → 照片5, col 8-11 → 照片6

# XML 精确映射: tc[2]=gridSpan3→py[3]=照片1, tc[3]=gridSpan4→py[6]=照片2, tc[4]=gridSpan2→py[10]=照片3
photo_cell_cols = [
    (6, 3), (6, 6), (6, 10),  # Row 6: 照片1,2,3
    (7, 3), (7, 6), (7, 10),  # Row 7: 照片4,5,6
]

for i, (ri, ci) in enumerate(photo_cell_cols):
    if i >= len(photos):
        break
    img = load_image(photos[i])
    if not img:
        continue
    if ri < len(t.rows) and ci < len(t.rows[ri].cells):
        cell = t.rows[ri].cells[ci]
        # 清除原文本
        for p in cell.paragraphs:
            p.clear()
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run()
        run.add_picture(img, width=Cm(4.5), height=Cm(5.0))

# 移除模板中的 SQL 数据链接（打开时弹出 SQL 警告）
import re, zipfile, tempfile, shutil

def strip_mailmerge(docx_path):
    """移除 docx 中的 mail merge SQL 数据链接"""
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix='.docx')
    tmp.close()
    with zipfile.ZipFile(docx_path, 'r') as zin:
        with zipfile.ZipFile(tmp.name, 'w', zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                data = zin.read(item.filename)
                if item.filename == 'word/settings.xml':
                    text = data.decode('utf-8')
                    text = re.sub(r'<w:mailMerge[^>]*>.*?</w:mailMerge>', '', text, flags=re.DOTALL)
                    text = re.sub(r'<w:mailMerge/>', '', text)
                    data = text.encode('utf-8')
                elif item.filename == 'word/_rels/settings.xml.rels':
                    text = data.decode('utf-8')
                    text = re.sub(r'<Relationship[^>]*mailMergeSource[^>]*/>', '', text)
                    data = text.encode('utf-8')
                zout.writestr(item, data)
    shutil.move(tmp.name, docx_path)

doc.save(OUT)
strip_mailmerge(OUT)
print(f'OK: {OUT}')
