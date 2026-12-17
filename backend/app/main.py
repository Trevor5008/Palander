from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.__version__ import __version__
from app.routers import (
    agent,
    auth,
    daily_workspace,
    domains,
    energy_logs,
    events,
    objectives,
    planning_review,
    schedule,
    tasks,
)

app = FastAPI(title="Palander API", version=__version__)

app.include_router(agent.router)
app.include_router(auth.router)
app.include_router(daily_workspace.router)
app.include_router(domains.router)
app.include_router(energy_logs.router)
app.include_router(events.router)
app.include_router(schedule.router)
app.include_router(objectives.router)
app.include_router(planning_review.router)
app.include_router(tasks.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "version": __version__}
