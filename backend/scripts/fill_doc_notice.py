"""
施工通知单 .doc 模板填充 - 直接替换二进制结果文本，1:1保留格式
"""
import olefile, struct, sys, json, shutil

SRC, OUT = sys.argv[1], sys.argv[2]
# JSON 可通过 stdin 或文件路径传入
if len(sys.argv) > 3:
    # 从文件读取
    with open(sys.argv[3], 'r', encoding='utf-8') as f:
        DATA = json.loads(f.read())
else:
    # 从 stdin 读取
    DATA = json.loads(sys.stdin.read())

shutil.copy2(SRC, OUT)

with olefile.OleFileIO(OUT, write_mode=True) as ole:
    wdata = bytearray(ole.openstream('WordDocument').read())
    stream_len = len(wdata)
    max_pos = (stream_len - 0x400) // 2
    
    # 读取所有字符
    chars = [struct.unpack_from('<H', wdata, 0x400 + i*2)[0] for i in range(max_pos)]
    ccpText = struct.unpack_from('<I', wdata, 0x004C)[0]
    
    # 扫描所有 MERGEFIELD
    i = 0
    fields = []
    while i < max_pos:
        if chars[i] == 0x13:
            j = i + 1
            while j < max_pos and chars[j] != 0x14: j += 1
            if j >= max_pos: break
            instr = ''.join(chr(c) if 0x20 <= c < 0xFFFF else ' ' for c in chars[i+1:j]).strip()
            if instr.startswith('MERGEFIELD'):
                name = instr[len('MERGEFIELD'):].strip().strip('"')
                k = j + 1
                while k < max_pos and chars[k] != 0x15: k += 1
                if k < max_pos:
                    fields.append({'name': name, 'start': j+1, 'end': k, 'index': i})
                    i = k
        i += 1
    
    # 从后往前替换（不会影响前面字段的位置）
    fields.sort(key=lambda f: f['start'], reverse=True)
    
    for f in fields:
        value = DATA.get(f['name'], '')
        if not value:
            continue
        encoded = value.encode('utf-16-le')
        new = [struct.unpack_from('<H', encoded, bi)[0] for bi in range(0, len(encoded), 2)]
        old_len = f['end'] - f['start']
        chars[f['start']:f['end']] = new
        if f['start'] < ccpText:
            ccpText += len(new) - old_len
    
    # 更新 FIB 中的 ccpText
    struct.pack_into('<I', wdata, 0x004C, ccpText)
    
    # 写回字符（不超过原流大小）
    end_pos = min(len(chars), max_pos)
    for idx in range(end_pos):
        struct.pack_into('<H', wdata, 0x400 + idx * 2, chars[idx])
    
    ole.write_stream('WordDocument', bytes(wdata))

print(f'OK: filled {sum(1 for f in fields if DATA.get(f["name"]))}/{len(fields)} fields')
