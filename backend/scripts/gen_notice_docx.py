"""
施工通知单 .docx 生成 - 严格匹配模板格式
"""
import json, sys
from docx import Document
from docx.shared import Pt, Cm, Emu, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

OUT = sys.argv[1]
if len(sys.argv) > 2:
    with open(sys.argv[2], 'r', encoding='utf-8') as f:
        D = json.loads(f.read())
else:
    D = json.loads(sys.stdin.read())

doc = Document()

# === 页面: 模板用的是 ~2.6cm 边距 ===
for sec in doc.sections:
    sec.top_margin = Cm(2.54)
    sec.bottom_margin = Cm(2.54)
    sec.left_margin = Cm(2.6)
    sec.right_margin = Cm(2.6)

# === 默认样式 ===
style = doc.styles['Normal']
style.font.size = Pt(15)
style.paragraph_format.space_before = Pt(0)
style.paragraph_format.space_after = Pt(0)

# 辅助：设置东亚字体
def ef(run, name):
    run.font.name = name
    rpr = run.element.get_or_add_rPr()
    rf = rpr.find(qn('w:rFonts'))
    if rf is None:
        rf = OxmlElement('w:rFonts')
        rpr.append(rf)
    rf.set(qn('w:eastAsia'), name)

RED = RGBColor(0xFF, 0x00, 0x00)

def add_p(text, font='仿宋', size=15, color=None, align=None, bold=False, underline=False):
    p = doc.add_paragraph()
    if align: p.alignment = align
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    run = p.add_run(text)
    run.font.size = Pt(size)
    ef(run, font)
    if color: run.font.color.rgb = color
    if bold: run.bold = True
    if underline: run.underline = True
    return p

def add_mx(parts, align=None):
    """parts: [(text, font, size, color, bold, underline)]"""
    p = doc.add_paragraph()
    if align: p.alignment = align
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    for pt in parts:
        t = pt[0]; 
        if not t: continue
        run = p.add_run(t)
        f = pt[1] if len(pt)>1 else '仿宋'
        s = pt[2] if len(pt)>2 else 15
        c = pt[3] if len(pt)>3 else None
        b = pt[4] if len(pt)>4 else False
        u = pt[5] if len(pt)>5 else False
        run.font.size = Pt(s)
        ef(run, f)
        if c: run.font.color.rgb = c
        if b: run.bold = True
        if u: run.underline = True
    return p

# ============================
# 标题 - 红色, 兴业红狮水泥有限公司 54pt + (通知) 22pt
# ============================
add_mx([
    ('兴业红狮水泥有限公司', '仿宋', 54, RED),
    ('(通知)', '仿宋', 22, RED),
], align=WD_ALIGN_PARAGRAPH.CENTER)

# 文件号 - 仿宋_GB2312 15pt 居中 
add_p(D.get('文件号', ''), font='仿宋_GB2312', size=15, align=WD_ALIGN_PARAGRAPH.CENTER)

# 空行
add_p('')

# 正文标题 - 黑体 22pt 居中: 关于XX车间XX工程名称施工通知单
add_mx([
    ('关于', '黑体', 22),
    (D.get('车间', ''), '黑体', 22),
    (D.get('工程名称', ''), '黑体', 22),
    ('施工通知单', '黑体', 22),
], align=WD_ALIGN_PARAGRAPH.CENTER)

# 空行
add_p('')

# 引言 - 仿宋 15pt
add_p('因检修计划安排，需在以下区域进行施工，现通知如下：', font='仿宋', size=15)

# 一~十 - 仿宋 15pt，数据下划线
items = [
    ('一、工程名称：', '工程名称'), ('二、工程范围：', '工程范围'),
    ('三、施工单位：', '施工单位'), ('四、安装单位负责人：', '安装单位负责人'),
    ('五、施工单位安全员：', '施工单位安全员'), ('六、现场项目负责人：', '现场项目负责人'),
    ('七、质量监督负责人：', '质量监督负责人'), ('八、安全监督负责人：', '安全监督负责人'),
    ('九、施工内容：', '施工内容'), ('十、施工工期：', '施工期限'),
]
for label, key in items:
    add_mx([(label, '仿宋', 15), (D.get(key, ''), '仿宋', 15, None, False, True)])

# 安全要求 - 仿宋 15pt
add_p('十一、安全要求：', font='仿宋', size=15)
safety = [
    '1、施工现场必须用警示护栏划分出施工区域；',
    '2、施工人员严禁在施工区域外施工；',
    '3、施工前，施工单位必须对施工人员进行安全交底；',
    '4、现场施工作业时，施工单位必须指派现场安全监护人员；',
    '5、施工单位根据现场情况采取其他安全措施。',
]
for s in safety:
    add_p(s, font='仿宋', size=15)

# 十二 - 仿宋 15pt
add_mx([
    ('十二、本通知单送', '仿宋', 15),
    (D.get('派送', ''), '仿宋', 15, None, False, True),
    ('各一份，并在施工现场张贴。', '仿宋', 15),
])

# 空行
add_p('')

# 抄送 - 仿宋 15pt
add_mx([
    ('抄送：', '仿宋', 15),
    (D.get('送报', ''), '仿宋', 15, None, False, True),
    ('。', '仿宋', 15),
])

# 空行
add_p('')

# 落款 - 仿宋 15pt, 包含末尾日期和印发
add_mx([
    ('兴业红狮水泥有限公司生产调度中心 ', '仿宋', 15),
    (D.get('末尾日期', ''), '仿宋', 15),
    ('印发', '仿宋', 15),
])

doc.save(OUT)
print(f'OK: generated {OUT}')
