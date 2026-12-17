from dotenv import load_dotenv
import os

BASE_DIR=os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
ENV_FILE=os.getenv("ENV_FILE",".env")
load_dotenv(os.path.join(BASE_DIR, ENV_FILE), override=False)
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")