import streamlit as st
from PIL import Image
import cv2
import numpy as np
import tensorflow as tf
import keras
from keras.src.layers import Dense, InputLayer, Conv2D

# Patch for Keras 3 compatibility with older models having quantization_config
def patch_from_config(LayerClass):
    original_from_config = LayerClass.from_config

    @classmethod
    def patched_from_config(cls, config):
        if 'quantization_config' in config:
            config.pop('quantization_config')
        if 'time_major' in config:
            config.pop('time_major')
        try:
            return original_from_config(config)
        except TypeError as e:
            if "Unrecognized keyword arguments" in str(e):
                keys_to_remove = ['quantization_config', 'time_major']
                for k in keys_to_remove:
                    if k in config:
                        config.pop(k)
                return original_from_config(config)
            raise e

    LayerClass.from_config = patched_from_config

# Apply patches
patch_from_config(Dense)
patch_from_config(Conv2D)

import os

# Load the trained model
try:
    model = keras.models.load_model("garbage_classification_model_inception.h5")
    MODEL_LOADED = True
except Exception as e:
    st.error(f"Failed to load model: {e}")
    print(f"Failed to load model: {e}")
    model = None
    MODEL_LOADED = False

# Define image dimensions
img_height = 384
img_width = 512

# Define dustbin colors
dustbin_colors = {
    'Cardboard': 'brown',
    'Trash': 'grey',
    'Plastic': 'blue',
    'Metal': 'blue',
    'Glass': 'blue',
    'Paper': 'blue'
}

# Dictionary containing disposal information for each waste category
disposal_info = {
    'Cardboard': "Cardboard waste can be recycled. Please flatten cardboard boxes before recycling.",
    'Trash': "Trash should be disposed of in the general waste bin.",
    'Plastic': "Plastic waste can often be recycled. Please check with your local recycling program for guidance on recycling plastic.",
    'Metal': "Metal waste can often be recycled. Please check with your local recycling program for guidance on recycling metal.",
    'Glass': "Glass waste can often be recycled. Please check with your local recycling program for guidance on recycling glass.",
    'Paper': "Paper waste can be recycled. Please ensure paper is clean and dry before recycling."
}

# Function to predict waste category from an image
def predict_waste_category_from_image(image):
    if not MODEL_LOADED:
        return None
    
    # Preprocess the image
    img = image.convert('RGB').resize((img_width, img_height))
    img_array = np.array(img)
    img_array = np.expand_dims(img_array, axis=0)
    img_array = keras.applications.inception_v3.preprocess_input(img_array)

    # Predict the category
    prediction = model.predict(img_array)
    waste_categories = ['Cardboard', 'Glass', 'Metal', 'Paper', 'Plastic', 'Trash']
    predicted_category_index = np.argmax(prediction)
    
    # Check if the predicted category index is valid
    if 0 <= predicted_category_index < len(waste_categories):
        predicted_category = waste_categories[predicted_category_index]
    else:
        predicted_category = "Unknown"

    return predicted_category, prediction

# Function to predict waste category from the 10th frame of a video
def predict_waste_category_from_video(video_bytes):
    try:
        # Write the video bytes to a temporary file
        with open("temp_video.mp4", "wb") as f:
            f.write(video_bytes)

        # Open the video file
        video_cap = cv2.VideoCapture("temp_video.mp4")

        # Check if the video opened successfully
        if not video_cap.isOpened():
            raise RuntimeError("Error: Failed to open the video file.")

        for _ in range(20):
            ret, _ = video_cap.read()
            if not ret:
                raise RuntimeError("Error: Failed to read the 10th frame of the video.")

        ret, frame = video_cap.read()

        # Check if the frame was read successfully
        if ret:
            # Convert the frame to PIL Image format
            pil_image = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))

            predicted_category, prediction = predict_waste_category_from_image(pil_image)

            return predicted_category, prediction
        else:
            raise RuntimeError("Error: Failed to read the frame of the video.")
    except Exception as e:
        raise RuntimeError(f"An error occurred while processing the video: {str(e)}")

