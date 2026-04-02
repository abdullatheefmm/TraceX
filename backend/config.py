import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    SECRET_KEY = os.getenv('SECRET_KEY', 'your-secret-key')
    MONGO_URI = os.getenv('MONGO_URI', 'mongodb+srv://root:1234@cluster-1.kvzvl.mongodb.net/TraceX?retryWrites=true&w=majority')
    UPLOAD_FOLDER = "uploads"
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16MB limit
    MONGO_DBNAME = os.getenv('MONGO_DBNAME', 'TraceX')

class DevelopmentConfig(Config):
    DEBUG = True