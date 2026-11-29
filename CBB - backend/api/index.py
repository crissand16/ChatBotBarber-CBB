"""Entry point serverless para Vercel (AWS Lambda via Mangum)."""

from mangum import Mangum

from app.main import app

handler = Mangum(app, lifespan="off")
