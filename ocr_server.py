"""
PaddleOCR 时间水印提取微服务
启动: python ocr_server.py --port 5000
"""
import os
os.environ['KMP_DUPLICATE_LIB_OK'] = 'TRUE'
os.environ['PADDLE_ONEDNN_OFF'] = '1'

import re
import sys
import argparse
from pathlib import Path
from flask import Flask, request, jsonify
from paddleocr import PaddleOCR
import paddle

app = Flask(__name__)
ocr = None


def get_local_path(photo_url, upload_dir):
    """将 /api/files/yyyy/MM/dd/uuid.ext 转为本地绝对路径"""
    if not photo_url:
        return None
    rel = photo_url
    for prefix in ("/api/files/", "/files/"):
        if rel.startswith(prefix):
            rel = rel[len(prefix):]
            break
    rel = rel.lstrip("/\\")
    return str(Path(upload_dir) / rel)


TIME_PATTERN = re.compile(r"(\d{1,2})\s*[:\.]\s*(\d{2})")


@app.route("/ocr/extract-time", methods=["POST"])
def extract_time():
    data = request.get_json(force=True)
    photo_url = data.get("photoUrl", "")
    upload_dir = data.get("uploadDir", "H:/设备管理/uploads")

    image_path = get_local_path(photo_url, upload_dir)
    if not image_path or not Path(image_path).exists():
        return jsonify({"error": f"文件不存在: {image_path}"}), 404

    if ocr is None:
        return jsonify({"error": "OCR 引擎未初始化"}), 500

    try:
        # 预处理：裁剪底部 50% 区域（水印通常在底部），提高识别率
        try:
            from PIL import Image
            img = Image.open(image_path)
            w, h = img.size
            cropped = img.crop((0, int(h * 0.50), w, h))
            crop_path = image_path + ".crop.jpg"
            cropped.save(crop_path, "JPEG", quality=90)
            ocr_input = crop_path
        except:
            ocr_input = image_path

        result = ocr.ocr(ocr_input)
        if ocr_input != image_path:
            try: os.remove(crop_path)
            except: pass
        if not result or not result[0]:
            return jsonify({"error": "未识别到文字"}), 404

        # 收集所有识别文本
        all_text = " ".join(line[1][0] for line in result[0] if line[1][0])
        print(f"[OCR] {Path(image_path).name}: {all_text}")

        # 查找时间
        times = []
        for line in result[0]:
            text = line[1][0]
            for m in TIME_PATTERN.finditer(text):
                h, m_str = int(m.group(1)), int(m.group(2))
                if 0 <= h <= 23 and 0 <= m_str <= 59:
                    times.append(f"{h}:{m_str:02d}")

        if times:
            return jsonify({"time": times[0], "allTimes": times, "rawText": all_text})
        return jsonify({"error": "未识别到有效时间", "rawText": all_text}), 404

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/ocr/health")
def health():
    return jsonify({"status": "ok", "ocrLoaded": ocr is not None})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=5000, help="服务端口")
    parser.add_argument("--lang", type=str, default="ch", help="OCR 语言")
    args = parser.parse_args()

    print(f"正在加载 PaddleOCR 模型 (lang={args.lang})...")
    paddle.set_device('cpu')
    ocr = PaddleOCR(lang=args.lang)
    print("PaddleOCR 模型加载完成")
    app.run(host="127.0.0.1", port=args.port, debug=False)
