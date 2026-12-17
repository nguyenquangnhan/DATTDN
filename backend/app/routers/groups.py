"""DocuGraph RAG - Study Groups Router (6-char Invite Code & Zero-Token Notebook Sharing)"""

import random
import string
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.notebook import Notebook, Source
from app.models.study import (
    NotebookQuiz,
    NotebookSummary,
    StudyGroup,
    StudyGroupMember,
    StudyGroupNotebook,
)
from app.models.user import User
from app.routers.auth import get_current_user

router = APIRouter(prefix="/api/groups", tags=["groups"])


class GroupCreateRequest(BaseModel):
    name: str
    description: str = ""


class GroupJoinRequest(BaseModel):
    invite_code: str


class GroupShareNotebookRequest(BaseModel):
    notebook_id: UUID


def _generate_invite_code(length: int = 6) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(random.choices(alphabet, k=length))


@router.get("")
async def list_my_groups(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = (
        select(StudyGroup, StudyGroupMember.role)
        .join(StudyGroupMember, StudyGroupMember.group_id == StudyGroup.id)
        .where(StudyGroupMember.user_id == current_user.id)
        .order_by(StudyGroup.created_at.desc())
    )
    rows = (await db.execute(stmt)).all()

    items = []
    for group, role in rows:
        m_count = (
            await db.execute(
                select(func.count(StudyGroupMember.id)).where(StudyGroupMember.group_id == group.id)
            )
        ).scalar() or 0
        nb_count = (
            await db.execute(
                select(func.count(StudyGroupNotebook.id)).where(StudyGroupNotebook.group_id == group.id)
            )
        ).scalar() or 0
        items.append({
            "id": str(group.id),
            "name": group.name,
            "description": group.description or "",
            "invite_code": group.invite_code,
            "role": role,
            "member_count": m_count,
            "shared_notebook_count": nb_count,
            "created_at": group.created_at.isoformat(),
        })
    return items


@router.post("", status_code=201)
async def create_group(
    data: GroupCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    name = data.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Tên nhóm không được để trống")

    # Generate unique 6-char invite code
    code = _generate_invite_code()
    for _ in range(10):
        exists = (
            await db.execute(select(StudyGroup.id).where(StudyGroup.invite_code == code))
        ).scalar_one_or_none()
        if not exists:
            break
        code = _generate_invite_code()

    group = StudyGroup(
        name=name,
        description=data.description.strip(),
        invite_code=code,
        owner_id=current_user.id,
    )
    db.add(group)
    await db.flush()

    member = StudyGroupMember(group_id=group.id, user_id=current_user.id, role="owner")
    db.add(member)
    await db.commit()
    await db.refresh(group)

    return {
        "id": str(group.id),
        "name": group.name,
        "description": group.description or "",
        "invite_code": group.invite_code,
        "role": "owner",
        "member_count": 1,
        "shared_notebook_count": 0,
        "created_at": group.created_at.isoformat(),
    }


@router.post("/join")
async def join_group(
    data: GroupJoinRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    code = data.invite_code.strip().upper()
    group = (
        await db.execute(select(StudyGroup).where(StudyGroup.invite_code == code))
    ).scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=404, detail="Không tìm thấy nhóm học với mã mời này")

    existing = (
        await db.execute(
            select(StudyGroupMember).where(
                StudyGroupMember.group_id == group.id,
                StudyGroupMember.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()

    if not existing:
        db.add(StudyGroupMember(group_id=group.id, user_id=current_user.id, role="member"))
        await db.commit()

    return {
        "id": str(group.id),
        "name": group.name,
        "invite_code": group.invite_code,
        "message": f"Đã tham gia nhóm '{group.name}' thành công!",
    }


@router.get("/{group_id}")
async def get_group_detail(
    group_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    membership = (
        await db.execute(
            select(StudyGroupMember).where(
                StudyGroupMember.group_id == group_id,
                StudyGroupMember.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if not membership:
        raise HTTPException(status_code=403, detail="Bạn không phải thành viên của nhóm này")

    group = await db.get(StudyGroup, group_id)
    if not group:
        raise HTTPException(status_code=404, detail="Không tìm thấy nhóm")

    # Members
    mem_rows = (
        await db.execute(
            select(StudyGroupMember, User)
            .join(User, User.id == StudyGroupMember.user_id)
            .where(StudyGroupMember.group_id == group_id)
            .order_by(StudyGroupMember.joined_at.asc())
        )
    ).all()
    members = [
        {
            "user_id": str(u.id),
            "full_name": u.full_name or u.email.split("@")[0],
            "email": u.email,
            "role": m.role,
            "joined_at": m.joined_at.isoformat(),
        }
        for m, u in mem_rows
    ]

    # Shared notebooks
    nb_rows = (
        await db.execute(
            select(StudyGroupNotebook, Notebook, User)
            .join(Notebook, Notebook.id == StudyGroupNotebook.notebook_id)
            .join(User, User.id == StudyGroupNotebook.shared_by_id)
            .where(StudyGroupNotebook.group_id == group_id)
            .order_by(StudyGroupNotebook.shared_at.desc())
        )
    ).all()

    shared_notebooks = []
    for link, nb, sharer in nb_rows:
        src_count = (
            await db.execute(select(func.count(Source.id)).where(Source.notebook_id == nb.id))
        ).scalar() or 0
        has_summary = (
            await db.execute(
                select(NotebookSummary.id).where(NotebookSummary.notebook_id == nb.id).limit(1)
            )
        ).scalar_one_or_none() is not None
        has_quiz = (
            await db.execute(
                select(NotebookQuiz.id).where(NotebookQuiz.notebook_id == nb.id).limit(1)
            )
        ).scalar_one_or_none() is not None

        shared_notebooks.append({
            "notebook_id": str(nb.id),
            "title": nb.title,
            "description": nb.description or "",
            "source_count": src_count,
            "has_summary": has_summary,
            "has_quiz": has_quiz,
            "shared_by": sharer.full_name or sharer.email.split("@")[0],
            "shared_at": link.shared_at.isoformat(),
        })

    return {
        "id": str(group.id),
        "name": group.name,
        "description": group.description or "",
        "invite_code": group.invite_code,
        "role": membership.role,
        "members": members,
        "shared_notebooks": shared_notebooks,
    }


@router.post("/{group_id}/share")
async def share_notebook_to_group(
    group_id: UUID,
    data: GroupShareNotebookRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    membership = (
        await db.execute(
            select(StudyGroupMember).where(
                StudyGroupMember.group_id == group_id,
                StudyGroupMember.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if not membership:
        raise HTTPException(status_code=403, detail="Bạn không phải thành viên của nhóm này")

    notebook = await db.get(Notebook, data.notebook_id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Không tìm thấy notebook")
    if notebook.user_id and notebook.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn chỉ có thể chia sẻ notebook do mình sở hữu")

    existing = (
        await db.execute(
            select(StudyGroupNotebook).where(
                StudyGroupNotebook.group_id == group_id,
                StudyGroupNotebook.notebook_id == notebook.id,
            )
        )
    ).scalar_one_or_none()
    if existing:
        return {"message": "Notebook này đã được chia sẻ trong nhóm."}

    db.add(
        StudyGroupNotebook(
            group_id=group_id,
            notebook_id=notebook.id,
            shared_by_id=current_user.id,
        )
    )
    await db.commit()
    return {"message": f"Đã chia sẻ notebook '{notebook.title}' vào nhóm (Zero-Token)!"}


@router.delete("/{group_id}/leave")
async def leave_or_delete_group(
    group_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    group = await db.get(StudyGroup, group_id)
    if not group:
        raise HTTPException(status_code=404, detail="Không tìm thấy nhóm")

    if group.owner_id == current_user.id:
        await db.delete(group)
        await db.commit()
        return {"message": "Đã giải tán nhóm học."}

    membership = (
        await db.execute(
            select(StudyGroupMember).where(
                StudyGroupMember.group_id == group_id,
                StudyGroupMember.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if membership:
        await db.delete(membership)
        await db.commit()
    return {"message": "Đã rời khỏi nhóm học."}
