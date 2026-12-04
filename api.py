
import hashlib
import hmac
import json
import os
import time
from datetime import date, datetime, timedelta
from urllib.parse import parse_qsl
from zoneinfo import ZoneInfo

import httpx
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()

BOT_TOKEN = os.getenv("BOT_TOKEN")
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY")

if not BOT_TOKEN:
    raise RuntimeError("В .env не найден BOT_TOKEN")

if not SUPABASE_URL or not SUPABASE_SECRET_KEY:
    raise RuntimeError("Проверь SUPABASE_URL и SUPABASE_SECRET_KEY в .env")

app = FastAPI(title="LEVEL UP API", version="1.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://popi98.github.io"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-Telegram-Init-Data"],
)


# ==========================================
# TELEGRAM
# ==========================================

def validate_telegram_init_data(init_data: str) -> dict:
    if not init_data:
        raise HTTPException(status_code=401, detail="Нет данных Telegram")

    try:
        pairs = parse_qsl(init_data, keep_blank_values=True)
        data = dict(pairs)

        if len(data) != len(pairs):
            raise ValueError("Повторяющиеся параметры")

        received_hash = data.pop("hash", None)

        if not received_hash:
            raise ValueError("Нет подписи")

        data_check_string = "\n".join(
            f"{key}={value}" for key, value in sorted(data.items())
        )

        secret_key = hmac.new(
            key=b"WebAppData",
            msg=BOT_TOKEN.encode(),
            digestmod=hashlib.sha256,
        ).digest()

        calculated_hash = hmac.new(
            key=secret_key,
            msg=data_check_string.encode(),
            digestmod=hashlib.sha256,
        ).hexdigest()

        if not hmac.compare_digest(calculated_hash, received_hash):
            raise ValueError("Неверная подпись")

        auth_date = int(data.get("auth_date", "0"))
        current_time = int(time.time())

        if auth_date <= 0 or current_time - auth_date > 86400:
            raise ValueError("Данные Telegram устарели")

        if auth_date > current_time + 60:
            raise ValueError("Некорректная дата авторизации")

        user = json.loads(data.get("user", "{}"))

        if not isinstance(user, dict) or not user.get("id"):
            raise ValueError("Не найден пользователь Telegram")

        return user

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Не удалось проверить авторизацию Telegram",
        )


# ==========================================
# SUPABASE
# ==========================================

async def supabase_request(
    method: str,
    table: str,
    params: dict | None = None,
    payload: dict | list | None = None,
    prefer: str | None = None,
):
    headers = {
        "apikey": SUPABASE_SECRET_KEY,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    if prefer:
        headers["Prefer"] = prefer

    url = f"{SUPABASE_URL}/rest/v1/{table}"

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.request(
                method=method,
                url=url,
                headers=headers,
                params=params,
                json=payload,
            )

        if response.status_code == 409:
            raise HTTPException(
                status_code=409,
                detail="Такая запись уже существует",
            )

        if response.status_code >= 400:
            print("Ошибка Supabase:", response.status_code, response.text)
            raise HTTPException(
                status_code=502,
                detail="Ошибка при обращении к базе данных",
            )

        if not response.content:
            return []

        return response.json()

    except HTTPException:
        raise
    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Не удалось подключиться к Supabase",
        )


# ==========================================
# АВТОРИЗОВАННЫЙ ПОЛЬЗОВАТЕЛЬ
# ==========================================

async def get_current_user(
    x_telegram_init_data: str | None = Header(default=None),
):
    telegram_user = validate_telegram_init_data(
        x_telegram_init_data or ""
    )

    user_data = {
        "telegram_id": int(telegram_user["id"]),
        "username": telegram_user.get("username"),
        "first_name": telegram_user.get("first_name"),
    }

    users = await supabase_request(
        "POST",
        "users",
        params={"on_conflict": "telegram_id"},
        payload=user_data,
        prefer="resolution=merge-duplicates,return=representation",
    )

    if not users:
        raise HTTPException(
            status_code=500,
            detail="Не удалось зарегистрировать пользователя",
        )

    return users[0]


# ==========================================
# МОДЕЛИ
# ==========================================

class GoalCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)


class GoalUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    completed: bool | None = None


class HabitCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    due_date: date | None = None


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    due_date: date | None = None
    completed: bool | None = None


# ==========================================
# XP — СИСТЕМА ОПЫТА
# ==========================================

XP_REWARDS = {
    "task": 10,
    "habit": 5,
    "goal": 50,
}

