"""DocuGraph RAG - Multiplayer Quiz Battle Router

Real-time synchronized quiz battle using server-clock state:
- 6-digit numeric room PIN (e.g. 849201)
- Host creates room from any accessible Notebook (reuses or auto-generates AI Quiz)
- Countdown (3s) -> Question (15s) -> Answer Reveal (5s) -> Next Question -> Podium Top 3
- Speed scoring: 100 + floor(seconds_left * 10) for correct answers
"""

import random
import time
from dataclasses import dataclass, field
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.services.notebook_service import get_notebook
from app.services.study_service import generate_notebook_quiz, user_can_access_notebook

router = APIRouter(prefix="/api/battle", tags=["battle"])

COUNTDOWN_SECONDS = 3.0
QUESTION_SECONDS = 15.0
REVEAL_SECONDS = 5.0
CYCLE_SECONDS = QUESTION_SECONDS + REVEAL_SECONDS


@dataclass
class BattlePlayer:
    user_id: str
    name: str
    score: int = 0
    correct_count: int = 0
    answers: dict[int, int] = field(default_factory=dict)  # q_index -> option_index


@dataclass
class BattleRoomState:
    room_code: str
    notebook_id: str
    notebook_title: str
    host_id: str
    host_name: str
    questions: list[dict]
    status: str = "waiting"  # waiting | started
    started_at: float | None = None
    created_at: float = field(default_factory=time.time)
    players: dict[str, BattlePlayer] = field(default_factory=dict)


# In-memory server state (fast, zero-latency clock sync)
_ROOMS: dict[str, BattleRoomState] = {}


def _cleanup_old_rooms():
    now = time.time()
    stale = [code for code, r in _ROOMS.items() if now - r.created_at > 7200]
    for code in stale:
        _ROOMS.pop(code, None)


def _generate_room_code() -> str:
    for _ in range(20):
        code = "".join(random.choices("0123456789", k=6))
        if code not in _ROOMS:
            return code
    return str(int(time.time()))[-6:]


