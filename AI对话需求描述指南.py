from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, GradientFill
from openpyxl.utils import get_column_letter

wb = Workbook()

# Color constants
HEADER_FILL = PatternFill(start_color="1F4E79", end_color="1F4E79", fill_type="solid")
SUBHEADER_FILL = PatternFill(start_color="2E75B6", end_color="2E75B6", fill_type="solid")
LIGHT_BLUE_FILL = PatternFill(start_color="DEEAF1", end_color="DEEAF1", fill_type="solid")
LIGHT_GREEN_FILL = PatternFill(start_color="E2EFDA", end_color="E2EFDA", fill_type="solid")
LIGHT_RED_FILL = PatternFill(start_color="FFE7E7", end_color="FFE7E7", fill_type="solid")
LIGHT_YELLOW_FILL = PatternFill(start_color="FFF2CC", end_color="FFF2CC", fill_type="solid")
WHITE_FILL = PatternFill(start_color="FFFFFF", end_color="FFFFFF", fill_type="solid")

HEADER_FONT = Font(name="微软雅黑", bold=True, color="FFFFFF", size=11)
NORMAL_FONT = Font(name="微软雅黑", size=10)
BOLD_FONT = Font(name="微软雅黑", bold=True, size=10)
TITLE_FONT = Font(name="微软雅黑", bold=True, color="1F4E79", size=14)

thin_border = Border(
    left=Side(style="thin"),
    right=Side(style="thin"),
    top=Side(style="thin"),
    bottom=Side(style="thin")
)

def set_border(ws, cell_range):
    for row in ws[cell_range]:
        for cell in row:
            cell.border = thin_border

# ===================== Sheet 1: 高效需求描述原则 =====================
ws1 = wb.active
ws1.title = "高效需求描述原则"

ws1.column_dimensions["A"].width = 20
ws1.column_dimensions["B"].width = 55
ws1.column_dimensions["C"].width = 55

# Title
ws1.merge_cells("A1:C1")
ws1["A1"] = "与 AI 高效协作 —— 需求描述指南"
ws1["A1"].font = TITLE_FONT
ws1["A1"].alignment = Alignment(horizontal="center", vertical="center")
ws1.row_dimensions[1].height = 30

# Header row
ws1["A2"] = "原则"
ws1["B2"] = "❌ 不好的描述"
ws1["C2"] = "✅ 好的描述"
for col in ["A", "B", "C"]:
    ws1[col+"2"].fill = HEADER_FILL
    ws1[col+"2"].font = HEADER_FONT
    ws1[col+"2"].alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
ws1.row_dimensions[2].height = 25

principles = [
    ("明确说清楚「改哪里」",
     "图片显示有问题",
     "检修日报页面，历史日报展开行里的照片缩略图显示破损（URL拼接重复了/api）"),
    ("Bug vs 新功能分开说",
     "日报有点问题，帮我弄一下",
     "【Bug】完成率输入框期望自动预填35%，但实际是空值\n【新功能】历史日报展开行，每张日报最多显示3张照片缩略图，点击可放大"),
    ("带上技术上下文",
     "那个列表显示不对",
     "前端 React + Ant Design，设备清单页面（/equipment），表格数据不刷新，API 返回正常"),
    ("一次说清楚边界条件",
     "完成率能不能自动算一下",
     "完成率预填：编辑时根据开始/结束时间差自动计算，但用户可以手动修改，手动修改后不再自动覆盖"),
    ("参考已有功能描述新功能",
     "再加一个下拉框吧",
     "参考设备清单页面的字段库下拉框做法（调用 fieldOptionApi），把检修类别也改成从字段库加载"),
]

row = 3
for i, (principle, bad, good) in enumerate(principles):
    fill = LIGHT_BLUE_FILL if i % 2 == 0 else WHITE_FILL
    ws1[f"A{row}"] = principle
    ws1[f"B{row}"] = bad
    ws1[f"C{row}"] = good
    for col in ["A", "B", "C"]:
        cell = ws1[f"{col}{row}"]
        cell.fill = fill
        cell.font = NORMAL_FONT
        cell.alignment = Alignment(vertical="center", wrap_text=True, horizontal="left")
    ws1.row_dimensions[row].height = 50
    row += 1

# Add note at bottom
row += 1
ws1.merge_cells(f"A{row}:C{row}")
ws1[f"A{row}"] = "💡 核心要点：哪里 + 什么现象 + 期望什么结果  —— 这三句话说清楚，协作效率最高"
ws1[f"A{row}"].font = Font(name="微软雅黑", bold=True, color="1F4E79", size=11)
ws1[f"A{row}"].fill = LIGHT_YELLOW_FILL
ws1[f"A{row}"].alignment = Alignment(horizontal="center", vertical="center")
ws1.row_dimensions[row].height = 30

set_border(ws1, f"A2:C{row-1}")

