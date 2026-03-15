import cv2
import numpy as np
import os
from typing import Optional, List, Dict

class YOLODetector:
    """
    YOLOv4-tiny object detector for food product recognition.
    Falls back to None if model files are not available.
    """
    
    def __init__(self, model_dir: str = "./models"):
        self.model_dir = model_dir
        self.net = None
        self.classes = []
        self.output_layers = []
        self.colors = []
        
        # Paths to model files
        self.weights_path = os.path.join(model_dir, "yolov4-tiny.weights")
        self.config_path = os.path.join(model_dir, "yolov4-tiny.cfg")
        self.names_path = os.path.join(model_dir, "coco.names")
        
        # Try to load the model
        self.load_model()
    
    def load_model(self) -> bool:
        """Load YOLOv4-tiny model if files exist."""
        try:
            if not all([
                os.path.exists(self.weights_path),
                os.path.exists(self.config_path),
                os.path.exists(self.names_path)
            ]):
                print("⚠️ YOLOv4 model files not found. Run download_yolo.py to download them.")
                print(f"   Expected locations:")
                print(f"   - {self.weights_path}")
                print(f"   - {self.config_path}")
                print(f"   - {self.names_path}")
                return False
            
            # Load YOLO
            self.net = cv2.dnn.readNet(self.weights_path, self.config_path)
            
            # Load class names
            with open(self.names_path, "r") as f:
                self.classes = [line.strip() for line in f.readlines()]
            
            # Get output layer names
            layer_names = self.net.getLayerNames()
            self.output_layers = [layer_names[i - 1] for i in self.net.getUnconnectedOutLayers()]
            
            # Generate random colors for each class
            self.colors = np.random.uniform(0, 255, size=(len(self.classes), 3))
            
            print(f"✅ YOLOv4-tiny model loaded successfully with {len(self.classes)} classes")
            return True
            
        except Exception as e:
            print(f"❌ Error loading YOLOv4 model: {e}")
            self.net = None
            return False
    
    def detect(self, image_bytes: bytes, confidence_threshold: float = 0.5) -> Optional[List[Dict]]:
        """
        Detect objects in the image.
        
        Args:
            image_bytes: Image data as bytes
            confidence_threshold: Minimum confidence for detection (0.0 to 1.0)
            
        Returns:
            List of detected objects with class, confidence, and bounding box
            None if model is not loaded
        """
        if self.net is None:
            return None
        
        try:
            # Convert bytes to numpy array
            nparr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if img is None:
                print("❌ Failed to decode image")
                return None
            
            height, width, channels = img.shape
            
            # Prepare image for YOLO
            blob = cv2.dnn.blobFromImage(img, 1/255.0, (416, 416), swapRB=True, crop=False)
            self.net.setInput(blob)
            
            # Run inference
            outputs = self.net.forward(self.output_layers)
            
            # Process detections
            class_ids = []
            confidences = []
            boxes = []
            
            for output in outputs:
                for detection in output:
                    scores = detection[5:]
                    class_id = np.argmax(scores)
                    confidence = scores[class_id]
                    
                    if confidence > confidence_threshold:
                        # Object detected
                        center_x = int(detection[0] * width)
                        center_y = int(detection[1] * height)
                        w = int(detection[2] * width)
                        h = int(detection[3] * height)
                        
                        # Rectangle coordinates
                        x = int(center_x - w / 2)
                        y = int(center_y - h / 2)
                        
                        boxes.append([x, y, w, h])
                        confidences.append(float(confidence))
                        class_ids.append(class_id)
            
            # Apply Non-Maximum Suppression to remove overlapping boxes
            indexes = cv2.dnn.NMSBoxes(boxes, confidences, confidence_threshold, 0.4)
            
            # Format results
            detections = []
            if len(indexes) > 0:
                for i in indexes.flatten():
                    detections.append({
                        "class": self.classes[class_ids[i]],
                        "confidence": confidences[i],
                        "box": boxes[i]
                    })
            
            print(f"🔍 YOLO detected {len(detections)} objects")
            for det in detections:
                print(f"   - {det['class']} ({det['confidence']:.2%})")
            
            return detections if detections else None
            
        except Exception as e:
            print(f"❌ Error during YOLO detection: {e}")
            return None
    
    def get_primary_object(self, detections: List[Dict]) -> Optional[str]:
        """
        Get the primary detected object (highest confidence).
        
        Args:
            detections: List of detection results
            
        Returns:
            Class name of primary object or None
        """
        if not detections:
            return None
        
        # Sort by confidence and return the highest
        primary = max(detections, key=lambda x: x['confidence'])
        return primary['class']
