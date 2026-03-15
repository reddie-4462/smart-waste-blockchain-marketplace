#!/usr/bin/env python3
"""
Download YOLOv4-tiny model files for object detection.
Run this script once to set up the YOLO detector.
"""

import os
import urllib.request
import sys

def download_file(url: str, destination: str, description: str):
    """Download a file with progress indication."""
    print(f"📥 Downloading {description}...")
    print(f"   URL: {url}")
    print(f"   Destination: {destination}")
    
    try:
        def progress_hook(count, block_size, total_size):
            percent = int(count * block_size * 100 / total_size)
            sys.stdout.write(f"\r   Progress: {percent}%")
            sys.stdout.flush()
        
        urllib.request.urlretrieve(url, destination, progress_hook)
        print(f"\n✅ Downloaded {description}")
        return True
    except Exception as e:
        print(f"\n❌ Error downloading {description}: {e}")
        return False

def main():
    # Create models directory
    models_dir = "./models"
    os.makedirs(models_dir, exist_ok=True)
    print(f"📁 Models directory: {models_dir}")
    
    # YOLOv4-tiny files
    files_to_download = [
        {
            "url": "https://github.com/AlexeyAB/darknet/releases/download/yolov4/yolov4-tiny.weights",
            "destination": os.path.join(models_dir, "yolov4-tiny.weights"),
            "description": "YOLOv4-tiny weights (~23MB)"
        },
        {
            "url": "https://raw.githubusercontent.com/AlexeyAB/darknet/master/cfg/yolov4-tiny.cfg",
            "destination": os.path.join(models_dir, "yolov4-tiny.cfg"),
            "description": "YOLOv4-tiny config"
        },
        {
            "url": "https://raw.githubusercontent.com/AlexeyAB/darknet/master/data/coco.names",
            "destination": os.path.join(models_dir, "coco.names"),
            "description": "COCO class names"
        }
    ]
    
    print("\n" + "="*60)
    print("YOLOv4-tiny Model Downloader")
    print("="*60 + "\n")
    
    success_count = 0
    for file_info in files_to_download:
        # Check if file already exists
        if os.path.exists(file_info["destination"]):
            print(f"⏭️  {file_info['description']} already exists, skipping...")
            success_count += 1
            continue
        
        if download_file(file_info["url"], file_info["destination"], file_info["description"]):
            success_count += 1
        print()
    
    print("="*60)
    if success_count == len(files_to_download):
        print("✅ All YOLOv4-tiny model files are ready!")
        print(f"   Location: {os.path.abspath(models_dir)}")
    else:
        print(f"⚠️  Downloaded {success_count}/{len(files_to_download)} files")
        print("   Some files may be missing. Please check the errors above.")
    print("="*60)

if __name__ == "__main__":
    main()
