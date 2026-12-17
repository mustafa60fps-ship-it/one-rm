"""
CA Platform API (FastAPI).  Start it from the backend folder with:
    py -m uvicorn app.main:app --port 8000 --reload
Interactive docs: http://localhost:8000/docs
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .routers import onerm

app = FastAPI(title='CA Platform API', description='Read-only One RM Analytics data')

if config.ALLOWED_ORIGINS:
    app.add_middleware(CORSMiddleware, allow_origins=config.ALLOWED_ORIGINS, allow_methods=['GET', 'POST'])

app.include_router(onerm.router)
app.add_exception_handler(onerm._Unavailable, onerm.unavailable_handler)