LEVEL_THRESHOLDS = [
    0, 100, 250, 450, 700, 1000,
    1350, 1750, 2200, 2700,
]


def calculate_level(total_xp: int) -> dict:
    level = 1

    for index, threshold in enumerate(LEVEL_THRESHOLDS):
        if total_xp >= threshold:
            level = index + 1
        else:
            break

    if level <= len(LEVEL_THRESHOLDS):
        current_threshold = LEVEL_THRESHOLDS[level - 1]

        if level < len(LEVEL_THRESHOLDS):
            next_threshold = LEVEL_THRESHOLDS[level]
        else:
            next_threshold = current_threshold + 500

    else:
        current_threshold = 0
        next_threshold = 500

    xp_in_level = total_xp - current_threshold
    xp_for_next_level = next_threshold - current_threshold

    percent = 0
    if xp_for_next_level > 0:
        percent = min(
            100,
            round(xp_in_level / xp_for_next_level * 100),
        )

    return {
        "level": level,
        "xp_in_level": xp_in_level,
        "xp_for_next_level": xp_for_next_level,
        "xp_percent": percent,
    }


async def get_total_xp(user_id: int) -> int:
    events = await supabase_request(
        "GET",
        "xp_events",
        params={
            "select": "amount",
            "user_id": f"eq.{user_id}",
        },
    )

    return sum(int(event["amount"]) for event in events)


async def award_xp(
    user_id: int,
    source_type: str,
    source_id: str,
) -> bool:
    amount = XP_REWARDS[source_type]

    try:
        await supabase_request(
            "POST",
            "xp_events",
            payload={
                "user_id": user_id,
                "source_type": source_type,
                "source_id": str(source_id),
                "amount": amount,
            },
            prefer="return=minimal",
        )
        return True

    except HTTPException as error:
        if error.status_code == 409:
            return False
        raise


# ==========================================
# ДАТА И ПРИВЫЧКИ
# ==========================================

def today_string() -> str:
    return datetime.now(
        ZoneInfo("Asia/Irkutsk")
    ).date().isoformat()


async def get_streak(user_id: int, habit_id: int) -> int:
    logs = await supabase_request(
        "GET",
        "habit_logs",
        params={
            "select": "habit_date",
            "user_id": f"eq.{user_id}",
            "habit_id": f"eq.{habit_id}",
            "order": "habit_date.desc",
        },
    )

    dates = {str(item["habit_date"])[:10] for item in logs}

    if not dates:
        return 0

    today = date.fromisoformat(today_string())
    current = today if today.isoformat() in dates else today - timedelta(days=1)

    streak = 0

    while current.isoformat() in dates:
        streak += 1
        current -= timedelta(days=1)

    return streak


# ==========================================
# ПРОВЕРКА СЕРВЕРА
# ==========================================

@app.get("/")
async def home():
    return {
        "status": "online",
        "project": "LEVEL UP",
        "message": "Сервер работает",
    }


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/health/supabase")
async def health_supabase():
    await supabase_request(
        "GET",
        "users",
        params={"select": "id", "limit": "1"},
    )
    return {"status": "connected", "database": "Supabase"}


# ==========================================
# ПРОФИЛЬ
# ==========================================

@app.get("/api/me")
async def get_me(user: dict = Depends(get_current_user)):
    return {
        "telegram_id": user["telegram_id"],
        "username": user.get("username"),
        "first_name": user.get("first_name"),
    }


# ==========================================
# ЦЕЛИ
# ==========================================

@app.get("/api/goals")
async def get_goals(user: dict = Depends(get_current_user)):
    return await supabase_request(
        "GET",
        "goals",
        params={
            "select": "id,title,completed,created_at",
            "user_id": f"eq.{user['id']}",
            "order": "id.desc",
        },
    )


@app.post("/api/goals")
async def create_goal(
    body: GoalCreate,
    user: dict = Depends(get_current_user),
):
    title = body.title.strip()

    if not title:
        raise HTTPException(status_code=400, detail="Пустое название")

    result = await supabase_request(
        "POST",
        "goals",
        payload={
            "user_id": user["id"],
            "title": title,
            "completed": False,
        },
        prefer="return=representation",
    )

    return result[0] if result else {}


