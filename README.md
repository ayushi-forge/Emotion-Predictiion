# Undertone: Emotion Detection from Text

A deep learning web app that reads a sentence and scores it across six emotions: **sadness, joy, love, anger, fear and surprise**. The model is a Bidirectional GRU (BiGRU) built with TensorFlow/Keras, served through a FastAPI backend, and deployed on Render.

**Live demo:** https://emotion-predictiion.onrender.com

> The demo runs on Render's free plan, so it sleeps when idle. The first load can take up to a minute while the server wakes up and the model loads.

![Undertone screenshot](docs/screenshot.png)

## Features

- Predicts one of six emotions with a confidence score for every class
- Interactive interface where the background colors and motion change with the detected emotion
- Animated result and score bars, plus a list of recent predictions
- Sample sentences you can click to try instantly
- Live server status (waking, loading, ready) so you always know what's happening
- REST API with automatic documentation at `/docs`
- Responsive layout and reduced-motion support

## Tech stack

| Layer | Tools |
| --- | --- |
| Model | Python, TensorFlow / Keras, BiGRU |
| Backend | FastAPI, Uvicorn, Pydantic |
| Frontend | HTML, CSS, JavaScript (no frameworks) |
| Deployment | Render |

## How it works

1. The text is cleaned the same way as during training: lowercased, apostrophes and special characters removed, extra spaces collapsed.
2. A saved Keras tokenizer converts the words into numbers.
3. The sequence is padded or truncated to a fixed length of 50 tokens.
4. The BiGRU model reads the sequence in both directions and outputs a probability for each of the six emotions.
5. The API returns the top emotion, its confidence and the full probability breakdown.

## Model

- **Architecture:** Bidirectional GRU
- **Classes:** sadness, joy, love, anger, fear, surprise
- **Max sequence length:** 50
- **Dataset:** _add the dataset name and link here_
- **Test accuracy:** _add your accuracy / F1 score here_

## API

### `GET /health`

Returns whether the server is up and the model is loaded.

```json
{ "status": "Server is running", "model_loaded": true }
```

### `POST /predict`

Request:

```json
{ "text": "I finally got the job and I can't stop smiling." }
```

Response (example):

```json
{
  "text": "I finally got the job and I can't stop smiling.",
  "predicted_emotion": "joy",
  "confidence": 0.97,
  "all_probabilities": {
    "sadness": 0.00,
    "joy": 0.97,
    "love": 0.01,
    "anger": 0.00,
    "fear": 0.00,
    "surprise": 0.02
  }
}
```

Text must be between 1 and 2,000 characters. Interactive docs are available at `/docs` when the server is running.

## Run locally

```bash
git clone https://github.com/ayushi-forge/Emotion-Predictiion.git
cd Emotion-Predictiion

python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --reload
```

Then open http://127.0.0.1:8000. The model was developed and trained on Python 3.14, so use the package versions pinned in `requirements.txt`.

## Project structure

```
.
├── main.py              # FastAPI app: model loading, preprocessing, /predict, /health
├── Artifacts/
│   ├── BiGRU_model.keras
│   └── tokenizzer.pkl
├── static/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── requirements.txt
└── README.md
```

## Deploying on Render

- **Build command:** `pip install -r requirements.txt`
- **Start command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Render's default Python version works with the pinned requirements.

## Limitations

- The model predicts probabilities from text patterns. It does not know how anyone actually feels.
- It works best on short English sentences. Sarcasm, slang and very long text can confuse it.
- It is limited to the six emotions in its training data.

## Future improvements

- Compare against other models (LSTM, transformer-based)
- Support more emotion classes and languages
- Add batch prediction for multiple sentences
