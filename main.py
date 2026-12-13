from contextlib import asynccontextmanager
from fastapi.staticfiles import StaticFiles
from fastapi import FastAPI, HTTPException
import re
from pydantic import BaseModel,  Field
from keras.models import load_model
import pickle
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from tensorflow.keras.preprocessing.sequence import pad_sequences
from tensorflow.keras.preprocessing.text import Tokenizer
import numpy as np


"""
1. We are going to make some constants like:
A. Model path(BiGRU)
B. Tokenizer Path
C. Max sequence Length
D.Emotion labels
E. Emotion Emojis
"""

#Model path(BiGRU)
model_path = "Artifacts/BiGRU_model.keras"

#Tokenizer Path
tokenizer_path = "Artifacts/tokenizzer.pkl"

#Max sequence Length
max_sequence_length = 50

#Emotion labels
emotion_labels = ['sadness', 'joy', 'love', 'anger', 'fear', 'surprise']

#Emotion Emojis
emotion_emojis = {
    "sadness": "😢",
    "joy": "😄",
    "love": "❤️",
    "anger": "😠",
    "fear": "😨",
    "surprise": "😲",
}

"""
2. Preprocess thr upcoming text
cleans raw text so it matches the format of the text used while training.
A. Covert text to lowercase.
B. Remove Apostrophes(eg. can't -> cant)
C. Remove special characters and punctuation
D. Remove extra spaces
"""

def preprocess_text(text: str) -> str:
    text = text.lower()  # Convert to lowercase
    text = re.sub(r"'", "", text)  # Remove apostrophes
    text = re.sub(r"[^a-zA-Z0-9\s]", "", text)  # Remove special characters and punctuation
    text = re.sub(r"\s+", " ", text).strip()  # Remove extra spaces
    return text

"""
3. Request and Response Schemas
A. Text Input
B. Prediction Response
C. Health Response(Server Health Check)
"""

class TextInput(BaseModel):
    text: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="The Sentence to analyze",
        json_schema_extra={"example" :  "I feel so happy and excited."}
    )

class PredictionResponse(BaseModel):
    text: str
    predicted_emotion: str
    confidence: float
    all_probabilities: dict[str, float]


class HealthResponse(BaseModel):
    status: str
    model_loaded: bool


"""
4. Model Loading and Lifespan Management.
Load the model and tokenizer once the server starts up.
"""

dl_model = {}     #{1. BiGRU Model, 2. Tokenizer}-> True ,  {}->False

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Loading model and tokenizer...")
    dl_model["BiGRU"] = load_model(model_path)                 #BiGRU Model
    with open(tokenizer_path, "rb") as file:
        dl_model["Tokenizer"] = pickle.load(file)      
    print("Model and tokenizer loaded successfully.")    

    yield  # Control is returned to the FastAPI application

    dl_model.clear()  # Clear the model and tokenizer when the server shuts down


"""
5. mount the static files to the FastAPI app.
A. Enable CORS (Cross-Origin Resource Sharing) to allow requests from different origins.
"""

app = FastAPI(
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory="static"), name="static")


"""
6. API Endpoints.
A. Server UI at Homepage('/')
B. Health Check Endpoint('/health')
C. Prediction Endpoint('/predict')
"""

#Server UI at Homepage('/')
@app.get('/', include_in_schema = False)
def server_ui():
    return FileResponse('static/index.html')

#Health Check Endpoint('/health')
@app.get("/health", response_model=HealthResponse)
def health_check():
    return HealthResponse(status="Server is running", model_loaded=bool(dl_model))

#Prediction Endpoint('/predict')
@app.post("/predict", response_model=PredictionResponse)
def predict_emotion(text_input: TextInput):
    """
    1. Cleans the input sentences.
    2. Converts the word into numeric using the tokenizer.
    3. pads the sequence to a fixed length.
    4. Predicts the emotion using the BiGRU model.
    5. Returns the predicted emotion and full probability breakdown for all emotions.
    """

    BiGRU_model = dl_model.get("BiGRU")
    tokenizer_model = dl_model.get("Tokenizer")

    if BiGRU_model is None or tokenizer_model is None:
        raise HTTPException(status_code=503, detail="Model is not loaded yet. Please try again later.")

    cleaned_text = preprocess_text(text_input.text)

    tokenized_text = tokenizer_model.texts_to_sequences([cleaned_text])
    padded_text = pad_sequences(
        tokenized_text,
        maxlen=max_sequence_length,
        padding='post',
        truncating='post'
    )

    probabilities = BiGRU_model.predict(padded_text)[0]

    top_emotion_index = int(np.argmax(probabilities))
    all_probabilities = {
        label: float(prob) for prob, label in zip(probabilities, emotion_labels)

    }

    return PredictionResponse(
        text=text_input.text,
        predicted_emotion=emotion_labels[top_emotion_index],
        confidence=float(probabilities[top_emotion_index]),
        all_probabilities=all_probabilities

    )