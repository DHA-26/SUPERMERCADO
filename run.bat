@echo off

start cmd /k "cd backend && call ..\.venv\Scripts\activate && python -m uvicorn main:app --reload"
start cmd /k "cd frontend && npm run dev"