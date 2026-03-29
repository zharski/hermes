from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # LLM provider
    llm_provider: str = "openai"

    # OpenAI
    openai_api_key: str = ""
    openai_model: str = "gpt-5"

    # Gemini
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.0-flash"

    # Chunking
    chunk_token_size: int = 100000
    chunk_overlap_tokens: int = 2000

    # Summarization
    summary_prompt: str = (
        "You are a helpful assistant that summarizes YouTube video transcripts. "
        "Provide a concise TL;DR (2-3 sentences) followed by bullet points of the main ideas."
    )
    summary_prompt_chapters: str = (
        "You are a helpful assistant that summarizes YouTube video transcripts. "
        "The video has chapters. For each chapter, provide bullet points summarizing "
        "the key ideas discussed in that section. Start with a concise TL;DR (2-3 sentences) "
        "of the entire video, then list each chapter with its bullet points.\n\n"
        "Use this exact format:\n"
        "TL;DR: <your summary>\n\n"
        "## <Chapter Title> (<timestamp>)\n"
        "- point 1\n"
        "- point 2\n"
    )
    summary_template: str = (
        "# {{title}}\n"
        "**Channel:** {{channel}}\n\n"
        "## TL;DR\n{{tldr}}\n\n"
        "## Key Points\n{{points}}"
    )
    summary_template_chapters: str = (
        "# {{title}}\n"
        "**Channel:** {{channel}}\n\n"
        "## TL;DR\n{{tldr}}\n\n"
        "{{chapters}}"
    )

    # Obsidian vault
    vault_path: str = "/vault"
    vault_subfolder: str = "Hermes"

    # Server
    port: int = 3000

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")


@lru_cache
def get_settings() -> Settings:
    return Settings()