@app.patch("/api/goals/{goal_id}")
async def edit_goal(
    goal_id: int,
    body: GoalUpdate,
    user: dict = Depends(get_current_user),
):
    changes = body.model_dump(exclude_unset=True)

    if not changes:
        raise HTTPException(status_code=400, detail="Нет изменений")

    if "title" in changes and changes["title"] is not None:
        changes["title"] = changes["title"].strip()

        if not changes["title"]:
            raise HTTPException(status_code=400, detail="Пустое название")

    previous = await supabase_request(
        "GET",
        "goals",
        params={
            "select": "id,completed",
            "id": f"eq.{goal_id}",
            "user_id": f"eq.{user['id']}",
            "limit": "1",
        },
    )

    if not previous:
        raise HTTPException(status_code=404, detail="Цель не найдена")

    result = await supabase_request(
        "PATCH",
        "goals",
        params={
            "id": f"eq.{goal_id}",
            "user_id": f"eq.{user['id']}",
        },
        payload=changes,
        prefer="return=representation",
    )

    if not result:
        raise HTTPException(status_code=404, detail="Цель не найдена")

    xp_awarded = False

    if (
        changes.get("completed") is True
        and not previous[0]["completed"]
    ):
        xp_awarded = await award_xp(
            user["id"],
            "goal",
            str(goal_id),
        )

    return {
        **result[0],
        "xp_awarded": xp_awarded,
        "xp_amount": XP_REWARDS["goal"] if xp_awarded else 0,
    }


@app.delete("/api/goals/{goal_id}")
async def remove_goal(
    goal_id: int,
    user: dict = Depends(get_current_user),
):
    result = await supabase_request(
        "DELETE",
        "goals",
        params={
            "id": f"eq.{goal_id}",
            "user_id": f"eq.{user['id']}",
        },
        prefer="return=representation",
    )

    if not result:
        raise HTTPException(status_code=404, detail="Цель не найдена")

    return {"success": True}


# ==========================================
# ЗАДАЧИ
# ==========================================

@app.get("/api/tasks")
async def get_tasks(user: dict = Depends(get_current_user)):
    return await supabase_request(
        "GET",
        "tasks",
        params={
            "select": "id,title,due_date,completed,created_at",
            "user_id": f"eq.{user['id']}",
            "order": "due_date.asc.nullslast,created_at.desc",
        },
    )


@app.post("/api/tasks")
async def create_task(
    body: TaskCreate,
    user: dict = Depends(get_current_user),
):
    title = body.title.strip()

    if not title:
        raise HTTPException(status_code=400, detail="Пустое название")

    result = await supabase_request(
        "POST",
        "tasks",
        payload={
            "user_id": user["id"],
            "title": title,
            "due_date": body.due_date.isoformat() if body.due_date else None,
            "completed": False,
        },
        prefer="return=representation",
    )

    return result[0] if result else {}


@app.patch("/api/tasks/{task_id}")
async def edit_task(
    task_id: int,
    body: TaskUpdate,
    user: dict = Depends(get_current_user),
):
    changes = body.model_dump(exclude_unset=True)

    if not changes:
        raise HTTPException(status_code=400, detail="Нет изменений")

    if "title" in changes and changes["title"] is not None:
        changes["title"] = changes["title"].strip()

        if not changes["title"]:
            raise HTTPException(status_code=400, detail="Пустое название")

    if "due_date" in changes and changes["due_date"] is not None:
        changes["due_date"] = changes["due_date"].isoformat()

    previous = await supabase_request(
        "GET",
        "tasks",
        params={
            "select": "id,completed",
            "id": f"eq.{task_id}",
            "user_id": f"eq.{user['id']}",
            "limit": "1",
        },
    )

    if not previous:
        raise HTTPException(status_code=404, detail="Задача не найдена")

    result = await supabase_request(
        "PATCH",
        "tasks",
        params={
            "id": f"eq.{task_id}",
            "user_id": f"eq.{user['id']}",
        },
        payload=changes,
        prefer="return=representation",
    )

    if not result:
        raise HTTPException(status_code=404, detail="Задача не найдена")

    xp_awarded = False

    if (
        changes.get("completed") is True
        and not previous[0]["completed"]
    ):
        xp_awarded = await award_xp(
            user["id"],
            "task",
            str(task_id),
        )

    return {
        **result[0],
        "xp_awarded": xp_awarded,
        "xp_amount": XP_REWARDS["task"] if xp_awarded else 0,
    }