def _compute_phase(room: BattleRoomState, now: float) -> dict:
    """Compute exact synchronized phase & countdown from server clock."""
    if room.status == "waiting" or room.started_at is None:
        return {"phase": "waiting", "q_index": -1, "seconds_left": 0}

    elapsed = now - room.started_at
    if elapsed < COUNTDOWN_SECONDS:
        return {
            "phase": "countdown",
            "q_index": -1,
            "seconds_left": max(1, int(COUNTDOWN_SECONDS - elapsed + 0.99)),
        }

    play_elapsed = elapsed - COUNTDOWN_SECONDS
    total_questions = len(room.questions)
    total_duration = total_questions * CYCLE_SECONDS

    if play_elapsed >= total_duration:
        return {"phase": "finished", "q_index": total_questions - 1, "seconds_left": 0}

    q_index = int(play_elapsed // CYCLE_SECONDS)
    within_cycle = play_elapsed % CYCLE_SECONDS

    if within_cycle < QUESTION_SECONDS:
        return {
            "phase": "question",
            "q_index": q_index,
            "seconds_left": max(0.0, QUESTION_SECONDS - within_cycle),
        }
    return {
        "phase": "reveal",
        "q_index": q_index,
        "seconds_left": max(0.0, CYCLE_SECONDS - within_cycle),
    }


def _serialize_room(room: BattleRoomState, current_user_id: str) -> dict:
    now = time.time()
    timing = _compute_phase(room, now)
    phase = timing["phase"]
    q_index = timing["q_index"]
    seconds_left = timing["seconds_left"]

    leaderboard = sorted(
        [
            {
                "user_id": p.user_id,
                "name": p.name,
                "score": p.score,
                "correct_count": p.correct_count,
                "is_host": p.user_id == room.host_id,
                "answered_current": q_index in p.answers if q_index >= 0 else False,
            }
            for p in room.players.values()
        ],
        key=lambda x: (-x["score"], -x["correct_count"], x["name"]),
    )

    current_question = None
    if phase in ("question", "reveal") and 0 <= q_index < len(room.questions):
        q = room.questions[q_index]
        me = room.players.get(current_user_id)
        my_answer = me.answers.get(q_index) if me else None
        current_question = {
            "index": q_index,
            "total": len(room.questions),
            "question": q["question"],
            "options": q["options"],
            "page_ref": q.get("page_ref", ""),
            "my_answer": my_answer,
            # Only reveal correct answer & explanation during reveal phase
            "correct_index": q["correct_index"] if phase == "reveal" else None,
            "explanation": q.get("explanation", "") if phase == "reveal" else None,
        }

    return {
        "room_code": room.room_code,
        "notebook_id": room.notebook_id,
        "notebook_title": room.notebook_title,
        "host_id": room.host_id,
        "host_name": room.host_name,
        "is_host": current_user_id == room.host_id,
        "phase": phase,
        "seconds_left": round(seconds_left, 1),
        "total_questions": len(room.questions),
        "current_question": current_question,
        "leaderboard": leaderboard,
    }


class BattleCreateRequest(BaseModel):
    notebook_id: UUID
    num_questions: int = 5


class BattleAnswerRequest(BaseModel):
    question_index: int
    option_index: int


@router.post("/rooms", status_code=201)
async def create_battle_room(
    data: BattleCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _cleanup_old_rooms()
    notebook = await get_notebook(db, data.notebook_id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Không tìm thấy notebook")
    if not await user_can_access_notebook(db, notebook, current_user.id):
        raise HTTPException(status_code=403, detail="Bạn không có quyền truy cập notebook này")

    try:
        quiz = await generate_notebook_quiz(
            db, data.notebook_id, num_questions=max(3, min(10, data.num_questions))
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    room_code = _generate_room_code()
    uid = str(current_user.id)
    display_name = current_user.full_name or current_user.email.split("@")[0]

    room = BattleRoomState(
        room_code=room_code,
        notebook_id=str(notebook.id),
        notebook_title=notebook.title,
        host_id=uid,
        host_name=display_name,
        questions=quiz["questions"],
    )
    room.players[uid] = BattlePlayer(user_id=uid, name=display_name)
    _ROOMS[room_code] = room

    return _serialize_room(room, uid)


@router.post("/rooms/{room_code}/join")
async def join_battle_room(
    room_code: str,
    current_user: User = Depends(get_current_user),
):
    room = _ROOMS.get(room_code.strip())
    if not room:
        raise HTTPException(status_code=404, detail="Không tìm thấy phòng đấu trí với mã PIN này")

    uid = str(current_user.id)
    display_name = current_user.full_name or current_user.email.split("@")[0]
    if uid not in room.players:
        room.players[uid] = BattlePlayer(user_id=uid, name=display_name)

    return _serialize_room(room, uid)


@router.post("/rooms/{room_code}/start")
async def start_battle_room(
    room_code: str,
    current_user: User = Depends(get_current_user),
):
    room = _ROOMS.get(room_code.strip())
    if not room:
        raise HTTPException(status_code=404, detail="Không tìm thấy phòng đấu trí")

    uid = str(current_user.id)
    if room.host_id != uid:
        raise HTTPException(status_code=403, detail="Chỉ chủ phòng mới có thể bắt đầu trận đấu")

    if room.status == "waiting":
        room.status = "started"
        room.started_at = time.time()

    return _serialize_room(room, uid)


@router.get("/rooms/{room_code}")
async def get_battle_room(
    room_code: str,
    current_user: User = Depends(get_current_user),
):
    room = _ROOMS.get(room_code.strip())
    if not room:
        raise HTTPException(status_code=404, detail="Phòng đấu trí không tồn tại hoặc đã kết thúc")
    return _serialize_room(room, str(current_user.id))


@router.post("/rooms/{room_code}/answer")
async def submit_battle_answer(
    room_code: str,
    data: BattleAnswerRequest,
    current_user: User = Depends(get_current_user),
):
    room = _ROOMS.get(room_code.strip())
    if not room:
        raise HTTPException(status_code=404, detail="Không tìm thấy phòng đấu trí")

    uid = str(current_user.id)
    player = room.players.get(uid)
    if not player:
        display_name = current_user.full_name or current_user.email.split("@")[0]
        player = BattlePlayer(user_id=uid, name=display_name)
        room.players[uid] = player

    timing = _compute_phase(room, time.time())
    if timing["phase"] != "question" or timing["q_index"] != data.question_index:
        return {"accepted": False, "message": "Đã hết thời gian trả lời câu hỏi này", "state": _serialize_room(room, uid)}

    if data.question_index in player.answers:
        return {"accepted": False, "message": "Bạn đã trả lời câu hỏi này rồi", "state": _serialize_room(room, uid)}

    player.answers[data.question_index] = data.option_index
    q = room.questions[data.question_index]
    is_correct = data.option_index == q["correct_index"]
    points_earned = 0
    if is_correct:
        points_earned = 100 + int(timing["seconds_left"] * 10)
        player.score += points_earned
        player.correct_count += 1

    return {
        "accepted": True,
        "is_correct": is_correct,
        "points_earned": points_earned,
        "state": _serialize_room(room, uid),
    }