# ===================== Sheet 2: 意图与描述方式对照表 =====================
ws2 = wb.create_sheet("意图描述对照表")

ws2.column_dimensions["A"].width = 18
ws2.column_dimensions["B"].width = 60
ws2.column_dimensions["C"].width = 40

ws2.merge_cells("A1:C1")
ws2["A1"] = "常用意图与描述方式对照表"
ws2["A1"].font = TITLE_FONT
ws2["A1"].alignment = Alignment(horizontal="center", vertical="center")
ws2.row_dimensions[1].height = 30

ws2["A2"] = "意图"
ws2["B2"] = "描述方式（直接复制使用）"
ws2["C2"] = "示例"
for col in ["A", "B", "C"]:
    ws2[col+"2"].fill = HEADER_FILL
    ws2[col+"2"].font = HEADER_FONT
    ws2[col+"2"].alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
ws2.row_dimensions[2].height = 25

intents = [
    ("报 Bug",
     "期望【具体期望结果】，实际【实际现象】，复现步骤：\n1. ...\n2. ...",
     "期望完成率输入框自动预填35%，实际是空值，复现步骤：1.打开新增日报 2.选择开始/结束时间"),
    ("新增功能",
     "在【页面名称】，当【触发条件】时，希望实现【效果描述】",
     "在检修日报页面，当点击历史日报展开行时，希望每张日报最多显示3张照片缩略图"),
    ("修改逻辑",
     "现在的逻辑是【当前行为】，改成【期望行为】",
     "现在的逻辑是保存后自动关闭弹窗，改成保存后不关闭，继续编辑"),
    ("参考已有功能",
     "参考【某页面】的【某功能】，在【目标页面】也实现同样效果",
     "参考设备清单页面的字段库下拉框，在检修记录页面也实现字段库加载"),
    ("样式/布局调整",
     "【某页面/某组件】的【某样式属性】目前是【当前值】，改成【目标值】",
     "历史日报展开行的照片缩略图目前是48x48，改成64x64，圆角4px"),
    ("数据问题排查",
     "【某接口/某页面】数据不正确，期望【正确值】，实际返回【错误值】",
     "/api/overhaul/list 返回的 completionRate 字段为 null，期望是根据后端计算的百分比"),
    ("紧急修复",
     "【线上/本地】环境跑不起来，报错信息：【粘贴完整报错】",
     "本地 npm run dev 启动后访问 /overhaul 报白屏，控制台报错：Cannot read property 'map' of undefined"),
]

row = 3
for i, (intent, pattern, example) in enumerate(intents):
    fill = LIGHT_GREEN_FILL if i % 2 == 0 else WHITE_FILL
    ws2[f"A{row}"] = intent
    ws2[f"B{row}"] = pattern
    ws2[f"C{row}"] = example
    for col in ["A", "B", "C"]:
        cell = ws2[f"{col}{row}"]
        cell.fill = fill
        cell.font = NORMAL_FONT
        cell.alignment = Alignment(vertical="center", wrap_text=True, horizontal="left")
    ws2.row_dimensions[row].height = 55
    row += 1

set_border(ws2, f"A2:C{row-1}")

# ===================== Sheet 3: 示例对比 =====================
ws3 = wb.create_sheet("示例对比")

ws3.column_dimensions["A"].width = 60
ws3.column_dimensions["B"].width = 60

ws3.merge_cells("A1:B1")
ws3["A1"] = "需求描述示例对比  ——  直接参考改写你的需求"
ws3["A1"].font = TITLE_FONT
ws3["A1"].alignment = Alignment(horizontal="center", vertical="center")
ws3.row_dimensions[1].height = 30

ws3["A2"] = "❌ 模糊描述（AI 需要反复追问）"
ws3["B2"] = "✅ 好的描述（AI 可以直接动手）"
ws3["A2"].fill = LIGHT_RED_FILL
ws3["B2"].fill = LIGHT_GREEN_FILL
for col in ["A", "B"]:
    ws3[col+"2"].font = Font(name="微软雅黑", bold=True, size=11)
    ws3[col+"2"].alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
ws3.row_dimensions[2].height = 25

