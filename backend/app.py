from flask import Flask, jsonify
from flask_cors import CORS
from flask_pymongo import PyMongo
from config import DevelopmentConfig
import os

# ── Load .env file automatically (Gmail, secrets, etc.) ──────────────────────
from dotenv import load_dotenv
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), '.env'))

app = Flask(__name__)
app.config.from_object(DevelopmentConfig)

# Configure upload folder
app.config.from_object('config')
app.config['UPLOAD_FOLDER'] = 'uploads'
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB limit
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Initialize MongoDB
mongo = PyMongo(app)
db = mongo.db

# Configure CORS properly
CORS(app, 
     origins=["http://localhost:5173"], 
     supports_credentials=True,
     allow_headers=["Content-Type", "Authorization", "x-access-token"],
     methods=["GET", "POST", "OPTIONS", "PUT", "DELETE"])


# Import routes AFTER initializing db
from routes import *


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
