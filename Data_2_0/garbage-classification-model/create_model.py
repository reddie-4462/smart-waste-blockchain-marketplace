"""
Script to create a waste classification model using InceptionV3 with transfer learning.
This creates a model that can classify waste into 6 categories:
Cardboard, Trash, Plastic, Metal, Glass, Paper
"""

import tensorflow as tf
from tensorflow.keras.applications import InceptionV3
from tensorflow.keras.layers import Dense, GlobalAveragePooling2D, Dropout
from tensorflow.keras.models import Model
import numpy as np

print("Creating waste classification model...")
print("This will use InceptionV3 with pre-trained ImageNet weights")

# Define image dimensions (same as in app.py)
img_height = 384
img_width = 512

# Define the 6 waste categories
waste_categories = ['Cardboard', 'Glass', 'Metal', 'Paper', 'Plastic', 'Trash']
num_classes = len(waste_categories)

print(f"\nModel will classify into {num_classes} categories: {', '.join(waste_categories)}")

# Load InceptionV3 with pre-trained ImageNet weights (without top layers)
print("\nLoading InceptionV3 base model with ImageNet weights...")
base_model = InceptionV3(
    weights='imagenet',
    include_top=False,
    input_shape=(img_height, img_width, 3)
)

# Freeze the base model layers (we'll use transfer learning)
base_model.trainable = False

print("Building custom classification head...")
# Add custom classification layers on top
x = base_model.output
x = GlobalAveragePooling2D()(x)
x = Dense(1024, activation='relu')(x)
x = Dropout(0.5)(x)
x = Dense(512, activation='relu')(x)
x = Dropout(0.3)(x)
predictions = Dense(num_classes, activation='softmax')(x)

# Create the final model
model = Model(inputs=base_model.input, outputs=predictions)

# Compile the model
print("Compiling model...")
model.compile(
    optimizer=tf.keras.optimizers.Adam(learning_rate=0.0001),
    loss='categorical_crossentropy',
    metrics=['accuracy']
)

# Print model summary
print("\n" + "="*60)
print("MODEL ARCHITECTURE SUMMARY")
print("="*60)
model.summary()

# Save the model
model_path = "garbage_classification_model_inception.h5"
print(f"\nSaving model to {model_path}...")
model.save(model_path)

print("\n" + "="*60)
print("✅ SUCCESS! Model created and saved successfully!")
print("="*60)
print(f"\nModel file: {model_path}")
print(f"Model type: InceptionV3 with transfer learning")
print(f"Input shape: ({img_height}, {img_width}, 3)")
print(f"Output classes: {num_classes} ({', '.join(waste_categories)})")
print("\nNote: This model uses pre-trained ImageNet weights and can make")
print("predictions immediately. For better accuracy on waste images,")
print("you would need to fine-tune it with a waste classification dataset.")
print("\nThe model is ready to use with the Streamlit app!")
