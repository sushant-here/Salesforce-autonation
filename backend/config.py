from pydantic_settings import BaseSettings
from functools import lru_cache
from dotenv import load_dotenv
import os

# Load .env file explicitly
load_dotenv()


class Settings(BaseSettings):
    anthropic_api_key: str = os.getenv("ANTHROPIC_API_KEY", "")
    metabase_api_url: str = os.getenv("METABASE_API_URL", "")
    metabase_api_key: str = os.getenv("METABASE_API_KEY", "")
    salesforce_client_id: str = os.getenv("SALESFORCE_CLIENT_ID", "")
    salesforce_client_secret: str = os.getenv("SALESFORCE_CLIENT_SECRET", "")
    salesforce_instance_url: str = os.getenv("SALESFORCE_INSTANCE_URL", "")

    class Config:
        env_file = ".env"
        extra = "ignore"


@lru_cache()
def get_settings():
    return Settings()
