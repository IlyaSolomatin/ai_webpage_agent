Setup

1. python -m venv .venv && source .venv/bin/activate
2. pip install -r requirements.txt
3. cp .env.example .env and set values
4. export $(cat .env | xargs) && python server.py

Environment

- OPENAI_API_KEY=...
- OPENAI_MODEL=gpt-4o-mini