examples = [
    ("日报那个页面有点问题，帮我看看",
     "检修日报页面（/overhaul），新增日报时完成率输入框是空的，期望能根据开始/结束时间自动预填百分比。\n具体逻辑：超过8小时填100%，4-8小时填80%，以此类推。\n另外历史日报展开行里的照片显示破损，URL好像重复了/api，帮我排查一下。"),
    ("设备清单那个列表不对",
     "设备清单页面（/equipment），表格数据不刷新。\n步骤：1.新增一条设备记录 2.保存成功后列表没有自动刷新，需要手动点查询才会显示。\n期望：保存成功后列表自动刷新显示最新数据。"),
    ("把那个字段改成从数据库读",
     "设备清单页面，【设备类别】字段目前是前端硬编码的下拉选项，改成从后端字段库接口（/api/field-options?type=equipment.category）动态加载，\n同时支持新增自定义选项（调用 /api/field-options 的 POST 接口）。"),
    ("日报能不能加个功能",
     "检修日报页面，新增需求：\n1. 每张日报支持上传最多6张照片（目前是3张）\n2. 照片上传后显示缩略图，点击缩略图在新窗口打开原图\n3. 照片列表支持删除已上传的照片\n技术栈：前端 Ant Design Upload 组件，后端 /api/files/upload 接口已支持多文件。"),
    ("本地项目跑不起来",
     "本地启动项目报错，环境信息：\n- 系统：Windows 10\n- Node 版本：v18.18.0\n- 执行命令：npm run dev\n- 报错内容：【粘贴完整报错信息】\n- 期望：能正常启动并访问 http://localhost:5173"),
]

row = 3
for i, (bad, good) in enumerate(examples):
    fill = LIGHT_BLUE_FILL if i % 2 == 0 else WHITE_FILL
    ws3[f"A{row}"] = bad
    ws3[f"B{row}"] = good
    for col in ["A", "B"]:
        cell = ws3[f"{col}{row}"]
        cell.fill = fill
        cell.font = NORMAL_FONT
        cell.alignment = Alignment(vertical="center", wrap_text=True, horizontal="left")
    ws3.row_dimensions[row].height = 80
    row += 1

# Add tips section
row += 1
ws3.merge_cells(f"A{row}:B{row}")
ws3[f"A{row}"] = "📌 小技巧：描述需求时，能把「页面路径」「字段名」「接口地址」「报错完整信息」一起粘贴过来，AI 处理速度会快很多"
ws3[f"A{row}"].font = Font(name="微软雅黑", bold=True, color="7A4E00", size=10)
ws3[f"A{row}"].fill = LIGHT_YELLOW_FILL
ws3[f"A{row}"].alignment = Alignment(horizontal="center", vertical="center")
ws3.row_dimensions[row].height = 30

set_border(ws3, f"A2:B{row-1}")

# ===================== Sheet 4: 快速自查清单 =====================
ws4 = wb.create_sheet("发送前自查清单")

ws4.column_dimensions["A"].width = 10
ws4.column_dimensions["B"].width = 50
ws4.column_dimensions["C"].width = 30

ws4.merge_cells("A1:C1")
ws4["A1"] = "发送需求前 —— 快速自查清单"
ws4["A1"].font = TITLE_FONT
ws4["A1"].alignment = Alignment(horizontal="center", vertical="center")
ws4.row_dimensions[1].height = 30

ws4["A2"] = "序号"
ws4["B2"] = "自查项"
ws4["C2"] = "是否包含（✅/❌）"
for col in ["A", "B", "C"]:
    ws4[col+"2"].fill = HEADER_FILL
    ws4[col+"2"].font = HEADER_FONT
    ws4[col+"2"].alignment = Alignment(horizontal="center", vertical="center")
ws4.row_dimensions[2].height = 25

checklist = [
    "说明了是哪个页面/模块",
    "描述了期望行为（希望变成什么样）",
    "描述了实际行为（现在是什么样）",
    "提供了报错信息的完整内容",
    "说明了触发条件（什么时候发生）",
    "描述了边界条件（特殊情况怎么处理）",
    "提供了接口地址或字段名称（如果涉及前后端）",
    "参考了已有功能（如果有类似功能）",
    "说明了优先级（紧急/普通）",
    "附上了截图或报错截图（如果有）",
]

row = 3
for i, item in enumerate(checklist):
    fill = LIGHT_BLUE_FILL if i % 2 == 0 else WHITE_FILL
    ws4[f"A{row}"] = i + 1
    ws4[f"B{row}"] = item
    ws4[f"C{row}"] = "❓ 自查打勾"
    for col in ["A", "B", "C"]:
        cell = ws4[f"{col}{row}"]
        cell.fill = fill
        cell.font = NORMAL_FONT
        cell.alignment = Alignment(horizontal="center" if col != "B" else "left", vertical="center")
    ws4.row_dimensions[row].height = 22
    row += 1

# Add note
row += 1
ws4.merge_cells(f"A{row}:C{row}")
ws4[f"A{row}"] = "✅ 自查清单使用方式：把你的需求描述对照每行检查，打勾的项越多，AI 理解越准确，返工越少"
ws4[f"A{row}"].font = Font(name="微软雅黑", bold=True, color="1F4E79", size=10)
ws4[f"A{row}"].fill = LIGHT_YELLOW_FILL
ws4[f"A{row}"].alignment = Alignment(horizontal="center", vertical="center")
ws4.row_dimensions[row].height = 30

set_border(ws4, f"A2:C{row-1}")

# Save
output_path = r"H:\设备管理\AI对话需求描述指南.xlsx"
wb.save(output_path)
print(f"✅ Excel 文件已生成：{output_path}")
