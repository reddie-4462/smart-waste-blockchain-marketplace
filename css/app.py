from flask import Flask, render_template, request
from ultralytics import YOLO
import os
from werkzeug.utils import secure_filename
import shutil

UPLOAD_FOLDER = 'static/uploads'
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

app = Flask(__name__)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER

# Load YOLOv8 model
model = YOLO("yolov8n.pt")

@app.route('/', methods=['GET', 'POST'])
def index():
    image_path = None

    if request.method == 'POST':
        file = request.files['image']
        if file:
            filename = secure_filename(file.filename)
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            file.save(filepath)

            # Run YOLO detection
            results = model(filepath, save=True)
            # Get the path to the detected image
            detected_dir = results[0].save_dir
            detected_filename = os.path.basename(filepath)
            detected_image_path = os.path.join(detected_dir, detected_filename)

            # Copy detected image to static/uploads for web access
            output_path = os.path.join(app.config['UPLOAD_FOLDER'], 'detected_' + filename)
            shutil.copy(detected_image_path, output_path)
            image_path = f"static/uploads/detected_{filename}"

    return render_template('index.html', image_path=image_path)

if __name__ == '__main__':
    app.run(debug=True)