@app.delete("/api/tasks/{task_id}")
async def remove_task(
    task_id: int,
    user: dict = Depends(get_current_user),
):
    result = await supabase_request(
        "DELETE",
        "tasks",
        params={
            "id": f"eq.{task_id}",
            "user_id": f"eq.{user['id']}",
        },
        prefer="return=representation",
    )

    if not result:
        raise HTTPException(status_code=404, detail="Задача не найдена")

    return {"success": True}


# ==========================================
# ПРИВЫЧКИ
# ==========================================

@app.get("/api/habits")
async def get_habits(user: dict = Depends(get_current_user)):
    habits = await supabase_request(
        "GET",
        "habits",
        params={
            "select": "id,title,created_at",
            "user_id": f"eq.{user['id']}",
            "order": "id.desc",
        },
    )

    logs = await supabase_request(
        "GET",
        "habit_logs",
        params={
            "select": "habit_id,habit_date",
            "user_id": f"eq.{user['id']}",
            "habit_date": f"eq.{today_string()}",
        },
    )

    completed_ids = {item["habit_id"] for item in logs}

    result = []

    for habit in habits:
        habit["completed_today"] = habit["id"] in completed_ids
        habit["streak"] = await get_streak(user["id"], habit["id"])
        result.append(habit)

    return result


@app.post("/api/habits")
async def create_habit(
    body: HabitCreate,
    user: dict = Depends(get_current_user),
):
    title = body.title.strip()

    if not title:
        raise HTTPException(status_code=400, detail="Пустое название")

    result = await supabase_request(
        "POST",
        "habits",
        payload={
            "user_id": user["id"],
            "title": title,
        },
        prefer="return=representation",
    )

    return result[0] if result else {}


@app.post("/api/habits/{habit_id}/complete")
async def complete_habit(
    habit_id: int,
    user: dict = Depends(get_current_user),
):
    habits = await supabase_request(
        "GET",
        "habits",
        params={
            "select": "id",
            "id": f"eq.{habit_id}",
            "user_id": f"eq.{user['id']}",
            "limit": "1",
        },
    )

    if not habits:
        raise HTTPException(status_code=404, detail="Привычка не найдена")

    today = today_string()

    existing = await supabase_request(
        "GET",
        "habit_logs",
        params={
            "select": "habit_id",
            "habit_id": f"eq.{habit_id}",
            "user_id": f"eq.{user['id']}",
            "habit_date": f"eq.{today}",
            "limit": "1",
        },
    )

    if existing:
        return {
            "success": True,
            "xp_awarded": False,
            "xp_amount": 0,
            "streak": await get_streak(user["id"], habit_id),
        }

    await supabase_request(
        "POST",
        "habit_logs",
        payload={
            "habit_id": habit_id,
            "user_id": user["id"],
            "habit_date": today,
        },
        prefer="return=representation",
    )

    xp_awarded = await award_xp(
        user["id"],
        "habit",
        f"{habit_id}:{today}",
    )

    return {
        "success": True,
        "xp_awarded": xp_awarded,
        "xp_amount": XP_REWARDS["habit"] if xp_awarded else 0,
        "streak": await get_streak(user["id"], habit_id),
    }


@app.delete("/api/habits/{habit_id}")
async def remove_habit(
    habit_id: int,
    user: dict = Depends(get_current_user),
):
    result = await supabase_request(
        "DELETE",
        "habits",
        params={
            "id": f"eq.{habit_id}",
            "user_id": f"eq.{user['id']}",
        },
        prefer="return=representation",
    )

    if not result:
        raise HTTPException(status_code=404, detail="Привычка не найдена")

    return {"success": True}


# ==========================================
# ПРОГРЕСС И XP
# ==========================================

@app.get("/api/progress")
async def get_progress(user: dict = Depends(get_current_user)):
    goals = await supabase_request(
        "GET",
        "goals",
        params={
            "select": "id,completed",
            "user_id": f"eq.{user['id']}",
        },
    )

    habits = await supabase_request(
        "GET",
        "habits",
        params={
            "select": "id",
            "user_id": f"eq.{user['id']}",
        },
    )

    logs = await supabase_request(
        "GET",
        "habit_logs",
        params={
            "select": "habit_id",
            "user_id": f"eq.{user['id']}",
            "habit_date": f"eq.{today_string()}",
        },
    )

    total_xp = await get_total_xp(user["id"])
    level_data = calculate_level(total_xp)

    return {
        "total_goals": len(goals),
        "completed_goals": sum(
            1 for goal in goals if goal["completed"]
        ),
        "total_habits": len(habits),
        "completed_habits_today": len(logs),
        "total_xp": total_xp,
        **level_data,
    }
