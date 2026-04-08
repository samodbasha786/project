import os
import cv2
import numpy as np
import base64
import threading
import webview
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from ultralytics import YOLO
from PIL import Image
import io

app = Flask(__name__)
CORS(app) # Allow web app to communicate with local server

# ── 1. Load Models ───────────────────────────────────────────────────────────
print("🚀 Initializing AI Models (this may take a moment)...")

# Load custom unified vision model
def find_latest_model():
    import os
    candidates = [
        os.path.join("..", "runs", "detect", "train2", "weights", "best.pt"),
        os.path.join("..", "runs", "detect", "train", "weights", "best.pt"),
        os.path.join("..", "currency_model", "weights", "best.pt")
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    return os.path.join("..", "yolov8n.pt")

print("🔍 Step 1: Finding latest model path...")
custom_vision_path = find_latest_model()
print(f"📍 Found path: {custom_vision_path}")

print("👁️ Step 2: Loading Vision Model into memory...")
try:
    model_vision = YOLO(custom_vision_path)
    print("✅ Vision Model Loaded.")
except Exception as e:
    print(f"❌ FAILED to load vision model: {e}")
    model_vision = YOLO("yolov8n.pt") # Hard fallback

# Load dedicated currency model
print("💰 Step 3: Loading Currency Model...")
currency_path = os.path.join("..", "currency_model", "weights", "best.pt")
if os.path.exists(currency_path):
    try:
        model_currency = YOLO(currency_path)
        print("✅ Currency Model Loaded.")
    except Exception as e:
        print(f"❌ FAILED to load currency model: {e}. Using vision model instead.")
        model_currency = model_vision
else:
    print("⚠️ No dedicated currency model found. Sharing vision model.")
    model_currency = model_vision

# --- Warm-up Models ---
print("🔥 Step 4: Warming up engines (running first inference)...")
dummy = np.zeros((416, 416, 3), dtype=np.uint8)
print("... Warming up Vision Model...")
model_vision(dummy, verbose=False)
print("... Warming up Currency Model...")
model_currency(dummy, verbose=False)
print("✅ All engines warmed up and ready!")

# ── 2. Detection Logic ────────────────────────────────────────────────────────
@app.route('/detect', methods=['POST'])
def detect():
    try:
        data = request.json
        image_data = data.get('image')
        mode = data.get('mode', 'vision') # 'vision' or 'currency'
        
        if not image_data:
            return jsonify({"error": "No image data"}), 400
            
        # Decode base64 image
        try:
            encoded_data = image_data.split(',')[1]
            nparr = np.frombuffer(base64.b64decode(encoded_data), np.uint8)
            frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if frame is None:
                raise ValueError("Could not decode image")
        except Exception as e:
            return jsonify({"error": f"Invalid image data: {str(e)}"}), 400
        
        # Select model settings based on mode
        # Select model settings based on mode
        if mode == 'currency':
            current_model = model_currency
            target_imgsz = 416    
            min_conf = 0.40       # Increased detection sensitivity for all notes
        else:
            current_model = model_vision
            target_imgsz = 416    
            min_conf = 0.50       # Higher precision for general vision
        
        # Run inference
        results = current_model(frame, verbose=False, conf=min_conf, imgsz=target_imgsz)
        
        detections = []
        for r in results:
            for box in r.boxes:
                cls_id = int(box.cls[0])
                name = current_model.names[cls_id]
                conf = float(box.conf[0])
                xyxy = box.xyxy[0].tolist() 
                
                detections.append({
                    "class": name,
                    "confidence": conf,
                    "bbox": xyxy
                })
        
        return jsonify(detections)
        
    except Exception as e:
        print(f"❌ Error during detection: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/status', methods=['GET'])
def status():
    return jsonify({
        "status": "online",
        "vision_model": "loaded",
        "currency_model": "loaded" if model_currency else "missing"
    })

# ── 3. File Serving (Handles split folder structure) ─────────────────────────
FRONTEND_DIR = os.path.join(os.path.dirname(__file__), '..', 'frontend')

@app.route('/')
def index():
    return send_from_directory(FRONTEND_DIR, 'index.html')

@app.route('/<path:path>')
def static_files(path):
    return send_from_directory(FRONTEND_DIR, path)

if __name__ == '__main__':
    # Detection: Are we in the Cloud (Render/Railway) or Local?
    port = int(os.environ.get("PORT", 5000))
    is_cloud = 'PORT' in os.environ

    if is_cloud:
        print(f"\n🚀 VisionEYE Cloud Mode Online! (Port {port})")
        app.run(host='0.0.0.0', port=port, debug=False)
    else:
        print("\n🚀 Launching VisionEYE Desktop App...")
        
        def run_flask():
            app.run(host='127.0.0.1', port=5000, debug=False)

        server_thread = threading.Thread(target=run_flask)
        server_thread.daemon = True
        server_thread.start()

        webview.create_window(
            title="VisionEYE - Neural Assistant",
            url="http://127.0.0.1:5000",
            width=1280,
            height=800,
            background_color='#0f172a'
        )
        webview.start()