# Function to get the path of the dustbin image based on color
def get_dustbin_image_path(color):
    dustbin_images_dir = "dustbin_images"
    return os.path.join(dustbin_images_dir, f"{color}.png")

# Streamlit app
def main():
    st.title("Waste Management AI")

    st.markdown("Upload an image or a video and let the AI classify the waste category.")
    
    # Sidebar for Model Management
    with st.sidebar:
        st.header("Settings")
        if st.button("🔄 Reload Model"):
            try:
                global model, MODEL_LOADED
                model = keras.models.load_model("garbage_classification_model_inception.h5")
                MODEL_LOADED = True
                st.success("Model reloaded successfully!")
            except Exception as e:
                st.error(f"Failed to reload model: {e}")

    # Check if model is loaded
    if not MODEL_LOADED:
        st.error("⚠️ **Model file not found or could not be loaded!**")
        st.warning("""
        The AI model file `garbage_classification_model_inception.h5` is missing or busy.
        
        **Recommendations:**
        1. Wait for training to complete if it's currently running.
        2. Click the 'Reload Model' button in the sidebar.
        3. Ensure the model file is in the project directory.
        """)
        st.info("The application interface is shown below, but classification will not work until the model is loaded.")
        st.markdown("---")

    # File uploader for image or video
    uploaded_file = st.file_uploader("Choose an image or video...", type=["jpg", "jpeg", "png", "mp4"])

    if uploaded_file is not None:
        # Check if the uploaded file is an image or a video
        if uploaded_file.type.startswith('image'):
            # Display the uploaded image
            image = Image.open(uploaded_file)
            st.image(image, caption="Uploaded Image", use_column_width=True)

            # Predict the waste category from the image
            prediction_result = predict_waste_category_from_image(image)
            if prediction_result is None:
                predicted_category = None
                prediction = None
            else:
                predicted_category, prediction = prediction_result
        elif uploaded_file.type.startswith('video'):
            # Predict the waste category from the first frame of the video
            try:
                prediction_result = predict_waste_category_from_video(uploaded_file.read())
                if prediction_result is None:
                    predicted_category = None
                    prediction = None
                else:
                    predicted_category, prediction = prediction_result

                # Display the video
                st.video(uploaded_file, start_time=0)

            except RuntimeError as e:
                st.error(str(e))
                return
        else:
            st.error("Unsupported file format. Please upload an image (jpg, jpeg, png) or a video (mp4).")
            return

        # Display the prediction
        if predicted_category is None:
            st.error("Cannot make prediction - model is not loaded. Please add the model file to use this feature.")
        else:
            st.success(f"### Waste Category Predicted: {predicted_category}")
            
            # Show confidence scores (Optional but helpful for debug)
            try:
                waste_categories = ['Cardboard', 'Glass', 'Metal', 'Paper', 'Plastic', 'Trash']
                confidence = np.max(prediction) * 100
                st.write(f"**Confidence:** {confidence:.2f}%")
                
                # Show all scores
                with st.expander("Show detailed confidence scores"):
                    for i, cat in enumerate(waste_categories):
                        st.write(f"{cat}: {prediction[0][i]*100:.2f}%")
            except:
                pass

            # Display disposal information
            st.subheader("Disposal Information:")
            disposal_text = disposal_info.get(predicted_category, "Disposal information not available for this category.")
            st.write(disposal_text)

            # Display the corresponding dustbin image
            dustbin_color = dustbin_colors.get(predicted_category, 'blue')
            dustbin_image_path = get_dustbin_image_path(dustbin_color)
            if dustbin_image_path is not None and os.path.exists(dustbin_image_path):
                dustbin_image = Image.open(dustbin_image_path)
                st.image(dustbin_image, caption=f"Dustbin for {predicted_category}", width=200)
            else:
                st.warning(f"Dustbin image not found: {dustbin_image_path}")

if __name__ == "__main__":
    main()
